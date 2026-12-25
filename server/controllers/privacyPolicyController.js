import mongoose from "mongoose";
import PrivacyPolicy from "../models/PrivacyPolicy.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { DEFAULT_PRIVACY_POLICY } from "../../shared/privacyPolicyDefaults.js";

function sortPolicy(doc) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  obj.sections = [...(obj.sections || [])].sort(
    (a, b) => Number(a.order || 0) - Number(b.order || 0) || new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
  );
  return obj;
}

export async function ensurePrivacyPolicyDocument() {
  let doc = await PrivacyPolicy.findOne({ key: "default" });
  if (!doc) {
    doc = await PrivacyPolicy.create({
      key: DEFAULT_PRIVACY_POLICY.key,
      title: DEFAULT_PRIVACY_POLICY.title,
      subtitle: DEFAULT_PRIVACY_POLICY.subtitle,
      effectiveDate: DEFAULT_PRIVACY_POLICY.effectiveDate,
      contactEmail: DEFAULT_PRIVACY_POLICY.contactEmail,
      sections: DEFAULT_PRIVACY_POLICY.sections,
    });
  }
  return doc;
}

function broadcastUpdate(req, doc) {
  const io = req.app.get("io");
  if (io) {
    io.emit("privacy-policy:updated", sortPolicy(doc));
  }
}

export const getPrivacyPolicy = asyncHandler(async (_req, res) => {
  const doc = await ensurePrivacyPolicyDocument();
  res.json({ policy: sortPolicy(doc) });
});

export const updatePrivacyPolicyMeta = asyncHandler(async (req, res) => {
  const doc = await ensurePrivacyPolicyDocument();
  const { title, subtitle, effectiveDate, contactEmail } = req.body || {};

  if (title !== undefined) {
    const clean = String(title).trim();
    if (!clean) return res.status(400).json({ message: "Policy title is required" });
    doc.title = clean.slice(0, 120);
  }
  if (subtitle !== undefined) doc.subtitle = String(subtitle).trim().slice(0, 500);
  if (effectiveDate !== undefined) doc.effectiveDate = String(effectiveDate).trim().slice(0, 80);
  if (contactEmail !== undefined) doc.contactEmail = String(contactEmail).trim().slice(0, 160);
  doc.updatedBy = req.user?._id || null;

  await doc.save();
  broadcastUpdate(req, doc);
  res.json({ message: "Privacy policy details updated", policy: sortPolicy(doc) });
});

export const addPrivacyPolicySection = asyncHandler(async (req, res) => {
  const doc = await ensurePrivacyPolicyDocument();
  const title = String(req.body?.title || "").trim();
  const content = String(req.body?.content || "").trim();
  if (!title) return res.status(400).json({ message: "Section title is required" });
  if (!content) return res.status(400).json({ message: "Section content is required" });

  const requestedOrder = Number(req.body?.order);
  const nextOrder =
    Number.isFinite(requestedOrder) && requestedOrder >= 1
      ? Math.floor(requestedOrder)
      : (doc.sections || []).reduce((max, s) => Math.max(max, Number(s.order || 0)), 0) + 1;

  doc.sections.push({
    title: title.slice(0, 160),
    content: content.slice(0, 5000),
    order: nextOrder,
  });
  doc.updatedBy = req.user?._id || null;
  await doc.save();
  broadcastUpdate(req, doc);
  res.status(201).json({ message: "Privacy policy section added", policy: sortPolicy(doc) });
});

export const updatePrivacyPolicySection = asyncHandler(async (req, res) => {
  const { sectionId } = req.params;
  if (!mongoose.isValidObjectId(sectionId)) {
    return res.status(400).json({ message: "Invalid section ID" });
  }
  const doc = await ensurePrivacyPolicyDocument();
  const section = doc.sections.id(sectionId);
  if (!section) return res.status(404).json({ message: "Privacy policy section not found" });

  if (req.body?.title !== undefined) {
    const cleanTitle = String(req.body.title).trim();
    if (!cleanTitle) return res.status(400).json({ message: "Section title cannot be empty" });
    section.title = cleanTitle.slice(0, 160);
  }
  if (req.body?.content !== undefined) {
    const cleanContent = String(req.body.content).trim();
    if (!cleanContent) return res.status(400).json({ message: "Section content cannot be empty" });
    section.content = cleanContent.slice(0, 5000);
  }
  if (req.body?.order !== undefined) {
    const numOrder = Number(req.body.order);
    if (Number.isFinite(numOrder) && numOrder >= 1) section.order = Math.floor(numOrder);
  }

  doc.updatedBy = req.user?._id || null;
  await doc.save();
  broadcastUpdate(req, doc);
  res.json({ message: "Privacy policy section updated", policy: sortPolicy(doc) });
});

export const deletePrivacyPolicySection = asyncHandler(async (req, res) => {
  const { sectionId } = req.params;
  if (!mongoose.isValidObjectId(sectionId)) {
    return res.status(400).json({ message: "Invalid section ID" });
  }
  const doc = await ensurePrivacyPolicyDocument();
  const section = doc.sections.id(sectionId);
  if (!section) return res.status(404).json({ message: "Privacy policy section not found" });

  section.deleteOne();
  doc.updatedBy = req.user?._id || null;
  await doc.save();
  broadcastUpdate(req, doc);
  res.json({ message: "Privacy policy section removed", policy: sortPolicy(doc) });
});
