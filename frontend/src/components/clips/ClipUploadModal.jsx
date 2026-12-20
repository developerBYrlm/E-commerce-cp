import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Film, Hash, Loader2, Music2, Sparkles, UploadCloud, X } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { DEFAULT_TOPIC_OPTIONS, getClipsRequestHeaders } from "../../utils/clipsSession";

async function extractVideoMetaAndPoster(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = objectUrl;

    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timer = setTimeout(() => finish({ durationMs: 15000, posterBlob: null, previewUrl: "" }), 5000);

    video.onloadedmetadata = () => {
      const durationMs = Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration * 1000) : 15000;
      const captureAt = Math.min(0.6, Math.max(0.1, (video.duration || 1) * 0.1));
      try {
        video.currentTime = captureAt;
      } catch {
        clearTimeout(timer);
        finish({ durationMs, posterBlob: null, previewUrl: "" });
      }
    };

    video.onseeked = () => {
      try {
        const w = Math.min(540, video.videoWidth || 360);
        const h = Math.round((w * (video.videoHeight || 640)) / Math.max(1, video.videoWidth || 360));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(video, 0, 0, w, h);
        const durationMs = Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration * 1000) : 15000;
        canvas.toBlob(
          (blob) => {
            clearTimeout(timer);
            finish({
              durationMs,
              posterBlob: blob,
              previewUrl: canvas.toDataURL("image/jpeg", 0.8),
            });
          },
          "image/jpeg",
          0.8
        );
      } catch {
        clearTimeout(timer);
        finish({ durationMs: 15000, posterBlob: null, previewUrl: "" });
      }
    };

    video.onerror = () => {
      clearTimeout(timer);
      finish({ durationMs: 15000, posterBlob: null, previewUrl: "" });
    };
  });
}

export default function ClipUploadModal({ open, onClose, onCreated }) {
  const fileInputRef = useRef(null);
  const [videoFile, setVideoFile] = useState(null);
  const [posterBlob, setPosterBlob] = useState(null);
  const [posterPreview, setPosterPreview] = useState("");
  const [durationMs, setDurationMs] = useState(15000);

  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [hashtagsText, setHashtagsText] = useState("");
  const [audioTitle, setAudioTitle] = useState("Original Audio");
  const [captionsText, setCaptionsText] = useState("");
  const [selectedTopics, setSelectedTopics] = useState(["Local Shops"]);
  const [submitting, setSubmitting] = useState(false);

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      toast.error("Video must be 40 MB or smaller");
      return;
    }
    setVideoFile(file);
    const meta = await extractVideoMetaAndPoster(file);
    setDurationMs(meta.durationMs);
    setPosterBlob(meta.posterBlob);
    setPosterPreview(meta.previewUrl);
    if (!title) {
      setTitle(file.name.replace(/\.[^/.]+$/, "").slice(0, 80));
    }
  }

  function toggleTopic(topic) {
    setSelectedTopics((prev) =>
      prev.includes(topic)
        ? prev.length > 1
          ? prev.filter((item) => item !== topic)
          : prev
        : [...prev, topic].slice(0, 4)
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!videoFile) {
      toast.error("Please select a vertical clip video first");
      return;
    }
    setSubmitting(true);
    try {
      const videoFd = new FormData();
      videoFd.append("video", videoFile);
      const { data: videoRes } = await api.post("/uploads/video", videoFd);

      let posterUrl = "";
      if (posterBlob) {
        try {
          const imgFd = new FormData();
          imgFd.append("image", posterBlob, "clip-poster.jpg");
          const { data: imgRes } = await api.post("/uploads/image", imgFd);
          posterUrl = imgRes?.url || "";
        } catch {
          posterUrl = "";
        }
      }

      const rawTags = hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#+/, "").trim())
        .filter(Boolean);

      const { data } = await api.post(
        "/clips",
        {
          title: title || "New Clip",
          caption,
          captionsText,
          videoUrl: videoRes.url,
          posterUrl,
          durationMs,
          hashtags: rawTags,
          topics: selectedTopics,
          audioTitle: audioTitle || "Original Audio",
        },
        { headers: getClipsRequestHeaders() }
      );

      toast.success("Clip published!");
      onCreated?.(data.clip);
      setVideoFile(null);
      setPosterBlob(null);
      setPosterPreview("");
      setTitle("");
      setCaption("");
      setHashtagsText("");
      setCaptionsText("");
      onClose?.();
    } catch (error) {
      toast.error(error?.message || "Failed to publish clip");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ y: 20, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 16, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-[#1c1d1f] p-6 text-white shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime/20 text-lime">
                  <Film className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Upload New Clip</h2>
                  <p className="text-xs text-white/60">9:16 vertical MP4 / WebM / MOV up to 40 MB</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-white/25 bg-white/5 p-4 transition hover:border-lime/70 hover:bg-white/10"
              >
                {posterPreview ? (
                  <img src={posterPreview} alt="Clip preview" className="h-24 w-14 rounded-xl object-cover shadow" />
                ) : (
                  <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded-xl bg-white/10 text-lime">
                    <UploadCloud className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">
                    {videoFile ? videoFile.name : "Choose 9:16 vertical video"}
                  </p>
                  <p className="mt-1 text-xs text-white/60">
                    {videoFile
                      ? `${(videoFile.size / (1024 * 1024)).toFixed(1)} MB • ${(durationMs / 1000).toFixed(1)}s detected`
                      : "Auto-extracts duration and cover thumbnail"}
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-white/75">Clip Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fresh Arrivals at Showroom"
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder-white/35 focus:border-lime focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-white/75">Caption & #Hashtags</label>
                <textarea
                  rows={2}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Tell viewers about this clip... Use #hashtags directly"
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-sm text-white placeholder-white/35 focus:border-lime focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-white/75">
                    <Hash className="h-3.5 w-3.5 text-lime" /> Extra Hashtags
                  </label>
                  <input
                    type="text"
                    value={hashtagsText}
                    onChange={(e) => setHashtagsText(e.target.value)}
                    placeholder="#local #dhaka #offers"
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder-white/35 focus:border-lime focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-white/75">
                    <Music2 className="h-3.5 w-3.5 text-lime" /> Audio Tag
                  </label>
                  <input
                    type="text"
                    value={audioTitle}
                    onChange={(e) => setAudioTitle(e.target.value)}
                    placeholder="Original Audio"
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder-white/35 focus:border-lime focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white/75">
                  <Sparkles className="h-3.5 w-3.5 text-lime" /> Topic Categories (up to 4)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DEFAULT_TOPIC_OPTIONS.map((topic) => {
                    const active = selectedTopics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => toggleTopic(topic)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? "bg-lime text-black font-bold"
                            : "bg-white/10 text-white/80 hover:bg-white/20"
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-white/75">
                  Optional Subtitles / On-Screen Captions
                </label>
                <input
                  type="text"
                  value={captionsText}
                  onChange={(e) => setCaptionsText(e.target.value)}
                  placeholder="Optional transcript shown when CC is enabled"
                  className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder-white/35 focus:border-lime focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-black transition hover:opacity-95 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Publishing Clip...
                  </>
                ) : (
                  "Publish Clip"
                )}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
