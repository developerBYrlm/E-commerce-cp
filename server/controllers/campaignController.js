import Campaign from "../models/Campaign.js";
import Shop from "../models/Shop.js";
import User from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { buildCampaignPaymentDetails, getBlockedOwnerIds, normalizePhone } from "../utils/accountHelpers.js";
import {
  REACTION_TYPES,
  extractHashtags,
  getTotalReactionsCount,
  inferTopicsFromClip,
  normalizeAudioId,
} from "../utils/clipsRanking.js";

// Initial seed campaign for Rupayan if none exists
async function ensureSeedCampaign() {
  try {
    const count = await Campaign.countDocuments();
    if (count === 0) {
      const rupayanShop = await Shop.findOne({ name: { $regex: /rupayan/i } });
      const rupayanUser = await User.findOne({ email: { $regex: /rupayan/i } });

      await Campaign.create({
        title: "website create",
        target: rupayanShop ? `Shop: ${rupayanShop.name}` : "Shop: RUPAYAN",
        targetArea: "সকল এলাকা",
        radius: "1 km",
        dailyBudget: 25,
        paidDays: 7,
        bonusDays: 7,
        days: 14,
        placements: ["3d_spotlight", "search_top", "feed_sponsored", "ads_clips"],
        placement: "ads_clips",
        placementLabel: "3D Spotlight + Search Top + Feed + Ads Clips",
        videoUrl: "/uploads/owners/179527447956789439.mp4",
        caption: "Professional website design and full-stack development service.",
        status: "active",
        impressions: 0,
        clicks: 0,
        likes: 0,
        shares: 0,
        spent: 0,
        shopName: rupayanShop?.name || "RUPAYAN",
        shopLogo: rupayanShop?.logo || "",
        verified: true,
        owner: rupayanUser?._id,
        shop: rupayanShop?._id,
      });
      console.log("Seeded initial active video campaign for Rupayan");
    }
  } catch (err) {
    console.error("Error ensuring seed campaign:", err);
  }
}

export const listCampaigns = asyncHandler(async (req, res) => {
  await ensureSeedCampaign();

  const filter = {};
  const isMine = req.query.mine === "true" || req.query.mine === "1" || req.query.scope === "mine";

  if (isMine) {
    if (!req.user) {
      return res.json({ campaigns: [] });
    }
    // Only return campaigns belonging to the authenticated owner
    filter.owner = req.user._id;
  } else if (req.user?.role === "admin" && (req.query.all === "true" || req.query.scope === "all")) {
    // Admin full listing
  } else {
    // Public feeds show all approved active campaigns from active owners (keep banned/rejected shops out)
    const blockedOwnerIds = await getBlockedOwnerIds(User);
    const bannedShopIds = await Shop.find({ status: { $in: ["banned", "rejected"] } }).distinct("_id");
    filter.status = "active";
    if (blockedOwnerIds.length) filter.owner = { $nin: blockedOwnerIds };
    if (bannedShopIds.length) filter.shop = { $nin: bannedShopIds };
  }

  const campaigns = await Campaign.find(filter)
    .populate("shop", "name logo verified slug area district status")
    .sort({ createdAt: -1 })
    .lean();

  res.json({
    campaigns: campaigns.map((c) => {
      const totalDays = Number(c.days || 7);
      const startRef = c.startedAt || (c.status === "active" ? c.createdAt : null);
      const endRef = c.endsAt || (startRef ? new Date(new Date(startRef).getTime() + totalDays * 86400000) : null);
      const daysRunning = startRef ? Math.max(0, Math.floor((Date.now() - new Date(startRef).getTime()) / 86400000)) : 0;
      const daysRemaining = endRef ? Math.max(0, Math.ceil((new Date(endRef).getTime() - Date.now()) / 86400000)) : totalDays;
      return {
      ...c,
      id: String(c._id),
      _id: String(c._id),
      startedAt: startRef,
      endsAt: endRef,
      daysRunning,
      daysRemaining,
      shopId: c.shop?._id ? String(c.shop._id) : c.shop ? String(c.shop) : "",
      shopSlug: c.shop?.slug || "",
      shopArea: c.shop?.area || c.targetArea || "",
      verified: c.shop?.verified !== undefined ? c.shop.verified : c.verified !== false,
      shopName: c.shop?.name || c.shopName || "Local Shop",
      shopLogo: c.shop?.logo || c.shopLogo || "",
      likes: getTotalReactionsCount(c),
      reactions: {
        like: Number(c.reactions?.like || 0),
        love: Number(c.reactions?.love || 0),
        care: Number(c.reactions?.care || 0),
        haha: Number(c.reactions?.haha || 0),
        wow: Number(c.reactions?.wow || 0),
        sad: Number(c.reactions?.sad || 0),
        angry: Number(c.reactions?.angry || 0),
      },
      hashtags: extractHashtags(`${c.title || ""} ${c.caption || ""}`, c.hashtags),
      topics: inferTopicsFromClip(c),
      audioTitle: c.audioTitle || "Original Audio",
      audioId: normalizeAudioId(c.audioTitle, c.audioId, c.shop?.name || c.shopName),
    };
    }),
  });
});

export const createCampaign = asyncHandler(async (req, res) => {
  const {
    title,
    target,
    targetArea = "সকল এলাকা",
    radius = "1 km",
    dailyBudget = 25,
    paidDays = 7,
    bonusDays = 0,
    days = 7,
    placements = ["ads_clips"],
    placementLabel = "Ads Clips",
    videoUrl = "",
    posterUrl = "",
    caption = "",
    captionsText = "",
    hashtags = [],
    topics = [],
    audioTitle = "Original Audio",
    audioId = "",
    durationMs = 15000,
    isOriginal = true,
    shopId,
    paymentAmount,
    paymentMethod = "bkash",
    paymentNumber = "",
    transactionId = "",
  } = req.body;

  if (!title || !target) {
    return res.status(400).json({ message: "Campaign title and target are required" });
  }

  let shopName = "Local Shop";
  let shopLogo = "";
  let isVerified = true;
  let targetShop = null;

  if (shopId) {
    targetShop = await Shop.findOne({ _id: shopId, owner: req.user?._id });
    if (!targetShop && req.user?.role === "admin") {
      targetShop = await Shop.findById(shopId);
    }
  } else {
    // Try to find user's shop
    targetShop = await Shop.findOne({ owner: req.user?._id });
  }

  if (targetShop) {
    shopName = targetShop.name;
    shopLogo = targetShop.logo || "";
    isVerified = targetShop.verified;
  } else if (req.user) {
    shopName = req.user.name || "Local Shop";
    isVerified = req.user.isVerified || false;
  }

  const parsedHashtags = extractHashtags(`${title} ${caption}`, hashtags);
  const parsedTopics = inferTopicsFromClip({ title, caption, target, hashtags: parsedHashtags, topics });
  const normalizedAudio = normalizeAudioId(audioTitle, audioId, shopName);
  const isOwnerSubmission = req.user?.role !== "admin";
  const totalDays = Number(days) || (Number(paidDays) || 7) + (Number(bonusDays) || 0);
  const now = new Date();
  const paidDaysNum = Math.max(1, Number(paidDays) || 7);
  const dailyBudgetNum = Math.max(0, Number(dailyBudget) || 25);

  const cleanedPayNum = normalizePhone(paymentNumber) || String(paymentNumber || "").trim();
  if (isOwnerSubmission && paymentNumber && cleanedPayNum.length < 7) {
    return res.status(400).json({ message: "Provide a valid payment mobile or account number" });
  }
  const expectedAmount =
    paymentAmount !== undefined && paymentAmount !== null && Number.isFinite(Number(paymentAmount))
      ? Math.max(0, Number(paymentAmount))
      : dailyBudgetNum * paidDaysNum;
  if (isOwnerSubmission && expectedAmount > 0 && !cleanedPayNum) {
    return res.status(400).json({
      message: "Payment mobile number is required to submit a paid ad campaign",
    });
  }

  const paymentMeta = buildCampaignPaymentDetails({
    dailyBudget: dailyBudgetNum,
    paidDays: paidDaysNum,
    paymentAmount: expectedAmount,
    paymentMethod: isOwnerSubmission ? paymentMethod : paymentMethod || "admin_assigned",
    paymentNumber: cleanedPayNum || req.user?.phone || (isOwnerSubmission ? "" : "Admin Panel"),
    transactionId,
    paidAt: now,
    assignedByAdmin: !isOwnerSubmission,
  });

  const campaign = await Campaign.create({
    title,
    target,
    targetArea,
    radius,
    dailyBudget: dailyBudgetNum,
    paidDays: paidDaysNum,
    bonusDays: Number(bonusDays) || 0,
    days: totalDays,
    placements: Array.isArray(placements) ? placements : [placements],
    placement: Array.isArray(placements) && placements[0] ? placements[0] : "ads_clips",
    placementLabel,
    videoUrl,
    posterUrl,
    caption,
    captionsText,
    hashtags: parsedHashtags,
    topics: parsedTopics,
    audioTitle: String(audioTitle || "Original Audio").trim().slice(0, 140),
    audioId: normalizedAudio,
    durationMs: Math.max(1000, Number(durationMs) || 15000),
    isOriginal: isOriginal !== false,
    status: isOwnerSubmission ? "pending" : "active",
    startedAt: isOwnerSubmission ? null : now,
    endsAt: isOwnerSubmission ? null : new Date(now.getTime() + totalDays * 86400000),
    impressions: 0,
    clicks: 0,
    likes: 0,
    reactions: { like: 0, love: 0, care: 0, haha: 0, wow: 0, sad: 0, angry: 0 },
    shares: 0,
    spent: 0,
    ...paymentMeta,
    shopName,
    shopLogo,
    verified: isVerified,
    owner: req.user?._id,
    shop: targetShop?._id,
  });

  res.status(201).json({
    campaign: {
      ...campaign.toObject(),
      id: String(campaign._id),
    },
  });
});

export const recordInteraction = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { action, reactionType, prevReactionType } = req.body;

  // Anonymous & logged-in aggregate counters only — NEVER store or trace who viewed/reacted
  const incUpdate = {};
  if (action === "view") {
    incUpdate.impressions = 1;
  } else if (action === "like") {
    const rType = REACTION_TYPES.includes(reactionType) ? reactionType : "like";
    incUpdate.likes = 1;
    incUpdate[`reactions.${rType}`] = 1;
  } else if (action === "unlike") {
    const rType = REACTION_TYPES.includes(reactionType) ? reactionType : "like";
    incUpdate.likes = -1;
    incUpdate[`reactions.${rType}`] = -1;
  } else if (action === "react") {
    const nextType = REACTION_TYPES.includes(reactionType) ? reactionType : "like";
    const prevType = REACTION_TYPES.includes(prevReactionType) ? prevReactionType : null;
    if (prevType && prevType === nextType) {
      incUpdate.likes = -1;
      incUpdate[`reactions.${prevType}`] = -1;
    } else if (prevType) {
      incUpdate[`reactions.${prevType}`] = -1;
      incUpdate[`reactions.${nextType}`] = 1;
    } else {
      incUpdate.likes = 1;
      incUpdate[`reactions.${nextType}`] = 1;
    }
  } else if (action === "unreact") {
    const prevType = REACTION_TYPES.includes(prevReactionType || reactionType) ? (prevReactionType || reactionType) : "like";
    incUpdate.likes = -1;
    incUpdate[`reactions.${prevType}`] = -1;
  } else if (action === "share") {
    incUpdate.shares = 1;
  } else if (action === "click") {
    incUpdate.clicks = 1;
  } else {
    return res.status(400).json({ message: "Invalid action" });
  }

  const campaign = await Campaign.findByIdAndUpdate(id, { $inc: incUpdate }, { new: true });
  if (!campaign) {
    return res.status(404).json({ message: "Campaign not found" });
  }

  // Normalize non-negative reaction counters and sync total likes
  let changedClamp = false;
  if (!campaign.reactions || typeof campaign.reactions !== "object") {
    campaign.reactions = {};
  }
  const normalizedReactions = {};
  for (const type of REACTION_TYPES) {
    const val = Math.max(0, Number(campaign.reactions?.[type] || 0));
    if (val !== Number(campaign.reactions?.[type] || 0)) {
      campaign.reactions[type] = val;
      changedClamp = true;
    }
    normalizedReactions[type] = val;
  }
  const reactionSum = Object.values(normalizedReactions).reduce((a, b) => a + b, 0);
  const clampedLikes = Math.max(0, Math.max(reactionSum, Number(campaign.likes || 0)));
  if (clampedLikes !== campaign.likes) {
    campaign.likes = clampedLikes;
    changedClamp = true;
  }
  if (changedClamp) {
    campaign.markModified("reactions");
    await campaign.save();
  }

  res.json({
    id: String(campaign._id),
    impressions: Number(campaign.impressions || 0),
    likes: Number(campaign.likes || 0),
    reactions: normalizedReactions,
    shares: Number(campaign.shares || 0),
    clicks: Number(campaign.clicks || 0),
  });
});

export const updateCampaign = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { title, name, caption, targetArea, dailyBudget } = req.body;
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    return res.status(404).json({ message: "Campaign not found" });
  }

  // Strict ownership check: Owner can only edit their own campaigns, unless admin
  if (req.user?.role !== "admin" && (!campaign.owner || String(campaign.owner) !== String(req.user?._id))) {
    return res.status(403).json({ message: "You can only edit your own campaigns" });
  }

  if (title) campaign.title = title.trim();
  if (name) campaign.title = name.trim();
  if (caption !== undefined) campaign.caption = caption.trim();
  if (targetArea) campaign.targetArea = targetArea;
  if (dailyBudget) campaign.dailyBudget = Number(dailyBudget);

  await campaign.save();

  res.json({
    campaign: {
      ...campaign.toObject(),
      id: String(campaign._id),
      _id: String(campaign._id),
      name: campaign.title,
    },
  });
});

export const updateCampaignStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    return res.status(404).json({ message: "Campaign not found" });
  }

  // Strict ownership check: Owner can only toggle their own campaigns, unless admin
  if (req.user?.role !== "admin" && (!campaign.owner || String(campaign.owner) !== String(req.user?._id))) {
    return res.status(403).json({ message: "You can only manage your own campaigns" });
  }
  if (req.user?.role !== "admin" && ["pending", "banned", "rejected"].includes(campaign.status)) {
    return res.status(403).json({ message: "Campaign is under review or restricted by admin" });
  }

  campaign.status = campaign.status === "active" ? "paused" : "active";
  await campaign.save();

  res.json({ campaign: { ...campaign.toObject(), id: String(campaign._id), _id: String(campaign._id) } });
});

export const deleteCampaign = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const campaign = await Campaign.findById(id);
  if (!campaign) {
    return res.status(404).json({ message: "Campaign not found" });
  }

  // Strict ownership check: Owner can only delete their own campaigns, unless admin
  if (req.user?.role !== "admin" && (!campaign.owner || String(campaign.owner) !== String(req.user?._id))) {
    return res.status(403).json({ message: "You can only delete your own campaigns" });
  }

  await Campaign.findByIdAndDelete(id);

  res.json({ message: "Campaign deleted successfully", id });
});
