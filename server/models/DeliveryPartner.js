import mongoose from "mongoose";

const deliveryPartnerSchema = new mongoose.Schema(
  {
    key: { type: String, trim: true, maxlength: 80, default: "" },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    tagline: { type: String, trim: true, maxlength: 300, default: "" },
    category: { type: String, trim: true, maxlength: 80, default: "Nationwide COD" },
    shortCode: { type: String, trim: true, maxlength: 6, default: "" },
    accent: { type: String, trim: true, maxlength: 80, default: "bg-emerald-700 text-white" },
    border: { type: String, trim: true, maxlength: 100, default: "border-emerald-200 hover:border-emerald-400" },
    logo: { type: String, trim: true, maxlength: 1000, default: "" },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    portalUrl: { type: String, trim: true, maxlength: 500, default: "" },
    hotline: { type: String, trim: true, maxlength: 60, default: "" },
    features: [{ type: String, trim: true, maxlength: 60 }],
    isActive: { type: Boolean, default: true, index: true },
    usageCount: { type: Number, default: 0, min: 0 },
    lastUsedAt: { type: Date, default: null },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

deliveryPartnerSchema.index({ name: 1 });

export default mongoose.model("DeliveryPartner", deliveryPartnerSchema);
