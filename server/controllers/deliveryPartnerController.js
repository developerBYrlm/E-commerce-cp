import mongoose from "mongoose";
import DeliveryPartner from "../models/DeliveryPartner.js";
import { DEFAULT_DELIVERY_PARTNERS } from "../../shared/deliveryPartners.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function normalizeWebUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value) return "";
  const prefixed = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const parsed = new URL(prefixed);
    if (!["http:", "https:"].includes(parsed.protocol)) return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function buildShortCode(name = "") {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return String(name).trim().slice(0, 2).toUpperCase() || "DL";
}

function parseFeatures(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 8);
  }
  if (typeof raw === "string") {
    return raw
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 8);
  }
  return [];
}

function broadcastDeliveryPartnersUpdate(req) {
  req.app.get("io")?.emit("delivery-partners:updated");
}

export const listDeliveryPartners = asyncHandler(async (req, res) => {
  const includeInactive = req.user?.role === "admin" && req.query.includeInactive === "true";
  const filter = includeInactive ? {} : { isActive: true };
  const items = await DeliveryPartner.find(filter).sort({ createdAt: 1, name: 1 }).lean();
  res.json({ items });
});

export const adminListDeliveryPartners = asyncHandler(async (_req, res) => {
  const items = await DeliveryPartner.find({}).sort({ createdAt: -1 }).lean();
  res.json({ items });
});

export const createDeliveryPartner = asyncHandler(async (req, res) => {
  const name = String(req.body.name || "").trim().slice(0, 120);
  if (name.length < 2) {
    return res.status(400).json({ message: "Delivery website name must be at least 2 characters" });
  }

  const portalCandidate = normalizeWebUrl(req.body.portalUrl || req.body.url);
  const urlCandidate = normalizeWebUrl(req.body.url || req.body.portalUrl);
  if (!urlCandidate && !portalCandidate) {
    return res.status(400).json({ message: "Provide a valid website or portal URL (https://...)" });
  }

  const url = urlCandidate || portalCandidate;
  const portalUrl = portalCandidate || url;

  const logo = String(req.body.logo || "").trim().slice(0, 1000);
  if (logo && !/^(\/uploads\/|https?:\/\/)/i.test(logo)) {
    return res.status(400).json({ message: "Logo must be an uploaded file path or valid HTTP/HTTPS URL" });
  }

  const item = await DeliveryPartner.create({
    name,
    url,
    portalUrl,
    logo,
    tagline: String(req.body.tagline || "").trim().slice(0, 300),
    category: String(req.body.category || "Nationwide COD").trim().slice(0, 80) || "Nationwide COD",
    hotline: String(req.body.hotline || "").trim().slice(0, 60),
    shortCode: String(req.body.shortCode || "").trim().slice(0, 4).toUpperCase() || buildShortCode(name),
    features: parseFeatures(req.body.features),
    isActive: req.body.isActive !== false,
    addedBy: req.user._id,
  });

  broadcastDeliveryPartnersUpdate(req);
  res.status(201).json({ item, message: `${item.name} added for shop owners` });
});

export const updateDeliveryPartner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid delivery partner ID" });
  }

  const partner = await DeliveryPartner.findById(id);
  if (!partner) return res.status(404).json({ message: "Delivery website not found" });

  if (req.body.name !== undefined) {
    const cleanName = String(req.body.name || "").trim().slice(0, 120);
    if (cleanName.length < 2) {
      return res.status(400).json({ message: "Name must be at least 2 characters" });
    }
    partner.name = cleanName;
  }
  if (req.body.url !== undefined) {
    const cleanUrl = normalizeWebUrl(req.body.url);
    if (!cleanUrl) return res.status(400).json({ message: "Invalid website URL" });
    partner.url = cleanUrl;
  }
  if (req.body.portalUrl !== undefined) {
    const cleanPortal = normalizeWebUrl(req.body.portalUrl || partner.url);
    if (!cleanPortal) return res.status(400).json({ message: "Invalid portal URL" });
    partner.portalUrl = cleanPortal;
  }
  if (req.body.logo !== undefined) {
    const cleanLogo = String(req.body.logo || "").trim().slice(0, 1000);
    if (cleanLogo && !/^(\/uploads\/|https?:\/\/)/i.test(cleanLogo)) {
      return res.status(400).json({ message: "Invalid logo URL" });
    }
    partner.logo = cleanLogo;
  }
  if (req.body.tagline !== undefined) partner.tagline = String(req.body.tagline || "").trim().slice(0, 300);
  if (req.body.category !== undefined) partner.category = String(req.body.category || "").trim().slice(0, 80) || "Nationwide COD";
  if (req.body.hotline !== undefined) partner.hotline = String(req.body.hotline || "").trim().slice(0, 60);
  if (req.body.shortCode !== undefined) {
    const cleanCode = String(req.body.shortCode || "").trim().slice(0, 6).toUpperCase();
    partner.shortCode = cleanCode || buildShortCode(partner.name);
  }
  if (req.body.features !== undefined) partner.features = parseFeatures(req.body.features);
  if (req.body.isActive !== undefined) partner.isActive = Boolean(req.body.isActive);

  await partner.save();
  broadcastDeliveryPartnersUpdate(req);
  res.json({ item: partner, message: "Delivery website updated" });
});

export const deleteDeliveryPartner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid delivery partner ID" });
  }
  const deleted = await DeliveryPartner.findByIdAndDelete(id);
  if (!deleted) return res.status(404).json({ message: "Delivery website not found" });
  broadcastDeliveryPartnersUpdate(req);
  res.json({ ok: true, id: deleted._id, message: `${deleted.name} removed` });
});

export const restoreDefaultDeliveryPartners = asyncHandler(async (req, res) => {
  const existing = await DeliveryPartner.find({}).select("url name").lean();
  const existingUrls = new Set(existing.map((item) => String(item.url || "").toLowerCase()));
  const toInsert = DEFAULT_DELIVERY_PARTNERS.filter(
    (d) => !existingUrls.has(String(d.url).toLowerCase())
  ).map((d) => ({ ...d, addedBy: req.user._id }));

  if (toInsert.length > 0) {
    await DeliveryPartner.insertMany(toInsert);
  }
  broadcastDeliveryPartnersUpdate(req);
  const items = await DeliveryPartner.find({}).sort({ createdAt: -1 }).lean();
  res.json({
    items,
    addedCount: toInsert.length,
    message: toInsert.length
      ? `Added ${toInsert.length} default Bangladesh delivery website(s)`
      : "All default delivery websites are already present",
  });
});

export const trackDeliveryPartnerUse = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid delivery partner ID" });
  }
  const updated = await DeliveryPartner.findByIdAndUpdate(
    id,
    { $inc: { usageCount: 1 }, $set: { lastUsedAt: new Date() } },
    { new: true }
  ).lean();
  if (!updated) return res.status(404).json({ message: "Delivery website not found" });
  req.app.get("io")?.emit("delivery-partners:updated");
  res.json({ ok: true, usageCount: updated.usageCount || 0 });
});
