import mongoose from "mongoose";

const aiActionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 100 },
    to: { type: String, required: true, trim: true, maxlength: 240 },
    variant: { type: String, enum: ["primary", "secondary"], default: "primary" },
  },
  { _id: false }
);

const aiMessageSchema = new mongoose.Schema(
  {
    sender: { type: String, enum: ["user", "assistant"], required: true },
    text: { type: String, required: true, trim: true, maxlength: 3000 },
    actions: { type: [aiActionSchema], default: [] },
    suggestions: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const aiChatSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    sessionToken: { type: String, trim: true, maxlength: 100, default: "", index: true },
    roleContext: {
      type: String,
      enum: ["guest", "customer", "owner", "admin"],
      default: "guest",
    },
    lastIntent: { type: String, trim: true, maxlength: 80, default: "" },
    pendingAccountChoice: { type: Boolean, default: false },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
    messages: { type: [aiMessageSchema], default: [] },
  },
  { timestamps: true }
);

aiChatSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("AiChatSession", aiChatSessionSchema);
