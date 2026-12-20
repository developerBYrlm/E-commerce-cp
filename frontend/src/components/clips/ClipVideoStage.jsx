import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { AnimatePresence, motion } from "framer-motion";
import { FastForward, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { formatVideoClock, normalizeMediaUrl, queueClipTelemetry } from "../../utils/clipsSession";

export default function ClipVideoStage({
  clip,
  isActive,
  shouldPreload,
  muted,
  onToggleMuted,
  showMuteOverlay = true,
  playbackRate = 1,
  captionsEnabled = false,
  onImpression,
  onDoubleTapLike,
  seekDeltaSignal,
  playToggleSignal,
}) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const stageRef = useRef(null);
  const tapTimerRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const longPressActiveRef = useRef(false);
  const impressionSentRef = useRef(false);

  // Active watch-time accumulator (strictly excludes paused time)
  const watchStatsRef = useRef({
    accumulatedMs: 0,
    playStartedAt: null,
    durationMs: Number(clip?.durationMs || 15000),
    loops: 0,
    lastTimeSec: 0,
    flushedOnLeave: false,
  });

  const [paused, setPaused] = useState(false);
  const [pauseIndicator, setPauseIndicator] = useState(null); // "play" | "pause" | null
  const [isSpeedBoost, setIsSpeedBoost] = useState(false);
  const [hearts, setHearts] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState((clip?.durationMs || 15000) / 1000);
  const [scrubbing, setScrubbing] = useState(false);
  const [buffering, setBuffering] = useState(true);

  const srcUrl = normalizeMediaUrl(clip?.videoUrl);
  const isHlsSource = /\.m3u8(\?.*)?$/i.test(srcUrl);

  // Reset telemetry counters when clip changes
  useEffect(() => {
    impressionSentRef.current = false;
    watchStatsRef.current = {
      accumulatedMs: 0,
      playStartedAt: null,
      durationMs: Number(clip?.durationMs || 15000),
      loops: 0,
      lastTimeSec: 0,
      flushedOnLeave: false,
    };
    setPaused(false);
    setCurrentTime(0);
    setDuration((clip?.durationMs || 15000) / 1000);
    setBuffering(true);
  }, [clip?.id, clip?.durationMs]);

  // Attach HLS.js or direct MP4/WebM source when active or adjacent preload window
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !srcUrl) return undefined;

    if (!isActive && !shouldPreload) {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute("src");
      video.load();
      return undefined;
    }

    if (isHlsSource && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: isActive ? 20 : 6,
      });
      hls.loadSource(srcUrl);
      hls.attachMedia(video);
      hlsRef.current = hls;
      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (video.getAttribute("src") !== srcUrl) {
      video.src = srcUrl;
      video.preload = isActive ? "auto" : "metadata";
    }
    return undefined;
  }, [srcUrl, isHlsSource, isActive, shouldPreload]);

  // Sync mute & playback speed cleanly
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = Boolean(muted);
    video.playbackRate = isSpeedBoost ? 2 : playbackRate;
  }, [muted, playbackRate, isSpeedBoost, isActive]);

  // Control play/pause & report telemetry when becoming active or scrolling away
  useEffect(() => {
    const video = videoRef.current;
    const stats = watchStatsRef.current;
    if (!video) return undefined;

    if (isActive) {
      stats.flushedOnLeave = false;
      setPaused(false);
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Respect browser autoplay lock gracefully if unmuted before gesture
          setPaused(true);
        });
      }
      if (!impressionSentRef.current) {
        impressionSentRef.current = true;
        onImpression?.(clip);
      }
    } else {
      video.pause();
      if (stats.playStartedAt) {
        stats.accumulatedMs += Date.now() - stats.playStartedAt;
        stats.playStartedAt = null;
      }
      if (stats.accumulatedMs > 0 && !stats.flushedOnLeave && clip?.id) {
        stats.flushedOnLeave = true;
        queueClipTelemetry({
          clip_id: clip.id,
          watch_time_ms: Math.round(stats.accumulatedMs),
          video_duration_ms: Math.round(stats.durationMs || 15000),
          replay_count: stats.loops,
        });
      }
    }

    return () => {
      if (stats.playStartedAt) {
        stats.accumulatedMs += Date.now() - stats.playStartedAt;
        stats.playStartedAt = null;
      }
      if (isActive && stats.accumulatedMs > 0 && !stats.flushedOnLeave && clip?.id) {
        stats.flushedOnLeave = true;
        queueClipTelemetry({
          clip_id: clip.id,
          watch_time_ms: Math.round(stats.accumulatedMs),
          video_duration_ms: Math.round(stats.durationMs || 15000),
          replay_count: stats.loops,
        });
      }
    };
  }, [isActive, clip?.id]);

  // Handle external keyboard play/pause signal (Spacebar)
  useEffect(() => {
    if (!isActive || !playToggleSignal?.ts) return;
    togglePlayPause();
  }, [playToggleSignal?.ts]);

  // Handle external keyboard seek signal (Left / Right +/-5s)
  useEffect(() => {
    const video = videoRef.current;
    if (!isActive || !seekDeltaSignal?.ts || !video) return;
    const next = Math.max(0, Math.min(video.duration || duration || 0, (video.currentTime || 0) + seekDeltaSignal.delta));
    video.currentTime = next;
    setCurrentTime(next);
  }, [seekDeltaSignal?.ts]);

  function togglePlayPause() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setPaused(false);
      setPauseIndicator("play");
    } else {
      video.pause();
      setPaused(true);
      setPauseIndicator("pause");
    }
    setTimeout(() => setPauseIndicator(null), 550);
  }

  function spawnHeartAt(clientX, clientY) {
    const rect = stageRef.current?.getBoundingClientRect();
    const x = rect ? clientX - rect.left : 180;
    const y = rect ? clientY - rect.top : 280;
    const id = `${Date.now()}_${Math.random()}`;
    setHearts((prev) => [...prev.slice(-6), { id, x, y }]);
    setTimeout(() => {
      setHearts((prev) => prev.filter((item) => item.id !== id));
    }, 800);
  }

  function handlePointerDown(e) {
    if (e.target.closest("[data-clip-interactive='true']")) return;
    if (e.button !== undefined && e.button !== 0) return;

    longPressActiveRef.current = false;
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      longPressActiveRef.current = true;
      setIsSpeedBoost(true);
    }, 320);
  }

  function handlePointerUp(e) {
    clearTimeout(longPressTimerRef.current);
    if (longPressActiveRef.current) {
      setIsSpeedBoost(false);
      setTimeout(() => {
        longPressActiveRef.current = false;
      }, 60);
      return;
    }
    if (e.target.closest("[data-clip-interactive='true']")) return;

    // Disambiguate single tap (play/pause) from double tap (heart + like)
    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      spawnHeartAt(e.clientX, e.clientY);
      onDoubleTapLike?.(clip);
    } else {
      tapTimerRef.current = setTimeout(() => {
        tapTimerRef.current = null;
        togglePlayPause();
      }, 220);
    }
  }

  function handlePointerCancel() {
    clearTimeout(longPressTimerRef.current);
    if (longPressActiveRef.current) {
      longPressActiveRef.current = false;
      setIsSpeedBoost(false);
    }
  }

  function handleScrubChange(e) {
    const val = Number(e.target.value);
    setCurrentTime(val);
    if (videoRef.current) {
      videoRef.current.currentTime = val;
    }
  }

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      ref={stageRef}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerCancel}
      className="relative h-full w-full select-none overflow-hidden bg-black"
    >
      {/* Subtle blurred poster fallback under video before first frame */}
      {clip?.posterUrl && (
        <img
          src={normalizeMediaUrl(clip.posterUrl)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 blur-xl scale-105"
        />
      )}

      <video
        ref={videoRef}
        poster={clip?.posterUrl ? normalizeMediaUrl(clip.posterUrl) : undefined}
        playsInline
        loop
        muted={muted}
        onPlay={() => {
          setPaused(false);
          setBuffering(false);
          if (!watchStatsRef.current.playStartedAt) {
            watchStatsRef.current.playStartedAt = Date.now();
          }
        }}
        onPause={() => {
          if (watchStatsRef.current.playStartedAt) {
            watchStatsRef.current.accumulatedMs += Date.now() - watchStatsRef.current.playStartedAt;
            watchStatsRef.current.playStartedAt = null;
          }
        }}
        onWaiting={() => setBuffering(true)}
        onCanPlay={() => setBuffering(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
            watchStatsRef.current.durationMs = d * 1000;
          }
          setBuffering(false);
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime || 0;
          // Detect full loop rollover
          if (watchStatsRef.current.lastTimeSec > 2 && t < 0.7 && t < watchStatsRef.current.lastTimeSec - 1.5) {
            watchStatsRef.current.loops += 1;
          }
          watchStatsRef.current.lastTimeSec = t;
          if (!scrubbing) setCurrentTime(t);
        }}
        className="relative z-[1] h-full w-full object-cover"
      />

      {/* Buffering spinner */}
      {buffering && isActive && !paused && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/25 border-t-white" />
        </div>
      )}

      {/* Persistent Pause Indicator OR Tap Play/Pause Flash */}
      <AnimatePresence>
        {(paused || pauseIndicator) && (
          <motion.div
            key={paused ? "paused-overlay" : pauseIndicator}
            initial={{ opacity: 0, scale: 0.72 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.15 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md">
              {paused && pauseIndicator !== "play" ? (
                <Play className="ml-0.5 h-8 w-8 fill-white" />
              ) : (
                <Pause className="h-8 w-8 fill-white" />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Double-Tap Floating Heart Bursts */}
      <AnimatePresence>
        {hearts.map((heart) => (
          <motion.div
            key={heart.id}
            initial={{ opacity: 1, scale: 0.4, y: 0, rotate: -12 }}
            animate={{ opacity: 0, scale: 1.75, y: -70, rotate: 10 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.72, ease: "easeOut" }}
            style={{ left: heart.x - 28, top: heart.y - 28 }}
            className="pointer-events-none absolute z-30 text-5xl drop-shadow-[0_6px_18px_rgba(243,62,88,0.65)]"
          >
            ❤️
          </motion.div>
        ))}
      </AnimatePresence>

      {/* 2x Long-Press Speed Indicator */}
      <AnimatePresence>
        {isSpeedBoost && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/70 px-3.5 py-1.5 text-xs font-bold text-white shadow-lg backdrop-blur-md"
          >
            <FastForward className="h-3.5 w-3.5 text-lime" />
            <span>2x Speed</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top-Right Persistent Mute/Unmute Pill */}
      {showMuteOverlay && (
        <button
          type="button"
          data-clip-interactive="true"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMuted?.();
          }}
          aria-label={muted ? "Unmute audio" : "Mute audio"}
          className="absolute right-3.5 top-3.5 z-30 flex h-10 items-center gap-1.5 rounded-full bg-black/45 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/65"
        >
          {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-lime" />}
          <span className="hidden sm:inline">{muted ? "Tap for sound" : "Sound on"}</span>
        </button>
      )}

      {/* Optional Captions / Subtitles Overlay */}
      {captionsEnabled && (clip?.captionsText || clip?.caption || clip?.title) && (
        <div className="pointer-events-none absolute bottom-32 left-4 right-16 z-20 flex justify-center sm:bottom-28">
          <p className="max-w-[90%] rounded-lg bg-black/75 px-3 py-1.5 text-center text-xs font-medium leading-relaxed text-white shadow-lg backdrop-blur-sm sm:text-sm">
            {clip.captionsText || clip.caption || clip.title}
          </p>
        </div>
      )}

      {/* Slim Bottom Interactive Progress Scrubber */}
      <div
        data-clip-interactive="true"
        onClick={(e) => e.stopPropagation()}
        className="group/scrub absolute bottom-0 left-0 right-0 z-30 px-0.5 pb-0.5 pt-4"
      >
        {scrubbing && (
          <div className="mb-2 flex justify-center">
            <span className="rounded-full bg-black/80 px-2.5 py-1 text-[11px] font-bold tracking-wider text-white shadow">
              {formatVideoClock(currentTime)} / {formatVideoClock(duration)}
            </span>
          </div>
        )}

        <div className="relative flex h-3 items-end">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/25 transition-all duration-150 group-hover/scrub:h-[6px]">
            <div
              className="h-full rounded-full bg-white transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.1}
            value={currentTime}
            onMouseDown={() => setScrubbing(true)}
            onTouchStart={() => setScrubbing(true)}
            onMouseUp={() => setScrubbing(false)}
            onTouchEnd={() => setScrubbing(false)}
            onChange={handleScrubChange}
            aria-label="Seek video timeline"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
      </div>
    </div>
  );
}
