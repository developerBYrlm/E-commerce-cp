import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Disc3,
  Hash,
  Music2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import {
  DEFAULT_TOPIC_OPTIONS,
  flushClipTelemetry,
  formatCompactCount,
  getClipsRequestHeaders,
  normalizeMediaUrl,
  queueClipTelemetry,
  readGuestAlgorithmTopics,
  readPlayerPrefs,
  readStoredReactions,
  writeGuestAlgorithmTopics,
  writePlayerPrefs,
  writeStoredReactions,
} from "../../utils/clipsSession";
import ClipVideoStage from "./ClipVideoStage";
import ClipOverlayUI from "./ClipOverlayUI";

function useIsDesktopTheater() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isDesktop;
}

export default function ClipsTheaterPlayer({
  mode = "page", // "page" | "modal"
  initialClipId = "",
  initialClips = null,
  initialAudioFilter = "",
  initialHashtagFilter = "",
  onClose,
  onSyncExternalClip,
}) {
  const navigate = useNavigate();
  const { user, followShop } = useAuth();
  const isDesktop = useIsDesktopTheater();

  const scrollerRef = useRef(null);
  const slideRefs = useRef(new Map());
  const wheelLockRef = useRef(0);
  const cursorRef = useRef(0);
  const loadingMoreRef = useRef(false);

  const initialPrefs = useMemo(() => readPlayerPrefs(), []);
  const [clips, setClips] = useState(() => (Array.isArray(initialClips) ? initialClips : []));
  const [loading, setLoading] = useState(!Array.isArray(initialClips) || initialClips.length === 0);
  const [hasMore, setHasMore] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);

  const [muted, setMuted] = useState(initialPrefs.muted);
  const [playbackRate, setPlaybackRate] = useState(initialPrefs.playbackRate);
  const [captionsEnabled, setCaptionsEnabled] = useState(initialPrefs.captionsEnabled);

  const [reactionMap, setReactionMap] = useState(() => readStoredReactions());
  const [availableTopics, setAvailableTopics] = useState(DEFAULT_TOPIC_OPTIONS);
  const [algorithmTopics, setAlgorithmTopics] = useState(() => readGuestAlgorithmTopics());

  const [audioFilter, setAudioFilter] = useState(initialAudioFilter);
  const [hashtagFilter, setHashtagFilter] = useState(initialHashtagFilter);

  const [algorithmModalOpen, setAlgorithmModalOpen] = useState(false);
  const [audioDrawerData, setAudioDrawerData] = useState(null);
  const [loadingAudioDrawer, setLoadingAudioDrawer] = useState(false);

  const [playToggleSignal, setPlayToggleSignal] = useState({ ts: 0 });
  const [seekDeltaSignal, setSeekDeltaSignal] = useState({ ts: 0, delta: 0 });

  const followedIdsSet = useMemo(() => {
    return new Set((user?.following || []).map((id) => String(id)));
  }, [user?.following]);

  // Persist audio mute / playback / CC prefs
  useEffect(() => {
    writePlayerPrefs({ muted, playbackRate, captionsEnabled });
  }, [muted, playbackRate, captionsEnabled]);

  // Flush batched telemetry safely on exit/tab hide
  useEffect(() => {
    const onHide = () => flushClipTelemetry();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flushClipTelemetry();
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  const fetchClipsBatch = useCallback(
    async ({ reset = false, audio = audioFilter, hashtag = hashtagFilter, focusId = initialClipId } = {}) => {
      if (loadingMoreRef.current && !reset) return;
      loadingMoreRef.current = true;
      if (reset) setLoading(true);

      try {
        const params = new URLSearchParams();
        params.set("limit", "10");
        params.set("cursor", reset ? "0" : String(cursorRef.current || 0));
        if (audio) params.set("audio", audio);
        if (hashtag) params.set("hashtag", hashtag);
        if (reset && focusId) params.set("clip", focusId);

        const { data } = await api.get(`/clips/feed?${params.toString()}`, {
          headers: getClipsRequestHeaders(),
        });

        const nextList = Array.isArray(data?.clips) ? data.clips : [];
        if (Array.isArray(data?.availableTopics) && data.availableTopics.length > 0) {
          setAvailableTopics(data.availableTopics);
        }
        if (Array.isArray(data?.algorithmTopics)) {
          setAlgorithmTopics(data.algorithmTopics);
        }

        if (reset) {
          setClips(nextList);
          setActiveIndex(0);
          if (scrollerRef.current) {
            scrollerRef.current.scrollTo({ top: 0, behavior: "instant" });
          }
        } else {
          setClips((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            const uniqueNext = nextList.filter((c) => !seen.has(c.id));
            return [...prev, ...uniqueNext];
          });
        }

        cursorRef.current = data?.nextCursor ?? null;
        setHasMore(Boolean(data?.hasMore));
      } catch (err) {
        console.error("Unable to fetch clips feed:", err);
      } finally {
        setLoading(false);
        loadingMoreRef.current = false;
      }
    },
    [audioFilter, hashtagFilter, initialClipId]
  );

  // Load ranked feed on mount OR when audio/hashtag filter changes
  useEffect(() => {
    const hasSeededModalClips =
      mode === "modal" &&
      Array.isArray(initialClips) &&
      initialClips.length > 0 &&
      !audioFilter &&
      !hashtagFilter;

    if (hasSeededModalClips) {
      let ordered = [...initialClips];
      if (initialClipId) {
        const idx = ordered.findIndex((c) => c.id === initialClipId || c._id === initialClipId);
        if (idx > 0) {
          const [picked] = ordered.splice(idx, 1);
          ordered.unshift(picked);
        }
      }
      setClips(ordered);
      setActiveIndex(0);
      setLoading(false);
      // Quietly fetch remaining ranked pool from API if needed
      fetchClipsBatch({ reset: false, focusId: "" });
      return;
    }

    fetchClipsBatch({ reset: true, audio: audioFilter, hashtag: hashtagFilter, focusId: initialClipId });
  }, [audioFilter, hashtagFilter, initialClipId]);

  // Refresh Clips feed immediately for all roles & guests when an Admin approves/updates a clip
  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("clips:updated", () => {
      fetchClipsBatch({ reset: true, audio: audioFilter, hashtag: hashtagFilter, focusId: initialClipId });
    });
    return () => socket.disconnect();
  }, [audioFilter, hashtagFilter, initialClipId, fetchClipsBatch]);

  // Track currently visible slide with IntersectionObserver
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || typeof window.IntersectionObserver === "undefined") return undefined;

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = Number(entry.target.getAttribute("data-clip-index"));
            if (Number.isInteger(idx) && idx >= 0) {
              setActiveIndex(idx);
            }
          }
        }
      },
      { root, threshold: [0.6, 0.85] }
    );

    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [clips.length]);

  // Preload next batch smoothly near end of feed
  useEffect(() => {
    if (hasMore && clips.length > 0 && activeIndex >= clips.length - 3) {
      fetchClipsBatch({ reset: false });
    }
  }, [activeIndex, clips.length, hasMore, fetchClipsBatch]);

  const scrollToIndex = useCallback(
    (targetIdx) => {
      const clamped = Math.max(0, Math.min(clips.length - 1, targetIdx));
      const el = slideRefs.current.get(clamped);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        setActiveIndex(clamped);
      }
    },
    [clips.length]
  );

  // Synchronize shared interaction changes back to parent showcase if open from Home
  const updateClipInState = useCallback(
    (clipId, updater) => {
      setClips((prev) =>
        prev.map((item) => {
          if (item.id !== clipId) return item;
          const updated = typeof updater === "function" ? updater(item) : { ...item, ...updater };
          onSyncExternalClip?.(clipId, updated);
          return updated;
        })
      );
    },
    [onSyncExternalClip]
  );

  // View counter (works for ALL guests & logged-in users; anonymous aggregate counter)
  const handleImpression = useCallback(
    async (clip) => {
      if (!clip?.id) return;
      updateClipInState(clip.id, (cur) => ({
        ...cur,
        views: (cur.views || cur.impressions || 0) + 1,
        impressions: (cur.impressions || cur.views || 0) + 1,
      }));
      try {
        const { data } = await api.patch(
          `/campaigns/${clip.id}/interaction`,
          { action: "view" },
          { headers: getClipsRequestHeaders() }
        );
        if (data?.impressions !== undefined) {
          updateClipInState(clip.id, {
            views: data.impressions,
            impressions: data.impressions,
          });
        }
      } catch {
        // non-blocking
      }
    },
    [updateClipInState]
  );

  // Anonymous 7-Reaction Handler (Guests & Users react freely, ZERO identity tracing on DB)
  const handleReact = useCallback(
    async (clip, nextType = "love", forceAddOnly = false) => {
      if (!clip?.id) return;
      const currentMap = readStoredReactions();
      const prevType = currentMap[clip.id] || null;

      if (forceAddOnly && prevType) {
        return; // Double-tap ensures liked without unliking
      }

      const removing = prevType === nextType;
      const nextMap = { ...currentMap };
      if (removing) {
        delete nextMap[clip.id];
      } else {
        nextMap[clip.id] = nextType;
      }

      writeStoredReactions(nextMap);
      setReactionMap(nextMap);

      // Optimistic aggregate update
      updateClipInState(clip.id, (cur) => {
        const nextReactions = { ...(cur.reactions || {}) };
        let nextTotal = Number(cur.likes || 0);
        if (removing) {
          nextReactions[prevType] = Math.max(0, Number(nextReactions[prevType] || 0) - 1);
          nextTotal = Math.max(0, nextTotal - 1);
        } else if (prevType) {
          nextReactions[prevType] = Math.max(0, Number(nextReactions[prevType] || 0) - 1);
          nextReactions[nextType] = Number(nextReactions[nextType] || 0) + 1;
        } else {
          nextReactions[nextType] = Number(nextReactions[nextType] || 0) + 1;
          nextTotal += 1;
        }
        return { ...cur, likes: nextTotal, reactions: nextReactions };
      });

      if (!removing) {
        queueClipTelemetry({
          clip_id: clip.id,
          watch_time_ms: 4000,
          video_duration_ms: clip.durationMs || 15000,
          engaged_like: true,
          reaction_type: nextType,
        });
      }

      try {
        const { data } = await api.patch(
          `/campaigns/${clip.id}/interaction`,
          removing
            ? { action: "unreact", prevReactionType: prevType }
            : { action: "react", reactionType: nextType, prevReactionType: prevType },
          { headers: getClipsRequestHeaders() }
        );
        if (data?.likes !== undefined) {
          updateClipInState(clip.id, {
            likes: data.likes,
            reactions: data.reactions,
          });
        }
      } catch {
        // leave optimistic state cleanly if network blips
      }
    },
    [updateClipInState]
  );

  const handleShare = useCallback(
    async (clip) => {
      if (!clip?.id) return;
      updateClipInState(clip.id, (cur) => ({
        ...cur,
        shares: (cur.shares || 0) + 1,
      }));
      queueClipTelemetry({
        clip_id: clip.id,
        watch_time_ms: 5000,
        video_duration_ms: clip.durationMs || 15000,
        engaged_share: true,
      });
      try {
        const { data } = await api.patch(
          `/campaigns/${clip.id}/interaction`,
          { action: "share" },
          { headers: getClipsRequestHeaders() }
        );
        if (data?.shares !== undefined) {
          updateClipInState(clip.id, { shares: data.shares });
        }
      } catch {
        // non-blocking
      }
    },
    [updateClipInState]
  );

  const handleFollowCreator = useCallback(
    async (clip) => {
      if (!clip?.shopId) return;
      if (!user) {
        toast("Sign in to follow shops (viewing and reacting require no login)", { icon: "👤" });
        return;
      }
      try {
        const data = await followShop(clip.shopId);
        if (data?.following) {
          queueClipTelemetry({
            clip_id: clip.id,
            watch_time_ms: 4000,
            video_duration_ms: clip.durationMs || 15000,
            creator_followed: true,
          });
          toast.success(`Following ${clip.shopName}`);
        } else {
          toast(`Unfollowed ${clip.shopName}`);
        }
      } catch (err) {
        toast.error(err?.message || "Unable to update follow status");
      }
    },
    [user, followShop]
  );

  const handleFeedback = useCallback(
    async (clip, action, reason = "") => {
      if (!clip?.id) return;
      try {
        await api.post(
          `/clips/${clip.id}/feedback`,
          { action, reason },
          { headers: getClipsRequestHeaders() }
        );
        if (action === "interested") {
          toast.success("We'll show more clips like this");
        } else if (action === "not_interested") {
          toast("Clip hidden — refining your feed");
          setClips((prev) => prev.filter((item) => item.id !== clip.id));
        } else if (action === "report") {
          toast.success("Thanks for letting us know. Report submitted.");
        }
      } catch {
        toast.error("Unable to submit feedback right now");
      }
    },
    []
  );

  const handleOpenAudioTrack = useCallback(async (clip) => {
    const audioId = clip?.audioId || "original-clip";
    setLoadingAudioDrawer(true);
    setAudioDrawerData({
      audioId,
      audioTitle: clip?.audioTitle || "Original Audio",
      clipCount: 0,
      clips: [],
    });
    try {
      const { data } = await api.get(`/clips/audio/${encodeURIComponent(audioId)}`, {
        headers: getClipsRequestHeaders(),
      });
      setAudioDrawerData(data);
    } catch {
      toast.error("Unable to load clips for this audio");
    } finally {
      setLoadingAudioDrawer(false);
    }
  }, []);

  async function handleSaveAlgorithmTopics(nextTopics, resetHistory = false) {
    setAlgorithmTopics(nextTopics);
    writeGuestAlgorithmTopics(nextTopics);
    try {
      await api.put(
        "/clips/preferences",
        { topics: nextTopics, resetHistory },
        { headers: getClipsRequestHeaders() }
      );
      toast.success(resetHistory ? "Algorithm reset and updated!" : "Your Clips algorithm updated!");
      setAlgorithmModalOpen(false);
      fetchClipsBatch({ reset: true });
    } catch {
      toast.error("Unable to save algorithm preferences");
    }
  }

  // Keyboard navigation handler (Space, M, L, J/ArrowDown, K/ArrowUp, ArrowLeft/ArrowRight, Esc)
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (algorithmModalOpen || audioDrawerData) {
        if (e.key === "Escape") {
          setAlgorithmModalOpen(false);
          setAudioDrawerData(null);
        }
        return;
      }

      const activeClip = clips[activeIndex];
      if (e.key === "ArrowDown" || e.key === "j" || e.key === "J") {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === "ArrowUp" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.code === "Space") {
        e.preventDefault();
        setPlayToggleSignal({ ts: Date.now() });
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        setMuted((prev) => !prev);
      } else if (e.key === "l" || e.key === "L") {
        e.preventDefault();
        if (activeClip) handleReact(activeClip, "love");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSeekDeltaSignal({ ts: Date.now(), delta: -5 });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSeekDeltaSignal({ ts: Date.now(), delta: 5 });
      } else if (e.key === "Escape" && mode === "modal") {
        onClose?.();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeIndex,
    clips,
    scrollToIndex,
    handleReact,
    algorithmModalOpen,
    audioDrawerData,
    mode,
    onClose,
  ]);

  // Debounced mouse-wheel handler so trackpads move exactly 1 Clip per gesture
  function handleWheel(e) {
    if (algorithmModalOpen || audioDrawerData) return;
    if (Math.abs(e.deltaY) < 22) return;

    e.preventDefault();
    const now = Date.now();
    if (now - wheelLockRef.current < 420) return;
    wheelLockRef.current = now;

    if (e.deltaY > 0) {
      scrollToIndex(activeIndex + 1);
    } else {
      scrollToIndex(activeIndex - 1);
    }
  }

  const activeClip = clips[activeIndex] || null;
  const activePoster = activeClip?.posterUrl ? normalizeMediaUrl(activeClip.posterUrl) : "";

  return (
    <div
      className={`${
        mode === "modal" ? "fixed inset-0 z-[100]" : "relative h-[100dvh] w-screen"
      } overflow-hidden bg-[#18191A] text-white select-none`}
    >
      {/* Desktop Ambient Glow Backdrop sampled behind centered 9:16 stage */}
      {isDesktop && activePoster && (
        <img
          src={activePoster}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-20 blur-[90px] transition-opacity duration-500"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/45" />

      {/* Top Floating Theater Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-3 py-3 sm:px-6">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => (mode === "modal" ? onClose?.() : navigate("/"))}
            className="flex h-10 items-center gap-2 rounded-full bg-black/50 px-3.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-black/75"
          >
            {mode === "modal" ? <X className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            <span className="hidden sm:inline">{mode === "modal" ? "Close" : "Home"}</span>
          </button>

          <div className="flex items-center gap-2 rounded-full bg-black/45 px-3.5 py-2 backdrop-blur-md">
            <Clapperboard className="h-4 w-4 text-lime" />
            <span className="text-sm font-extrabold tracking-tight">Clips</span>
          </div>

          {hashtagFilter && (
            <button
              type="button"
              onClick={() => setHashtagFilter("")}
              className="flex items-center gap-1.5 rounded-full bg-lime px-3 py-1.5 text-xs font-bold text-black shadow"
            >
              <Hash className="h-3.5 w-3.5" />
              <span>{hashtagFilter}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {audioFilter && (
            <button
              type="button"
              onClick={() => setAudioFilter("")}
              className="flex items-center gap-1.5 rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-bold text-black shadow"
            >
              <Music2 className="h-3.5 w-3.5" />
              <span className="max-w-[140px] truncate">{audioFilter}</span>
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="pointer-events-auto flex items-center">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            title={muted ? "Unmute sound (M)" : "Mute sound (M)"}
            aria-label={muted ? "Unmute audio" : "Mute audio"}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-black/75 active:scale-95"
          >
            {muted ? (
              <VolumeX className="h-5 w-5 text-rose-300" />
            ) : (
              <Volume2 className="h-5 w-5 text-lime" />
            )}
          </button>
        </div>
      </header>

      {/* Desktop Right-Edge Up/Down Navigation Controls */}
      {isDesktop && clips.length > 1 && (
        <div className="fixed right-6 top-1/2 z-40 hidden -translate-y-1/2 flex-col gap-3 lg:flex">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => scrollToIndex(activeIndex - 1)}
            title="Previous Clip (ArrowUp / K)"
            aria-label="Previous Clip"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronUp className="h-6 w-6" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= clips.length - 1}
            onClick={() => scrollToIndex(activeIndex + 1)}
            title="Next Clip (ArrowDown / J)"
            aria-label="Next Clip"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ChevronDown className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Vertical Snap-Scroll Feed Container */}
      <div
        ref={scrollerRef}
        onWheel={handleWheel}
        className="h-full w-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {loading && clips.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex flex-col items-center gap-3 text-white/75">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-lime/30 border-t-lime" />
              <p className="text-sm font-semibold">Loading your ranked Clips...</p>
            </div>
          </div>
        ) : clips.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center p-6 text-center">
            <div className="max-w-sm rounded-3xl border border-white/10 bg-[#242526] p-8 shadow-2xl">
              <Sparkles className="mx-auto mb-3 h-10 w-10 text-lime" />
              <h2 className="text-lg font-bold">No matching Clips right now</h2>
              <p className="mt-2 text-xs text-white/65">
                {hashtagFilter || audioFilter
                  ? "Clear the active tag or audio filter to explore all nearby Clips."
                  : "Be the first local shop or creator to upload a 9:16 Clip."}
              </p>
              <div className="mt-5 flex justify-center gap-2.5">
                {(hashtagFilter || audioFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setHashtagFilter("");
                      setAudioFilter("");
                    }}
                    className="rounded-full bg-white/15 px-4 py-2 text-xs font-bold hover:bg-white/25"
                  >
                    Clear Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fetchClipsBatch({ reset: true })}
                  className="inline-flex items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-bold text-black"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh Feed
                </button>
              </div>
            </div>
          </div>
        ) : (
          clips.map((clip, idx) => {
            const isActive = idx === activeIndex;
            const shouldPreload = Math.abs(idx - activeIndex) <= 1;
            const currentReaction = reactionMap[clip.id] || null;
            const isFollowed = Boolean(clip.shopId && followedIdsSet.has(String(clip.shopId)));

            return (
              <section
                key={clip.id}
                data-clip-index={idx}
                ref={(el) => {
                  if (el) slideRefs.current.set(idx, el);
                  else slideRefs.current.delete(idx);
                }}
                className="relative flex h-[100dvh] w-full snap-start snap-always items-center justify-center lg:py-4"
              >
                <div className="relative flex h-full w-full items-center justify-center lg:h-[calc(100vh-36px)] lg:w-auto">
                  {/* Responsive 9:16 Video Frame */}
                  <div className="relative h-full w-full overflow-hidden bg-black md:h-[92dvh] md:max-h-[860px] md:w-auto md:aspect-[9/16] md:rounded-2xl md:shadow-[0_24px_80px_rgba(0,0,0,0.8)] lg:h-full lg:max-h-none lg:rounded-xl">
                    <ClipVideoStage
                      clip={clip}
                      isActive={isActive}
                      shouldPreload={shouldPreload}
                      muted={muted}
                      onToggleMuted={() => setMuted((m) => !m)}
                      showMuteOverlay={false}
                      playbackRate={playbackRate}
                      captionsEnabled={captionsEnabled}
                      onImpression={handleImpression}
                      onDoubleTapLike={(c) => handleReact(c, "love", true)}
                      seekDeltaSignal={seekDeltaSignal}
                      playToggleSignal={playToggleSignal}
                    />

                    {/* Overlay Creator Metadata (+ Internal Action Rail on Mobile/Tablet) */}
                    <ClipOverlayUI
                      clip={clip}
                      userReaction={currentReaction}
                      onReact={(c, rType) => handleReact(c, rType, false)}
                      onShare={handleShare}
                      onFollowCreator={handleFollowCreator}
                      isFollowedCreator={isFollowed}
                      onSelectHashtag={(tag) => setHashtagFilter(tag)}
                      onOpenAudioTrack={handleOpenAudioTrack}
                      onFeedback={handleFeedback}
                      onOpenAlgorithmModal={() => setAlgorithmModalOpen(true)}
                      playbackRate={playbackRate}
                      onChangePlaybackRate={(s) => setPlaybackRate(s)}
                      captionsEnabled={captionsEnabled}
                      onToggleCaptions={() => setCaptionsEnabled((v) => !v)}
                      railMode={isDesktop ? "metadata-only" : "inside"}
                    />
                  </div>

                  {/* External Right Action Rail for Desktop Theater (>=1024px) */}
                  {isDesktop && (
                    <ClipDesktopExternalRail
                      clip={clip}
                      userReaction={currentReaction}
                      onReact={(c, rType) => handleReact(c, rType, false)}
                      onShare={handleShare}
                      onOpenAudioTrack={handleOpenAudioTrack}
                      onFeedback={handleFeedback}
                      onOpenAlgorithmModal={() => setAlgorithmModalOpen(true)}
                      playbackRate={playbackRate}
                      onChangePlaybackRate={(s) => setPlaybackRate(s)}
                      captionsEnabled={captionsEnabled}
                      onToggleCaptions={() => setCaptionsEnabled((v) => !v)}
                    />
                  )}
                </div>
              </section>
            );
          })
        )}
      </div>

      {/* Manage Your Algorithm / Topics Modal */}
      <AlgorithmTopicsModal
        open={algorithmModalOpen}
        onClose={() => setAlgorithmModalOpen(false)}
        availableTopics={availableTopics}
        selectedTopics={algorithmTopics}
        onSave={handleSaveAlgorithmTopics}
      />

      {/* Audio Track Drawer Modal */}
      <AudioTrackModal
        data={audioDrawerData}
        loading={loadingAudioDrawer}
        onClose={() => setAudioDrawerData(null)}
        onFilterFeed={(id) => {
          setAudioDrawerData(null);
          setAudioFilter(id);
        }}
      />
    </div>
  );
}

/**
 * Clean Desktop external floating rail wrapper avoiding duplicate metadata overlays.
 */
function ClipDesktopExternalRail({
  clip,
  userReaction,
  onReact,
  onShare,
  onOpenAudioTrack,
  onFeedback,
  onOpenAlgorithmModal,
  playbackRate,
  onChangePlaybackRate,
  captionsEnabled,
  onToggleCaptions,
}) {
  return (
    <div className="relative h-full">
      <div className="invisible h-0 w-0 overflow-hidden" aria-hidden="true" />
      <ClipOverlayUIExternalWrapper
        clip={clip}
        userReaction={userReaction}
        onReact={onReact}
        onShare={onShare}
        onOpenAudioTrack={onOpenAudioTrack}
        onFeedback={onFeedback}
        onOpenAlgorithmModal={onOpenAlgorithmModal}
        playbackRate={playbackRate}
        onChangePlaybackRate={onChangePlaybackRate}
        captionsEnabled={captionsEnabled}
        onToggleCaptions={onToggleCaptions}
      />
    </div>
  );
}

/**
 * Renders solely the right-side floating action rail beside Desktop 9:16 stage.
 */
function ClipOverlayUIExternalWrapper(props) {
  return (
    <div className="flex h-full items-end pb-4 pl-2">
      <div className="relative">
        <ClipOverlayUI
          {...props}
          railMode="rail-only"
          onFollowCreator={undefined}
          onSelectHashtag={undefined}
        />
      </div>
    </div>
  );
}

function AlgorithmTopicsModal({ open, onClose, availableTopics, selectedTopics, onSave }) {
  const [draft, setDraft] = useState(selectedTopics || []);

  useEffect(() => {
    if (open) setDraft(selectedTopics || []);
  }, [open, selectedTopics]);

  function toggleTopic(topic) {
    setDraft((prev) =>
      prev.includes(topic) ? prev.filter((item) => item !== topic) : [...prev, topic]
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ y: 20, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#242526] p-6 text-white shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-lime" />
                <h3 className="text-base font-bold">Manage Your Clips Algorithm</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-white/70">
              Select topics you want prioritized in your feed. Changes adjust your ranking score immediately.
            </p>
            <div className="flex flex-wrap gap-2">
              {(availableTopics || DEFAULT_TOPIC_OPTIONS).map((topic) => {
                const active = draft.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? "bg-lime text-black font-bold shadow"
                        : "bg-white/10 text-white/85 hover:bg-white/20"
                    }`}
                  >
                    {topic}
                  </button>
                );
              })}
            </div>
            <div className="mt-6 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSave(draft, true)}
                className="rounded-full bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                Reset Seen History
              </button>
              <button
                type="button"
                onClick={() => onSave(draft, false)}
                className="rounded-full bg-lime px-5 py-2.5 text-xs font-bold text-black shadow hover:opacity-95"
              >
                Apply Preferences
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AudioTrackModal({ data, loading, onClose, onFilterFeed }) {
  return (
    <AnimatePresence>
      {data && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[140] flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
        >
          <motion.div
            initial={{ y: 24, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 20, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] w-full max-w-md overflow-y-auto rounded-3xl border border-white/15 bg-[#242526] p-5 text-white shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-600 to-lime text-black">
                  <Disc3 className="h-6 w-6 animate-[spin_5s_linear_infinite]" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold">{data.audioTitle || "Original Audio"}</h3>
                  <p className="text-xs text-white/65">
                    {data.clipCount || data.clips?.length || 0} Clip(s) using this audio
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-white/60">Loading clips with this audio...</div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {(data.clips || []).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onFilterFeed(data.audioId)}
                      className="group relative aspect-[9/16] overflow-hidden rounded-xl bg-black"
                    >
                      {c.posterUrl ? (
                        <img
                          src={normalizeMediaUrl(c.posterUrl)}
                          alt={c.title}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                        />
                      ) : (
                        <video
                          src={normalizeMediaUrl(c.videoUrl)}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      )}
                      <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/75 via-transparent to-transparent p-1.5 text-left">
                        <span className="flex items-center gap-1 text-[10px] font-bold text-white">
                          <Play className="h-2.5 w-2.5 fill-white" />
                          {formatCompactCount(c.views || c.impressions || 0)}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onFilterFeed(data.audioId)}
                  className="mt-4 w-full rounded-full bg-lime py-2.5 text-xs font-bold text-black hover:opacity-95"
                >
                  Watch Feed Using This Audio
                </button>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
