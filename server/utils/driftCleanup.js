import mongoose from "mongoose";
import User from "../models/User.js";
import Shop from "../models/Shop.js";
import Product from "../models/Product.js";
import Service from "../models/Service.js";
import Campaign from "../models/Campaign.js";
import Post from "../models/Post.js";

/**
 * Permanently removes a user account and cascades removal of their shops,
 * products, services, ads campaigns, and posts.
 */
export async function cascadeDeleteUser(userId) {
  if (!userId) return { deleted: false };
  const ownerShops = await Shop.find({ owner: userId }).distinct("_id");

  await Promise.all([
    Product.deleteMany({ $or: [{ owner: userId }, { shop: { $in: ownerShops } }] }),
    Service.deleteMany({ $or: [{ owner: userId }, { shop: { $in: ownerShops } }] }),
    Campaign.deleteMany({ $or: [{ owner: userId }, { shop: { $in: ownerShops } }] }),
    Post.deleteMany({ $or: [{ author: userId }, { shop: { $in: ownerShops } }] }),
    Shop.deleteMany({ owner: userId }),
  ]);

  const removed = await User.findByIdAndDelete(userId);
  return { deleted: Boolean(removed), userId: String(userId) };
}

/**
 * Permanently removes banned Shops, Products, Services, and Campaigns whose 14-day pending ban window expired.
 */
export async function purgeExpiredBannedResources() {
  if (mongoose.connection.readyState !== 1) return { purgedCount: 0 };
  const now = new Date();
  let purgedCount = 0;

  const expiredShops = await Shop.find({
    status: "banned",
    banPurgeAt: { $ne: null, $lte: now },
  }).select("_id owner");

  for (const s of expiredShops) {
    await Promise.all([
      User.findByIdAndUpdate(s.owner, { $pull: { shops: s._id } }),
      Product.deleteMany({ shop: s._id }),
      Service.deleteMany({ shop: s._id }),
      Campaign.deleteMany({ shop: s._id }),
      Post.deleteMany({ shop: s._id }),
      Shop.deleteOne({ _id: s._id }),
    ]);
    purgedCount += 1;
  }

  const [expiredProducts, expiredServices, expiredCampaigns] = await Promise.all([
    Product.find({ status: "banned", banPurgeAt: { $ne: null, $lte: now } }).select("_id shop owner"),
    Service.find({ status: "banned", banPurgeAt: { $ne: null, $lte: now } }).select("_id shop owner"),
    Campaign.find({ status: "banned", banPurgeAt: { $ne: null, $lte: now } }).select("_id"),
  ]);

  for (const p of expiredProducts) {
    await Promise.all([
      Shop.findByIdAndUpdate(p.shop, { $pull: { products: p._id } }),
      User.findByIdAndUpdate(p.owner, { $pull: { products: p._id } }),
      Product.deleteOne({ _id: p._id }),
    ]);
    purgedCount += 1;
  }

  for (const sv of expiredServices) {
    await Promise.all([
      Shop.findByIdAndUpdate(sv.shop, { $pull: { services: sv._id } }),
      User.findByIdAndUpdate(sv.owner, { $pull: { services: sv._id } }),
      Service.deleteOne({ _id: sv._id }),
    ]);
    purgedCount += 1;
  }

  if (expiredCampaigns.length) {
    await Campaign.deleteMany({ _id: { $in: expiredCampaigns.map((c) => c._id) } });
    purgedCount += expiredCampaigns.length;
  }

  if (purgedCount > 0) {
    console.info(`Ban retention cleanup permanently deleted ${purgedCount} expired banned resource(s).`);
  }
  return { purgedCount };
}

/**
 * Auto-purges all accounts whose 14-day Drift List retention window has elapsed,
 * as well as banned resources past their 14-day retention period.
 */
export async function purgeExpiredDriftUsers() {
  if (mongoose.connection.readyState !== 1) return { purgedCount: 0 };
  const now = new Date();
  const expired = await User.find({
    status: "deleted",
    purgeAt: { $ne: null, $lte: now },
  }).select("_id email uid");

  let purgedCount = 0;
  for (const user of expired) {
    try {
      await cascadeDeleteUser(user._id);
      purgedCount += 1;
    } catch (error) {
      console.error(`Failed to purge expired drift user ${user._id}:`, error);
    }
  }
  const resourceResult = await purgeExpiredBannedResources().catch(() => ({ purgedCount: 0 }));
  purgedCount += resourceResult.purgedCount;

  if (purgedCount > 0) {
    console.info(`Drift cleanup permanently deleted ${purgedCount} expired item(s).`);
  }
  return { purgedCount };
}

let driftIntervalId = null;

export function startDriftPurgeScheduler(intervalMs = 60 * 60 * 1000) {
  purgeExpiredDriftUsers().catch((err) => console.error("Initial drift purge failed:", err));
  if (driftIntervalId) clearInterval(driftIntervalId);
  driftIntervalId = setInterval(() => {
    purgeExpiredDriftUsers().catch((err) => console.error("Scheduled drift purge failed:", err));
  }, intervalMs);
  if (driftIntervalId.unref) driftIntervalId.unref();
  return driftIntervalId;
}
