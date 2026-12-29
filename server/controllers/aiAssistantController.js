import AiChatSession from "../models/AiChatSession.js";
import Shop from "../models/Shop.js";
import Product from "../models/Product.js";
import Service from "../models/Service.js";
import User from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getBlockedOwnerIds } from "../utils/accountHelpers.js";
import {
  LOCALSPHERE_MASTER_PROMPT,
  generateAiAssistantReply,
  getStarterQuestionsForRole,
} from "../services/aiAssistantEngine.js";

function sanitizeSessionToken(raw) {
  return String(raw || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function resolveSessionFilter(req) {
  if (req.user?._id) {
    return { user: req.user._id };
  }
  const token = sanitizeSessionToken(
    req.get("x-ai-session") || req.query.sessionToken || req.body?.sessionToken
  );
  if (!token || token.length < 6) return null;
  return { user: null, sessionToken: token };
}

async function performLiveMarketplaceSearch(rawQuery) {
  const clean = String(rawQuery || "").trim().slice(0, 60);
  if (clean.length < 2) return null;

  const rx = new RegExp(escapeRegex(clean), "i");
  const blockedIds = await getBlockedOwnerIds(User);
  const activeShopIds = await Shop.find({
    status: "active",
    owner: { $nin: blockedIds },
  }).distinct("_id");

  const [shops, products, services] = await Promise.all([
    Shop.find({
      status: "active",
      owner: { $nin: blockedIds },
      $or: [{ name: rx }, { area: rx }, { district: rx }, { description: rx }],
    })
      .select("_id name slug area district")
      .limit(3)
      .lean(),
    Product.find({
      status: "active",
      shop: { $in: activeShopIds },
      owner: { $nin: blockedIds },
      $or: [{ name: rx }, { description: rx }, { keywords: rx }],
    })
      .select("_id name price discountPrice")
      .limit(3)
      .lean(),
    Service.find({
      status: "active",
      shop: { $in: activeShopIds },
      owner: { $nin: blockedIds },
      $or: [{ name: rx }, { description: rx }, { keywords: rx }],
    })
      .select("_id name price discountPrice")
      .limit(3)
      .lean(),
  ]);

  return { shops, products, services };
}

export const getAiSession = asyncHandler(async (req, res) => {
  const role = req.user?.role || "guest";
  const currentPath = String(req.query.currentPath || "/").slice(0, 120);
  const lang = req.query.lang === "en" ? "en" : "bn";
  const starterQuestions = getStarterQuestionsForRole(role, currentPath, lang);
  const filter = resolveSessionFilter(req);

  let session = null;
  if (filter) {
    session = await AiChatSession.findOne({
      ...filter,
      expiresAt: { $gt: new Date() },
    })
      .sort({ updatedAt: -1 })
      .lean();
  }

  res.json({
    session: session
      ? {
          id: String(session._id),
          roleContext: session.roleContext,
          messages: (session.messages || []).slice(-30),
        }
      : null,
    starterQuestions,
    role,
    masterPromptConfigured: Boolean(LOCALSPHERE_MASTER_PROMPT),
  });
});

export const sendAiMessage = asyncHandler(async (req, res) => {
  const lang = req.body.lang === "en" ? "en" : "bn";
  const message = String(req.body.message || "").trim().slice(0, 1000);
  if (!message) {
    return res.status(400).json({ message: lang === "en" ? "Please enter your question." : "অনুগ্রহ করে আপনার প্রশ্নটি লিখুন।" });
  }

  const role = req.user?.role || "guest";
  const currentPath = String(req.body.currentPath || "/").slice(0, 120);
  const guestToken = sanitizeSessionToken(req.get("x-ai-session") || req.body.sessionToken);

  if (!req.user && (!guestToken || guestToken.length < 6)) {
    return res.status(400).json({ message: "Missing AI chat session token" });
  }

  const filter = req.user?._id
    ? { user: req.user._id }
    : { user: null, sessionToken: guestToken };

  let session = await AiChatSession.findOne({
    ...filter,
    expiresAt: { $gt: new Date() },
  }).sort({ updatedAt: -1 });

  if (!session) {
    session = await AiChatSession.create({
      user: req.user?._id || null,
      sessionToken: req.user?._id ? "" : guestToken,
      roleContext: role,
      messages: [],
    });
  }

  const reply = await generateAiAssistantReply({
    message,
    user: req.user || null,
    currentPath,
    pendingAccountChoice: Boolean(session.pendingAccountChoice),
    liveSearchFn: performLiveMarketplaceSearch,
    lang,
  });

  const now = new Date();
  session.messages.push(
    {
      sender: "user",
      text: message,
      actions: [],
      suggestions: [],
      createdAt: now,
    },
    {
      sender: "assistant",
      text: reply.text,
      actions: reply.actions || [],
      suggestions: reply.suggestions || [],
      createdAt: new Date(now.getTime() + 5),
    }
  );
  if (session.messages.length > 60) {
    session.messages = session.messages.slice(-60);
  }
  session.roleContext = role;
  session.lastIntent = reply.intent || "";
  session.pendingAccountChoice = Boolean(reply.pendingAccountChoice);
  session.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await session.save();

  res.status(201).json({
    session: {
      id: String(session._id),
      roleContext: session.roleContext,
      messages: session.messages.slice(-30),
    },
    reply: {
      sender: "assistant",
      text: reply.text,
      actions: reply.actions || [],
      suggestions: reply.suggestions || [],
      intent: reply.intent,
    },
  });
});

export const clearAiSession = asyncHandler(async (req, res) => {
  const filter = resolveSessionFilter(req);
  if (filter) {
    await AiChatSession.deleteMany(filter);
  }
  res.json({ ok: true });
});
