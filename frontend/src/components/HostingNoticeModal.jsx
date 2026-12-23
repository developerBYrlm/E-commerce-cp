import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  Server,
  Sparkles,
  Video,
  X,
} from "lucide-react";

const AFFECTED_ITEMS = [
  { icon: ImageIcon, label: "Images" },
  { icon: Video, label: "Videos" },
  { icon: Film, label: "Clips" },
  { icon: MapPin, label: "Maps" },
  { icon: Layers, label: "Some Features" },
];

export default function HostingNoticeModal() {
  const location = useLocation();
  const prevPathRef = useRef(location.pathname);
  const [open, setOpen] = useState(true);

  // Re-open whenever navigating back to the Home page from another route
  useEffect(() => {
    const prevPath = prevPathRef.current;
    prevPathRef.current = location.pathname;
    if (location.pathname === "/" && prevPath !== "/") {
      setOpen(true);
    }
  }, [location.pathname]);

  // Allow dismissing with Escape key
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="hosting-notice-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hosting-notice-title"
          data-testid="hosting-notice-modal"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Subtle top accent bar */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-forest via-emerald-500 to-lime" />

            {/* Close button */}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close notice"
              data-testid="hosting-notice-close"
              className="absolute right-3.5 top-3.5 grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <X size={16} />
            </button>

            {/* Header */}
            <div className="flex items-start gap-3 pr-8">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700 shadow-xs dark:bg-amber-950/60 dark:text-amber-300">
                <Server size={20} />
              </span>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-300">
                  <AlertTriangle size={11} />
                  Free Hosting Notice
                </span>
                <h2
                  id="hosting-notice-title"
                  className="mt-1.5 text-base sm:text-lg font-black tracking-tight text-forest dark:text-white"
                >
                  Server &amp; Project Status
                </h2>
              </div>
            </div>

            {/* Render free hosting notice */}
            <div className="mt-4 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/25 dark:text-amber-100">
              <p className="font-semibold">
                Due to <strong className="font-black">Render Free Hosting Server</strong> limitations,{" "}
                <strong className="font-black">images, videos, clips, maps</strong>, and some features may
                not load or be visible properly right now.
              </p>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {AFFECTED_ITEMS.map(({ icon: Icon, label }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:border-amber-800/60 dark:bg-slate-900/80 dark:text-amber-200"
                  >
                    <Icon size={11} />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* 93% Under Processing Progress Box */}
            <div className="mt-4 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/25">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-forest dark:text-lime">
                  <Loader2 size={14} className="animate-spin text-emerald-600 dark:text-lime" />
                  Project Under Processing
                </span>
                <span
                  data-testid="hosting-notice-progress-label"
                  className="rounded-full bg-forest px-2.5 py-0.5 text-[11px] font-black tabular-nums text-lime shadow-2xs"
                >
                  93% Complete
                </span>
              </div>

              {/* Animated loading bar */}
              <div
                className="relative mt-3 h-3 w-full overflow-hidden rounded-full bg-emerald-200/70 dark:bg-slate-800"
                role="progressbar"
                aria-valuenow={93}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Project completion progress"
              >
                <motion.div
                  initial={{ width: "0%" }}
                  animate={{ width: "93%" }}
                  transition={{ duration: 1.15, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                  className="relative h-full rounded-full bg-gradient-to-r from-forest via-emerald-500 to-lime"
                >
                  <motion.span
                    aria-hidden="true"
                    animate={{ x: ["-100%", "220%"] }}
                    transition={{ repeat: Infinity, duration: 1.8, ease: "linear" }}
                    className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent"
                  />
                </motion.div>
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-emerald-900/80 dark:text-emerald-200/80">
                <span>Not fully complete yet · Polishing features</span>
                <span className="font-bold tabular-nums">7% left</span>
              </div>
            </div>

            {/* Action button */}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-forest px-4 py-2.5 text-xs sm:text-sm font-black text-lime shadow-md shadow-forest/20 transition hover:bg-emerald-900 active:scale-[0.98]"
            >
              <Sparkles size={15} />
              <span>Got it, Continue to LocalSphere</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
