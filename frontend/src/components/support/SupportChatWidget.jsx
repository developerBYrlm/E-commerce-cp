import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clock,
  Headphones,
  Image as ImageIcon,
  Send,
  ShieldAlert,
  Store,
  UserCheck,
  X,
} from "lucide-react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import api from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { getImageUrl } from "../../utils/imageUrl";
import { useSupportChat } from "./SupportChatContext";

const GUEST_TOKEN_KEY = "ls_support_guest_token";

function getOrCreateGuestToken() {
  if (typeof window === "undefined") return "guest-support";
  let token = localStorage.getItem(GUEST_TOKEN_KEY);
  if (!token || token.length < 8) {
    token = `sup_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_TOKEN_KEY, token);
  }
  return token;
}

function formatRemainingCountdown(expiresAt) {
  if (!expiresAt) return "12h 00m";
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return "Expired";
  const totalMins = Math.floor(diff / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${hours}h ${String(mins).padStart(2, "0")}m remaining`;
}

export default function SupportChatWidget() {
  const { user } = useAuth();
  const userId = user?.id || user?._id || "";
  const { isOpen, channel, setChannel, closeSupport } = useSupportChat();
  const [thread, setThread] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [text, setText] = useState("");
  const [pendingImageUrl, setPendingImageUrl] = useState("");
  const [guestName, setGuestName] = useState(() => localStorage.getItem("ls_support_name") || "");
  const [guestContact, setGuestContact] = useState(() => localStorage.getItem("ls_support_contact") || "");
  const [adminOnline, setAdminOnline] = useState(false);
  const [adminTyping, setAdminTyping] = useState(false);
  const [tick, setTick] = useState(0);

  const fileInputRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const socketRef = useRef(null);
  const channelRef = useRef(channel);
  const threadRef = useRef(thread);
  const adminTypingTimerRef = useRef(null);
  const outgoingTypingStopRef = useRef(null);
  const lastTypingTrueAtRef = useRef(0);

  const guestToken = useMemo(() => getOrCreateGuestToken(), []);

  useEffect(() => {
    channelRef.current = channel;
    setAdminTyping(false);
  }, [channel]);

  useEffect(() => {
    threadRef.current = thread;
  }, [thread]);

  const loadThread = useCallback(
    async (silent = false) => {
      if (!isOpen) return;
      if (!silent) setLoading(true);
      try {
        const { data } = await api.get(`/support/current?channel=${channel}`, {
          headers: { "x-support-token": guestToken },
        });
        const nextThread = data?.thread || null;
        setThread(nextThread);
        if (nextThread && typeof nextThread.adminOnline === "boolean") {
          setAdminOnline(nextThread.adminOnline);
        }
      } catch (err) {
        if (!silent) console.warn("Support load error:", err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [channel, guestToken, isOpen]
  );

  // Initial load + gentle 30s fallback sync (Socket.IO handles instant delivery)
  useEffect(() => {
    if (!isOpen) return undefined;
    loadThread();
    const timer = setInterval(() => {
      setTick((t) => t + 1);
      loadThread(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [isOpen, loadThread]);

  // ONE persistent Socket.IO connection while support widget is open (never disconnects on channel toggle!)
  useEffect(() => {
    if (!isOpen) return undefined;
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      withCredentials: true,
      auth: userId ? {} : { supportGuestToken: guestToken },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("support:presence_check", {}, (res) => {
        if (typeof res?.adminOnline === "boolean") setAdminOnline(res.adminOnline);
      });
    });

    socket.on("support:admin_presence", ({ isOnline } = {}) => {
      setAdminOnline(Boolean(isOnline));
      if (!isOnline) setAdminTyping(false);
    });

    socket.on("support:typing", ({ channel: evChan, senderRole, isTyping } = {}) => {
      if (senderRole !== "admin") return;
      if (evChan && evChan !== channelRef.current) return;
      if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);
      if (isTyping) {
        setAdminTyping(true);
        adminTypingTimerRef.current = setTimeout(() => setAdminTyping(false), 4000);
      } else {
        setAdminTyping(false);
      }
    });

    socket.on("support:message", (payload) => {
      if (payload?.channel !== channelRef.current || !payload?.thread) return;
      if (payload?.message?.senderRole === "admin") {
        setAdminTyping(false);
        if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);
      }
      // Replace optimistic state seamlessly with authoritative server thread
      setThread(payload.thread);
    });

    socket.on("support:deleted", (payload) => {
      if (payload?.channel === channelRef.current) {
        setThread(null);
        setAdminTyping(false);
      }
    });

    return () => {
      if (adminTypingTimerRef.current) clearTimeout(adminTypingTimerRef.current);
      if (outgoingTypingStopRef.current) clearTimeout(outgoingTypingStopRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [guestToken, isOpen, userId]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [thread?.messages?.length, adminTyping, isOpen]);

  const emitSupportTyping = useCallback((isTyping) => {
    const socket = socketRef.current;
    if (!socket) return;
    const payload = {
      threadId: threadRef.current?._id || null,
      channel: channelRef.current,
      guestToken: userId ? null : guestToken,
      isTyping: Boolean(isTyping),
    };
    if (!isTyping) {
      if (outgoingTypingStopRef.current) {
        clearTimeout(outgoingTypingStopRef.current);
        outgoingTypingStopRef.current = null;
      }
      lastTypingTrueAtRef.current = 0;
      socket.emit("support:typing", payload);
      return;
    }
    const now = Date.now();
    if (now - lastTypingTrueAtRef.current > 1100) {
      lastTypingTrueAtRef.current = now;
      socket.emit("support:typing", payload);
    }
    if (outgoingTypingStopRef.current) clearTimeout(outgoingTypingStopRef.current);
    outgoingTypingStopRef.current = setTimeout(() => {
      lastTypingTrueAtRef.current = 0;
      socketRef.current?.emit("support:typing", { ...payload, isTyping: false });
    }, 2200);
  }, [guestToken, userId]);

  async function handleImagePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const { data } = await api.post("/support/upload?folder=customers", formData);
      if (data?.url) {
        setPendingImageUrl(data.url);
      }
    } catch (err) {
      toast.error(err.message || "Could not upload image");
    } finally {
      setUploadingImage(false);
      if (e.target) e.target.value = "";
    }
  }

  async function handleSend(e) {
    e.preventDefault();
    const cleanText = text.trim();
    const imgToSend = pendingImageUrl;
    if (!cleanText && !imgToSend) {
      toast.error("Please type a message or attach an image.");
      return;
    }

    if (!user && guestName.trim()) {
      localStorage.setItem("ls_support_name", guestName.trim());
    }
    if (!user && guestContact.trim()) {
      localStorage.setItem("ls_support_contact", guestContact.trim());
    }

    const clientTempId = `sup_tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      _id: clientTempId,
      senderRole: "user",
      senderName: user?.name || guestName.trim() || "You",
      text: cleanText,
      imageUrl: imgToSend,
      createdAt: new Date().toISOString(),
      _pending: true,
    };

    // 0ms instant UI clear & bubble append!
    setText("");
    setPendingImageUrl("");
    emitSupportTyping(false);
    setThread((prev) => ({
      ...(prev || { channel, messages: [], startedAt: optimisticMsg.createdAt }),
      messages: [...(prev?.messages || []), optimisticMsg],
    }));

    setSending(true);
    try {
      const { data } = await api.post(
        "/support/message",
        {
          channel,
          text: cleanText,
          imageUrl: imgToSend,
          guestToken,
          clientTempId,
          senderName: user?.name || guestName.trim() || undefined,
          senderPhone: user?.phone || guestContact.trim() || undefined,
        },
        { headers: { "x-support-token": guestToken } }
      );
      if (data?.thread) setThread(data.thread);
    } catch (err) {
      setThread((prev) =>
        prev
          ? { ...prev, messages: (prev.messages || []).filter((m) => m._id !== clientTempId) }
          : null
      );
      setText(cleanText);
      if (imgToSend) setPendingImageUrl(imgToSend);
      toast.error(err.message || "Failed to send support message");
    } finally {
      setSending(false);
    }
  }

  if (!isOpen || user?.role === "admin") return null;

  const isOwnerChannel = channel === "owner";
  const accentHeaderClass = isOwnerChannel
    ? "bg-gradient-to-r from-slate-900 via-emerald-950 to-amber-900"
    : "bg-gradient-to-r from-forest via-emerald-800 to-teal-800";

  void tick;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-end bg-slate-950/35 p-2 sm:p-5 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-label="Live Admin Help Desk"
        className="flex h-[86vh] max-h-[640px] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-emerald-900/20 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Distinct Help-Desk Header */}
        <div className={`${accentHeaderClass} px-4 py-3.5 text-white`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/15 text-lime shadow-inner">
                {isOwnerChannel ? <Store size={19} /> : <Headphones size={19} />}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-emerald-950 ${
                    adminOnline ? "bg-emerald-400" : "bg-slate-400"
                  }`}
                />
              </span>
              <div>
                <h3 className="text-sm font-black tracking-tight sm:text-base">
                  {isOwnerChannel ? "Shop Owner Live Support" : "Customer Live Support"}
                </h3>
                <p className="flex items-center gap-1.5 text-[11px] text-emerald-100/90">
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                      adminTyping
                        ? "bg-lime animate-pulse"
                        : adminOnline
                          ? "bg-emerald-400"
                          : "bg-slate-300/70"
                    }`}
                  />
                  <span>
                    {adminTyping
                      ? "Admin is typing…"
                      : adminOnline
                        ? "Admin Online · Instant reply"
                        : "Admin Offline · Leave a message"}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeSupport}
              aria-label="Close support chat"
              className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/80 hover:bg-white/20 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          {/* Desk Switcher Pills */}
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/25 p-1">
            <button
              type="button"
              onClick={() => setChannel("customer")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition ${
                channel === "customer"
                  ? "bg-white text-forest shadow-xs"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <UserCheck size={13} /> Customer Support
            </button>
            <button
              type="button"
              onClick={() => setChannel("owner")}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold transition ${
                channel === "owner"
                  ? "bg-amber-400 text-slate-950 shadow-xs"
                  : "text-white/80 hover:text-white"
              }`}
            >
              <Store size={13} /> Owner Support
            </button>
          </div>
        </div>

        {/* Mandatory 12-Hour Auto-Removal Banner */}
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] font-semibold text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-1.5">
            <Clock size={14} className="shrink-0 text-amber-600" />
            <span>
              চ্যাট শুরু হওয়ার <strong>১২ ঘন্টা পর</strong> এই মেসেজ অটো রিমুভ হয়ে যাবে (Auto-deletes in 12h).
            </span>
          </div>
          {thread?.expiresAt && (
            <span className="shrink-0 rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-950 dark:bg-amber-900 dark:text-amber-100">
              {formatRemainingCountdown(thread.expiresAt)}
            </span>
          )}
        </div>

        {/* Guest identity quick fields (only before first message if guest) */}
        {!user && !thread && (
          <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
            <input
              type="text"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="আপনার নাম (Optional)"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-forest focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={guestContact}
              onChange={(e) => setGuestContact(e.target.value)}
              placeholder="ফোন / ইমেইল (Optional)"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-forest focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        )}

        {/* Messages Feed */}
        <div ref={messagesContainerRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-3.5 dark:bg-slate-950/50">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading support session…</div>
          ) : !thread?.messages?.length ? (
            <div className="my-6 rounded-2xl border border-dashed border-emerald-300 bg-white p-5 text-center dark:border-slate-700 dark:bg-slate-900">
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-emerald-100 text-forest dark:bg-emerald-950 dark:text-emerald-300">
                <ShieldAlert size={20} />
              </div>
              <h4 className="mt-3 text-sm font-extrabold text-forest dark:text-white">
                {isOwnerChannel
                  ? "Shop Owner Admin Support Desk"
                  : "Customer Admin Support Desk"}
              </h4>
              <p className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                যেকোনো সমস্যায় সরাসরি অ্যাডমিনের সাথে লাইভ চ্যাট করুন। এখানে শুধুমাত্র{" "}
                <strong>টেক্সট</strong> এবং <strong>ছবি (Images)</strong> পাঠানো যাবে। চ্যাট শুরুর ১২ ঘন্টা পর সব তথ্য অটোমেটিক মুছে যাবে।
              </p>
            </div>
          ) : (
            thread.messages.map((m, idx) => {
              const isFromAdmin = m.senderRole === "admin";
              return (
                <div
                  key={m._id || idx}
                  className={`flex flex-col ${isFromAdmin ? "items-start" : "items-end"}`}
                >
                  <span className="mb-0.5 flex items-center gap-1 px-1 text-[10px] font-bold text-slate-400">
                    {isFromAdmin ? `Admin (${m.senderName || "Support"})` : "You"} ·{" "}
                    {m._pending ? (
                      <span className="inline-flex items-center gap-0.5 text-emerald-600">
                        <Clock size={9} className="animate-pulse" /> Sending…
                      </span>
                    ) : (
                      new Date(m.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    )}
                  </span>
                  <div
                    className={`max-w-[85%] overflow-hidden rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                      m._pending ? "opacity-85" : ""
                    } ${
                      isFromAdmin
                        ? "rounded-tl-sm border border-emerald-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        : isOwnerChannel
                          ? "rounded-tr-sm bg-amber-600 text-white"
                          : "rounded-tr-sm bg-forest text-white"
                    }`}
                  >
                    {m.imageUrl && (
                      <a
                        href={getImageUrl(m.imageUrl)}
                        target="_blank"
                        rel="noreferrer"
                        className="mb-1.5 block overflow-hidden rounded-xl border border-black/10"
                      >
                        <img
                          src={getImageUrl(m.imageUrl)}
                          alt="Support attachment"
                          className="max-h-48 w-full object-cover"
                        />
                      </a>
                    )}
                    {m.text && <p data-message-body="true" data-no-i18n="true" className="whitespace-pre-wrap leading-relaxed">{m.text}</p>}
                  </div>
                </div>
              );
            })
          )}

          {/* Live Admin Typing Bubble */}
          {adminTyping && (
            <div className="flex items-start">
              <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-emerald-200 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Admin is typing</span>
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" />
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.2s]" />
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.4s]" />
              </div>
            </div>
          )}
        </div>

        {/* Attached Image Preview */}
        {pendingImageUrl && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-emerald-50/70 px-3.5 py-2 dark:border-slate-800 dark:bg-slate-800">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={getImageUrl(pendingImageUrl)}
                alt="Preview"
                className="h-10 w-10 rounded-lg object-cover border border-emerald-300"
              />
              <span className="truncate text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                Image ready to send
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingImageUrl("")}
              className="btn btn-xs btn-ghost text-rose-600"
            >
              Remove
            </button>
          </div>
        )}

        {/* Compose Bar (Images + Text ONLY) */}
        <form
          onSubmit={handleSend}
          className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleImagePick}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingImage || sending}
            onClick={() => fileInputRef.current?.click()}
            title="Attach Image Only"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-forest hover:text-forest dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            {uploadingImage ? (
              <span className="loading loading-spinner loading-xs" />
            ) : (
              <ImageIcon size={17} />
            )}
          </button>
          <input
            type="text"
            value={text}
            onChange={(e) => {
              const val = e.target.value;
              setText(val);
              emitSupportTyping(Boolean(val.trim()));
            }}
            placeholder="Write message to Admin..."
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-forest focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={uploadingImage || (!text.trim() && !pendingImageUrl)}
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-white transition disabled:opacity-40 ${
              isOwnerChannel
                ? "bg-amber-600 hover:bg-amber-700"
                : "bg-forest hover:bg-forest/90"
            }`}
            aria-label="Send support message"
          >
            <Send size={15} />
          </button>
        </form>
      </div>
    </div>
  );
}
