import api from "../api/client";

const SESSION_KEY_STORAGE = "ls_clips_session_id_v1";
const REACTIONS_STORAGE = "ls_clips_reactions_v2";
const LEGACY_LIKED_STORAGE = "ls_clips_liked_map";
const PLAYER_PREFS_STORAGE = "ls_clips_player_prefs_v1";
const ALGO_TOPICS_STORAGE = "ls_clips_algo_topics_v1";

export const REACTIONS_META = [
  { id: "like", label: "Like", emoji: "👍", color: "#1877F2", pillBg: "bg-blue-500/20 text-blue-300 border-blue-400/40" },
  { id: "love", label: "Love", emoji: "❤️", color: "#F33E58", pillBg: "bg-rose-500/20 text-rose-300 border-rose-400/40" },
  { id: "care", label: "Care", emoji: "🤗", color: "#F7B125", pillBg: "bg-amber-500/20 text-amber-300 border-amber-400/40" },
  { id: "haha", label: "Haha", emoji: "😂", color: "#F7B125", pillBg: "bg-amber-500/20 text-amber-300 border-amber-400/40" },
  { id: "wow", label: "Wow", emoji: "😮", color: "#F7B125", pillBg: "bg-amber-500/20 text-amber-300 border-amber-400/40" },
  { id: "sad", label: "Sad", emoji: "😢", color: "#F7B125", pillBg: "bg-sky-500/20 text-sky-300 border-sky-400/40" },
  { id: "angry", label: "Angry", emoji: "😡", color: "#E9710F", pillBg: "bg-orange-500/20 text-orange-300 border-orange-400/40" },
];

export const REACTION_MAP = Object.fromEntries(REACTIONS_META.map((item) => [item.id, item]));

export const DEFAULT_TOPIC_OPTIONS = [
  "Local Shops",
  "Fashion & Style",
  "Electronics & Gadgets",
  "Food & Dining",
  "Home & Living",
  "Beauty & Care",
  "Services & Repairs",
  "Deals & Launches",
];

export function getClipsSessionId() {
  try {
    let sid = localStorage.getItem(SESSION_KEY_STORAGE);
    if (!sid) {
      sid = `cs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_KEY_STORAGE, sid);
    }
    if (typeof document !== "undefined") {
      document.cookie = `ls_clips_sid=${encodeURIComponent(sid)}; path=/; max-age=2592000; SameSite=Lax`;
    }
    return sid;
  } catch {
    return "cs_guest_fallback";
  }
}

export function getClipsRequestHeaders() {
  return {
    "x-clips-session": getClipsSessionId(),
  };
}

export function readStoredReactions() {
  try {
    const raw = localStorage.getItem(REACTIONS_STORAGE);
    const current = raw ? JSON.parse(raw) : {};
    const legacyRaw = localStorage.getItem(LEGACY_LIKED_STORAGE);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      let migrated = false;
      for (const [k, val] of Object.entries(legacy || {})) {
        if (val && !current[k]) {
          current[k] = "like";
          migrated = true;
        }
      }
      if (migrated) {
        localStorage.setItem(REACTIONS_STORAGE, JSON.stringify(current));
      }
    }
    return current && typeof current === "object" ? current : {};
  } catch {
    return {};
  }
}

export function writeStoredReactions(map) {
  try {
    localStorage.setItem(REACTIONS_STORAGE, JSON.stringify(map || {}));
  } catch {
    // ignore storage quota errors
  }
}

export function readPlayerPrefs() {
  try {
    const raw = localStorage.getItem(PLAYER_PREFS_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      muted: parsed.muted !== undefined ? Boolean(parsed.muted) : true,
      captionsEnabled: Boolean(parsed.captionsEnabled),
      playbackRate: [0.5, 1, 1.5, 2].includes(Number(parsed.playbackRate)) ? Number(parsed.playbackRate) : 1,
    };
  } catch {
    return { muted: true, captionsEnabled: false, playbackRate: 1 };
  }
}

export function writePlayerPrefs(prefs) {
  try {
    localStorage.setItem(PLAYER_PREFS_STORAGE, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function readGuestAlgorithmTopics() {
  try {
    const raw = localStorage.getItem(ALGO_TOPICS_STORAGE);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function writeGuestAlgorithmTopics(topics) {
  try {
    localStorage.setItem(ALGO_TOPICS_STORAGE, JSON.stringify(Array.isArray(topics) ? topics : []));
  } catch {
    // ignore
  }
}

export function normalizeMediaUrl(url, folder = "owners") {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  if (trimmed.startsWith("/uploads/")) return trimmed;
  if (trimmed.startsWith("uploads/")) return `/${trimmed}`;
  if (trimmed.startsWith("/")) return trimmed;
  return `/uploads/${folder}/${trimmed}`;
}

export function formatCompactCount(num) {
  const value = Math.max(0, Number(num || 0));
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(value);
}

export function formatVideoClock(seconds = 0) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

// Batched telemetry queue to track watch time, loops, and fast skips efficiently
const pendingEvents = [];
let flushTimer = null;

export function flushClipTelemetry() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pendingEvents.length === 0) return;

  const batch = pendingEvents.splice(0, 25);
  const payload = JSON.stringify({ events: batch });
  const baseUrl = import.meta.env.VITE_API_URL || "/api";
  const endpoint = `${baseUrl}/clips/telemetry`;

  try {
    if (typeof navigator !== "undefined" && typeof fetch === "function") {
      fetch(endpoint, {
        method: "POST",
        credentials: "include",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          ...getClipsRequestHeaders(),
        },
        body: payload,
      }).catch(() => {});
      return;
    }
  } catch {
    // fallback to axios below
  }

  api.post("/clips/telemetry", { events: batch }, { headers: getClipsRequestHeaders() }).catch(() => {});
}

export function queueClipTelemetry(event) {
  if (!event || !event.clip_id) return;
  pendingEvents.push({
    ...event,
    explicit_topic_tags: event.explicit_topic_tags || readGuestAlgorithmTopics(),
  });
  if (pendingEvents.length >= 5) {
    flushClipTelemetry();
    return;
  }
  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushClipTelemetry();
    }, 1500);
  }
}
