import mongoose from "mongoose";

export const SUPPORT_TTL_HOURS = 12;
export const SUPPORT_TTL_MS = SUPPORT_TTL_HOURS * 60 * 60 * 1000;

const supportMessageSchema = new mongoose.Schema(
  {
    senderRole: { type: String, enum: ["user", "admin"], required: true },
    senderName: { type: String, trim: true, maxlength: 80, default: "Visitor" },
    text: { type: String, trim: true, maxlength: 2000, default: "" },
    imageUrl: { type: String, trim: true, maxlength: 1000, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supportThreadSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ["customer", "owner"], required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    guestToken: { type: String, trim: true, default: "", index: true },
    senderName: { type: String, trim: true, maxlength: 80, default: "Visitor" },
    senderUid: { type: String, trim: true, default: "" },
    senderEmail: { type: String, trim: true, default: "" },
    senderPhone: { type: String, trim: true, default: "" },
    senderRole: { type: String, enum: ["customer", "owner", "guest", "admin"], default: "guest" },
    status: { type: String, enum: ["open", "closed"], default: "open", index: true },
    startedAt: { type: Date, required: true, default: Date.now },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + SUPPORT_TTL_MS),
    },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    unreadByAdmin: { type: Number, default: 0 },
    unreadByUser: { type: Number, default: 0 },
    messages: { type: [supportMessageSchema], default: [] },
  },
  { timestamps: true }
);

// MongoDB TTL index: automatically removes support conversations 12h after startedAt
supportThreadSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
supportThreadSchema.index({ channel: 1, lastMessageAt: -1 });

supportThreadSchema.pre("save", function ensureExpiresAt() {
  if (!this.startedAt) this.startedAt = new Date();
  if (!this.expiresAt) {
    this.expiresAt = new Date(this.startedAt.getTime() + SUPPORT_TTL_MS);
  }
});

export function isSupportThreadExpired(thread, now = new Date()) {
  if (!thread?.expiresAt) return true;
  return new Date(thread.expiresAt).getTime() <= new Date(now).getTime();
}

export default mongoose.model("SupportThread", supportThreadSchema);
