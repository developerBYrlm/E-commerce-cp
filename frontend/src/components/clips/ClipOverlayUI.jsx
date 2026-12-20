import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Captions,
  Check,
  Copy,
  Disc3,
  ExternalLink,
  Flag,
  Gauge,
  Heart,
  MoreHorizontal,
  Music2,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Store,
  ThumbsDown,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { VerifiedBadge } from "../../utils/verification";
import {
  formatCompactCount,
  normalizeMediaUrl,
} from "../../utils/clipsSession";

const NOT_INTERESTED_REASONS = [
  "Not relevant to me",
  "Seen too many like this",
  "Don't want clips from this shop",
  "Video quality is low",
];

const REPORT_REASONS = [
  "Misleading offer or spam",
  "Prohibited / inappropriate content",
  "Broken or unreadable video",
  "Other issue",
];

export default function ClipOverlayUI({
  clip,
  userReaction,
  onReact,
  onShare,
  onFollowCreator,
  isFollowedCreator,
  onSelectHashtag,
  onOpenAudioTrack,
  onFeedback,
  onOpenAlgorithmModal,
  playbackRate,
  onChangePlaybackRate,
  captionsEnabled,
  onToggleCaptions,
  railMode = "inside", // "inside" (mobile/tablet) | "metadata-only" (desktop inside frame) | "rail-only" (desktop right side)
}) {
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartPulseCount, setHeartPulseCount] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [subMenuMode, setSubMenuMode] = useState("root"); // "root" | "speed" | "not_interested" | "report"
  const [copiedLink, setCopiedLink] = useState(false);
  const [customReason, setCustomReason] = useState("");

  const isHearted = Boolean(userReaction);
  const shopHref = clip?.shopId ? `/shops/${clip.shopSlug || clip.shopId}` : "";

  function handlePrimaryReactionClick(e) {
    e.stopPropagation();
    if (!isHearted) {
      setHeartPulseCount((c) => c + 1);
    }
    onReact?.(clip, userReaction || "love");
  }

  function handleCopyShareLink() {
    const url = `${window.location.origin}/clips?clip=${encodeURIComponent(clip.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    onShare?.(clip, "copy");
    setTimeout(() => setCopiedLink(false), 1800);
  }

  async function handleNativeShare() {
    const url = `${window.location.origin}/clips?clip=${encodeURIComponent(clip.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: clip.title || clip.shopName || "LocalSphere Clip",
          text: clip.caption || clip.title || "Watch this clip on LocalSphere",
          url,
        });
        onShare?.(clip, "native");
        setShareOpen(false);
      } catch {
        // cancelled
      }
    } else {
      handleCopyShareLink();
    }
  }

  function renderActionRail() {
    const isOutside = railMode === "rail-only";
    const railBtnClass = isOutside
      ? "flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:scale-105 hover:bg-white/20"
      : "flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:scale-105 hover:bg-black/65";

    const railLabelClass = "mt-1 text-[11px] font-bold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]";

    // Strictly 4 groups matching Facebook Clips (NO Comments, NO Save/Bookmark)
    return (
      <div
        data-clip-interactive="true"
        onClick={(e) => e.stopPropagation()}
        className={`z-30 flex flex-col items-center gap-4 ${
          isOutside
            ? "relative self-end pb-4 pl-4"
            : "absolute bottom-20 right-3 pb-[env(safe-area-inset-bottom)] sm:bottom-16"
        }`}
      >
        {/* 1. Single Animated Heart React Button */}
        <div className="relative flex flex-col items-center">
          <AnimatePresence>
            {isHearted && heartPulseCount > 0 && (
              <motion.span
                key={`halo-${heartPulseCount}`}
                initial={{ opacity: 0.85, scale: 0.7 }}
                animate={{ opacity: 0, scale: 1.9 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                className="pointer-events-none absolute top-0 h-11 w-11 rounded-full bg-rose-500/45 lg:h-12 lg:w-12"
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {isHearted && heartPulseCount > 0 && (
              <motion.span
                key={`spark-${heartPulseCount}`}
                initial={{ opacity: 1, y: 0, scale: 0.6 }}
                animate={{ opacity: 0, y: -32, scale: 1.15 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: "easeOut" }}
                className="pointer-events-none absolute -top-1 text-base"
              >
                ❤️
              </motion.span>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            whileTap={{ scale: 0.82 }}
            onClick={handlePrimaryReactionClick}
            aria-label={isHearted ? "Remove heart reaction" : "React with heart"}
            className={`${railBtnClass} ${
              isHearted
                ? "ring-2 ring-rose-400/75 bg-rose-500/25 shadow-[0_0_18px_rgba(244,63,94,0.45)]"
                : ""
            }`}
          >
            {isHearted ? (
              <motion.span
                key={`heart-${clip?.id}-${heartPulseCount}`}
                initial={{ scale: 0.4, rotate: -14 }}
                animate={{ scale: [1.38, 0.92, 1.08, 1], rotate: 0 }}
                transition={{ duration: 0.42, ease: "easeOut" }}
                className="text-xl leading-none drop-shadow-[0_2px_8px_rgba(244,63,94,0.55)]"
              >
                ❤️
              </motion.span>
            ) : (
              <Heart className="h-5 w-5 transition-transform duration-150 group-hover:scale-110" />
            )}
          </motion.button>
          <span className={railLabelClass}>{formatCompactCount(clip?.likes || 0)}</span>
        </div>

        {/* 2. Share Button */}
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(false);
              setShareOpen((prev) => !prev);
            }}
            aria-label="Share clip"
            className={railBtnClass}
          >
            <Share2 className="h-5 w-5" />
          </button>
          <span className={railLabelClass}>{formatCompactCount(clip?.shares || 0)}</span>
        </div>

        {/* 3. Three-Dot More Menu (...) */}
        <div className="relative flex flex-col items-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShareOpen(false);
              setSubMenuMode("root");
              setMenuOpen((prev) => !prev);
            }}
            aria-label="Clip options"
            className={railBtnClass}
          >
            <MoreHorizontal className="h-5 w-5" />
          </button>
        </div>

        {/* 4. Rotating Audio Disc Thumbnail */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenAudioTrack?.(clip);
          }}
          title={clip?.audioTitle || "Original Audio"}
          aria-label={`Open audio track ${clip?.audioTitle || "Original Audio"}`}
          className="group relative mt-1 flex h-11 w-11 items-center justify-center rounded-full border-2 border-white/50 bg-[#18191A] p-0.5 shadow-xl transition hover:scale-105"
        >
          <div className="flex h-full w-full animate-[spin_6s_linear_infinite] items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-slate-800 via-slate-700 to-emerald-500">
            {clip?.shopLogo ? (
              <img
                src={normalizeMediaUrl(clip.shopLogo)}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <Disc3 className="h-5 w-5 text-white" />
            )}
          </div>
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Bottom-Left Creator & Metadata Scrim + Overlay (hidden when rendering external rail only) */}
      {railMode !== "rail-only" && (
        <div
          data-clip-interactive="true"
          onClick={(e) => e.stopPropagation()}
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-24 ${
            railMode === "inside" ? "pr-20" : "pr-8"
          }`}
        >
          <div className="pointer-events-auto max-w-md space-y-2.5 text-white">
            {/* Creator Avatar + Verified Badge + Follow Pill + Visit Shop */}
            <div className="flex flex-wrap items-center gap-2">
              {shopHref ? (
                <Link to={shopHref} className="flex items-center gap-2.5 group">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-white/15 text-sm font-bold text-white shadow">
                    {clip?.shopLogo ? (
                      <img src={normalizeMediaUrl(clip.shopLogo)} alt={clip.shopName} className="h-full w-full object-cover" />
                    ) : (
                      <span>{(clip?.shopName || "L").slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-white group-hover:underline">
                    {clip?.shopName || "Local Creator"}
                    {clip?.verified && <VerifiedBadge size={14} />}
                  </span>
                </Link>
              ) : (
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-white/15 text-sm font-bold text-white">
                    <span>{(clip?.shopName || "L").slice(0, 1).toUpperCase()}</span>
                  </div>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                    {clip?.shopName || "Local Creator"}
                    {clip?.verified && <VerifiedBadge size={14} />}
                  </span>
                </div>
              )}

              {clip?.shopId && (
                <button
                  type="button"
                  onClick={() => onFollowCreator?.(clip)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition ${
                    isFollowedCreator
                      ? "border-white/30 bg-white/15 text-white hover:bg-white/25"
                      : "border-white bg-white text-black hover:bg-lime hover:border-lime"
                  }`}
                >
                  {isFollowedCreator ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5" /> Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" /> Follow
                    </>
                  )}
                </button>
              )}

              {shopHref && (
                <Link
                  to={shopHref}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
                >
                  <Store className="h-3 w-3 text-lime" /> Visit Shop
                </Link>
              )}
            </div>

            {/* Caption & Clickable #Hashtags */}
            {(clip?.caption || clip?.title || (clip?.hashtags || []).length > 0) && (
              <div className="text-[13px] leading-snug text-white/95 sm:text-sm">
                <p className={captionExpanded ? "" : "line-clamp-2"}>
                  <span className="font-semibold">{clip?.title}</span>
                  {clip?.caption && clip.caption !== clip.title ? ` — ${clip.caption}` : ""}
                </p>

                {(clip?.caption?.length > 75 || (clip?.title?.length || 0) > 65) && (
                  <button
                    type="button"
                    onClick={() => setCaptionExpanded((v) => !v)}
                    className="mt-0.5 text-xs font-bold text-white/75 hover:text-white"
                  >
                    {captionExpanded ? "See less" : "... See more"}
                  </button>
                )}

                {Array.isArray(clip?.hashtags) && clip.hashtags.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {clip.hashtags.slice(0, 6).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onSelectHashtag?.(tag)}
                        className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-lime transition hover:bg-white/20"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Scrolling Marquee Audio Track Pill */}
            <button
              type="button"
              onClick={() => onOpenAudioTrack?.(clip)}
              className="inline-flex max-w-[230px] items-center gap-2 overflow-hidden rounded-full bg-black/45 px-3 py-1 text-xs font-medium text-white backdrop-blur-md transition hover:bg-black/65"
            >
              <Music2 className="h-3.5 w-3.5 shrink-0 text-lime" />
              <span className="truncate">{clip?.audioTitle || "Original Audio"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Render inside-video action rail on Mobile/Tablet OR rail-only externally on Desktop */}
      {(railMode === "inside" || railMode === "rail-only") && renderActionRail()}

      {/* Share Sheet Overlay */}
      <AnimatePresence>
        {shareOpen && (
          <motion.div
            data-clip-interactive="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              setShareOpen(false);
            }}
            className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
          >
            <motion.div
              initial={{ y: 24, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#242526] p-5 text-white shadow-2xl"
            >
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold">Share Clip</h3>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold transition hover:bg-white/15"
                >
                  <span className="flex items-center gap-2.5">
                    {copiedLink ? <Check className="h-4 w-4 text-lime" /> : <Copy className="h-4 w-4" />}
                    {copiedLink ? "Link Copied!" : "Copy Clip Link"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold transition hover:bg-white/15"
                >
                  <span className="flex items-center gap-2.5">
                    <Share2 className="h-4 w-4 text-lime" /> Share via Device Apps
                  </span>
                  <ExternalLink className="h-4 w-4 opacity-60" />
                </button>
                {shopHref && (
                  <Link
                    to={shopHref}
                    onClick={() => {
                      onShare?.(clip, "visit_shop");
                      setShareOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold transition hover:bg-white/15"
                  >
                    <span className="flex items-center gap-2.5">
                      <Store className="h-4 w-4 text-emerald-400" /> Visit {clip.shopName}
                    </span>
                    <ExternalLink className="h-4 w-4 opacity-60" />
                  </Link>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Three-Dot Options Action Sheet */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            data-clip-interactive="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(false);
            }}
            className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
          >
            <motion.div
              initial={{ y: 24, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#242526] p-4 text-white shadow-2xl"
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <h3 className="text-sm font-bold text-white/90">
                  {subMenuMode === "root" && "Clip Options"}
                  {subMenuMode === "speed" && "Playback Speed"}
                  {subMenuMode === "not_interested" && "Why are you hiding this clip?"}
                  {subMenuMode === "report" && "Report Clip"}
                </h3>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {subMenuMode === "root" && (
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onFeedback?.(clip, "interested");
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition hover:bg-white/10"
                  >
                    <Sparkles className="h-4 w-4 text-lime" />
                    <span>Interested — Show more like this</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubMenuMode("not_interested")}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition hover:bg-white/10"
                  >
                    <ThumbsDown className="h-4 w-4 text-amber-400" />
                    <span>Not Interested — Hide & refine feed</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAlgorithmModal?.();
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition hover:bg-white/10"
                  >
                    <SlidersHorizontal className="h-4 w-4 text-sky-400" />
                    <span>Manage Your Algorithm / Topics</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubMenuMode("speed")}
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-3">
                      <Gauge className="h-4 w-4 text-emerald-400" /> Playback Speed
                    </span>
                    <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs">{playbackRate}x</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleCaptions?.();
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-3">
                      <Captions className="h-4 w-4 text-purple-300" /> Captions / Subtitles
                    </span>
                    <span className={`rounded-md px-2 py-0.5 text-xs ${captionsEnabled ? "bg-lime text-black font-bold" : "bg-white/10"}`}>
                      {captionsEnabled ? "ON" : "OFF"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSubMenuMode("report")}
                    className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold text-rose-300 transition hover:bg-rose-500/15"
                  >
                    <Flag className="h-4 w-4" />
                    <span>Report Clip</span>
                  </button>
                </div>
              )}

              {subMenuMode === "speed" && (
                <div className="space-y-1.5">
                  {[0.5, 1, 1.5, 2].map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      onClick={() => {
                        onChangePlaybackRate?.(speed);
                        setMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                        playbackRate === speed ? "bg-lime text-black font-bold" : "hover:bg-white/10"
                      }`}
                    >
                      <span>{speed === 1 ? "1x (Normal)" : `${speed}x`}</span>
                      {playbackRate === speed && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSubMenuMode("root")}
                    className="mt-2 w-full rounded-xl bg-white/10 py-2 text-xs font-semibold hover:bg-white/15"
                  >
                    Back
                  </button>
                </div>
              )}

              {subMenuMode === "not_interested" && (
                <div className="space-y-2">
                  {NOT_INTERESTED_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        onFeedback?.(clip, "not_interested", reason);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5 text-left text-sm font-medium transition hover:bg-white/15"
                    >
                      <span>{reason}</span>
                    </button>
                  ))}
                  <input
                    type="text"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder="Optional reason..."
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-xs text-white placeholder-white/40 focus:border-lime focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSubMenuMode("root")}
                      className="flex-1 rounded-xl bg-white/10 py-2 text-xs font-semibold hover:bg-white/15"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onFeedback?.(clip, "not_interested", customReason || "Not interested");
                        setCustomReason("");
                        setMenuOpen(false);
                      }}
                      className="flex-1 rounded-xl bg-lime py-2 text-xs font-bold text-black hover:opacity-90"
                    >
                      Hide & Skip
                    </button>
                  </div>
                </div>
              )}

              {subMenuMode === "report" && (
                <div className="space-y-2">
                  {REPORT_REASONS.map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        onFeedback?.(clip, "report", reason);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-left text-sm font-medium text-rose-100 transition hover:bg-rose-500/25"
                    >
                      <span>{reason}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSubMenuMode("root")}
                    className="mt-2 w-full rounded-xl bg-white/10 py-2 text-xs font-semibold hover:bg-white/15"
                  >
                    Back
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
