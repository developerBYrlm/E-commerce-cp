import mongoose from "mongoose";

const privacySectionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    order: { type: Number, default: 1, min: 1 },
  },
  { _id: true, timestamps: true }
);

const privacyPolicySchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: "default" },
    title: { type: String, required: true, trim: true, maxlength: 120, default: "Privacy Policy" },
    subtitle: { type: String, trim: true, maxlength: 500, default: "" },
    effectiveDate: { type: String, trim: true, maxlength: 80, default: "" },
    contactEmail: { type: String, trim: true, maxlength: 160, default: "" },
    sections: { type: [privacySectionSchema], default: [] },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export default mongoose.model("PrivacyPolicy", privacyPolicySchema);
