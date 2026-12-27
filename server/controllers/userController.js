import User from "../models/User.js";
import Shop from "../models/Shop.js";
import Product from "../models/Product.js";
import Service from "../models/Service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import crypto from "node:crypto";
import mongoose from "mongoose";
import { sendAccountEmail, sendOtpEmail } from "../utils/email.js";
import {
  clearOtpChallenge,
  issueOtpChallenge,
  resetPasswordSecurity,
  verifyOtpChallenge,
} from "../utils/securityOtp.js";
import { ensureGeoPointOrFallback, isValidBangladeshLocation, normalizeGeoPoint } from "../utils/bangladeshLocation.js";
import Category from "../models/Category.js";
import {
  applySubscriptionTransition,
  assertEmailAndPhoneUnique,
  normalizePhone,
  summarizeSubscriptionHistory,
} from "../utils/accountHelpers.js";

export const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ["name", "avatar", "phone", "district", "subDistrict", "area", "address", "extendedAddress"];
  for (const key of allowed) if (req.body[key] !== undefined) req.user[key] = req.body[key];
  const locationFieldsTouched = ["district", "subDistrict", "area", "address", "extendedAddress", "location"].some(
    (key) => req.body[key] !== undefined
  );
  if (req.body.location !== undefined) {
    const normalized = normalizeGeoPoint(req.body.location);
    if (!normalized) return res.status(400).json({ message: "Location coordinates are invalid" });
    req.user.location =
      normalized.coordinates[0] === 0 && normalized.coordinates[1] === 0
        ? ensureGeoPointOrFallback(req.user)
        : normalized;
  } else if (locationFieldsTouched) {
    req.user.location = ensureGeoPointOrFallback({
      district: req.user.district,
      subDistrict: req.user.subDistrict,
      area: req.user.area,
    });
  }
  if (req.user.role === "owner" && ["phone", "address"].some((key) => req.body[key] !== undefined && !String(req.body[key]).trim())) {
    return res.status(400).json({ message: "Shop owner profile requires a primary phone and full address" });
  }
  if (["district", "subDistrict", "area"].some((key) => req.body[key] !== undefined) && !isValidBangladeshLocation(req.user)) {
    return res.status(400).json({ message: "Choose a valid Bangladesh district and sub-district, then enter your area" });
  }
  if (req.body.shopCategories !== undefined) {
    const categories = req.body.shopCategories;
    if (req.user.role !== "owner" || !Array.isArray(categories) || !categories.length || categories.length > 10 || categories.some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({ message: "Choose between 1 and 10 valid business categories" });
    }
    const count = await Category.countDocuments({ _id: { $in: categories }, type: { $in: ["shop", "all"] } });
    if (count !== new Set(categories.map(String)).size) return res.status(400).json({ message: "Choose valid business categories" });
    req.user.shopCategories = [...new Set(categories)];
  }
  if (req.body.phone !== undefined) {
    const phoneConflict = await assertEmailAndPhoneUnique(User, {
      phone: req.body.phone,
      excludeUserId: req.user._id,
    });
    if (phoneConflict) return res.status(409).json({ message: phoneConflict.message });
    req.user.phone = String(req.body.phone || "").trim();
    req.user.phoneNormalized = normalizePhone(req.user.phone);
  }
  if (req.body.email !== undefined && req.body.email.toLowerCase().trim() !== req.user.email) {
    const email = req.body.email.toLowerCase().trim();
    if (await User.exists({ email, _id: { $ne: req.user._id } })) {
      return res.status(409).json({
        message: "Email already exists. Please use a different email address.",
        field: "email",
      });
    }
    req.user.email = email;
    req.user.isVerified = false;
    const rawToken = crypto.randomBytes(32).toString("hex");
    req.user.verificationToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    const frontend = process.env.CLIENT_APP_URL || (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();
    try {
      await sendAccountEmail({ to: email, subject: "Verify your updated LocalSphere email", text: `Verify your email: ${frontend}/verify-email?token=${rawToken}` });
    } catch (error) {
      console.error("Profile email changed but verification email delivery failed:", error);
    }
  }
  await req.user.save();
  if (req.user.role === "owner" && req.body.name !== undefined) {
    await Shop.updateMany({ owner: req.user._id }, { $set: { ownerName: req.user.name } });
  }
  if (req.user.role === "owner" && req.body.shopCategories !== undefined) {
    await Shop.updateMany({ owner: req.user._id }, {
      $set: { categories: req.user.shopCategories, category: req.user.shopCategories[0] },
    });
  }
  if (req.user.role === "owner" && locationFieldsTouched) {
    const syncedLocation = ensureGeoPointOrFallback(req.user);
    await Shop.updateMany(
      { owner: req.user._id },
      {
        $set: {
          district: req.user.district || "",
          subDistrict: req.user.subDistrict || "",
          area: req.user.area || "",
          extendedAddress: req.user.extendedAddress || "",
          address: {
            street: req.user.address || "",
            city: req.user.area || "",
            region: req.user.subDistrict || "",
            country: "Bangladesh",
          },
          location: syncedLocation,
        },
      }
    );
  }
  const isOwnerAccount = req.user.role === "owner";
  res.json({ user: {
    id: req.user.id, _id: req.user.id, uid: req.user.uid || "", name: req.user.name, email: req.user.email, role: req.user.role, status: req.user.status || "active",
    avatar: req.user.avatar,
    isVerified: isOwnerAccount ? Boolean(req.user.isVerified) : false,
    ...(isOwnerAccount ? {
      subscriptionPlan: req.user.subscriptionPlan || "starter",
      planStartedAt: req.user.planStartedAt || null,
      planExpiresAt: req.user.planExpiresAt || null,
      ...summarizeSubscriptionHistory(req.user),
    } : {}),
    following: req.user.following || [], followingServices: req.user.followingServices || [], wishlist: req.user.wishlist || [],
    phone: req.user.phone || "", district: req.user.district || "", subDistrict: req.user.subDistrict || "",
    area: req.user.area || "", address: req.user.address || "", extendedAddress: req.user.extendedAddress || "",
    location: req.user.location || { type: "Point", coordinates: [0, 0] },
    shopCategories: req.user.shopCategories || [],
  } });
});

export const sendChangePasswordOtp = asyncHandler(async (req, res) => {
  const { newPassword } = req.body || {};
  const minLen = 8;
  if (typeof newPassword !== "string" || newPassword.trim().length < minLen || newPassword.length > 128) {
    return res.status(400).json({
      message: `Enter a new password (at least ${minLen} characters) before requesting an OTP.`,
    });
  }

  const user = await User.findById(req.user.id).select("+otpSecurity");
  if (!user) return res.status(404).json({ message: "Account not found" });

  const challenge = issueOtpChallenge(user, "change_password");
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

  await user.save({ validateBeforeSave: false });

  try {
    const sent = await sendOtpEmail({
      to: user.email,
      recipientName: user.name,
      otp: challenge.otp,
      purposeLabel: "Profile Password Update",
      expiresMinutes: challenge.expiresMinutes,
    });
    if (!sent) {
      clearOtpChallenge(user, "change_password");
      await user.save({ validateBeforeSave: false });
      return res.status(503).json({ message: "Email SMTP delivery is not configured on the server." });
    }
  } catch {
    clearOtpChallenge(user, "change_password");
    await user.save({ validateBeforeSave: false });
    return res.status(502).json({ message: "Failed to send OTP email. Please try again shortly." });
  }

  res.json({
    message: `OTP sent to ${user.email}. Valid for 1 minute.`,
    otpSent: true,
    email: user.email,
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

export const updatePassword = asyncHandler(async (req, res) => {
  const { newPassword, otp } = req.body;
  const minLen = 8;
  if (typeof newPassword !== "string" || newPassword.length < minLen || newPassword.length > 128) {
    return res.status(400).json({ message: `New password must be between ${minLen} and 128 characters` });
  }

  const user = await User.findById(req.user.id).select("+password +otpSecurity +passwordSecurity");
  if (!user) return res.status(404).json({ message: "Account not found" });

  // OTP is required for ALL roles (customer, owner, AND admin) when updating their own password.
  // No current password is required or checked.
  const verification = verifyOtpChallenge(user, "change_password", otp);
  if (!verification.ok) {
    await user.save({ validateBeforeSave: false });
    return res.status(verification.status || 400).json({
      message: verification.message,
      expired: Boolean(verification.expired),
      resendLocked: Boolean(verification.resendLocked),
      retryAfterSeconds: verification.retryAfterSeconds,
      penaltyMinutes: verification.penaltyMinutes,
      nextPenaltyMinutes: verification.nextPenaltyMinutes,
    });
  }

  user.password = newPassword;
  clearOtpChallenge(user, "change_password");
  resetPasswordSecurity(user);
  await user.save();
  res.json({ message: "Password updated successfully" });
});

export const followShop = asyncHandler(async (req, res) => {
  if (req.user.role !== "customer") {
    return res.status(403).json({ message: "Only customers can follow shops" });
  }
  const shop = await Shop.findOne({ _id: req.params.shopId, status: "active" });
  if (!shop) return res.status(404).json({ message: "Shop not found" });
  if (!Array.isArray(req.user.following)) req.user.following = [];
  if (!Array.isArray(shop.followers)) shop.followers = [];
  const following = req.user.following.some((id) => id.equals(shop._id));
  if (following) {
    req.user.following.pull(shop._id);
    shop.followers.pull(req.user._id);
  } else {
    req.user.following.addToSet(shop._id);
    shop.followers.addToSet(req.user._id);
  }
  await Promise.all([req.user.save(), shop.save()]);
  const io = req.app.get("io");
  if (io && shop.owner) {
    io.to(`user:${shop.owner}`).emit("shop:followerUpdate", {
      shopId: String(shop._id),
      followerCount: shop.followers.length,
      action: following ? "unfollow" : "follow",
      userId: String(req.user._id),
    });
  }
  res.json({ following: !following, followerCount: shop.followers.length });
});

export const followService = asyncHandler(async (req, res) => {
  if (req.user.role !== "customer") {
    return res.status(403).json({ message: "Only customers can follow services" });
  }
  const service = await Service.findOne({ _id: req.params.serviceId, status: "active" }).populate("shop");
  if (!service) return res.status(404).json({ message: "Service not found" });
  if (!Array.isArray(req.user.followingServices)) req.user.followingServices = [];
  if (!Array.isArray(service.followers)) service.followers = [];
  const following = req.user.followingServices.some((id) => id.equals(service._id));
  if (following) {
    req.user.followingServices.pull(service._id);
    service.followers.pull(req.user._id);
  } else {
    req.user.followingServices.addToSet(service._id);
    service.followers.addToSet(req.user._id);
  }
  await Promise.all([req.user.save(), service.save()]);
  const io = req.app.get("io");
  const ownerId = service.owner || service.shop?.owner;
  if (io && ownerId) {
    io.to(`user:${ownerId}`).emit("service:followerUpdate", {
      serviceId: String(service._id),
      followerCount: service.followers.length,
      action: following ? "unfollow" : "follow",
      userId: String(req.user._id),
    });
  }
  res.json({ following: !following, followerCount: service.followers.length });
});

export const getFollowing = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id)
    .populate({
      path: "following",
      match: { status: "active" },
      select: "name slug logo coverImage description followers rating reviewCount shopType district subDistrict area address owner",
      populate: { path: "owner", select: "status" },
    })
    .populate({
      path: "followingServices",
      match: { status: "active" },
      select: "name price isNegotiable images description followers rating reviewCount shop owner",
      populate: [
        { path: "shop", select: "name slug logo status" },
        { path: "owner", select: "status" },
      ],
    });
  const activeShops = (user?.following || []).filter((s) => s && (!s.owner || s.owner.status === "active"));
  const activeServices = (user?.followingServices || []).filter(
    (sv) => sv && (!sv.shop || sv.shop.status === "active") && (!sv.owner || sv.owner.status === "active")
  );
  res.json({
    shops: activeShops,
    services: activeServices,
    totalCount: activeShops.length + activeServices.length,
  });
});

export const toggleWishlist = asyncHandler(async (req, res) => {
  if (["admin", "owner"].includes(req.user.role)) {
    return res.status(403).json({ message: "Only customer accounts can save items to wishlist" });
  }
  const productId = req.params.productId;
  const inList = req.user.wishlist.some((id) => id.equals(productId));
  if (!inList && !await Product.exists({ _id: productId, status: "active" })) return res.status(404).json({ message: "Product not found" });
  if (inList) req.user.wishlist.pull(productId);
  else req.user.wishlist.addToSet(productId);
  await req.user.save();
  res.json({ saved: !inList });
});

export const getWishlist = asyncHandler(async (req, res) => {
  if (["admin", "owner"].includes(req.user.role)) {
    return res.json({ items: [] });
  }
  const user = await User.findById(req.user.id).select("wishlist").populate({
    path: "wishlist",
    match: { status: "active" },
    select: "name price discount images stock shop owner",
    populate: [
      { path: "shop", select: "name slug status" },
      { path: "owner", select: "status" },
    ],
  });
  const items = (user?.wishlist || []).filter(
    (p) => p && (!p.shop || p.shop.status === "active") && (!p.owner || p.owner.status === "active")
  );
  res.json({ items });
});

export const getDiscoveryHistory = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select("searchHistory recentlyViewed").populate({
    path: "recentlyViewed",
    match: { status: "active" },
    select: "name price discountPrice images shop category owner",
    populate: [
      { path: "shop", select: "name slug area subDistrict district status" },
      { path: "category", select: "name" },
      { path: "owner", select: "status" },
    ],
  });
  const recentlyViewed = (user?.recentlyViewed || []).filter(
    (p) => p && (!p.shop || p.shop.status === "active") && (!p.owner || p.owner.status === "active")
  );
  res.json({ searchHistory: user.searchHistory, recentlyViewed });
});

export const adminUsers = asyncHandler(async (req, res) => {
  const users = await User.find().select("-password -verificationToken -resetPasswordToken").sort({ createdAt: -1 }).limit(100);
  res.json({ items: users });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  if (!["active", "suspended"].includes(req.body.status)) return res.status(400).json({ message: "Status must be active or suspended" });
  const user = await User.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true }).select("-password -verificationToken -resetPasswordToken");
  if (!user) return res.status(404).json({ message: "User not found" });
  res.json({ user });
});

export const updateSubscription = asyncHandler(async (req, res) => {
  if (req.user.role !== "owner") {
    return res.status(403).json({ message: "Only shop owner accounts can use subscription plans" });
  }
  const {
    plan,
    billingCycle = "monthly",
    amount,
    paymentMethod = "bkash",
    paymentNumber = "",
    transactionId = "",
  } = req.body;
  if (!["starter", "growth", "elite"].includes(plan)) {
    return res.status(400).json({ message: "Invalid subscription plan. Choose starter, growth, or elite" });
  }

  const isPaid = plan === "growth" || plan === "elite";
  const cleanedPhone = normalizePhone(paymentNumber) || String(paymentNumber || "").trim();
  if (isPaid && paymentNumber && cleanedPhone.length < 7) {
    return res.status(400).json({ message: "Provide a valid payment mobile or account number" });
  }

  const paymentRecord = applySubscriptionTransition(req.user, {
    plan,
    billingCycle: billingCycle === "yearly" ? "yearly" : "monthly",
    amount,
    paymentMethod,
    paymentNumber: cleanedPhone || req.user.phone || "",
    transactionId,
    paidAt: new Date(),
    assignedByAdmin: false,
  });
  await req.user.save();

  // Keep all shops owned by this user in sync
  await Shop.updateMany({ owner: req.user._id }, { $set: { verified: isPaid } });

  const subSummary = summarizeSubscriptionHistory(req.user);

  res.json({
    message: `Plan successfully updated to ${plan}`,
    paymentRecord,
    user: {
      id: req.user.id,
      _id: req.user.id,
      uid: req.user.uid || "",
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      isVerified: req.user.isVerified,
      subscriptionPlan: req.user.subscriptionPlan,
      planStartedAt: req.user.planStartedAt,
      planExpiresAt: req.user.planExpiresAt,
      ...subSummary,
    },
  });
});
