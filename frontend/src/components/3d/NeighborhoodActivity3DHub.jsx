import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Clapperboard,
  Compass,
  Eye,
  Flame,
  Heart,
  MapPin,
  Play,
  Sparkles,
  Store,
  Users,
  WandSparkles,
} from "lucide-react";
import api from "../../api/client";
import { getImageUrl } from "../../utils/imageUrl";
import {
  formatCompactCount,
  getClipsRequestHeaders,
  normalizeMediaUrl,
} from "../../utils/clipsSession";
import { VerifiedBadge } from "../../utils/verification";

const MODE_TABS = [
  { id: "clips", label: "Clips", icon: Clapperboard },
  { id: "shops", label: "Shops", icon: Store },
  { id: "deals", label: "Deals", icon: Flame },
  { id: "stories", label: "Stories", icon: Users },
];

const QUICK_PILLS = [
  { label: "Watch Clips", to: "/clips", icon: Clapperboard, accent: "bg-forest text-lime" },
  { label: "Hot Deals", to: "/products?onSale=true", icon: Flame, accent: "bg-amber-100 text-amber-800" },
  { label: "Nearby Map", to: "/shops?view=map", icon: MapPin, accent: "bg-sky-100 text-sky-800" },
  { label: "Shops", to: "/shops", icon: Store, accent: "bg-emerald-100 text-emerald-800" },
];

export default function NeighborhoodActivity3DHub({ posts = [], shops = [] }) {
  const [clips, setClips] = useState([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [activeMode, setActiveMode] = useState("clips");

  useEffect(() => {
    let active = true;
    api
      .get("/clips/feed?limit=4", { headers: getClipsRequestHeaders() })
      .then(({ data }) => {
        if (active && Array.isArray(data?.clips)) {
          setClips(data.clips);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (clips.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % clips.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [clips.length]);

  const featuredClip = clips[activeSlide] || clips[0] || null;
  const featuredShop = featuredClip
    ? {
        id: featuredClip.shopId,
        slug: featuredClip.shopSlug,
        name: featuredClip.shopName,
        logo: featuredClip.shopLogo,
        verified: featuredClip.verified,
        area: featuredClip.targetArea,
      }
    : shops[0]
      ? {
          id: shops[0]._id,
          slug: shops[0].slug,
          name: shops[0].name,
          logo: shops[0].logo,
          verified: shops[0].verified,
          area: shops[0].area || shops[0].district,
        }
      : null;

  const spotlightShop = shops[activeSlide % Math.max(1, shops.length)] || shops[0] || null;
  const latestPost = posts[0] || null;
  const featuredShopHref = featuredShop?.id ? `/shops/${featuredShop.slug || featuredShop.id}` : "/shops";
  const watchClipHref = featuredClip?.id ? `/clips?clip=${encodeURIComponent(featuredClip.id)}` : "/clips";

  return (
    <div className="relative py-2 select-none">
      {/* Decorative Ambient Depth Orbs (purely visual, pointer-events-none) */}
      <div className="pointer-events-none absolute -left-8 -top-6 h-56 w-56 rounded-full bg-lime/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-8 right-0 h-56 w-56 rounded-full bg-emerald-400/20 blur-3xl" />

      {/* Stationary Outer Container — never tilts/shifts under cursor so cursor stays rock-solid */}
      <div className="relative grid gap-4 sm:gap-5 rounded-[24px] sm:rounded-[34px] border border-forest/15 bg-gradient-to-br from-white via-cream/85 to-emerald-50/80 p-3.5 sm:p-6 shadow-[0_24px_65px_-20px_rgba(22,49,39,0.2)] dark:border-white/10 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/50 sm:grid-cols-[0.88fr_1.12fr]">
        {/* LEFT: Live 3D Floating Clips & Ad Theater Stage */}
        <div className="relative flex flex-col justify-between">
          {/* 3D Layered Depth Backing Card (non-interactive visual backdrop) */}
          <div className="pointer-events-none absolute -bottom-2 -right-2 left-3 top-3 rounded-[22px] sm:rounded-[26px] bg-gradient-to-br from-forest/20 to-lime/30 blur-[1px] dark:from-emerald-800/30 dark:to-lime/15" />

          <div className="group relative aspect-[4/5] sm:aspect-[9/14] w-full overflow-hidden rounded-[22px] sm:rounded-[26px] border border-white/30 bg-[#0f1714] shadow-[0_22px_48px_rgba(0,0,0,0.34)]">
            {featuredClip?.videoUrl ? (
              <video
                key={featuredClip.id}
                src={normalizeMediaUrl(featuredClip.videoUrl)}
                poster={featuredClip.posterUrl ? normalizeMediaUrl(featuredClip.posterUrl) : undefined}
                muted
                autoPlay
                loop
                playsInline
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-forest via-emerald-800 to-slate-900 p-6 text-center text-white">
                <Clapperboard size={38} className="mb-3 text-lime" />
                <p className="text-sm font-extrabold">Neighborhood Clips &amp; Live Ads</p>
                <p className="mt-1 text-xs text-white/70">Tap below to start watching</p>
              </div>
            )}

            {/* Top Live Watching Indicator */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 via-black/30 to-transparent p-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-ping" />
                <span>Watching Now</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-md">
                <Eye size={11} className="text-lime" />
                {formatCompactCount(featuredClip?.views || featuredClip?.impressions || 24)}
              </span>
            </div>

            {/* Decorative Ambient Rising Reactions */}
            <motion.div
              animate={{ y: [0, -18, -32], opacity: [0, 1, 0], scale: [0.75, 1.1, 0.85] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeOut" }}
              className="pointer-events-none absolute bottom-28 right-3 text-lg"
            >
              ❤️
            </motion.div>
            <motion.div
              animate={{ y: [0, -22, -36], opacity: [0, 1, 0], scale: [0.75, 1.05, 0.85] }}
              transition={{ duration: 3.3, delay: 1.2, repeat: Infinity, ease: "easeOut" }}
              className="pointer-events-none absolute bottom-24 right-7 text-base"
            >
              🔥
            </motion.div>

            {/* Bottom Controls */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent p-3.5 pt-14 text-white">
              {featuredShop && (
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={featuredShopHref}
                    className="flex min-w-0 cursor-pointer items-center gap-2 hover:underline"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full border border-white/30 bg-white/15 text-[11px] font-bold">
                      {featuredShop.logo ? (
                        <img
                          src={normalizeMediaUrl(featuredShop.logo)}
                          alt={featuredShop.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        featuredShop.name?.slice(0, 1).toUpperCase()
                      )}
                    </span>
                    <span className="truncate text-xs font-bold">{featuredShop.name}</span>
                    {featuredShop.verified && <VerifiedBadge size={12} />}
                  </Link>
                  <Link
                    to={featuredShopHref}
                    className="shrink-0 cursor-pointer rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-lime backdrop-blur-md transition-colors hover:bg-lime hover:text-black"
                  >
                    Visit Shop
                  </Link>
                </div>
              )}

              <p className="mt-1.5 line-clamp-1 text-xs font-semibold text-white/90">
                {featuredClip?.title || "Neighborhood Spotlight & Offers"}
              </p>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <Link
                  to={watchClipHref}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-lime px-3 py-2 text-xs font-black text-forest shadow-lg transition-colors hover:bg-white"
                >
                  <Play size={13} className="fill-forest" />
                  <span>Watch Clip</span>
                </Link>

                {clips.length > 1 && (
                  <div className="flex items-center gap-1">
                    {clips.map((c, idx) => (
                      <button
                        key={c.id || idx}
                        type="button"
                        onClick={() => setActiveSlide(idx)}
                        aria-label={`Preview clip ${idx + 1}`}
                        className={`h-2 cursor-pointer rounded-full transition-all ${
                          idx === activeSlide ? "w-5 bg-lime" : "w-2 bg-white/40 hover:bg-white/75"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Interactive 3D Isometric Beacon & Mode Deck (completely flicker-free!) */}
        <div className="flex flex-col justify-between gap-3.5">
          {/* Interactive Mode Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-full border border-forest/10 bg-white p-1 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
              {MODE_TABS.map((tab) => {
                const TabIcon = tab.icon;
                const active = activeMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveMode(tab.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? "bg-forest text-white shadow-xs dark:bg-lime dark:text-forest"
                        : "text-slate-600 hover:bg-slate-100 hover:text-forest dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    <TabIcon size={12} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3D Animated Interactive Center Stage (Dark Emerald Holographic Radar & Spotlight Panel) */}
          <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-[26px] border border-emerald-900/20 bg-gradient-to-br from-[#122b22] via-[#17382c] to-[#0f221b] p-5 text-white shadow-xl">
            {/* Animated 3D Orbiting Pulse Rings (purely visual) */}
            <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full border border-lime/20" />
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border border-dashed border-lime/25"
            />
            <motion.div
              animate={{ scale: [1, 1.08, 1], opacity: [0.35, 0.7, 0.35] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
              className="pointer-events-none absolute bottom-4 right-6 h-24 w-24 rounded-full bg-lime/15 blur-2xl"
            />

            <AnimatePresence mode="wait">
              {activeMode === "clips" && (
                <motion.div
                  key="mode-clips"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="relative z-10 flex h-full flex-col justify-between gap-4"
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-lime">
                      <Sparkles size={11} /> 3D Clips Experience
                    </span>
                    <h3 className="mt-3 text-xl font-black tracking-tight">
                      Full-Screen Snap-Scroll Theater
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/75">
                      Swipe through live neighborhood product demos, shop launches, and exclusive reels — react &amp; visit stores instantly.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                    <div className="flex items-center gap-2 text-xs text-white/80">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-lime/20 text-lime font-black">
                        {clips.length || "Live"}
                      </span>
                      <span>Active clips playing nearby</span>
                    </div>
                    <Link
                      to="/clips"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-black text-forest shadow-md transition-colors hover:bg-white"
                    >
                      <span>Open Clips</span>
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                </motion.div>
              )}

              {activeMode === "shops" && (
                <motion.div
                  key="mode-shops"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="relative z-10 flex h-full flex-col justify-between gap-4"
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-lime">
                      <Compass size={11} /> Spotlight Store
                    </span>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/20 bg-white/10 font-black text-lime">
                        {spotlightShop?.logo ? (
                          <img
                            src={getImageUrl(spotlightShop.logo)}
                            alt={spotlightShop.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Store size={20} />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="flex items-center gap-1.5 truncate text-lg font-black">
                          <span className="truncate">{spotlightShop?.name || "Verified Neighborhood Shops"}</span>
                          {spotlightShop?.verified && <VerifiedBadge size={14} />}
                        </h3>
                        <p className="truncate text-xs text-white/70">
                          {spotlightShop?.area || spotlightShop?.district || "Pinned across your local map"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5">
                    <Link
                      to={spotlightShop?._id ? `/shops/${spotlightShop.slug || spotlightShop._id}` : "/shops"}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-white/25"
                    >
                      <span>Visit Store</span>
                      <ArrowUpRight size={13} />
                    </Link>
                    <Link
                      to="/shops?view=map"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-black text-forest transition-colors hover:bg-white"
                    >
                      <MapPin size={13} />
                      <span>Open 3D Map</span>
                    </Link>
                  </div>
                </motion.div>
              )}

              {activeMode === "deals" && (
                <motion.div
                  key="mode-deals"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="relative z-10 flex h-full flex-col justify-between gap-4"
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      <Flame size={11} /> Active Offers &amp; Ads
                    </span>
                    <h3 className="mt-3 text-xl font-black tracking-tight">
                      Live Local Flash Discounts
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-white/75">
                      Discover limited-time markdowns and special neighborhood service promotions directly from local merchants.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5">
                    <Link
                      to="/services"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-white/25"
                    >
                      <span>Service Deals</span>
                    </Link>
                    <Link
                      to="/products?onSale=true"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-black text-forest transition-colors hover:bg-white"
                    >
                      <span>Browse On Sale</span>
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                </motion.div>
              )}

              {activeMode === "stories" && (
                <motion.div
                  key="mode-stories"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.18 }}
                  className="relative z-10 flex h-full flex-col justify-between gap-4"
                >
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-lime">
                      <WandSparkles size={11} /> Community Feed
                    </span>
                    {latestPost ? (
                      <>
                        <h3 className="mt-3 line-clamp-2 text-base font-extrabold leading-snug">
                          {latestPost.body}
                        </h3>
                        <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-white/75">
                          <Heart size={12} className="fill-rose-400 text-rose-400" />
                          <span>{latestPost.likes?.length || 0} neighbor likes</span>
                        </p>
                      </>
                    ) : (
                      <>
                        <h3 className="mt-3 text-xl font-black">Stories from Nearby Makers</h3>
                        <p className="mt-1.5 text-xs text-white/75">
                          Read shop announcements, restock alerts, and neighborhood discussions in one place.
                        </p>
                      </>
                    )}
                  </div>

                  <div className="flex items-center justify-end border-t border-white/10 pt-3.5">
                    <Link
                      to={latestPost ? `/feed/${latestPost._id}` : "/feed"}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-lime px-4 py-2 text-xs font-black text-forest transition-colors hover:bg-white"
                    >
                      <span>See Community Feed</span>
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Bottom Flicker-Free Quick-Visit Pill Dock (stationary links, zero Y-shift under pointer) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {QUICK_PILLS.map((pill) => {
              const PillIcon = pill.icon;
              return (
                <Link
                  key={pill.label}
                  to={pill.to}
                  className="group flex cursor-pointer items-center gap-2 rounded-2xl border border-forest/10 bg-white px-3 py-2.5 shadow-2xs transition-colors hover:border-forest/35 hover:bg-lime/20 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-lime/50 dark:hover:bg-slate-700"
                >
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-xl ${pill.accent}`}>
                    <PillIcon size={14} />
                  </span>
                  <span className="truncate text-[11px] font-extrabold text-forest dark:text-white">
                    {pill.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
