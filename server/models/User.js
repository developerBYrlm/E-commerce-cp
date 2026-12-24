import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { generateCandidateUid, normalizePhone } from "../utils/accountHelpers.js";

const subscriptionRecordSchema = new mongoose.Schema(
  {
    plan: { type: String, enum: ["starter", "growth", "elite"], required: true },
    planName: { type: String, trim: true, maxlength: 80, default: "" },
    billingCycle: { type: String, enum: ["monthly", "yearly", "free", "admin"], default: "monthly" },
    amount: { type: Number, min: 0, default: 0 },
    paymentMethod: {
      type: String,
      enum: ["bkash", "nagad", "rocket", "card", "bank", "free", "admin_assigned"],
      default: "bkash",
    },
    paymentNumber: { type: String, trim: true, maxlength: 40, default: "" },
    transactionId: { type: String, trim: true, maxlength: 80, default: "" },
    paidAt: { type: Date, default: Date.now },
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    status: { type: String, enum: ["active", "expired", "cancelled", "superseded"], default: "active" },
    assignedByAdmin: { type: Boolean, default: false },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema({
  uid: { type: String, unique: true, sparse: true, trim: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, select: false },
  avatar: String,
  phone: { type: String, maxlength: 30, trim: true, default: "" },
  phoneNormalized: { type: String, trim: true, default: "" },
  district: { type: String, maxlength: 100, default: "" },
  subDistrict: { type: String, maxlength: 100, default: "" },
  area: { type: String, maxlength: 100, default: "" },
  address: { type: String, maxlength: 300, default: "" },
  extendedAddress: { type: String, maxlength: 300, default: "" },
  role: { type: String, enum: ["admin", "owner", "customer"], default: "customer" },
  status: { type: String, enum: ["active", "suspended", "banned", "deleted"], default: "active" },
  banReason: { type: String, trim: true, maxlength: 300, default: "" },
  bannedAt: { type: Date, default: null },
  deletedAt: { type: Date, default: null },
  purgeAt: { type: Date, default: null, index: true },
  isVerified: { type: Boolean, default: false },
  subscriptionPlan: { type: String, enum: ["starter", "growth", "elite"], default: "starter" },
  planStartedAt: { type: Date, default: null },
  planExpiresAt: { type: Date, default: null },
  subscriptionHistory: { type: [subscriptionRecordSchema], default: [] },
  lastLoginAt: { type: Date, default: null },
  verificationToken: String,
  resetPasswordToken: String,
  resetPasswordExpires: Date,
  otpSecurity: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
    select: false,
  },
  passwordSecurity: {
    type: {
      lastWrongHash: { type: String, default: "" },
      sameWrongCount: { type: Number, default: 0 },
      lockStage: { type: Number, default: 0 },
      lockedUntil: { type: Date, default: null },
    },
    default: () => ({ lastWrongHash: "", sameWrongCount: 0, lockStage: 0, lockedUntil: null }),
    select: false,
  },
  location: { type: { type: String, enum: ["Point"], default: "Point" }, coordinates: { type: [Number], default: [0, 0] } },
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: "Shop" }],
  followingServices: [{ type: mongoose.Schema.Types.ObjectId, ref: "Service" }],
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
  shopCategories: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
  shops: [{ type: mongoose.Schema.Types.ObjectId, ref: "Shop" }],
  products: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
  services: [{ type: mongoose.Schema.Types.ObjectId, ref: "Service" }],
  searchHistory: [{ query: { type: String, maxlength: 80 }, searchedAt: { type: Date, default: Date.now } }],
  recentlyViewed: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
  clipPreferences: {
    topics: { type: [String], default: [] },
    topicScores: { type: Map, of: Number, default: {} },
    creatorAffinity: { type: Map, of: Number, default: {} },
    audioAffinity: { type: Map, of: Number, default: {} },
    blockedCreators: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    notInterestedClipIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Campaign" }],
    recentSeenClipIds: [{
      clipId: { type: mongoose.Schema.Types.ObjectId, ref: "Campaign" },
      seenAt: { type: Date, default: Date.now },
    }],
  },
}, { timestamps: true });
userSchema.index({ location: "2dsphere" });
userSchema.index({ phoneNormalized: 1 });
userSchema.pre("save", async function prepareUserDocument() {
  if (!this.uid) {
    this.uid = generateCandidateUid(this.role);
  }
  if (this.isModified("phone") || (this.phone && !this.phoneNormalized)) {
    this.phoneNormalized = normalizePhone(this.phone || "");
  }
  if (this.isModified("password") && this.password) this.password = await bcrypt.hash(this.password, 12);
});
userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};
export default mongoose.model("User", userSchema);
