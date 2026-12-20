import mongoose from "mongoose";

const systemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, default: true },
  },
  { timestamps: true }
);

export default mongoose.model("SystemSetting", systemSettingSchema);
