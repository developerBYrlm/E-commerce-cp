/**
 * 4-Stage Meta-Style Clips Ranking & Session Adaptation Engine.
 * Strictly excludes comments and save/bookmark signals; supports both
 * authenticated users and anonymous guest visitors without storing identity
 * on aggregate views or reactions.
 */

export const REACTION_TYPES = ["like", "love", "care", "haha", "wow", "sad", "angry"];

export const DEFAULT_CLIPS_TOPICS = [
  "Local Shops",
  "Fashion & Style",
  "Electronics & Gadgets",
  "Food & Dining",
  "Home & Living",
  "Beauty & Care",
  "Services & Repairs",
  "Deals & Launches",
];

const TOPIC_KEYWORDS = {
  "Local Shops": ["shop", "store", "boutique", "local", "market", "showroom", "company", "my copmpany"],
  "Fashion & Style": ["fashion", "PanJabi", "saree", "dress", "shirt", "shoe", "style", "apparel", "cloth", "kurti"],
  "Electronics & Gadgets": ["website", "tech", "phone", "laptop", "tv", "smart", "gadget", "mobile", "pc", "software"],
  "Food & Dining": ["food", "cafe", "coffee", "bakery", "burger", "pizza", "biryani", "Sweet", "restaurant"],
  "Home & Living": ["home", "furniture", "decor", "sofa", "kitchen", "bed", "flat", "housing", "estate"],
  "Beauty & Care": ["salon", "skin", "beauty", "makeup", "perfume", "spa", "hair", "care"],
  "Services & Repairs": ["repair", "service", "website", "create", "design", "plumb", "ac", "clean", "tutor"],
  "Deals & Launches": ["offer", "discount", "sale", "deal", "launch", "new", "promo", "eid", "bonus"],
};

const MAX_SESSION_CACHE_SIZE = 5000;
const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

/** In-memory Redis-compatible session cache for real-time seen dedup and live scoring. */
const sessionStore = new Map();

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

export function slugifyAudio(value = "") {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

export function normalizeAudioId(audioTitle = "", audioId = "", shopName = "") {
  if (audioId && String(audioId).trim()) return slugifyAudio(audioId);
  const title = String(audioTitle || "").trim();
  if (!title || title.toLowerCase() === "original audio") {
    const ownerSlug = slugifyAudio(shopName || "creator");
    return `original-${ownerSlug || "clip"}`;
  }
  return `audio-${slugifyAudio(title) || "track"}`;
}

export function extractHashtags(text = "", explicitTags = []) {
  const collected = new Set();
  for (const tag of explicitTags || []) {
    const clean = String(tag || "").replace(/^#+/, "").trim().toLowerCase();
    if (clean) collected.add(clean);
  }
  const matches = String(text || "").match(/#([\p{L}\p{N}_-]{2,40})/gu) || [];
  for (const m of matches) {
    const clean = m.replace(/^#+/, "").toLowerCase();
    if (clean) collected.add(clean);
  }
  return [...collected].slice(0, 12);
}

export function inferTopicsFromClip(clip = {}) {
  const topics = new Set();
  for (const t of clip.topics || []) {
    if (String(t || "").trim()) topics.add(String(t).trim());
  }
  if (topics.size > 0) return [...topics];

  const haystack = `${clip.title || ""} ${clip.caption || ""} ${clip.target || ""} ${(clip.hashtags || []).join(" ")}`.toLowerCase();
  for (const [topic, keywords] of Object.entries(TOPIC_KEYWORDS)) {
    if (keywords.some((kw) => haystack.includes(kw.toLowerCase()))) {
      topics.add(topic);
    }
  }
  if (topics.size === 0) topics.add("Local Shops");
  return [...topics];
}

export function getTotalReactionsCount(clip = {}) {
  const r = clip.reactions || {};
  const breakdownSum = REACTION_TYPES.reduce((sum, type) => sum + Math.max(0, Number(r[type] || 0)), 0);
  const rawLikes = Math.max(0, Number(clip.likes || 0));
  return Math.max(breakdownSum, rawLikes);
}

function createEmptySessionState(sessionKey) {
  return {
    key: sessionKey,
    seenIds: new Set(),
    notInterestedIds: new Set(),
    notInterestedCreators: new Set(),
    topicBoosts: new Map(),
    creatorBoosts: new Map(),
    audioBoosts: new Map(),
    explicitTopics: [],
    consecutiveFastSkips: 0,
    explorationBoostUntil: 0,
    lastActiveAt: Date.now(),
  };
}

export function getOrCreateSessionState(sessionKey = "guest:default") {
  const key = String(sessionKey || "guest:default").slice(0, 120);
  const now = Date.now();
  let entry = sessionStore.get(key);
  if (entry && now - entry.lastActiveAt > SESSION_TTL_MS) {
    sessionStore.delete(key);
    entry = null;
  }
  if (!entry) {
    if (sessionStore.size >= MAX_SESSION_CACHE_SIZE) {
      const oldestKey = sessionStore.keys().next().value;
      if (oldestKey) sessionStore.delete(oldestKey);
    }
    entry = createEmptySessionState(key);
    sessionStore.set(key, entry);
  }
  entry.lastActiveAt = now;
  return entry;
}

export function clearSessionStoreForTests() {
  sessionStore.clear();
}

export function cosineSimilarity(vecA = {}, vecB = {}) {
  const keysA = Object.keys(vecA);
  if (keysA.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const k of keysA) {
    const va = Number(vecA[k] || 0);
    normA += va * va;
    if (vecB[k]) dot += va * Number(vecB[k] || 0);
  }
  for (const k of Object.keys(vecB)) {
    const vb = Number(vecB[k] || 0);
    normB += vb * vb;
  }
  if (normA <= 0 || normB <= 0) return 0;
  return clamp(dot / (Math.sqrt(normA) * Math.sqrt(normB)), 0, 1);
}

export function explicitTopicMatch(userTopics = [], clipTopics = []) {
  if (!userTopics.length || !clipTopics.length) return 0;
  const normalizedUser = new Set(userTopics.map((t) => String(t).trim().toLowerCase()));
  const hits = clipTopics.filter((t) => normalizedUser.has(String(t).trim().toLowerCase())).length;
  return clamp(hits / Math.min(2, normalizedUser.size), 0, 1);
}

function buildMapObject(source) {
  if (!source) return {};
  if (source instanceof Map) return Object.fromEntries(source.entries());
  return { ...source };
}

/**
 * Merges DB persisted user preferences with the volatile in-memory session cache.
 */
export function buildUserProfileVector(user = null, sessionState = null, queryTopics = []) {
  const prefs = user?.clipPreferences || {};
  const topicVector = buildMapObject(prefs.topicScores);
  const creatorAffinity = buildMapObject(prefs.creatorAffinity);
  const audioAffinity = buildMapObject(prefs.audioAffinity);

  const explicitSet = new Set([
    ...(prefs.topics || []),
    ...(sessionState?.explicitTopics || []),
    ...(queryTopics || []),
  ].map((t) => String(t || "").trim()).filter(Boolean));

  for (const topic of explicitSet) {
    topicVector[topic] = Math.max(Number(topicVector[topic] || 0), 0.75);
  }

  if (sessionState) {
    for (const [k, v] of sessionState.topicBoosts.entries()) {
      topicVector[k] = clamp(Number(topicVector[k] || 0) + v, -1, 1);
    }
    for (const [k, v] of sessionState.creatorBoosts.entries()) {
      creatorAffinity[k] = clamp(Number(creatorAffinity[k] || 0) + v, -1, 1);
    }
    for (const [k, v] of sessionState.audioBoosts.entries()) {
      audioAffinity[k] = clamp(Number(audioAffinity[k] || 0) + v, -1, 1);
    }
  }

  const followedCreatorSet = new Set(
    (user?.following || []).map((id) => String(id))
  );

  const blockedCreators = new Set([
    ...(prefs.blockedCreators || []).map((id) => String(id)),
    ...(sessionState?.notInterestedCreators || []),
  ]);

  const notInterestedIds = new Set([
    ...(prefs.notInterestedClipIds || []).map((id) => String(id)),
    ...(sessionState?.notInterestedIds || []),
  ]);

  const recentCutOff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const seenIds = new Set([
    ...(sessionState?.seenIds || []),
    ...(prefs.recentSeenClipIds || [])
      .filter((entry) => !entry.seenAt || new Date(entry.seenAt).getTime() >= recentCutOff)
      .map((entry) => String(entry.clipId || entry._id || entry)),
  ]);

  return {
    topicVector,
    creatorAffinity,
    audioAffinity,
    explicitTopics: [...explicitSet],
    followedCreatorSet,
    blockedCreators,
    notInterestedIds,
    seenIds,
    explorationBoostActive: Boolean(
      sessionState &&
      (sessionState.consecutiveFastSkips >= 3 || sessionState.explorationBoostUntil > Date.now())
    ),
  };
}

/**
 * Stage 2: Extract normalized telemetry signals from a client batch event.
 */
export function extractTelemetrySignals(event = {}) {
  const videoDurationMs = Math.max(1000, Number(event.video_duration_ms || event.videoDurationMs || 15000));
  const watchTimeMs = Math.max(0, Number(event.watch_time_ms ?? event.watchTimeMs ?? 0));
  const completionRate = clamp(
    event.completion_rate !== undefined ? Number(event.completion_rate) : watchTimeMs / videoDurationMs,
    0,
    1
  );
  const replayCount = Math.max(
    0,
    Math.floor(event.replay_count !== undefined ? Number(event.replay_count) : watchTimeMs / videoDurationMs)
  );
  const isFastSkip = Boolean(
    event.is_fast_skip !== undefined
      ? event.is_fast_skip
      : watchTimeMs > 0 && watchTimeMs < 2000 && completionRate < 0.15
  );

  return {
    clipId: String(event.clip_id || event.clipId || ""),
    watchTimeMs,
    videoDurationMs,
    completionRate,
    replayCount,
    isFastSkip,
    engagedLike: Boolean(event.engaged_like || event.reaction_type),
    reactionType: REACTION_TYPES.includes(event.reaction_type) ? event.reaction_type : null,
    engagedShare: Boolean(event.engaged_share),
    creatorFollowed: Boolean(event.creator_followed),
    profileVisited: Boolean(event.profile_visited),
    explicitFeedback: [-1, 0, 1].includes(Number(event.explicit_feedback)) ? Number(event.explicit_feedback) : 0,
    explicitTopicTags: Array.isArray(event.explicit_topic_tags) ? event.explicit_topic_tags.slice(0, 10) : [],
  };
}

/**
 * Updates live in-memory session vector immediately for Stage 4 adaptation.
 */
export function applyTelemetryToSession(sessionKey, signal, clip = null) {
  const state = getOrCreateSessionState(sessionKey);
  if (signal.clipId) state.seenIds.add(signal.clipId);

  if (signal.explicitTopicTags.length > 0) {
    state.explicitTopics = [...new Set([...state.explicitTopics, ...signal.explicitTopicTags])];
  }

  if (!clip) return state;

  const topics = inferTopicsFromClip(clip);
  const creatorKey = String(clip.shop?._id || clip.shop || clip.owner?._id || clip.owner || "");
  const audioKey = normalizeAudioId(clip.audioTitle, clip.audioId, clip.shopName);

  let topicDelta = 0;
  let creatorDelta = 0;
  let audioDelta = 0;

  if (signal.explicitFeedback === -1) {
    state.notInterestedIds.add(String(clip._id || clip.id || signal.clipId));
    state.consecutiveFastSkips += 1;
    if (state.consecutiveFastSkips >= 3) {
      state.explorationBoostUntil = Date.now() + 3 * 60 * 1000;
    }
    topicDelta -= 0.45;
    creatorDelta -= 0.65;
    audioDelta -= 0.30;
  } else if (signal.isFastSkip) {
    state.consecutiveFastSkips += 1;
    topicDelta -= 0.15;
    creatorDelta -= 0.20;
    if (state.consecutiveFastSkips >= 3) {
      state.explorationBoostUntil = Date.now() + 3 * 60 * 1000;
    }
  } else if (signal.completionRate > 0.35 || signal.engagedLike || signal.engagedShare || signal.explicitFeedback === 1) {
    state.consecutiveFastSkips = 0;
  }

  if (signal.completionRate >= 0.70) {
    topicDelta += 0.20;
    creatorDelta += 0.20;
  }
  if (signal.replayCount >= 1) {
    topicDelta += 0.25;
    creatorDelta += 0.25;
    audioDelta += 0.18;
  }
  if (signal.engagedLike) {
    topicDelta += 0.15;
    creatorDelta += 0.18;
    audioDelta += 0.12;
  }
  if (signal.engagedShare) {
    topicDelta += 0.30;
    creatorDelta += 0.30;
  }
  if (signal.creatorFollowed) {
    creatorDelta += 0.55;
    topicDelta += 0.20;
  }
  if (signal.explicitFeedback === 1) {
    topicDelta += 0.45;
    creatorDelta += 0.40;
  }

  for (const t of topics) {
    const prev = state.topicBoosts.get(t) || 0;
    state.topicBoosts.set(t, clamp(prev + topicDelta, -1, 1));
  }
  if (creatorKey) {
    const prev = state.creatorBoosts.get(creatorKey) || 0;
    state.creatorBoosts.set(creatorKey, clamp(prev + creatorDelta, -1, 1));
  }
  if (audioKey) {
    const prev = state.audioBoosts.get(audioKey) || 0;
    state.audioBoosts.set(audioKey, clamp(prev + audioDelta, -1, 1));
  }

  return state;
}

/**
 * Stage 3: Multi-Task Prediction & Relevance Scoring Formula.
 * Comments & Saves are strictly omitted and weight is carried by completion, replays, shares, and affinity.
 */
export function scoreClipCandidate(clip, userProfile, { audioUsageCounts = {}, nowMs = Date.now(), bucket = "unconnected" } = {}) {
  const views = Math.max(1, Number(clip.impressions || clip.metrics?.viewEvents || 0));
  const durationMs = Math.max(1000, Number(clip.durationMs || 15000));
  const metricViews = Number(clip.metrics?.viewEvents || 0);
  const avgCompletion = metricViews > 0
    ? clamp((Number(clip.metrics.totalWatchMs || 0) / metricViews) / durationMs, 0, 1)
    : 0.48; // Neutral warm prior for legacy campaigns before first telemetry batch

  const completionBonus = avgCompletion > 0.70 ? 0.5 : 0;
  const avgReplayRate = clamp(Number(clip.metrics?.replayCount || 0) / views, 0, 2);
  const totalReactions = getTotalReactionsCount(clip);
  const shareRate = clamp(Number(clip.shares || 0) / views, 0, 1);
  const likeRate = clamp(totalReactions / views, 0, 1);
  const followRate = clamp(Number(clip.metrics?.followCount || 0) / views, 0, 1);
  const fastSkipRate = clamp(Number(clip.metrics?.fastSkipCount || 0) / views, 0, 1);
  const hideRate = clamp(Number(clip.metrics?.notInterestedCount || 0) / views, 0, 1);

  const baseEngagementScore =
    (3.5 * avgCompletion + completionBonus)
    + (4.0 * avgReplayRate)
    + (5.0 * shareRate)
    + (1.5 * likeRate)
    + (3.0 * followRate)
    - (4.5 * fastSkipRate)
    - (6.0 * hideRate);

  const clipTopics = inferTopicsFromClip(clip);
  const clipTopicVector = Object.fromEntries(clipTopics.map((t) => [t, 1 / Math.sqrt(clipTopics.length)]));

  const creatorKey = String(clip.shop?._id || clip.shop || clip.owner?._id || clip.owner || "");
  const audioKey = normalizeAudioId(clip.audioTitle, clip.audioId, clip.shopName);

  const topicCosine = cosineSimilarity(userProfile.topicVector || {}, clipTopicVector);
  const isFollowedCreator = Boolean(
    userProfile.followedCreatorSet?.has(String(clip.shop?._id || clip.shop || "")) ||
    userProfile.followedCreatorSet?.has(String(clip.owner?._id || clip.owner || ""))
  );
  const creatorAffinityRaw = Number(userProfile.creatorAffinity?.[creatorKey] || 0);
  const creatorAff = clamp(isFollowedCreator ? Math.max(0.6, creatorAffinityRaw) : creatorAffinityRaw, -1, 1);
  const audioAff = clamp(Number(userProfile.audioAffinity?.[audioKey] || 0), -1, 1);
  const explicitMatch = explicitTopicMatch(userProfile.explicitTopics || [], clipTopics);

  const personalizationAffinity =
    (0.40 * topicCosine)
    + (0.25 * creatorAff)
    + (0.15 * audioAff)
    + (0.20 * explicitMatch);

  const ageHours = Math.max(0, (nowMs - new Date(clip.createdAt || nowMs).getTime()) / (1000 * 60 * 60));
  const originalityMultiplier = clip.isOriginal === false ? 0.85 : 1.25;
  const audioCount = Number(audioUsageCounts[audioKey] || 1);
  const trendingAudioMultiplier = audioCount >= 2 ? clamp(1 + (audioCount - 1) * 0.05, 1, 1.2) : 1.0;
  const isColdStart = ageHours < 48 && views < 500;
  const coldStartMultiplier = isColdStart ? clamp(1.35 - (views / 500) * 0.35, 1.0, 1.35) : 1.0;
  const timeDecay = 1 / Math.pow(1 + ageHours / 24, 1.2);

  // Combine engagement (0.45) + scaled affinity (0.55)
  const rawComposite = (Math.max(0.05, baseEngagementScore) * 0.45) + (personalizationAffinity * 5.0 * 0.55);
  let relevanceScore = rawComposite * originalityMultiplier * trendingAudioMultiplier * coldStartMultiplier * timeDecay;

  if (isFollowedCreator && bucket === "connected") {
    relevanceScore *= 1.15;
  }
  if (userProfile.explorationBoostActive && bucket === "exploration") {
    relevanceScore *= 1.35;
  }

  return {
    relevanceScore: Number(relevanceScore.toFixed(4)),
    baseEngagementScore: Number(baseEngagementScore.toFixed(4)),
    personalizationAffinity: Number(personalizationAffinity.toFixed(4)),
    multipliers: {
      originality: originalityMultiplier,
      trendingAudio: trendingAudioMultiplier,
      coldStart: Number(coldStartMultiplier.toFixed(3)),
      timeDecay: Number(timeDecay.toFixed(3)),
    },
    isColdStart,
    isFollowedCreator,
    topics: clipTopics,
    audioId: audioKey,
  };
}

/**
 * Stage 1 + Stage 4: Pool assembly (25% Connected / 55% Unconnected / 20% Exploration)
 * followed by diversity-constrained re-ranking.
 */
export function rankClipsFeed(clips = [], userProfile = {}, { limit = 12, excludeIds = [], audioFilter = "", hashtagFilter = "", nowMs = Date.now() } = {}) {
  const excludedSet = new Set([
    ...(excludeIds || []).map((id) => String(id)),
    ...(userProfile.notInterestedIds || []),
  ]);

  const normalizedAudioFilter = audioFilter ? slugifyAudio(audioFilter) : "";
  const normalizedHashtagFilter = hashtagFilter ? String(hashtagFilter).replace(/^#+/, "").toLowerCase().trim() : "";

  const baseFiltered = (clips || []).filter((clip) => {
    if (!clip || !clip.videoUrl || clip.status !== "active") return false;
    const id = String(clip._id || clip.id);
    if (excludedSet.has(id)) return false;
    const ownerId = String(clip.owner?._id || clip.owner || "");
    const shopId = String(clip.shop?._id || clip.shop || "");
    if (userProfile.blockedCreators?.has(ownerId) || userProfile.blockedCreators?.has(shopId)) return false;

    if (normalizedAudioFilter) {
      const clipAudio = normalizeAudioId(clip.audioTitle, clip.audioId, clip.shopName);
      if (clipAudio !== normalizedAudioFilter && slugifyAudio(clip.audioTitle || "") !== normalizedAudioFilter) return false;
    }
    if (normalizedHashtagFilter) {
      const tags = extractHashtags(`${clip.title || ""} ${clip.caption || ""}`, clip.hashtags);
      if (!tags.includes(normalizedHashtagFilter)) return false;
    }
    return true;
  });

  // Prefer unseen items first; gracefully cycle if user watched all available active clips
  const unseen = baseFiltered.filter((clip) => !userProfile.seenIds?.has(String(clip._id || clip.id)));
  const pool = unseen.length > 0 ? unseen : baseFiltered;
  const cycledReplay = unseen.length === 0 && baseFiltered.length > 0;

  // Build audio usage frequencies across the pool for TrendingAudioMultiplier
  const audioUsageCounts = {};
  for (const clip of pool) {
    const key = normalizeAudioId(clip.audioTitle, clip.audioId, clip.shopName);
    audioUsageCounts[key] = (audioUsageCounts[key] || 0) + 1;
  }

  // Classify each candidate into Connected (~25%), Exploration (~20%), or Unconnected Interest (~55%)
  const classified = pool.map((clip) => {
    const shopId = String(clip.shop?._id || clip.shop || "");
    const ownerId = String(clip.owner?._id || clip.owner || "");
    const isConnected = Boolean(userProfile.followedCreatorSet?.has(shopId) || userProfile.followedCreatorSet?.has(ownerId));
    const ageHours = Math.max(0, (nowMs - new Date(clip.createdAt || nowMs).getTime()) / (1000 * 60 * 60));
    const views = Number(clip.impressions || 0);
    const isExploration = !isConnected && (ageHours < 48 || views < 100);
    const bucket = isConnected ? "connected" : isExploration ? "exploration" : "unconnected";
    const scoring = scoreClipCandidate(clip, userProfile, { audioUsageCounts, nowMs, bucket });

    return {
      clip,
      bucket,
      scoring,
      cycledReplay,
    };
  });

  const connectedBucket = classified.filter((c) => c.bucket === "connected").sort((a, b) => b.scoring.relevanceScore - a.scoring.relevanceScore);
  const unconnectedBucket = classified.filter((c) => c.bucket === "unconnected").sort((a, b) => b.scoring.relevanceScore - a.scoring.relevanceScore);
  const explorationBucket = classified.filter((c) => c.bucket === "exploration").sort((a, b) => b.scoring.relevanceScore - a.scoring.relevanceScore);

  const targetCount = Math.min(limit, classified.length);
  const connectedQuota = Math.round(targetCount * 0.25);
  const explorationQuota = Math.round(targetCount * 0.20);
  const unconnectedQuota = Math.max(0, targetCount - connectedQuota - explorationQuota);

  const selected = [];
  const selectedIds = new Set();
  const pullFrom = (arr, count) => {
    for (const item of arr) {
      if (selected.length >= targetCount || count <= 0) break;
      const id = String(item.clip._id || item.clip.id);
      if (selectedIds.has(id)) continue;
      selected.push(item);
      selectedIds.add(id);
      count -= 1;
    }
  };

  pullFrom(connectedBucket, connectedQuota);
  pullFrom(unconnectedBucket, unconnectedQuota);
  pullFrom(explorationBucket, explorationQuota);

  // Backfill remaining slots up to targetCount from highest-scoring remaining items
  const allRemaining = [...classified].sort((a, b) => b.scoring.relevanceScore - a.scoring.relevanceScore);
  pullFrom(allRemaining, targetCount - selected.length);

  // Stage 4: Diversity Re-Ranking (no back-to-back same creator/audio, avoid 3+ consecutive same topic)
  const remaining = [...selected].sort((a, b) => b.scoring.relevanceScore - a.scoring.relevanceScore);
  const ordered = [];

  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    const prev2 = ordered[ordered.length - 2];

    const prevCreator = prev ? String(prev.clip.shop?._id || prev.clip.shop || prev.clip.owner || prev.clip.shopName || "") : "";
    const prevAudio = prev ? prev.scoring.audioId : "";
    const prevTopic = prev ? prev.scoring.topics[0] : "";
    const prev2Topic = prev2 ? prev2.scoring.topics[0] : "";

    let pickIdx = remaining.findIndex((item) => {
      const creator = String(item.clip.shop?._id || item.clip.shop || item.clip.owner || item.clip.shopName || "");
      const audio = item.scoring.audioId;
      const topic = item.scoring.topics[0];
      const sameCreator = Boolean(prevCreator && creator === prevCreator);
      const sameAudio = Boolean(prevAudio && audio === prevAudio);
      const threeSameTopic = Boolean(prevTopic && prev2Topic && topic === prevTopic && topic === prev2Topic);
      return !sameCreator && !sameAudio && !threeSameTopic;
    });

    if (pickIdx === -1) {
      pickIdx = remaining.findIndex((item) => {
        const creator = String(item.clip.shop?._id || item.clip.shop || item.clip.owner || item.clip.shopName || "");
        return !prevCreator || creator !== prevCreator;
      });
    }
    if (pickIdx === -1) pickIdx = 0;

    ordered.push(remaining.splice(pickIdx, 1)[0]);
  }

  return {
    items: ordered,
    cycledReplay,
    totalEligible: baseFiltered.length,
    unseenCount: unseen.length,
  };
}
