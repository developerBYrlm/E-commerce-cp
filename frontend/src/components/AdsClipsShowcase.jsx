import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { io } from "socket.io-client";
import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Eye,
  Flame,
  Heart,
  MoreHorizontal,
  MoreVertical,
  Play,
  Share2,
  Sparkles,
  Store,
  ThumbsDown,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../contexts/AuthContext";
import api from "../api/client";
import { VerifiedBadge } from "../utils/verification";
import {
  formatCompactCount,
  getClipsRequestHeaders,
  normalizeMediaUrl,
  readStoredReactions,
  writeStoredReactions,
} from "../utils/clipsSession";
const ClipsTheaterPlayer = lazy(() => import("./clips/ClipsTheaterPlayer"));

export default function AdsClipsShowcase() {
  const { user } = useAuth();
  const railRef = useRef(null);
  const [clips, setClips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [hoveredClipId, setHoveredClipId] = useState(null);
  const [theaterClipId, setTheaterClipId] = useState(null);
  const [cardMenuId, setCardMenuId] = useState(null);
  const [reactionMap, setReactionMap] = useState(() => readStoredReactions());

  useEffect(() => {
    let mounted = true;
    async function loadRankedShowcase() {
      setLoading(true);
      try {
        const { data } = await api.get("/clips/feed?limit=12", {
          headers: getClipsRequestHeaders(),
        });
        if (!mounted) return;
        const list = Array.isArray(data?.clips) ? data.clips : [];
        setClips(list);
      } catch {
        // Silent fallback so unauthenticated/offline showcase loads cleanly without console noise
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadRankedShowcase();
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("clips:updated", () => {
      if (mounted) loadRankedShowcase();
    });
    return () => {
      mounted = false;
      socket.disconnect();
    };
  }, [user?._id]);

  // Close compact card menu on outside tap
  useEffect(() => {
    if (!cardMenuId) return undefined;
    const onDocClick = () => setCardMenuId(null);
    window.addEventListener("click", onDocClick);
    return () => window.removeEventListener("click", onDocClick);
  }, [cardMenuId]);

  function scrollRail(direction) {
    if (!railRef.current) return;
    const offset = direction === "right" ? 280 : -280;
    railRef.current.scrollBy({ left: offset, behavior: "smooth" });
  }

  async function handleQuickReaction(e, clip) {
    e.stopPropagation();
    if (!clip?.id) return;
    const current = readStoredReactions();
    const prevType = current[clip.id] || null;
    const removing = Boolean(prevType);
    const nextMap = { ...current };
    if (removing) delete nextMap[clip.id];
    else nextMap[clip.id] = "love";

    writeStoredReactions(nextMap);
    setReactionMap(nextMap);

    setClips((prev) =>
      prev.map((item) => {
        if (item.id !== clip.id) return item;
        const nextTotal = removing ? Math.max(0, (item.likes || 0) - 1) : (item.likes || 0) + 1;
        return { ...item, likes: nextTotal };
      })
    );

    try {
      const { data } = await api.patch(
        `/campaigns/${clip.id}/interaction`,
        removing
          ? { action: "unreact", prevReactionType: prevType }
          : { action: "react", reactionType: "love" },
        { headers: getClipsRequestHeaders() }
      );
      if (data?.likes !== undefined) {
        setClips((prev) =>
          prev.map((item) =>
            item.id === clip.id ? { ...item, likes: data.likes, reactions: data.reactions } : item
          )
        );
      }
    } catch {
      // keep optimistic state
    }
  }

  async function handleQuickShare(e, clip) {
    e.stopPropagation();
    const url = `${window.location.origin}/clips?clip=${encodeURIComponent(clip.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: clip.title || clip.shopName || "LocalSphere Clip",
          text: clip.caption || "Watch this Clip on LocalSphere",
          url,
        });
      } catch {
        // cancelled
      }
    } else {
      navigator.clipboard?.writeText(url).catch(() => {});
      toast.success("Clip link copied!");
    }

    setClips((prev) =>
      prev.map((item) => (item.id === clip.id ? { ...item, shares: (item.shares || 0) + 1 } : item))
    );
    api
      .patch(`/campaigns/${clip.id}/interaction`, { action: "share" }, { headers: getClipsRequestHeaders() })
      .catch(() => {});
  }

  async function handleQuickHide(e, clip) {
    e.stopPropagation();
    setCardMenuId(null);
    setClips((prev) => prev.filter((item) => item.id !== clip.id));
    toast("Clip hidden from your feed");
    api
      .post(
        `/clips/${clip.id}/feedback`,
        { action: "not_interested", reason: "Hidden from showcase" },
        { headers: getClipsRequestHeaders() }
      )
      .catch(() => {});
  }

  return (
    <section className="mx-auto max-w-7xl px-3 py-8 sm:px-6 lg:px-8 lg:py-12">
      {/* Desktop Showcase Header (>= lg) */}
      <div className="mb-6 hidden flex-wrap items-end justify-between gap-4 lg:mb-8 lg:flex">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-forest dark:bg-lime/15 dark:text-lime">
            <Flame className="h-3.5 w-3.5" /> LocalSphere Clips
          </span>
          <h2 className="mt-2.5 text-2xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Trending Neighborhood Clips
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Watch short 9:16 local shop spotlights, offers, and demos — ranked dynamically around your interests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {isMuted ? <VolumeX className="h-4 w-4 text-rose-500" /> : <Volume2 className="h-4 w-4 text-emerald-500" />}
            <span>{isMuted ? "Preview Muted" : "Preview Audio On"}</span>
          </button>

          <Link
            to="/clips"
            className="inline-flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-xs font-extrabold text-white shadow-md transition hover:opacity-95 dark:bg-lime dark:text-black"
          >
            <Clapperboard className="h-4 w-4" />
            <span>Watch Full Clips</span>
          </Link>
        </div>
      </div>

      {/* Unified Rail Shell (Facebook Compact Horizontal Card Rail on < 1024px, Open 4-Col Grid on Desktop) */}
      <div className="relative rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-sm dark:border-slate-800 dark:bg-[#242526] sm:p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        {/* Compact Rail Header (< lg) matching Facebook strip */}
        <div className="mb-3 flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-forest text-lime dark:bg-lime dark:text-forest">
              <Clapperboard className="h-4 w-4" />
            </span>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white">
              Clips
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? "Unmute previews" : "Mute previews"}
              className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200"
            >
              {isMuted ? <VolumeX className="h-4 w-4 text-rose-500" /> : <Volume2 className="h-4 w-4 text-emerald-500" />}
            </button>
            <Link
              to="/clips"
              aria-label="Open full Clips theater"
              className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-white/10 dark:text-slate-200"
            >
              <MoreHorizontal className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="flex gap-2.5 overflow-x-auto lg:grid lg:grid-cols-4 lg:gap-5">
            {[0, 1, 2, 3].map((s) => (
              <div
                key={s}
                className="aspect-[9/16] w-[138px] shrink-0 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-700 sm:w-[162px] md:w-[178px] lg:w-full lg:rounded-3xl"
              />
            ))}
          </div>
        ) : clips.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center dark:border-slate-700 dark:bg-slate-900/50">
            <Video className="mx-auto mb-3 h-9 w-9 text-forest/60 dark:text-lime/70" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">No active Clips yet</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Shop owners and creators can publish vertical Clips from the Clips theater or Owner Dashboard.
            </p>
            <Link
              to="/clips"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-forest px-5 py-2 text-xs font-bold text-white dark:bg-lime dark:text-black"
            >
              <Sparkles className="h-3.5 w-3.5" /> Open Clips Feed
            </Link>
          </div>
        ) : (
          <div className="relative">
            {/* Compact Scroll Arrows (< lg horizontal carousel) */}
            {clips.length > 2 && (
              <>
                <button
                  type="button"
                  onClick={() => scrollRail("left")}
                  aria-label="Scroll clips left"
                  className="absolute left-1.5 top-1/2 z-20 hidden -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/55 p-2 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75 sm:grid lg:hidden"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollRail("right")}
                  aria-label="Scroll clips right"
                  className="absolute right-1.5 top-1/2 z-20 grid -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/55 p-2 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75 lg:hidden"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}

            {/* Side-by-Side Horizontal Strip on Mobile/Tablet (< lg) -> 4-Column Grid on Desktop (>= lg) */}
            <div
              ref={railRef}
              className="flex flex-row gap-2.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:grid lg:grid-cols-4 lg:gap-5 lg:overflow-visible lg:pb-0"
            >
              {clips.map((clip, idx) => {
                const isHearted = Boolean(reactionMap[clip.id]);
                const isHovered = hoveredClipId === clip.id;
                const shopHref = clip.shopId ? `/shops/${clip.shopSlug || clip.shopId}` : "/shops";
                const desktopVisibility = idx >= 4 ? "lg:hidden" : "";

                return (
                  <article
                    key={clip.id}
                    onMouseEnter={() => setHoveredClipId(clip.id)}
                    onMouseLeave={() => setHoveredClipId(null)}
                    onClick={() => setTheaterClipId(clip.id)}
                    className={`group relative aspect-[9/16] w-[140px] shrink-0 snap-start cursor-pointer overflow-hidden rounded-2xl bg-slate-950 shadow-md ring-1 ring-black/10 transition-transform duration-300 dark:ring-white/10 sm:w-[164px] md:w-[180px] lg:w-full lg:rounded-3xl lg:shadow-xl lg:hover:-translate-y-1 lg:hover:shadow-2xl ${desktopVisibility}`}
                  >
                    <video
                      src={normalizeMediaUrl(clip.videoUrl)}
                      poster={clip.posterUrl ? normalizeMediaUrl(clip.posterUrl) : undefined}
                      muted={isMuted}
                      autoPlay={isHovered}
                      loop
                      playsInline
                      preload="metadata"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />

                    {/* Top Controls: Compact Three-Dot (< lg) + Desktop View/Topic Badges (lg:) */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 via-black/20 to-transparent p-2 lg:p-3.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md lg:px-2.5 lg:py-1 lg:text-[11px]">
                        <Eye className="h-3 w-3 text-lime lg:h-3.5 lg:w-3.5" />
                        {formatCompactCount(clip.views || clip.impressions || 0)}
                      </span>

                      {clip.topics?.[0] && (
                        <span className="hidden max-w-[140px] truncate rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md lg:inline-block">
                          {clip.topics[0]}
                        </span>
                      )}

                      {/* Compact 3-Dot Quick Menu Button on Mobile/Tablet (< lg) matching Facebook strip */}
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="pointer-events-auto relative lg:hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setCardMenuId((cur) => (cur === clip.id ? null : clip.id))}
                          aria-label="Clip quick options"
                          className="grid h-7 w-7 place-items-center rounded-full bg-black/55 text-white backdrop-blur-md transition hover:bg-black/80"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>

                        {cardMenuId === clip.id && (
                          <div className="absolute right-0 top-8 z-30 w-36 rounded-xl border border-white/15 bg-[#242526] p-1 text-left text-white shadow-xl">
                            <button
                              type="button"
                              onClick={(e) => {
                                setCardMenuId(null);
                                handleQuickShare(e, clip);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold hover:bg-white/10"
                            >
                              <Share2 className="h-3.5 w-3.5 text-lime" /> Share Clip
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleQuickHide(e, clip)}
                              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-white/10"
                            >
                              <ThumbsDown className="h-3.5 w-3.5" /> Not Interested
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Centered Play Pill on Hover (Desktop >= lg) */}
                    <div className="pointer-events-none absolute inset-0 hidden items-center justify-center opacity-80 transition group-hover:opacity-100 lg:flex">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition-transform duration-200 group-hover:scale-110">
                        <Play className="ml-0.5 h-6 w-6 fill-white" />
                      </div>
                    </div>

                    {/* Compact Bottom Overlay on Mobile/Tablet (< lg) */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-2.5 pt-10 text-white lg:hidden">
                      <p data-ad-content="true" data-no-i18n="true" className="truncate text-[11px] font-extrabold leading-tight">
                        {clip.title || clip.shopName}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-1 text-[10px] text-white/85">
                        <span className="flex min-w-0 items-center gap-1 truncate font-medium">
                          <span className="truncate">{clip.shopName}</span>
                          {clip.verified && <VerifiedBadge size={10} />}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleQuickReaction(e, clip)}
                          aria-label={isHearted ? "Remove heart reaction" : "React with heart"}
                          className="pointer-events-auto inline-flex shrink-0 items-center gap-0.5 rounded-full bg-black/45 px-1.5 py-0.5 font-bold backdrop-blur-xs active:scale-90"
                        >
                          {isHearted ? "❤️" : "🤍"} {formatCompactCount(clip.likes || 0)}
                        </button>
                      </div>
                    </div>

                    {/* Full Bottom Metadata & Actions on Desktop (>= lg, strictly NO Comments / NO Saves) */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-x-0 bottom-0 hidden bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 pt-16 text-white lg:block"
                    >
                      <div className="flex items-center gap-2">
                        <Link
                          to={shopHref}
                          className="flex min-w-0 flex-1 items-center gap-2 hover:underline"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-white/15 text-xs font-bold">
                            {clip.shopLogo ? (
                              <img
                                src={normalizeMediaUrl(clip.shopLogo)}
                                alt={clip.shopName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{(clip.shopName || "L").slice(0, 1).toUpperCase()}</span>
                            )}
                          </div>
                          <span className="truncate text-xs font-bold">{clip.shopName}</span>
                          {clip.verified && <VerifiedBadge size={13} />}
                        </Link>

                        <Link
                          to={shopHref}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md transition hover:bg-lime hover:text-black"
                        >
                          <Store className="h-3 w-3" /> Shop
                        </Link>
                      </div>

                      <p data-ad-content="true" data-no-i18n="true" className="mt-2 line-clamp-2 text-xs font-medium text-white/90">
                        <span className="font-bold">{clip.title}</span>
                        {clip.caption && clip.caption !== clip.title ? ` — ${clip.caption}` : ""}
                      </p>

                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/15 pt-2.5">
                        <button
                          type="button"
                          onClick={(e) => handleQuickReaction(e, clip)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition-all active:scale-90 ${
                            isHearted
                              ? "bg-rose-500/25 text-white ring-1 ring-rose-400/70"
                              : "bg-white/10 text-white hover:bg-white/20"
                          }`}
                        >
                          {isHearted ? (
                            <span className="text-sm leading-none animate-[bounce_0.45s_ease-out_1]">❤️</span>
                          ) : (
                            <Heart className="h-3.5 w-3.5" />
                          )}
                          <span>{formatCompactCount(clip.likes || 0)}</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => handleQuickShare(e, clip)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white transition hover:bg-white/20"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>{formatCompactCount(clip.shares || 0)}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setTheaterClipId(clip.id)}
                          className="inline-flex items-center gap-1 rounded-full bg-lime px-3 py-1 text-[11px] font-extrabold text-black transition hover:opacity-95"
                        >
                          Watch
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Full-Screen Responsive Clips Theater Modal when opened from Home */}
      {theaterClipId && (
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-[#18191A]" />}>
          <ClipsTheaterPlayer
            mode="modal"
            initialClipId={theaterClipId}
            initialClips={clips}
            onClose={() => setTheaterClipId(null)}
            onSyncExternalClip={(clipId, updatedClip) => {
              setClips((prev) =>
                prev.map((item) => (item.id === clipId ? { ...item, ...updatedClip } : item))
              );
              setReactionMap(readStoredReactions());
            }}
          />
        </Suspense>
      )}
    </section>
  );
}
