import Campaign from "../models/Campaign.js";
import Shop from "../models/Shop.js";
import User from "../models/User.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getBlockedOwnerIds } from "../utils/accountHelpers.js";
import {
  DEFAULT_CLIPS_TOPICS,
  REACTION_TYPES,
  applyTelemetryToSession,
  buildUserProfileVector,
  clamp,
  extractHashtags,
  extractTelemetrySignals,
  getOrCreateSessionState,
  getTotalReactionsCount,
  inferTopicsFromClip,
  normalizeAudioId,
  rankClipsFeed,
} from "../utils/clipsRanking.js";

function resolveSessionKey(req) {
  if (req.user?._id) return `user:${String(req.user._id)}`;
  const headerSid = String(req.get("x-clips-session") || "").trim();
  const cookieSid = String(req.cookies?.ls_clips_sid || "").trim();
  const fallback = String(req.ip || "guest-default");
  const raw = headerSid || cookieSid || fallback;
  return `guest:${raw.slice(0, 80)}`;
}

function serializeClip(clip, rankingItem = null) {
  const id = String(clip._id || clip.id);
  const shopObj = clip.shop && typeof clip.shop === "object" ? clip.shop : null;
  const ownerObj = clip.owner && typeof clip.owner === "object" ? clip.owner : null;

  const reactions = {};
  for (const type of REACTION_TYPES) {
    reactions[type] = Math.max(0, Number(clip.reactions?.[type] || 0));
  }

  const totalLikes = getTotalReactionsCount(clip);
  const shopName = shopObj?.name || clip.shopName || ownerObj?.name || "Local Shop";
  const shopLogo = shopObj?.logo || clip.shopLogo || ownerObj?.avatar || "";
  const verified = shopObj?.verified !== undefined
    ? Boolean(shopObj.verified)
    : clip.verified !== undefined
      ? Boolean(clip.verified)
      : Boolean(ownerObj?.isVerified);

  return {
    id,
    _id: id,
    title: clip.title || "",
    caption: clip.caption || "",
    captionsText: clip.captionsText || "",
    hashtags: extractHashtags(`${clip.title || ""} ${clip.caption || ""}`, clip.hashtags),
    topics: rankingItem?.scoring?.topics || inferTopicsFromClip(clip),
    videoUrl: clip.videoUrl || "",
    posterUrl: clip.posterUrl || "",
    audioTitle: clip.audioTitle || "Original Audio",
    audioId: rankingItem?.scoring?.audioId || normalizeAudioId(clip.audioTitle, clip.audioId, shopName),
    durationMs: Math.max(1000, Number(clip.durationMs || 15000)),
    isOriginal: clip.isOriginal !== false,
    target: clip.target || `Shop: ${shopName}`,
    targetArea: shopObj?.area || clip.targetArea || "সকল এলাকা",
    shopId: shopObj?._id ? String(shopObj._id) : clip.shop ? String(clip.shop) : "",
    shopSlug: shopObj?.slug || "",
    shopName,
    shopLogo,
    verified,
    ownerId: ownerObj?._id ? String(ownerObj._id) : clip.owner ? String(clip.owner) : "",
    views: Math.max(0, Number(clip.impressions || 0)),
    impressions: Math.max(0, Number(clip.impressions || 0)),
    likes: totalLikes,
    reactions,
    shares: Math.max(0, Number(clip.shares || 0)),
    clicks: Math.max(0, Number(clip.clicks || 0)),
    createdAt: clip.createdAt,
    ranking: rankingItem
      ? {
          score: rankingItem.scoring.relevanceScore,
          bucket: rankingItem.bucket,
          isColdStart: rankingItem.scoring.isColdStart,
          isFollowedCreator: rankingItem.scoring.isFollowedCreator,
          cycledReplay: Boolean(rankingItem.cycledReplay),
        }
      : undefined,
  };
}

export const getRankedClipsFeed = asyncHandler(async (req, res) => {
  const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10)));
  const offset = Math.max(0, Number(req.query.cursor || 0));
  const audio = String(req.query.audio || "").trim();
  const hashtag = String(req.query.hashtag || "").trim();
  const topic = String(req.query.topic || "").trim();
  const focusClipId = String(req.query.clip || "").trim();
  const excludeIds = String(req.query.exclude || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const blockedOwnerIds = await getBlockedOwnerIds(User);
  const activeShopIds = await Shop.find({ status: "active", owner: { $nin: blockedOwnerIds } }).distinct("_id");
  const candidates = await Campaign.find({
    status: "active",
    videoUrl: { $exists: true, $ne: "" },
    ...(blockedOwnerIds.length ? { owner: { $nin: blockedOwnerIds } } : {}),
    $or: [{ shop: null }, { shop: { $exists: false } }, { shop: { $in: activeShopIds } }],
  })
    .populate("shop", "name logo verified slug area district")
    .populate("owner", "name avatar isVerified")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const sessionKey = resolveSessionKey(req);
  const sessionState = getOrCreateSessionState(sessionKey);
  const userProfile = buildUserProfileVector(req.user, sessionState, topic ? [topic] : []);

  const ranked = rankClipsFeed(candidates, userProfile, {
    limit: 200,
    excludeIds,
    audioFilter: audio,
    hashtagFilter: hashtag,
  });

  let orderedItems = ranked.items;
  if (focusClipId && offset === 0) {
    const focusIdx = orderedItems.findIndex((entry) => String(entry.clip._id) === focusClipId);
    if (focusIdx > 0) {
      const [pinned] = orderedItems.splice(focusIdx, 1);
      orderedItems.unshift(pinned);
    } else if (focusIdx === -1) {
      const directClip = await Campaign.findOne({ _id: focusClipId, status: "active", videoUrl: { $ne: "" } })
        .populate("shop", "name logo verified slug area district")
        .populate("owner", "name avatar isVerified")
        .lean();
      if (directClip) {
        orderedItems.unshift({
          clip: directClip,
          bucket: "pinned",
          cycledReplay: false,
          scoring: {
            relevanceScore: 100,
            isColdStart: false,
            isFollowedCreator: false,
            topics: inferTopicsFromClip(directClip),
            audioId: normalizeAudioId(directClip.audioTitle, directClip.audioId, directClip.shop?.name || directClip.shopName),
          },
        });
      }
    }
  }

  const pageItems = orderedItems.slice(offset, offset + limit);
  const nextCursor = offset + pageItems.length < orderedItems.length ? offset + pageItems.length : null;

  res.json({
    clips: pageItems.map((item) => serializeClip(item.clip, item)),
    nextCursor,
    hasMore: nextCursor !== null,
    cycledReplay: ranked.cycledReplay,
    totalEligible: ranked.totalEligible,
    availableTopics: DEFAULT_CLIPS_TOPICS,
    algorithmTopics: userProfile.explicitTopics,
    explorationBoostActive: userProfile.explorationBoostActive,
  });
});

export const ingestClipTelemetry = asyncHandler(async (req, res) => {
  const rawEvents = Array.isArray(req.body?.events) ? req.body.events : req.body ? [req.body] : [];
  const events = rawEvents.slice(0, 25);
  const sessionKey = resolveSessionKey(req);

  let sessionState = getOrCreateSessionState(sessionKey);
  const processedIds = [];

  for (const raw of events) {
    const signal = extractTelemetrySignals(raw);
    if (!signal.clipId) continue;

    const clip = await Campaign.findById(signal.clipId).lean();
    if (!clip) continue;

    sessionState = applyTelemetryToSession(sessionKey, signal, clip);

    const incFields = {
      "metrics.totalWatchMs": signal.watchTimeMs,
      "metrics.viewEvents": 1,
    };
    if (signal.completionRate >= 0.7) incFields["metrics.completedCount"] = 1;
    if (signal.replayCount > 0) incFields["metrics.replayCount"] = signal.replayCount;
    if (signal.isFastSkip) incFields["metrics.fastSkipCount"] = 1;
    if (signal.creatorFollowed) incFields["metrics.followCount"] = 1;
    if (signal.explicitFeedback === 1) incFields["metrics.interestedCount"] = 1;
    if (signal.explicitFeedback === -1) incFields["metrics.notInterestedCount"] = 1;
    if (raw.count_impression) incFields.impressions = 1;
    if (signal.engagedShare && raw.increment_share) incFields.shares = 1;

    await Campaign.updateOne({ _id: clip._id }, { $inc: incFields });

    // Logged-in personalization vector update ONLY (never stores reaction/view identity on the clip itself)
    if (req.user) {
      const userDoc = await User.findById(req.user._id);
      if (userDoc) {
        userDoc.clipPreferences = userDoc.clipPreferences || {};
        const topics = inferTopicsFromClip(clip);
        let delta = 0;
        if (signal.explicitFeedback === -1) delta -= 0.35;
        if (signal.isFastSkip) delta -= 0.12;
        if (signal.completionRate >= 0.7) delta += 0.18;
        if (signal.replayCount > 0) delta += 0.22;
        if (signal.engagedShare) delta += 0.25;
        if (signal.creatorFollowed) delta += 0.35;
        if (signal.explicitFeedback === 1) delta += 0.4;

        for (const t of topics) {
          const prev = Number(userDoc.clipPreferences.topicScores?.get(t) || 0);
          userDoc.clipPreferences.topicScores.set(t, clamp(prev + delta, -1, 1));
        }

        const creatorKey = String(clip.shop || clip.owner || "");
        if (creatorKey) {
          const prevCreator = Number(userDoc.clipPreferences.creatorAffinity?.get(creatorKey) || 0);
          userDoc.clipPreferences.creatorAffinity.set(creatorKey, clamp(prevCreator + delta, -1, 1));
        }

        const audioKey = normalizeAudioId(clip.audioTitle, clip.audioId, clip.shopName);
        if (audioKey) {
          const prevAudio = Number(userDoc.clipPreferences.audioAffinity?.get(audioKey) || 0);
          userDoc.clipPreferences.audioAffinity.set(audioKey, clamp(prevAudio + delta * 0.8, -1, 1));
        }

        if (signal.explicitFeedback === -1) {
          const alreadyHidden = (userDoc.clipPreferences.notInterestedClipIds || []).some((id) => String(id) === String(clip._id));
          if (!alreadyHidden) userDoc.clipPreferences.notInterestedClipIds.push(clip._id);
        }

        const recentSeen = (userDoc.clipPreferences.recentSeenClipIds || []).filter((entry) => String(entry.clipId) !== String(clip._id));
        recentSeen.push({ clipId: clip._id, seenAt: new Date() });
        userDoc.clipPreferences.recentSeenClipIds = recentSeen.slice(-250);

        await userDoc.save();
      }
    }

    processedIds.push(signal.clipId);
  }

  res.json({
    ok: true,
    processed: processedIds.length,
    explorationBoostActive: sessionState.consecutiveFastSkips >= 3 || sessionState.explorationBoostUntil > Date.now(),
  });
});

export const submitClipFeedback = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { action, reason = "" } = req.body;
  const clip = await Campaign.findById(id);
  if (!clip) return res.status(404).json({ message: "Clip not found" });

  const sessionKey = resolveSessionKey(req);

  if (action === "interested") {
    clip.metrics = clip.metrics || {};
    clip.metrics.interestedCount = Number(clip.metrics.interestedCount || 0) + 1;
    await clip.save();
    applyTelemetryToSession(sessionKey, extractTelemetrySignals({ clip_id: id, explicit_feedback: 1 }), clip);
    return res.json({ ok: true, action: "interested" });
  }

  if (action === "not_interested") {
    clip.metrics = clip.metrics || {};
    clip.metrics.notInterestedCount = Number(clip.metrics.notInterestedCount || 0) + 1;
    await clip.save();
    applyTelemetryToSession(sessionKey, extractTelemetrySignals({ clip_id: id, explicit_feedback: -1, watch_time_ms: 500 }), clip);

    if (req.user) {
      await User.updateOne(
        { _id: req.user._id },
        { $addToSet: { "clipPreferences.notInterestedClipIds": clip._id } }
      );
    }
    return res.json({ ok: true, action: "not_interested", hidden: true });
  }

  if (action === "report") {
    const cleanReason = String(reason || "Inappropriate content").trim().slice(0, 250);
    clip.reportedCount = Number(clip.reportedCount || 0) + 1;
    const nextReasons = [...(clip.reportReasons || []), cleanReason].slice(-25);
    clip.reportReasons = nextReasons;
    await clip.save();
    return res.json({ ok: true, action: "report", reportedCount: clip.reportedCount });
  }

  return res.status(400).json({ message: "Unsupported feedback action" });
});

export const getClipPreferences = asyncHandler(async (req, res) => {
  const sessionKey = resolveSessionKey(req);
  const sessionState = getOrCreateSessionState(sessionKey);
  const profile = buildUserProfileVector(req.user, sessionState);

  res.json({
    availableTopics: DEFAULT_CLIPS_TOPICS,
    topics: profile.explicitTopics,
    explorationBoostActive: profile.explorationBoostActive,
  });
});

export const updateClipPreferences = asyncHandler(async (req, res) => {
  const topics = Array.isArray(req.body?.topics)
    ? req.body.topics.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 12)
    : [];
  const resetHistory = Boolean(req.body?.resetHistory);

  const sessionKey = resolveSessionKey(req);
  const sessionState = getOrCreateSessionState(sessionKey);
  sessionState.explicitTopics = topics;
  if (resetHistory) {
    sessionState.seenIds.clear();
    sessionState.notInterestedIds.clear();
    sessionState.consecutiveFastSkips = 0;
    sessionState.explorationBoostUntil = 0;
  }

  if (req.user) {
    const update = { $set: { "clipPreferences.topics": topics } };
    if (resetHistory) {
      update.$set["clipPreferences.notInterestedClipIds"] = [];
      update.$set["clipPreferences.recentSeenClipIds"] = [];
    }
    await User.updateOne({ _id: req.user._id }, update);
  }

  res.json({
    ok: true,
    topics,
    availableTopics: DEFAULT_CLIPS_TOPICS,
  });
});

export const getClipsByAudio = asyncHandler(async (req, res) => {
  const { audioId } = req.params;
  const normalizedTarget = normalizeAudioId("", audioId, "");
  const blockedOwnerIds = await getBlockedOwnerIds(User);
  const activeShopIds = await Shop.find({ status: "active", owner: { $nin: blockedOwnerIds } }).distinct("_id");
  const allClips = await Campaign.find({
    status: "active",
    videoUrl: { $exists: true, $ne: "" },
    ...(blockedOwnerIds.length ? { owner: { $nin: blockedOwnerIds } } : {}),
    $or: [{ shop: null }, { shop: { $exists: false } }, { shop: { $in: activeShopIds } }],
  })
    .populate("shop", "name logo verified slug area")
    .populate("owner", "name avatar isVerified")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();

  const matching = allClips.filter((clip) => {
    const id = normalizeAudioId(clip.audioTitle, clip.audioId, clip.shop?.name || clip.shopName);
    return id === normalizedTarget || id === audioId;
  });

  const sampleTitle = matching[0]?.audioTitle || "Original Audio";
  res.json({
    audioId: normalizedTarget || audioId,
    audioTitle: sampleTitle,
    clipCount: matching.length,
    clips: matching.map((clip) => serializeClip(clip)),
  });
});

export const createCreatorClip = asyncHandler(async (req, res) => {
  const {
    title,
    caption = "",
    captionsText = "",
    videoUrl,
    posterUrl = "",
    hashtags = [],
    topics = [],
    audioTitle = "Original Audio",
    audioId = "",
    durationMs = 15000,
    targetArea = "সকল এলাকা",
    shopId,
  } = req.body;

  if (!videoUrl || !String(videoUrl).trim()) {
    return res.status(400).json({ message: "Video file upload is required" });
  }

  const finalTitle = String(title || caption || "New Clip").trim().slice(0, 150);
  let targetShop = null;
  if (shopId) {
    targetShop = await Shop.findOne({ _id: shopId, owner: req.user._id });
  } else {
    targetShop = await Shop.findOne({ owner: req.user._id });
  }

  const creatorName = targetShop?.name || req.user.name || "Creator";
  const parsedHashtags = extractHashtags(`${finalTitle} ${caption}`, hashtags);
  const parsedTopics = inferTopicsFromClip({
    title: finalTitle,
    caption,
    target: `Clip: ${creatorName}`,
    hashtags: parsedHashtags,
    topics,
  });

  const clip = await Campaign.create({
    title: finalTitle,
    target: targetShop ? `Shop: ${targetShop.name}` : `Creator: ${creatorName}`,
    targetArea: targetShop?.area || targetArea,
    radius: "5 km",
    dailyBudget: 0,
    paidDays: 30,
    bonusDays: 0,
    days: 30,
    placements: ["ads_clips"],
    placement: "ads_clips",
    placementLabel: "Clips Feed",
    videoUrl: String(videoUrl).trim(),
    posterUrl: String(posterUrl || "").trim(),
    caption: String(caption || "").trim().slice(0, 500),
    captionsText: String(captionsText || "").trim().slice(0, 2000),
    hashtags: parsedHashtags,
    topics: parsedTopics,
    audioTitle: String(audioTitle || "Original Audio").trim().slice(0, 140),
    audioId: normalizeAudioId(audioTitle, audioId, creatorName),
    durationMs: Math.max(1000, Number(durationMs) || 15000),
    isOriginal: true,
    status: req.user?.role === "admin" ? "active" : "pending",
    impressions: 0,
    clicks: 0,
    likes: 0,
    reactions: { like: 0, love: 0, care: 0, haha: 0, wow: 0, sad: 0, angry: 0 },
    shares: 0,
    shopName: creatorName,
    shopLogo: targetShop?.logo || req.user.avatar || "",
    verified: Boolean(targetShop?.verified || req.user.isVerified),
    owner: req.user._id,
    shop: targetShop?._id,
  });

  const populated = await Campaign.findById(clip._id)
    .populate("shop", "name logo verified slug area")
    .populate("owner", "name avatar isVerified")
    .lean();

  res.status(201).json({
    clip: serializeClip(populated),
  });
});
