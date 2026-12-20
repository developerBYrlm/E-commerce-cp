import DeliveryPartner from "../models/DeliveryPartner.js";
import SystemSetting from "../models/SystemSetting.js";
import { DEFAULT_DELIVERY_PARTNERS } from "../../shared/deliveryPartners.js";

/**
 * Seeds default Bangladesh delivery websites on first boot only.
 * Once initialized, deletions performed by Admin stay deleted across restarts.
 */
export async function seedDeliveryPartners() {
  const alreadyInitialized = await SystemSetting.exists({ key: "deliveryPartnersInitialized" });
  if (alreadyInitialized) return;

  const existingCount = await DeliveryPartner.countDocuments();
  if (existingCount === 0) {
    await DeliveryPartner.insertMany(DEFAULT_DELIVERY_PARTNERS);
  }
  await SystemSetting.updateOne(
    { key: "deliveryPartnersInitialized" },
    { $set: { value: true } },
    { upsert: true }
  );
}
