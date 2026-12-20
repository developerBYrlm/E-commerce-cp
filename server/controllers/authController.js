import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { signToken } from "../utils/token.js";
import { sendAccountEmail } from "../utils/email.js";
import Category from "../models/Category.js";
import { ensureGeoPointOrFallback, isValidBangladeshLocation } from "../utils/bangladeshLocation.js";
import { allocateUniqueUid, assertEmailAndPhoneUnique, normalizePhone } from "../utils/accountHelpers.js";

const clientAppUrl = process.env.CLIENT_APP_URL || (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();

function setSession(res, user) {
  const token = signToken(user);
  res.cookie("token", token, {
    httpOnly: true, secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  return token;
}
function publicUser(user) {
  const isOwnerAccount = user.role === "owner";
  return {
    id: user.id, _id: user.id, uid: user.uid || "", name: user.name, email: user.email, role: user.role, status: user.status || "active", avatar: user.avatar,
    isVerified: isOwnerAccount ? Boolean(user.isVerified) : false,
    ...(isOwnerAccount ? {
      subscriptionPlan: user.subscriptionPlan || "starter",
      planStartedAt: user.planStartedAt || null,
      planExpiresAt: user.planExpiresAt || null,
    } : {}),
    following: user.following || [], followingServices: user.followingServices || [], wishlist: user.wishlist || [],
    phone: user.phone || "", district: user.district || "", subDistrict: user.subDistrict || "",
    area: user.area || "", address: user.address || "", extendedAddress: user.extendedAddress || "",
    location: user.location || { type: "Point", coordinates: [0, 0] },
    shopCategories: user.shopCategories || [],
  };
}

export const register = asyncHandler(async (req, res) => {
  const existingToken = req.cookies?.token || req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (existingToken) {
    try {
      const payload = jwt.verify(existingToken, process.env.JWT_SECRET);
      if (payload?.sub) {
        const existingUser = await User.findById(payload.sub);
        if (existingUser && existingUser.status === "active") {
          return res.status(409).json({
            message: `আপনি ইতিমধ্যে ${existingUser.name} (${existingUser.email}) হিসেবে সাইন ইন আছেন। নতুন অ্যাকাউন্ট তৈরি করতে প্রথমে সাইন আউট করুন।`,
            alreadyLoggedIn: true,
          });
        }
      }
    } catch {}
  }

  const { name, email, password, role = "customer" } = req.body;
  const normalizedEmail = String(email || "").toLowerCase().trim();
  if (role && !["customer", "owner"].includes(role)) return res.status(403).json({ message: "Choose a supported account type" });
  if (!isValidBangladeshLocation(req.body)) return res.status(400).json({ message: "Choose a valid Bangladesh district and sub-district, then enter your area" });
  if (typeof req.body.phone !== "string" || !req.body.phone.trim()) {
    return res.status(400).json({ message: "A contact phone number is required to create an account" });
  }
  if (role === "owner" && (typeof req.body.address !== "string" || !req.body.address.trim())) {
    return res.status(400).json({ message: "Shop owner accounts need a primary phone number and full address" });
  }
  const shopCategories = req.body.shopCategories;
  if (role === "owner" && (!Array.isArray(shopCategories) || !shopCategories.length || shopCategories.length > 10)) {
    return res.status(400).json({ message: "Shop owner accounts must select between 1 and 10 business categories" });
  }
  if (role === "owner") {
    if (shopCategories.some((id) => !mongoose.isValidObjectId(id))) return res.status(400).json({ message: "Choose valid business categories" });
    const validCategories = await Category.countDocuments({ _id: { $in: shopCategories }, type: { $in: ["shop", "all"] } });
    if (validCategories !== new Set(shopCategories.map(String)).size) return res.status(400).json({ message: "Choose valid business categories" });
  }
  const conflict = await assertEmailAndPhoneUnique(User, { email: normalizedEmail, phone: req.body.phone });
  if (conflict) return res.status(409).json({ message: conflict.message, field: conflict.field });

  const uid = await allocateUniqueUid(User, role);
  const rawToken = crypto.randomBytes(32).toString("hex");
  const safeLocation = ensureGeoPointOrFallback({
    district: req.body.district,
    subDistrict: req.body.subDistrict,
    area: req.body.area,
    location: req.body.location,
  });
  const user = await User.create({
    uid,
    name, email: normalizedEmail, password, role,
    phone: req.body.phone.trim(),
    phoneNormalized: normalizePhone(req.body.phone),
    district: req.body.district,
    subDistrict: req.body.subDistrict,
    area: req.body.area.trim(),
    address: req.body.address || "",
    extendedAddress: req.body.extendedAddress || "",
    location: safeLocation,
    shopCategories: role === "owner" ? [...new Set(shopCategories)] : [],
    verificationToken: crypto.createHash("sha256").update(rawToken).digest("hex"),
  });
  const link = `${clientAppUrl}/verify-email?token=${rawToken}`;
  try {
    await sendAccountEmail({ to: user.email, subject: "Verify your LocalSphere account", text: `Verify your email: ${link}` });
  } catch (error) {
    console.error("Account created but verification email delivery failed:", error);
  }
  res.status(201).json({ success: true, message: "Account created successfully. Please sign in." });
});

export const login = asyncHandler(async (req, res) => {
  const existingToken = req.cookies?.token || req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (existingToken) {
    try {
      const payload = jwt.verify(existingToken, process.env.JWT_SECRET);
      if (payload?.sub) {
        const existingUser = await User.findById(payload.sub);
        if (existingUser && existingUser.status === "active") {
          return res.status(409).json({
            message: `আপনি ইতিমধ্যে ${existingUser.name} (${existingUser.email}) হিসেবে সাইন ইন আছেন। অন্য অ্যাকাউন্টে প্রবেশ করতে প্রথমে সাইন আউট করুন।`,
            alreadyLoggedIn: true,
          });
        }
      }
    } catch {}
  }

  const normalizedEmail = String(req.body.email || "").toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select("+password");
  if (!user || !user.password || !(await user.comparePassword(req.body.password))) return res.status(401).json({ message: "Invalid email or password" });
  if (user.status === "deleted") {
    return res.status(403).json({ message: "This account is in the removal drift list and cannot sign in." });
  }
  if (user.status !== "active") {
    return res.status(403).json({ message: user.banReason ? `Account restricted: ${user.banReason}` : "This account is currently banned or suspended" });
  }
  if (!user.uid) user.uid = await allocateUniqueUid(User, user.role);
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  setSession(res, user);
  res.json({ user: publicUser(user) });
});

export const logout = (_req, res) => {
  res.clearCookie("token", { httpOnly: true, secure: process.env.COOKIE_SECURE === "true", sameSite: "lax" });
  res.json({ message: "Signed out" });
};

export const me = asyncHandler(async (req, res) => {
  if (req.user && !req.user.uid) {
    req.user.uid = await allocateUniqueUid(User, req.user.role);
    await req.user.save({ validateBeforeSave: false });
  }
  res.json({ user: publicUser(req.user) });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const token = crypto.createHash("sha256").update(req.body.token || "").digest("hex");
  const user = await User.findOneAndUpdate(
    { verificationToken: token },
    { $unset: { verificationToken: 1 } },
    { new: true }
  );
  if (!user) return res.status(400).json({ message: "Verification link is invalid or has expired" });
  res.json({ message: "Email confirmed successfully" });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const rawToken = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.resetPasswordExpires = Date.now() + 60 * 60 * 1000;
    await user.save({ validateBeforeSave: false });
    const link = `${clientAppUrl}/reset-password?token=${rawToken}`;
    try {
      await sendAccountEmail({ to: user.email, subject: "Reset your LocalSphere password", text: `Reset your password within one hour: ${link}` });
    } catch (error) {
      console.error("Password reset requested but email delivery failed:", error);
    }
  }
  res.json({ message: "If an account exists for that email, password reset instructions have been sent." });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const token = crypto.createHash("sha256").update(req.body.token || "").digest("hex");
  const user = await User.findOne({ resetPasswordToken: token, resetPasswordExpires: { $gt: Date.now() } }).select("+password");
  if (!user) return res.status(400).json({ message: "Password reset link is invalid or has expired" });
  user.password = req.body.password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();
  res.json({ message: "Password updated. You can now sign in." });
});

export const googleLogin = asyncHandler(async (req, res) => {
  const existingToken = req.cookies?.token || req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (existingToken) {
    try {
      const payload = jwt.verify(existingToken, process.env.JWT_SECRET);
      if (payload?.sub) {
        const existingUser = await User.findById(payload.sub);
        if (existingUser && existingUser.status === "active") {
          return res.status(409).json({
            message: `আপনি ইতিমধ্যে ${existingUser.name} (${existingUser.email}) হিসেবে সাইন ইন আছেন। অন্য অ্যাকাউন্টে প্রবেশ করতে প্রথমে সাইন আউট করুন।`,
            alreadyLoggedIn: true,
          });
        }
      }
    } catch {}
  }

  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ message: "Google sign-in is not configured" });
  const ticket = await new OAuth2Client(process.env.GOOGLE_CLIENT_ID).verifyIdToken({ idToken: req.body.credential, audience: process.env.GOOGLE_CLIENT_ID });
  const profile = ticket.getPayload();
  if (!profile?.email || !profile.email_verified) return res.status(401).json({ message: "A verified Google account is required" });
  const email = profile.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) user = await User.create({ name: profile.name || email, email, avatar: profile.picture, isVerified: false });
  if (user.status !== "active") return res.status(403).json({ message: "This account is unavailable" });
  setSession(res, user);
  res.json({ user: publicUser(user) });
});
