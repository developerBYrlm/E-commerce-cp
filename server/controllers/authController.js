import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { OAuth2Client } from "google-auth-library";
import User from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { signToken } from "../utils/token.js";
import { sendAccountEmail, sendOtpEmail } from "../utils/email.js";
import {
  clearOtpChallenge,
  getActivePasswordLock,
  issueOtpChallenge,
  recordWrongPasswordAttempt,
  resetPasswordSecurity,
  verifyOtpChallenge,
} from "../utils/securityOtp.js";
import Category from "../models/Category.js";
import { ensureGeoPointOrFallback, isValidBangladeshLocation } from "../utils/bangladeshLocation.js";
import { allocateUniqueUid, assertEmailAndPhoneUnique, normalizePhone } from "../utils/accountHelpers.js";

const clientAppUrl = process.env.CLIENT_APP_URL || (process.env.CLIENT_URL || "http://localhost:5173").split(",")[0].trim();

function getSessionCookieOptions(req) {
  const isHttpsProxy = req?.headers?.["x-forwarded-proto"] === "https" || req?.secure === true;
  const secure = process.env.COOKIE_SECURE === "true" || (process.env.NODE_ENV === "production" && isHttpsProxy);
  return {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
  };
}

function setSession(res, user, req) {
  const token = signToken(user);
  res.cookie("token", token, {
    ...getSessionCookieOptions(req),
    maxAge: 7 * 24 * 60 * 60 * 1000,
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
      const payload = jwt.verify(existingToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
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
      const payload = jwt.verify(existingToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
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
  const user = await User.findOne({ email: normalizedEmail }).select("+password +passwordSecurity");
  if (!user || !user.password) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  const activeLock = getActivePasswordLock(user);
  if (activeLock.locked) {
    return res.status(429).json({
      message: activeLock.message,
      locked: true,
      lockedUntil: activeLock.lockedUntil,
      retryAfterSeconds: activeLock.retryAfterSeconds,
      lockStage: activeLock.lockStage,
    });
  }
  const isMatch = await user.comparePassword(req.body.password);
  if (!isMatch) {
    const attempt = recordWrongPasswordAttempt(user, req.body.password);
    await user.save({ validateBeforeSave: false });
    if (attempt.locked) {
      return res.status(429).json({
        message: attempt.message,
        locked: true,
        lockedUntil: attempt.lockedUntil,
        retryAfterSeconds: attempt.retryAfterSeconds,
        lockStage: attempt.lockStage,
        lockMinutes: attempt.lockMinutes,
      });
    }
    return res.status(401).json({ message: "Invalid email or password" });
  }
  if (user.status === "deleted") {
    return res.status(403).json({ message: "This account is in the removal drift list and cannot sign in." });
  }
  if (user.status !== "active") {
    return res.status(403).json({ message: user.banReason ? `Account restricted: ${user.banReason}` : "This account is currently banned or suspended" });
  }
  resetPasswordSecurity(user);
  if (!user.uid) user.uid = await allocateUniqueUid(User, user.role);
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  setSession(res, user, req);
  res.json({ user: publicUser(user) });
});

export const logout = (req, res) => {
  res.clearCookie("token", getSessionCookieOptions(req));
  res.json({ message: "Signed out" });
};

export const session = asyncHandler(async (req, res) => {
  if (!req.user) return res.json({ user: null });
  if (!req.user.uid) {
    req.user.uid = await allocateUniqueUid(User, req.user.role);
    await req.user.save({ validateBeforeSave: false });
  }
  res.json({ user: publicUser(req.user) });
});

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
  const email = String(req.body.email || "").toLowerCase().trim();
  const user = await User.findOne({ email }).select("+otpSecurity");
  if (!user) {
    return res.json({
      message: "If an account exists for that email, a 1-minute OTP code has been sent.",
      otpSent: true,
      retryAfterSeconds: 60,
      otpValidSeconds: 60,
      expiresMinutes: 1,
      nextPenaltyMinutes: 2,
    });
  }
  if (user.status === "deleted") {
    return res.status(403).json({ message: "This account is in the removal drift list and cannot reset its password." });
  }

  const challenge = issueOtpChallenge(user, "forgot_password");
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
      purposeLabel: "Forgot Password Reset",
      expiresMinutes: challenge.expiresMinutes,
    });
    if (!sent) {
      clearOtpChallenge(user, "forgot_password");
      await user.save({ validateBeforeSave: false });
      return res.status(503).json({ message: "Email SMTP delivery is not configured on the server." });
    }
  } catch {
    clearOtpChallenge(user, "forgot_password");
    await user.save({ validateBeforeSave: false });
    return res.status(502).json({ message: "Failed to send OTP email. Please try again shortly." });
  }

  res.json({
    message: `OTP sent to ${user.email}. Valid for 1 minute.`,
    otpSent: true,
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

export const resetPassword = asyncHandler(async (req, res) => {
  const { token: rawToken, email, otp, password } = req.body;
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "New password must be between 8 and 128 characters" });
  }

  // Primary flow: Email + 6-digit OTP
  if (email && otp) {
    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select("+password +otpSecurity +passwordSecurity");
    if (!user) return res.status(400).json({ message: "Invalid email or OTP code." });

    const verification = verifyOtpChallenge(user, "forgot_password", otp);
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

    if (password.length < 8) {
      return res.status(400).json({ message: "Password must be at least 8 characters." });
    }

    user.password = password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    clearOtpChallenge(user, "forgot_password");
    resetPasswordSecurity(user);
    await user.save();
    return res.json({ message: "Password updated successfully. You can now sign in." });
  }

  // Legacy token link fallback
  if (!rawToken) {
    return res.status(400).json({ message: "Email and OTP code are required to reset your password." });
  }
  const token = crypto.createHash("sha256").update(rawToken).digest("hex");
  const user = await User.findOne({ resetPasswordToken: token, resetPasswordExpires: { $gt: Date.now() } }).select("+password +passwordSecurity");
  if (!user) return res.status(400).json({ message: "Password reset link is invalid or has expired" });
  if (password.length < 8) {
    return res.status(400).json({ message: "Password must be at least 8 characters." });
  }
  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  resetPasswordSecurity(user);
  await user.save();
  res.json({ message: "Password updated. You can now sign in." });
});

export const googleLogin = asyncHandler(async (req, res) => {
  const existingToken = req.cookies?.token || req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (existingToken) {
    try {
      const payload = jwt.verify(existingToken, process.env.JWT_SECRET, { algorithms: ["HS256"] });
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
  setSession(res, user, req);
  res.json({ user: publicUser(user) });
});
