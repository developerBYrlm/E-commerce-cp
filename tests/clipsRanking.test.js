import test from "node:test";
import assert from "node:assert/strict";
import Campaign from "../server/models/Campaign.js";
import {
  REACTION_TYPES,
  applyTelemetryToSession,
  buildUserProfileVector,
  clearSessionStoreForTests,
  cosineSimilarity,
  extractHashtags,
  extractTelemetrySignals,
  getOrCreateSessionState,
  rankClipsFeed,
  scoreClipCandidate,
} from "../server/utils/clipsRanking.js";

test("Campaign schema excludes comments and save/bookmark fields while supporting 7 reactions", () => {
  const paths = Campaign.schema.paths;
  assert.equal(paths.comments, undefined);
  assert.equal(paths.commentCount, undefined);
  assert.equal(paths.savedBy, undefined);
  assert.equal(paths.bookmarks, undefined);
  assert.equal(paths.likedBy, undefined);
  assert.equal(paths.viewedBy, undefined);
  for (const type of REACTION_TYPES) {
    assert.ok(paths[`reactions.${type}`], `Expected reactions.${type} field`);
  }
  assert.ok(paths["metrics.totalWatchMs"]);
  assert.ok(paths["metrics.replayCount"]);
  assert.ok(paths["metrics.fastSkipCount"]);
});

test("Stage 2 extracts watch time, completion rate, replay count, and fast-skip signals", () => {
  const skipped = extractTelemetrySignals({
    clip_id: "c1",
    watch_time_ms: 900,
    video_duration_ms: 15000,
  });
  assert.equal(skipped.isFastSkip, true);
  assert.equal(skipped.replayCount, 0);
  assert.ok(skipped.completionRate < 0.15);

  const looped = extractTelemetrySignals({
    clip_id: "c2",
    watch_time_ms: 32000,
    video_duration_ms: 15000,
    reaction_type: "love",
    engaged_share: true,
  });
  assert.equal(looped.isFastSkip, false);
  assert.equal(looped.completionRate, 1);
  assert.equal(looped.replayCount, 2);
  assert.equal(looped.engagedLike, true);
  assert.equal(looped.reactionType, "love");
  assert.equal(looped.engagedShare, true);
});

test("Stage 3 scores high-completion shared clip higher than fast-skipped clip", () => {
  const now = Date.now();
  const strongClip = {
    _id: "clip-strong",
    title: "Summer Tech Drop",
    topics: ["Electronics & Gadgets"],
    audioTitle: "Synth Beat",
    durationMs: 15000,
    impressions: 100,
    shares: 18,
    likes: 40,
    reactions: { love: 25, like: 15 },
    isOriginal: true,
    createdAt: new Date(now - 2 * 60 * 60 * 1000),
    metrics: { viewEvents: 100, totalWatchMs: 1400000, replayCount: 40, fastSkipCount: 2, notInterestedCount: 0, followCount: 10 },
  };
  const weakClip = {
    _id: "clip-weak",
    title: "Boring Reupload",
    topics: ["Electronics & Gadgets"],
    audioTitle: "Generic",
    durationMs: 15000,
    impressions: 100,
    shares: 0,
    likes: 1,
    reactions: { like: 1 },
    isOriginal: false,
    createdAt: new Date(now - 2 * 60 * 60 * 1000),
    metrics: { viewEvents: 100, totalWatchMs: 180000, replayCount: 0, fastSkipCount: 75, notInterestedCount: 15, followCount: 0 },
  };

  const profile = buildUserProfileVector(null, null, ["Electronics & Gadgets"]);
  const strongScore = scoreClipCandidate(strongClip, profile, { nowMs: now });
  const weakScore = scoreClipCandidate(weakClip, profile, { nowMs: now });

  assert.ok(strongScore.baseEngagementScore > weakScore.baseEngagementScore);
  assert.ok(strongScore.relevanceScore > weakScore.relevanceScore);
});

test("Stage 1 & Stage 4 apply session adaptation, diversity, and graceful seen fallback", () => {
  clearSessionStoreForTests();
  const sessionKey = "guest:test-session";
  const now = Date.now();

  const clips = [
    { _id: "c1", status: "active", videoUrl: "/v1.mp4", shop: "s1", shopName: "Alpha", title: "Phone Deal", topics: ["Electronics & Gadgets"], audioTitle: "Sound 1", impressions: 200, likes: 15, createdAt: new Date(now - 1000000) },
    { _id: "c2", status: "active", videoUrl: "/v2.mp4", shop: "s1", shopName: "Alpha", title: "Phone Case", topics: ["Electronics & Gadgets"], audioTitle: "Sound 2", impressions: 180, likes: 12, createdAt: new Date(now - 900000) },
    { _id: "c3", status: "active", videoUrl: "/v3.mp4", shop: "s2", shopName: "Beta", title: "Cafe Vlog", topics: ["Food & Dining"], audioTitle: "Sound 3", impressions: 150, likes: 30, shares: 8, createdAt: new Date(now - 800000) },
    { _id: "c4", status: "active", videoUrl: "/v4.mp4", shop: "s3", shopName: "Gamma", title: "Fashion Studio", topics: ["Fashion & Style"], audioTitle: "Sound 4", impressions: 12, likes: 3, createdAt: new Date(now - 200000) },
  ];

  // Mark c1 Not Interested and trigger 3 fast skips to test session adaptation
  applyTelemetryToSession(sessionKey, { clipId: "c1", explicitFeedback: -1, watchTimeMs: 500, videoDurationMs: 15000, completionRate: 0.03, isFastSkip: true, explicitTopicTags: [] }, clips[0]);
  applyTelemetryToSession(sessionKey, { clipId: "c2", explicitFeedback: 0, watchTimeMs: 600, videoDurationMs: 15000, completionRate: 0.04, isFastSkip: true, explicitTopicTags: [] }, clips[1]);
  applyTelemetryToSession(sessionKey, { clipId: "c2", explicitFeedback: 0, watchTimeMs: 700, videoDurationMs: 15000, completionRate: 0.05, isFastSkip: true, explicitTopicTags: [] }, clips[1]);

  const sessionState = getOrCreateSessionState(sessionKey);
  assert.equal(sessionState.consecutiveFastSkips >= 3, true);

  const profile = buildUserProfileVector({ following: ["s2"] }, sessionState);
  assert.equal(profile.explorationBoostActive, true);

  const feed = rankClipsFeed(clips, profile, { limit: 10, nowMs: now });
  const ids = feed.items.map((x) => x.clip._id);
  assert.ok(!ids.includes("c1"), "Not Interested clip must stay excluded");
  assert.ok(ids.includes("c3") && ids.includes("c4"));

  // Check graceful cycle when all remaining unseen clips are marked seen
  sessionState.seenIds.add("c2");
  sessionState.seenIds.add("c3");
  sessionState.seenIds.add("c4");
  const recycledProfile = buildUserProfileVector(null, sessionState);
  const recycledFeed = rankClipsFeed(clips, recycledProfile, { limit: 10, nowMs: now });
  assert.equal(recycledFeed.cycledReplay, true);
  assert.ok(recycledFeed.items.length >= 2, "Guest still sees non-hidden clips when pool exhausted");
  assert.ok(!recycledFeed.items.some((i) => i.clip._id === "c1"), "Hidden c1 must remain excluded even on cycle");
});

test("Hashtag extraction and cosine similarity work deterministically", () => {
  assert.deepEqual(extractHashtags("Check #LocalShop #eid2026 #LocalShop!", ["Fashion"]), ["fashion", "localshop", "eid2026"]);
  assert.equal(cosineSimilarity({ tech: 1, food: 0 }, { tech: 1 }), 1);
  assert.equal(cosineSimilarity({ tech: 1 }, { beauty: 1 }), 0);
});
