import mongoose from "mongoose";
import User from "../models/User.js";
import Shop from "../models/Shop.js";
import Product from "../models/Product.js";
import Service from "../models/Service.js";
import Order from "../models/Order.js";
import Booking from "../models/Booking.js";
import Campaign from "../models/Campaign.js";
import DeliveryPartner from "../models/DeliveryPartner.js";
import Post from "../models/Post.js";
import SupportThread from "../models/SupportThread.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  allocateUniqueUid,
  applySubscriptionTransition,
  assertEmailAndPhoneUnique,
  computePurgeDate,
  computeRemainingDriftDays,
  normalizePhone,
  summarizeCampaignPayments,
  summarizeSubscriptionHistory,
} from "../utils/accountHelpers.js";
import { cascadeDeleteUser, purgeExpiredBannedResources, purgeExpiredDriftUsers } from "../utils/driftCleanup.js";
import { ensureGeoPointOrFallback } from "../utils/bangladeshLocation.js";
import { sendOtpEmail } from "../utils/email.js";
import {
  clearOtpChallenge,
  issueOtpChallenge,
  resetPasswordSecurity,
  verifyOtpChallenge,
} from "../utils/securityOtp.js";

function applyBanRetentionFields(doc, nextStatus) {
  if (nextStatus === "banned") {
    const now = doc.bannedAt || new Date();
    doc.bannedAt = now;
    doc.banPurgeAt = doc.banPurgeAt || computePurgeDate(now);
  } else {
    doc.bannedAt = null;
    doc.banPurgeAt = null;
  }
}

function withBanRemainingDays(doc) {
  if (!doc) return doc;
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  const remainingBanDays =
    obj.status === "banned" && (obj.banPurgeAt || obj.bannedAt)
      ? computeRemainingDriftDays(obj.banPurgeAt || computePurgeDate(obj.bannedAt))
      : 0;
  return { ...obj, remainingBanDays };
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchCondition(q) {
  const term = String(q || "").trim();
  if (!term) return null;
  const rx = new RegExp(escapeRegex(term), "i");
  const norm = normalizePhone(term);
  const orList = [{ uid: rx }, { email: rx }, { phone: rx }, { name: rx }];
  if (norm && norm.length >= 4) {
    orList.push({ phoneNormalized: new RegExp(escapeRegex(norm), "i") });
  }
  return { $or: orList };
}

function computePlanMetrics(user) {
  const plan = user.role === "owner" ? user.subscriptionPlan || "starter" : null;
  const startRef = user.planStartedAt || null;
  const endRef = user.planExpiresAt || null;
  const nowMs = Date.now();
  const planDaysRunning = startRef ? Math.max(0, Math.floor((nowMs - new Date(startRef).getTime()) / 86400000)) : 0;
  const planDaysRemaining = endRef ? Math.max(0, Math.ceil((new Date(endRef).getTime() - nowMs) / 86400000)) : 0;
  return { plan, planStartedAt: startRef, planExpiresAt: endRef, planDaysRunning, planDaysRemaining };
}

function computeCampaignTiming(camp) {
  const totalDays = Number(camp.days || 7);
  const startRef = camp.startedAt || (camp.status === "active" ? camp.createdAt : null);
  const endRef = camp.endsAt || (startRef ? new Date(new Date(startRef).getTime() + totalDays * 86400000) : null);
  const nowMs = Date.now();
  const daysRunning = startRef ? Math.max(0, Math.floor((nowMs - new Date(startRef).getTime()) / 86400000)) : 0;
  const daysRemaining = endRef ? Math.max(0, Math.ceil((new Date(endRef).getTime() - nowMs) / 86400000)) : totalDays;
  return { daysRunning, daysRemaining, startedAt: startRef, endsAt: endRef };
}

function serializeAdminUserRow(u) {
  const obj = u.toObject ? u.toObject() : { ...u };
  delete obj.password;
  delete obj.verificationToken;
  delete obj.resetPasswordToken;
  delete obj.otpSecurity;
  delete obj.passwordSecurity;
  const isOwner = obj.role === "owner";
  const subSummary = isOwner ? summarizeSubscriptionHistory(obj) : null;
  return {
    ...obj,
    id: String(obj._id),
    _id: String(obj._id),
    uid: obj.uid || "",
    isVerified: isOwner ? Boolean(obj.isVerified) : false,
    subscriptionPlan: isOwner ? obj.subscriptionPlan || "starter" : undefined,
    remainingDriftDays: obj.status === "deleted" ? computeRemainingDriftDays(obj.purgeAt) : 0,
    ...(isOwner
      ? {
          ...computePlanMetrics(obj),
          subscriptionHistory: subSummary.subscriptionHistory,
          subscriptionSummary: subSummary,
          subscriptionCount: subSummary.paidPackagesCount || subSummary.totalPackagesCount,
        }
      : {}),
  };
}

export const adminOverviewStats = asyncHandler(async (_req, res) => {
  await purgeExpiredDriftUsers().catch(() => {});
  const now = new Date();
  const [
    customers,
    owners,
    verifiedOwners,
    driftUsers,
    admins,
    shopsTotal,
    productsTotal,
    pendingShops,
    pendingProducts,
    pendingServices,
    pendingCampaigns,
    openSupportDocs,
    totalOrders,
    totalBookings,
    orderRevenueAgg,
    bookingRevenueAgg,
    allOwnersList,
    allShopsList,
    productOwnerAgg,
    serviceOwnerAgg,
    categoryAgg,
    orderDocs,
    bookingDocs,
    deliveryPartnersList,
  ] = await Promise.all([
    User.countDocuments({ role: "customer", status: { $ne: "deleted" } }),
    User.countDocuments({ role: "owner", status: { $ne: "deleted" } }),
    User.countDocuments({ role: "owner", isVerified: true, status: { $ne: "deleted" } }),
    User.countDocuments({ status: "deleted" }),
    User.countDocuments({ role: "admin", status: { $ne: "deleted" } }),
    Shop.countDocuments(),
    Product.countDocuments(),
    Shop.countDocuments({ status: "pending" }),
    Product.countDocuments({ status: "pending" }),
    Service.countDocuments({ status: "pending" }),
    Campaign.countDocuments({ status: "pending" }),
    SupportThread.find({ status: "open", expiresAt: { $gt: now } })
      .select("unreadByAdmin messages.senderRole")
      .lean(),
    Order.countDocuments(),
    Booking.countDocuments(),
    Order.aggregate([
      { $match: { status: { $ne: "cancelled" } } },
      { $group: { _id: null, total: { $sum: { $ifNull: ["$total", "$subtotal"] } } } },
    ]),
    Booking.aggregate([
      { $match: { status: { $in: ["accepted", "completed"] } } },
      { $group: { _id: null, total: { $sum: "$price" } } },
    ]),
    User.find({ role: "owner", status: { $ne: "deleted" } }).select("_id subscriptionPlan").lean(),
    Shop.find({ status: { $ne: "rejected" } }).select("owner shopType category status").lean(),
    Product.aggregate([{ $group: { _id: "$owner", count: { $sum: 1 } } }]),
    Service.aggregate([{ $group: { _id: "$owner", count: { $sum: 1 } } }]),
    Shop.aggregate([
      { $match: { status: { $ne: "rejected" }, category: { $ne: null } } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 6 },
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "cat" } },
      { $unwind: { path: "$cat", preserveNullAndEmptyArrays: true } },
    ]),
    Order.find({}).select("subtotal total status fulfillment createdAt").lean(),
    Booking.find({}).select("price status createdAt").lean(),
    DeliveryPartner.find({ isActive: true })
      .select("name shortCode category usageCount url portalUrl")
      .sort({ usageCount: -1, createdAt: 1 })
      .limit(8)
      .lean(),
  ]);

  const openSupportThreads = openSupportDocs.length;
  const pendingSupportThreads = openSupportDocs.filter((t) => {
    if (Number(t.unreadByAdmin || 0) > 0) return true;
    const lastMsg = t.messages?.[t.messages.length - 1];
    return lastMsg?.senderRole === "user";
  }).length;

  const productRevenueTotal = Number(orderRevenueAgg?.[0]?.total || 0);
  const serviceRevenueTotal = Number(bookingRevenueAgg?.[0]?.total || 0);
  const totalSalesRevenue = productRevenueTotal + serviceRevenueTotal;

  // Owner selling mix: Product Only vs Service Only vs Both vs No Shop Yet
  const ownerProdSet = new Set(productOwnerAgg.map((x) => String(x._id)));
  const ownerSrvSet = new Set(serviceOwnerAgg.map((x) => String(x._id)));
  for (const s of allShopsList) {
    if (!s.owner) continue;
    const oid = String(s.owner);
    if (s.shopType === "service") ownerSrvSet.add(oid);
    else ownerProdSet.add(oid);
  }
  let productOnlyOwners = 0;
  let serviceOnlyOwners = 0;
  let bothOwners = 0;
  let noCatalogOwners = 0;
  let starterOwners = 0;
  let growthOwners = 0;
  let eliteOwners = 0;
  for (const ow of allOwnersList) {
    const oid = String(ow._id);
    const hasP = ownerProdSet.has(oid);
    const hasS = ownerSrvSet.has(oid);
    if (hasP && hasS) bothOwners += 1;
    else if (hasP) productOnlyOwners += 1;
    else if (hasS) serviceOnlyOwners += 1;
    else noCatalogOwners += 1;

    if (ow.subscriptionPlan === "elite") eliteOwners += 1;
    else if (ow.subscriptionPlan === "growth") growthOwners += 1;
    else starterOwners += 1;
  }

  // Shop type share: Product Shops vs Service Shops
  const productShopsCount = allShopsList.filter((s) => s.shopType !== "service").length;
  const serviceShopsCount = allShopsList.filter((s) => s.shopType === "service").length;

  // Order fulfillment split
  const deliveryOrdersCount = orderDocs.filter((o) => o.fulfillment !== "pickup").length;
  const pickupOrdersCount = orderDocs.filter((o) => o.fulfillment === "pickup").length;

  // Timeline helper (6M + 7D) with dual series: Product Sales vs Service Sales
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthlyBuckets = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthlyBuckets.push({
      key,
      label: monthNames[d.getMonth()],
      productRevenue: 0,
      serviceRevenue: 0,
      productOrders: 0,
      serviceBookings: 0,
    });
  }
  const monthMap = new Map(monthlyBuckets.map((b) => [b.key, b]));

  const dailyBuckets = [];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    dailyBuckets.push({
      key,
      label: dayNames[d.getDay()],
      productRevenue: 0,
      serviceRevenue: 0,
      productOrders: 0,
      serviceBookings: 0,
    });
  }
  const dayMap = new Map(dailyBuckets.map((b) => [b.key, b]));

  for (const ord of orderDocs) {
    if (ord.status === "cancelled" || !ord.createdAt) continue;
    const dt = new Date(ord.createdAt);
    const amount = Number(ord.total ?? ord.subtotal ?? 0);
    const mKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const dKey = `${mKey}-${String(dt.getDate()).padStart(2, "0")}`;
    if (monthMap.has(mKey)) {
      const m = monthMap.get(mKey);
      m.productRevenue += amount;
      m.productOrders += 1;
    }
    if (dayMap.has(dKey)) {
      const db = dayMap.get(dKey);
      db.productRevenue += amount;
      db.productOrders += 1;
    }
  }

  for (const bkg of bookingDocs) {
    if (!["accepted", "completed"].includes(bkg.status) || !bkg.createdAt) continue;
    const dt = new Date(bkg.createdAt);
    const amount = Number(bkg.price ?? 0);
    const mKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const dKey = `${mKey}-${String(dt.getDate()).padStart(2, "0")}`;
    if (monthMap.has(mKey)) {
      const m = monthMap.get(mKey);
      m.serviceRevenue += amount;
      m.serviceBookings += 1;
    }
    if (dayMap.has(dKey)) {
      const db = dayMap.get(dKey);
      db.serviceRevenue += amount;
      db.serviceBookings += 1;
    }
  }

  const charts = {
    ownerMix: [
      { key: "productOnly", label: "Products Only", value: productOnlyOwners, color: "#10b981" },
      { key: "serviceOnly", label: "Services Only", value: serviceOnlyOwners, color: "#2563eb" },
      { key: "both", label: "Hybrid (Both)", value: bothOwners, color: "#8b5cf6" },
      ...(noCatalogOwners > 0
        ? [{ key: "none", label: "Setting Up Shop", value: noCatalogOwners, color: "#94a3b8" }]
        : []),
    ],
    shopTypeMix: [
      { key: "product", label: "Product Shops", value: productShopsCount, color: "#16a34a" },
      { key: "service", label: "Service Shops", value: serviceShopsCount, color: "#0284c7" },
    ],
    topShopCategories: categoryAgg.map((row, idx) => ({
      key: String(row._id),
      label: row.cat?.name || "Other Category",
      value: row.count,
      color: ["#10b981", "#0ea5e9", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6"][idx % 6],
    })),
    demandMix: [
      {
        key: "orders",
        label: "Product Orders",
        value: totalOrders,
        revenue: productRevenueTotal,
        color: "#10b981",
      },
      {
        key: "bookings",
        label: "Service Bookings",
        value: totalBookings,
        revenue: serviceRevenueTotal,
        color: "#06b6d4",
      },
    ],
    fulfillmentMix: [
      { key: "delivery", label: "Home Delivery", value: deliveryOrdersCount, color: "#0d9488" },
      { key: "pickup", label: "Shop Pickup", value: pickupOrdersCount, color: "#f59e0b" },
    ],
    planMix: [
      { key: "starter", label: "Starter (Free)", value: starterOwners, color: "#64748b" },
      { key: "growth", label: "Growth Pro", value: growthOwners, color: "#10b981" },
      { key: "elite", label: "Elite Pro", value: eliteOwners, color: "#6366f1" },
    ],
    courierUsage: deliveryPartnersList.map((cp) => ({
      id: String(cp._id),
      name: cp.name,
      shortCode: cp.shortCode || cp.name?.slice(0, 2).toUpperCase(),
      category: cp.category || "Courier",
      value: Number(cp.usageCount || 0),
    })),
    salesTimeline: {
      monthly: monthlyBuckets,
      daily: dailyBuckets,
      totals: {
        productRevenue: productRevenueTotal,
        serviceRevenue: serviceRevenueTotal,
      },
    },
  };

  res.json({
    users: customers + owners + admins,
    customers,
    owners,
    verifiedOwners,
    driftUsers,
    admins,
    shops: shopsTotal,
    products: productsTotal,
    pendingShops,
    pendingProducts,
    pendingServices,
    pendingCampaigns,
    pendingApprovals: pendingShops + pendingProducts + pendingServices + pendingCampaigns,
    openSupportThreads,
    pendingSupportThreads,
    totalOrders,
    totalBookings,
    totalSalesRevenue,
    charts,
  });
});

export const listAdminOwners = asyncHandler(async (req, res) => {
  await purgeExpiredDriftUsers().catch(() => {});
  const filterMode = String(req.query.filter || "all").trim();
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 40));
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

  const conditions = [{ role: "owner" }];
  const searchCond = buildSearchCondition(req.query.q);
  if (searchCond) conditions.push(searchCond);

  if (filterMode === "verified") {
    conditions.push({ status: { $ne: "deleted" }, isVerified: true });
  } else if (filterMode === "active") {
    conditions.push({ status: "active" });
  } else if (filterMode === "banned") {
    conditions.push({ status: { $in: ["banned", "suspended"] } });
  } else if (filterMode === "drift") {
    conditions.push({ status: "deleted" });
  } else if (filterMode === "pending") {
    const [pShops, pProducts, pServices, pCamps] = await Promise.all([
      Shop.find({ status: "pending" }).distinct("owner"),
      Product.find({ status: "pending" }).distinct("owner"),
      Service.find({ status: "pending" }).distinct("owner"),
      Campaign.find({ status: "pending" }).distinct("owner"),
    ]);
    const ownerIdsWithPending = [...new Set([...pShops, ...pProducts, ...pServices, ...pCamps].filter(Boolean).map(String))];
    conditions.push({ status: { $ne: "deleted" }, _id: { $in: ownerIdsWithPending } });
  } else {
    conditions.push({ status: { $ne: "deleted" } });
  }

  const query = conditions.length > 1 ? { $and: conditions } : conditions[0];
  const [ownersRaw, total] = await Promise.all([
    User.find(query)
      .select("-password -verificationToken -resetPasswordToken")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(query),
  ]);

  const ownerIds = ownersRaw.map((o) => o._id);
  const allShops = await Shop.find({ owner: { $in: ownerIds } }).select("_id owner status name verified").lean();
  const shopsByOwner = new Map();
  const shopToOwner = new Map();
  for (const s of allShops) {
    const oId = String(s.owner);
    shopToOwner.set(String(s._id), oId);
    if (!shopsByOwner.has(oId)) shopsByOwner.set(oId, []);
    shopsByOwner.get(oId).push(s);
  }
  const allShopIds = allShops.map((s) => s._id);

  const [productsAgg, servicesAgg, campaignsAgg, ordersAgg, bookingsAgg] = await Promise.all([
    Product.aggregate([
      { $match: { $or: [{ owner: { $in: ownerIds } }, { shop: { $in: allShopIds } }] } },
      { $project: { owner: 1, shop: 1, status: 1 } },
    ]),
    Service.aggregate([
      { $match: { $or: [{ owner: { $in: ownerIds } }, { shop: { $in: allShopIds } }] } },
      { $project: { owner: 1, shop: 1, status: 1 } },
    ]),
    Campaign.find({ $or: [{ owner: { $in: ownerIds } }, { shop: { $in: allShopIds } }] })
      .select("owner shop status")
      .lean(),
    Order.find({ shop: { $in: allShopIds }, status: { $ne: "cancelled" } })
      .select("shop total subtotal status")
      .lean(),
    Booking.find({ shop: { $in: allShopIds }, status: { $ne: "cancelled" } })
      .select("shop price status")
      .lean(),
  ]);

  const metricsMap = new Map();
  const ensureMetric = (oId) => {
    if (!metricsMap.has(oId)) {
      metricsMap.set(oId, {
        shopCount: 0,
        productCount: 0,
        serviceCount: 0,
        adsCount: 0,
        activeAdsCount: 0,
        pendingItemsCount: 0,
        orderCount: 0,
        bookingCount: 0,
        totalRevenue: 0,
      });
    }
    return metricsMap.get(oId);
  };

  for (const s of allShops) {
    const m = ensureMetric(String(s.owner));
    m.shopCount += 1;
    if (s.status === "pending") m.pendingItemsCount += 1;
  }
  for (const p of productsAgg) {
    const oId = p.owner ? String(p.owner) : shopToOwner.get(String(p.shop));
    if (!oId) continue;
    const m = ensureMetric(oId);
    m.productCount += 1;
    if (p.status === "pending") m.pendingItemsCount += 1;
  }
  for (const sv of servicesAgg) {
    const oId = sv.owner ? String(sv.owner) : shopToOwner.get(String(sv.shop));
    if (!oId) continue;
    const m = ensureMetric(oId);
    m.serviceCount += 1;
    if (sv.status === "pending") m.pendingItemsCount += 1;
  }
  for (const c of campaignsAgg) {
    const oId = c.owner ? String(c.owner) : shopToOwner.get(String(c.shop));
    if (!oId) continue;
    const m = ensureMetric(oId);
    m.adsCount += 1;
    if (c.status === "active") m.activeAdsCount += 1;
    if (c.status === "pending") m.pendingItemsCount += 1;
  }
  for (const o of ordersAgg) {
    const oId = shopToOwner.get(String(o.shop));
    if (!oId) continue;
    const m = ensureMetric(oId);
    m.orderCount += 1;
    m.totalRevenue += Number(o.total ?? o.subtotal ?? 0);
  }
  for (const b of bookingsAgg) {
    const oId = shopToOwner.get(String(b.shop));
    if (!oId) continue;
    const m = ensureMetric(oId);
    m.bookingCount += 1;
    if (b.status === "accepted" || b.status === "completed") {
      m.totalRevenue += Number(b.price || 0);
    }
  }

  const items = ownersRaw.map((owner) => {
    const base = serializeAdminUserRow(owner);
    const m = ensureMetric(String(owner._id));
    return { ...base, ...m };
  });

  res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

export const getAdminOwnerDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid owner ID" });
  await purgeExpiredBannedResources().catch(() => {});

  const ownerDoc = await User.findById(id)
    .select("-password -verificationToken -resetPasswordToken")
    .populate("shopCategories", "name");
  if (!ownerDoc || ownerDoc.role !== "owner") {
    return res.status(404).json({ message: "Shop owner not found" });
  }

  const shops = await Shop.find({ owner: ownerDoc._id })
    .populate("category categories", "name")
    .sort({ createdAt: -1 })
    .lean();
  const shopIds = shops.map((s) => s._id);

  const [products, services, campaignsRaw, orders, bookings] = await Promise.all([
    Product.find({ $or: [{ owner: ownerDoc._id }, { shop: { $in: shopIds } }] })
      .populate("shop", "name slug status")
      .populate("category", "name")
      .sort({ createdAt: -1 })
      .lean(),
    Service.find({ $or: [{ owner: ownerDoc._id }, { shop: { $in: shopIds } }] })
      .populate("shop", "name slug status")
      .populate("category", "name")
      .sort({ createdAt: -1 })
      .lean(),
    Campaign.find({ $or: [{ owner: ownerDoc._id }, { shop: { $in: shopIds } }] })
      .populate("shop", "name slug status")
      .sort({ createdAt: -1 })
      .lean(),
    Order.find({ shop: { $in: shopIds } })
      .populate("customer", "name uid email phone")
      .populate("shop", "name")
      .sort({ createdAt: -1 })
      .lean(),
    Booking.find({ shop: { $in: shopIds } })
      .populate("customer", "name uid email phone")
      .populate("shop", "name")
      .populate("service", "name price")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const campaigns = campaignsRaw.map((c) => withBanRemainingDays({
    ...c,
    id: String(c._id),
    _id: String(c._id),
    ...computeCampaignTiming(c),
  }));

  const validOrders = orders.filter((o) => o.status !== "cancelled");
  const completedOrders = orders.filter((o) => o.status === "completed");
  const validBookings = bookings.filter((b) => b.status === "accepted" || b.status === "completed");
  const completedBookings = bookings.filter((b) => b.status === "completed");

  const productSalesRevenue = validOrders.reduce((sum, o) => sum + Number(o.total ?? o.subtotal ?? 0), 0);
  const serviceSalesRevenue = validBookings.reduce((sum, b) => sum + Number(b.price || 0), 0);

  const serializedOwner = serializeAdminUserRow(ownerDoc);

  const adPaymentSummary = summarizeCampaignPayments(campaigns, ownerDoc);

  res.json({
    owner: serializedOwner,
    shops: shops.map(withBanRemainingDays),
    products: products.map(withBanRemainingDays),
    services: services.map(withBanRemainingDays),
    campaigns,
    orders,
    bookings,
    subscriptionHistory: serializedOwner.subscriptionHistory || [],
    subscriptionSummary: serializedOwner.subscriptionSummary || summarizeSubscriptionHistory(ownerDoc),
    adPaymentHistory: adPaymentSummary.adPaymentHistory,
    adPaymentSummary,
    salesSummary: {
      totalOrders: orders.length,
      completedOrders: completedOrders.length,
      totalBookings: bookings.length,
      completedBookings: completedBookings.length,
      productSalesRevenue,
      serviceSalesRevenue,
      totalRevenue: productSalesRevenue + serviceSalesRevenue,
    },
  });
});

export const listAdminCustomers = asyncHandler(async (req, res) => {
  await purgeExpiredDriftUsers().catch(() => {});
  const filterMode = String(req.query.filter || "all").trim();
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 40));
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

  const conditions = [{ role: "customer" }];
  const searchCond = buildSearchCondition(req.query.q);
  if (searchCond) conditions.push(searchCond);

  if (filterMode === "active") conditions.push({ status: "active" });
  else if (filterMode === "banned") conditions.push({ status: { $in: ["banned", "suspended"] } });
  else if (filterMode === "drift") conditions.push({ status: "deleted" });
  else conditions.push({ status: { $ne: "deleted" } });

  const query = conditions.length > 1 ? { $and: conditions } : conditions[0];
  const [customersRaw, total] = await Promise.all([
    User.find(query)
      .select("-password -verificationToken -resetPasswordToken")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(query),
  ]);

  const customerIds = customersRaw.map((c) => c._id);
  const [orders, bookings] = await Promise.all([
    Order.find({ customer: { $in: customerIds } }).select("customer total subtotal status").lean(),
    Booking.find({ customer: { $in: customerIds } }).select("customer price status").lean(),
  ]);

  const orderCountMap = new Map();
  const bookingCountMap = new Map();
  const spentMap = new Map();

  for (const o of orders) {
    const cid = String(o.customer);
    orderCountMap.set(cid, (orderCountMap.get(cid) || 0) + 1);
    if (o.status !== "cancelled") {
      spentMap.set(cid, (spentMap.get(cid) || 0) + Number(o.total ?? o.subtotal ?? 0));
    }
  }
  for (const b of bookings) {
    const cid = String(b.customer);
    bookingCountMap.set(cid, (bookingCountMap.get(cid) || 0) + 1);
    if (b.status === "accepted" || b.status === "completed") {
      spentMap.set(cid, (spentMap.get(cid) || 0) + Number(b.price || 0));
    }
  }

  const items = customersRaw.map((customer) => ({
    ...serializeAdminUserRow(customer),
    orderCount: orderCountMap.get(String(customer._id)) || 0,
    bookingCount: bookingCountMap.get(String(customer._id)) || 0,
    totalSpent: spentMap.get(String(customer._id)) || 0,
  }));

  res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

export const getAdminCustomerDetail = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid customer ID" });

  const customer = await User.findById(id).select("-password -verificationToken -resetPasswordToken");
  if (!customer || customer.role !== "customer") {
    return res.status(404).json({ message: "Customer not found" });
  }

  const [orders, bookings] = await Promise.all([
    Order.find({ customer: customer._id })
      .populate("shop", "name slug phone district area")
      .sort({ createdAt: -1 })
      .lean(),
    Booking.find({ customer: customer._id })
      .populate("shop", "name slug phone district area")
      .populate("service", "name price")
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const totalSpent =
    orders.filter((o) => o.status !== "cancelled").reduce((sum, o) => sum + Number(o.total ?? o.subtotal ?? 0), 0) +
    bookings.filter((b) => b.status === "accepted" || b.status === "completed").reduce((sum, b) => sum + Number(b.price || 0), 0);

  res.json({
    customer: serializeAdminUserRow(customer),
    orders,
    bookings,
    summary: {
      totalOrders: orders.length,
      completedOrders: orders.filter((o) => o.status === "completed").length,
      totalBookings: bookings.length,
      completedBookings: bookings.filter((b) => b.status === "completed").length,
      totalSpent,
    },
  });
});

export const updateUserByAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid user ID" });

  const target = await User.findById(id).select("-password -verificationToken -resetPasswordToken");
  if (!target) return res.status(404).json({ message: "User not found" });

  const {
    name,
    email,
    phone,
    district,
    subDistrict,
    area,
    address,
    extendedAddress,
    isVerified,
    subscriptionPlan,
    billingCycle,
    amount,
    paymentMethod,
    paymentNumber,
    transactionId,
    recordSubscriptionPayment,
  } = req.body;

  if (email !== undefined || phone !== undefined) {
    const conflict = await assertEmailAndPhoneUnique(User, {
      email: email !== undefined ? email : undefined,
      phone: phone !== undefined ? phone : undefined,
      excludeUserId: target._id,
    });
    if (conflict) return res.status(409).json({ message: conflict.message, field: conflict.field });
  }

  if (name !== undefined && String(name).trim()) target.name = String(name).trim();
  if (email !== undefined && String(email).trim()) target.email = String(email).toLowerCase().trim();
  if (phone !== undefined) {
    target.phone = String(phone || "").trim();
    target.phoneNormalized = normalizePhone(target.phone);
  }
  const locationTouched = [district, subDistrict, area, address, extendedAddress].some((v) => v !== undefined);
  if (district !== undefined) target.district = String(district || "").trim();
  if (subDistrict !== undefined) target.subDistrict = String(subDistrict || "").trim();
  if (area !== undefined) target.area = String(area || "").trim();
  if (address !== undefined) target.address = String(address || "").trim();
  if (extendedAddress !== undefined) target.extendedAddress = String(extendedAddress || "").trim();
  if (locationTouched) target.location = ensureGeoPointOrFallback(target);

  if (target.role === "owner") {
    const planActuallyChanged =
      subscriptionPlan !== undefined &&
      ["starter", "growth", "elite"].includes(subscriptionPlan) &&
      (subscriptionPlan !== (target.subscriptionPlan || "starter") || Boolean(recordSubscriptionPayment));

    if (planActuallyChanged) {
      const isPaid = subscriptionPlan === "growth" || subscriptionPlan === "elite";
      applySubscriptionTransition(target, {
        plan: subscriptionPlan,
        billingCycle: billingCycle === "yearly" ? "yearly" : "monthly",
        amount,
        paymentMethod: paymentMethod || "admin_assigned",
        paymentNumber: paymentNumber || target.phone || "Admin Panel",
        transactionId: transactionId || "",
        paidAt: new Date(),
        assignedByAdmin: paymentMethod ? paymentMethod === "admin_assigned" : true,
      });
      await Shop.updateMany({ owner: target._id }, { $set: { verified: isPaid } });
    }
    if (isVerified !== undefined && !planActuallyChanged) {
      target.isVerified = Boolean(isVerified);
      await Shop.updateMany({ owner: target._id }, { $set: { verified: Boolean(isVerified) } });
    }
    if (name !== undefined) {
      await Shop.updateMany({ owner: target._id }, { $set: { ownerName: target.name } });
    }
    if (locationTouched) {
      await Shop.updateMany(
        { owner: target._id },
        {
          $set: {
            district: target.district,
            subDistrict: target.subDistrict,
            area: target.area,
            extendedAddress: target.extendedAddress,
            address: {
              street: target.address || "",
              city: target.area || "",
              region: target.subDistrict || "",
              country: "Bangladesh",
            },
            location: target.location,
          },
        }
      );
    }
  } else {
    target.isVerified = false;
  }

  await target.save();
  res.json({ message: "Account updated successfully", user: serializeAdminUserRow(target) });
});

export const setUserPasswordByAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { newPassword, otp } = req.body;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid user ID" });
  if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ message: "New password must be between 8 and 128 characters" });
  }

  const target = await User.findById(id).select("+password +otpSecurity +passwordSecurity");
  if (!target) return res.status(404).json({ message: "User not found" });

  // Customer & Shop Owner password updates by Admin require NO OTP.
  // Admin password updates (self OR another admin) ALWAYS require OTP sent to the target admin's email.
  if (target.role === "admin") {
    const purpose =
      String(target._id) === String(req.user._id)
        ? "change_password"
        : "admin_change_admin_password";
    const verification = verifyOtpChallenge(target, purpose, otp);
    if (!verification.ok) {
      await target.save({ validateBeforeSave: false });
      return res.status(verification.status || 400).json({
        message: verification.message,
        otpRequired: true,
        targetEmail: target.email,
        expired: Boolean(verification.expired),
        resendLocked: Boolean(verification.resendLocked),
        retryAfterSeconds: verification.retryAfterSeconds,
        penaltyMinutes: verification.penaltyMinutes,
        nextPenaltyMinutes: verification.nextPenaltyMinutes,
      });
    }
    clearOtpChallenge(target, purpose);
  }

  target.password = newPassword;
  resetPasswordSecurity(target);
  await target.save();
  res.json({ message: `Password updated for ${target.name} (${target.uid || target.email})` });
});

export const sendAdminPasswordOtp = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid admin ID" });

  const targetAdmin = await User.findById(id).select("+otpSecurity");
  if (!targetAdmin || targetAdmin.role !== "admin") {
    return res.status(404).json({ message: "Admin account not found" });
  }

  const isSelf = String(targetAdmin._id) === String(req.user._id);
  const purpose = isSelf ? "change_password" : "admin_change_admin_password";
  const challenge = issueOtpChallenge(targetAdmin, purpose);
  if (!challenge.allowed) {
    return res.status(429).json({
      message: challenge.message,
      resendLocked: Boolean(challenge.resendLocked),
      retryAfterSeconds: challenge.retryAfterSeconds,
      resendAvailableAt: challenge.resendAvailableAt,
      otpExpiresAt: challenge.otpExpiresAt,
      nextPenaltyMinutes: challenge.nextPenaltyMinutes,
      requestCount: challenge.requestCount,
    });
  }

  await targetAdmin.save({ validateBeforeSave: false });

  try {
    const sent = await sendOtpEmail({
      to: targetAdmin.email,
      recipientName: targetAdmin.name,
      otp: challenge.otp,
      purposeLabel: isSelf
        ? "Admin Profile Password Update"
        : `Admin Password Change Requested by ${req.user.name || "Admin"}`,
      expiresMinutes: challenge.expiresMinutes,
    });
    if (!sent) {
      clearOtpChallenge(targetAdmin, purpose);
      await targetAdmin.save({ validateBeforeSave: false });
      return res.status(503).json({ message: "Email SMTP delivery is not configured on the server." });
    }
  } catch {
    clearOtpChallenge(targetAdmin, purpose);
    await targetAdmin.save({ validateBeforeSave: false });
    return res.status(502).json({ message: "Failed to send OTP email. Please try again shortly." });
  }

  res.json({
    message: `OTP sent to ${targetAdmin.email}. Valid for 1 minute.`,
    otpSent: true,
    targetEmail: targetAdmin.email,
    requestCount: challenge.requestCount,
    expiresMinutes: challenge.expiresMinutes,
    otpValidSeconds: challenge.otpValidSeconds,
    otpExpiresAt: challenge.expiresAt,
    resendAvailableAt: challenge.resendAvailableAt,
    retryAfterSeconds: challenge.retryAfterSeconds,
    penaltyStage: challenge.penaltyStage,
    nextPenaltyMinutes: challenge.nextPenaltyMinutes,
  });
});

export const updateUserAccountStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid user ID" });

  const action = String(req.body.action || req.body.status || "").trim().toLowerCase();
  const reason = String(req.body.reason || req.body.banReason || "").trim().slice(0, 300);

  if (String(id) === String(req.user._id) && ["ban", "banned", "suspended", "suspend", "drift", "deleted"].includes(action)) {
    return res.status(400).json({ message: "You cannot ban or remove your own active admin session" });
  }

  const target = await User.findById(id).select("-password -verificationToken -resetPasswordToken");
  if (!target) return res.status(404).json({ message: "User not found" });

  const now = new Date();
  if (["ban", "banned"].includes(action)) {
    target.status = "banned";
    target.bannedAt = now;
    target.banReason = reason || "Restricted by Admin";
    target.deletedAt = null;
    target.purgeAt = null;
  } else if (["suspend", "suspended"].includes(action)) {
    target.status = "suspended";
    target.bannedAt = now;
    target.banReason = reason || "Suspended by Admin";
  } else if (["drift", "deleted", "remove"].includes(action)) {
    target.status = "deleted";
    target.deletedAt = now;
    target.purgeAt = computePurgeDate(now);
  } else if (["unban", "restore", "active", "reactivate"].includes(action)) {
    target.status = "active";
    target.bannedAt = null;
    target.banReason = "";
    target.deletedAt = null;
    target.purgeAt = null;
  } else {
    return res.status(400).json({ message: "Unsupported status action" });
  }

  await target.save();
  res.json({
    message:
      target.status === "deleted"
        ? `Moved ${target.name} to 14-day Drift List`
        : `Account status set to ${target.status}`,
    user: serializeAdminUserRow(target),
  });
});

export const deleteUserByAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid user ID" });
  if (String(id) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot delete your own active admin account" });
  }

  const permanent = req.query.permanent === "true" || req.body?.permanent === true;
  const target = await User.findById(id);
  if (!target) return res.status(404).json({ message: "User not found" });

  if (permanent) {
    await cascadeDeleteUser(id);
    return res.json({ message: "Account and all associated shops/listings permanently deleted", permanent: true, id });
  }

  const now = new Date();
  target.status = "deleted";
  target.deletedAt = now;
  target.purgeAt = computePurgeDate(now);
  await target.save();
  res.json({
    message: "Moved to Drift List — will auto-delete permanently in 14 days unless restored",
    permanent: false,
    user: serializeAdminUserRow(target),
  });
});

export const listModerationQueue = asyncHandler(async (req, res) => {
  const statusFilter = String(req.query.status || "pending").trim();
  const q = String(req.query.q || "").trim();
  const match = statusFilter === "all" ? {} : { status: statusFilter };

  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    const matchingUsers = await User.find({ $or: [{ uid: rx }, { email: rx }, { name: rx }] }).distinct("_id");
    match.$or = [{ name: rx }, { title: rx }, { owner: { $in: matchingUsers } }];
  }

  const shopMatch = { ...match };
  const listingMatch = { ...match };
  const campMatch = { ...match };
  if (match.$or) {
    shopMatch.$or = shopMatch.$or.filter((c) => !c.title);
    listingMatch.$or = listingMatch.$or.filter((c) => !c.title);
    campMatch.$or = campMatch.$or.filter((c) => !c.name);
  }

  const [shops, products, services, campaignsRaw] = await Promise.all([
    Shop.find(shopMatch)
      .populate("owner", "name uid email phone isVerified status")
      .populate("category categories", "name")
      .sort({ createdAt: -1 })
      .limit(80)
      .lean(),
    Product.find(listingMatch)
      .populate("shop", "name status")
      .populate("owner", "name uid email phone status")
      .populate("category", "name")
      .sort({ createdAt: -1 })
      .limit(80)
      .lean(),
    Service.find(listingMatch)
      .populate("shop", "name status")
      .populate("owner", "name uid email phone status")
      .populate("category", "name")
      .sort({ createdAt: -1 })
      .limit(80)
      .lean(),
    Campaign.find(campMatch)
      .populate("shop", "name status")
      .populate("owner", "name uid email phone status")
      .sort({ createdAt: -1 })
      .limit(80)
      .lean(),
  ]);

  const campaigns = campaignsRaw.map((c) => withBanRemainingDays({ ...c, id: String(c._id), ...computeCampaignTiming(c) }));
  res.json({
    shops: shops.map(withBanRemainingDays),
    products: products.map(withBanRemainingDays),
    services: services.map(withBanRemainingDays),
    campaigns,
  });
});

export const moderateResource = asyncHandler(async (req, res) => {
  const { kind, id } = req.params;
  const { status, moderationNote, verified } = req.body;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid resource ID" });

  const ModelMap = {
    shop: Shop,
    product: Product,
    service: Service,
    campaign: Campaign,
  };
  const Model = ModelMap[kind];
  if (!Model) return res.status(400).json({ message: "Moderation kind must be shop, product, service, or campaign" });

  const doc = await Model.findById(id);
  if (!doc) return res.status(404).json({ message: `${kind} not found` });

  if (status !== undefined) {
    const allowedByKind = {
      shop: ["pending", "active", "suspended", "banned", "rejected"],
      product: ["pending", "active", "draft", "archived", "banned", "rejected"],
      service: ["pending", "active", "draft", "archived", "banned", "rejected"],
      campaign: ["pending", "active", "paused", "completed", "banned", "rejected"],
    };
    if (!allowedByKind[kind].includes(status)) {
      return res.status(400).json({ message: `Invalid ${kind} status` });
    }
    doc.status = status;
    applyBanRetentionFields(doc, status);
    if (kind === "campaign" && status === "active") {
      const now = new Date();
      doc.startedAt = doc.startedAt || now;
      doc.endsAt = doc.endsAt || new Date(now.getTime() + Number(doc.days || 7) * 86400000);
    }
  }
  if (moderationNote !== undefined) doc.moderationNote = String(moderationNote).trim().slice(0, 300);
  if (kind === "shop" && verified !== undefined) doc.verified = Boolean(verified);

  await doc.save();
  if (kind === "campaign") {
    const io = req.app.get("io");
    io?.emit("clips:updated", { id: String(doc._id), status: doc.status });
  }
  res.json({ message: `${kind} updated`, item: withBanRemainingDays(doc) });
});

export const listAdmins = asyncHandler(async (req, res) => {
  const conditions = [{ role: "admin", status: { $ne: "deleted" } }];
  const searchCond = buildSearchCondition(req.query.q);
  if (searchCond) conditions.push(searchCond);
  const query = conditions.length > 1 ? { $and: conditions } : conditions[0];
  const admins = await User.find(query)
    .select("-password -verificationToken -resetPasswordToken")
    .sort({ createdAt: 1 })
    .lean();
  res.json({ items: admins.map(serializeAdminUserRow) });
});

export const createAdmin = asyncHandler(async (req, res) => {
  const { name, email, password, phone = "" } = req.body;
  if (!name || String(name).trim().length < 2) return res.status(400).json({ message: "Admin name is required" });
  if (!email || !/^\S+@\S+\.\S+$/.test(String(email))) return res.status(400).json({ message: "Valid admin email is required" });
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const conflict = await assertEmailAndPhoneUnique(User, { email: normalizedEmail, phone });
  if (conflict) return res.status(409).json({ message: conflict.message, field: conflict.field });

  const uid = await allocateUniqueUid(User, "admin");
  const admin = await User.create({
    uid,
    name: String(name).trim(),
    email: normalizedEmail,
    password,
    phone: String(phone || "").trim(),
    phoneNormalized: normalizePhone(phone),
    role: "admin",
    status: "active",
    isVerified: false,
  });

  res.status(201).json({ message: "Admin account created", admin: serializeAdminUserRow(admin) });
});

export const updateAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid admin ID" });

  const admin = await User.findById(id).select("+password +otpSecurity +passwordSecurity");
  if (!admin || admin.role !== "admin") return res.status(404).json({ message: "Admin account not found" });

  const { name, email, phone, password, otp } = req.body;
  if (email !== undefined || phone !== undefined) {
    const conflict = await assertEmailAndPhoneUnique(User, {
      email: email !== undefined ? email : undefined,
      phone: phone !== undefined ? phone : undefined,
      excludeUserId: admin._id,
    });
    if (conflict) return res.status(409).json({ message: conflict.message, field: conflict.field });
  }

  if (password !== undefined && String(password).trim()) {
    if (String(password).length < 8 || String(password).length > 128) {
      return res.status(400).json({ message: "Password must be between 8 and 128 characters" });
    }
    const purpose =
      String(admin._id) === String(req.user._id)
        ? "change_password"
        : "admin_change_admin_password";
    const verification = verifyOtpChallenge(admin, purpose, otp);
    if (!verification.ok) {
      await admin.save({ validateBeforeSave: false });
      return res.status(verification.status || 400).json({
        message: verification.message,
        otpRequired: true,
        targetEmail: admin.email,
        expired: Boolean(verification.expired),
        resendLocked: Boolean(verification.resendLocked),
        retryAfterSeconds: verification.retryAfterSeconds,
        penaltyMinutes: verification.penaltyMinutes,
        nextPenaltyMinutes: verification.nextPenaltyMinutes,
      });
    }
    admin.password = String(password);
    clearOtpChallenge(admin, purpose);
    resetPasswordSecurity(admin);
  }

  if (name !== undefined && String(name).trim()) admin.name = String(name).trim();
  if (email !== undefined && String(email).trim()) admin.email = String(email).toLowerCase().trim();
  if (phone !== undefined) {
    admin.phone = String(phone || "").trim();
    admin.phoneNormalized = normalizePhone(admin.phone);
  }

  await admin.save();
  res.json({ message: "Admin profile updated", admin: serializeAdminUserRow(admin) });
});

export const updateResourceByAdmin = asyncHandler(async (req, res) => {
  const { kind, id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid resource ID" });

  const ModelMap = { shop: Shop, product: Product, service: Service, campaign: Campaign };
  const Model = ModelMap[kind];
  if (!Model) return res.status(400).json({ message: "Resource kind must be shop, product, service, or campaign" });

  const doc = await Model.findById(id);
  if (!doc) return res.status(404).json({ message: `${kind} not found` });

  const b = req.body || {};
  if (kind === "shop") {
    for (const k of ["name", "description", "phone", "phoneSecondary", "email", "shopType", "district", "subDistrict", "area", "extendedAddress", "moderationNote"]) {
      if (b[k] !== undefined) doc[k] = typeof b[k] === "string" ? b[k].trim() : b[k];
    }
    if (b.verified !== undefined) doc.verified = Boolean(b.verified);
    if (b.status !== undefined && ["pending", "active", "suspended", "banned", "rejected"].includes(b.status)) {
      doc.status = b.status;
      applyBanRetentionFields(doc, b.status);
    }
    if (typeof b.address === "string") {
      doc.address = {
        street: b.address.trim(),
        city: doc.area || "",
        region: doc.subDistrict || "",
        country: "Bangladesh",
      };
    } else if (b.address && typeof b.address === "object") {
      doc.address = { ...doc.address, ...b.address };
    }
    if (b.district !== undefined || b.subDistrict !== undefined || b.area !== undefined) {
      doc.location = ensureGeoPointOrFallback(doc);
    }
  } else if (kind === "product") {
    for (const k of ["name", "description", "condition", "moderationNote"]) {
      if (b[k] !== undefined) doc[k] = String(b[k]).trim();
    }
    if (b.price !== undefined && Number.isFinite(Number(b.price))) doc.price = Math.max(0, Number(b.price));
    if (b.discountPrice === "" || b.discountPrice === null) {
      doc.discountPrice = undefined;
    } else if (b.discountPrice !== undefined && Number.isFinite(Number(b.discountPrice))) {
      doc.discountPrice = Math.max(0, Number(b.discountPrice));
    }
    if (b.stock !== undefined && Number.isFinite(Number(b.stock))) doc.stock = Math.max(0, Number(b.stock));
    for (const boolKey of ["deliveryAvailable", "offlinePurchase", "isNegotiable"]) {
      if (b[boolKey] !== undefined) doc[boolKey] = Boolean(b[boolKey]);
    }
    if (b.status !== undefined && ["pending", "active", "draft", "archived", "banned", "rejected"].includes(b.status)) {
      doc.status = b.status;
      applyBanRetentionFields(doc, b.status);
    }
  } else if (kind === "service") {
    for (const k of ["name", "description", "moderationNote"]) {
      if (b[k] !== undefined) doc[k] = String(b[k]).trim();
    }
    if (b.price !== undefined && Number.isFinite(Number(b.price))) doc.price = Math.max(0, Number(b.price));
    if (b.durationMinutes !== undefined && Number.isFinite(Number(b.durationMinutes))) doc.durationMinutes = Math.max(0, Number(b.durationMinutes));
    if (b.isNegotiable !== undefined) doc.isNegotiable = Boolean(b.isNegotiable);
    if (b.status !== undefined && ["pending", "active", "draft", "archived", "banned", "rejected"].includes(b.status)) {
      doc.status = b.status;
      applyBanRetentionFields(doc, b.status);
    }
  } else if (kind === "campaign") {
    for (const k of ["title", "target", "targetArea", "radius", "caption", "moderationNote"]) {
      if (b[k] !== undefined) doc[k] = String(b[k]).trim();
    }
    if (b.dailyBudget !== undefined && Number.isFinite(Number(b.dailyBudget))) doc.dailyBudget = Math.max(0, Number(b.dailyBudget));
    if (b.days !== undefined && Number.isFinite(Number(b.days))) doc.days = Math.max(1, Number(b.days));
    if (b.status !== undefined && ["pending", "active", "paused", "completed", "banned", "rejected"].includes(b.status)) {
      doc.status = b.status;
      applyBanRetentionFields(doc, b.status);
      if (b.status === "active") {
        const now = new Date();
        doc.startedAt = doc.startedAt || now;
        doc.endsAt = doc.endsAt || new Date(now.getTime() + Number(doc.days || 7) * 86400000);
      }
    }
  }

  await doc.save();
  res.json({ message: `${kind} updated successfully`, item: withBanRemainingDays(doc) });
});

export const deleteResourceByAdmin = asyncHandler(async (req, res) => {
  const { kind, id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "Invalid resource ID" });

  if (kind === "shop") {
    const shop = await Shop.findByIdAndDelete(id);
    if (!shop) return res.status(404).json({ message: "Shop not found" });
    await Promise.all([
      User.findByIdAndUpdate(shop.owner, { $pull: { shops: shop._id } }),
      Product.deleteMany({ shop: shop._id }),
      Service.deleteMany({ shop: shop._id }),
      Campaign.deleteMany({ shop: shop._id }),
      Post.deleteMany({ shop: shop._id }),
    ]);
    return res.json({ message: "Shop and all its listings deleted", id });
  }
  if (kind === "product") {
    const product = await Product.findByIdAndDelete(id);
    if (!product) return res.status(404).json({ message: "Product not found" });
    await Promise.all([
      Shop.findByIdAndUpdate(product.shop, { $pull: { products: product._id } }),
      User.findByIdAndUpdate(product.owner, { $pull: { products: product._id } }),
    ]);
    return res.json({ message: "Product deleted", id });
  }
  if (kind === "service") {
    const service = await Service.findByIdAndDelete(id);
    if (!service) return res.status(404).json({ message: "Service not found" });
    await Promise.all([
      Shop.findByIdAndUpdate(service.shop, { $pull: { services: service._id } }),
      User.findByIdAndUpdate(service.owner, { $pull: { services: service._id } }),
    ]);
    return res.json({ message: "Service deleted", id });
  }
  if (kind === "campaign") {
    const camp = await Campaign.findByIdAndDelete(id);
    if (!camp) return res.status(404).json({ message: "Ad campaign not found" });
    return res.json({ message: "Ad campaign deleted", id });
  }

  res.status(400).json({ message: "Resource kind must be shop, product, service, or campaign" });
});

