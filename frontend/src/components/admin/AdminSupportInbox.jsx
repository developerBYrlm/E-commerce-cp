import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock,
  Headphones,
  Image as ImageIcon,
  Send,
  Store,
  Trash2,
  UserCheck,
} from "lucide-react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../../api/client";
import { getImageUrl } from "../../utils/imageUrl";

function formatRemaining(expiresAt) {
  if (!expiresAt) return "12h";
  const diff = new Date(expiresAt).getTime() - Date.now();
  if (diff <= 0) return "Expired";
  const totalMins = Math.floor(diff / 60000);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m left`;
}

function getThreadOwnerKey(thread) {
  if (!thread) return "";
  const uid = thread.user ? String(thread.user?._id || thread.user) : "";
  return uid ? `u:${uid}` : thread.guestToken ? `g:${thread.guestToken}` : "";
}

export default function AdminSupportInbox() {
  const queryClient = useQueryClient();
  const [channelFilter, setChannelFilter] = useState("all"); // "all" | "customer" | "owner"
  const [threads, setThreads] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [activeThread, setActiveThread] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [replyImageUrl, setReplyImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sending, setSending] = useState(false);

  // Live online/typing maps for visitors (keyed by "u:<userId>" or "g:<guestToken>")
  const [onlineMap, setOnlineMap] = useState({});
  const [typingMap, setTypingMap] = useState({});

  const fileRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const socketRef = useRef(null);
  const activeIdRef = useRef(null);
  const activeThreadRef = useRef(null);
  const threadsRef = useRef([]);
  const typingTimersRef = useRef(new Map());
  const outgoingTypingStopRef = useRef(null);
  const lastTypingTrueAtRef = useRef(0);

  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    activeThreadRef.current = activeThread;
  }, [activeThread]);

  const checkAllPresence = useCallback((items = []) => {
    const socket = socketRef.current;
    if (!socket?.connected || !items.length) return;
    const userIds = [];
    const guestTokens = [];
    for (const t of items) {
      const uid = t.user ? String(t.user?._id || t.user) : "";
      if (uid) userIds.push(uid);
      else if (t.guestToken) guestTokens.push(t.guestToken);
    }
    socket.emit("support:presence_check", { userIds, guestTokens }, (res) => {
      if (!res) return;
      setOnlineMap((prev) => {
        const next = { ...prev };
        for (const [id, info] of Object.entries(res.users || {})) {
          next[`u:${id}`] = Boolean(info?.isOnline);
        }
        for (const [tok, info] of Object.entries(res.guests || {})) {
          next[`g:${tok}`] = Boolean(info?.isOnline);
        }
        return next;
      });
    });
  }, []);

  const loadThreads = useCallback(async () => {
    setLoadingList(true);
    try {
      const { data } = await api.get("/support/admin/threads", {
        params: { channel: channelFilter },
      });
      const list = data?.items || [];
      setThreads(list);
      const seeded = {};
      for (const t of list) {
        const key = getThreadOwnerKey(t);
        if (key && typeof t.isOnline === "boolean") seeded[key] = t.isOnline;
      }
      setOnlineMap((prev) => ({ ...prev, ...seeded }));
      checkAllPresence(list);
    } catch (err) {
      toast.error(err.message || "Failed to load support inbox");
    } finally {
      setLoadingList(false);
    }
  }, [channelFilter, checkAllPresence]);

  useEffect(() => {
    loadThreads();
  }, [loadThreads]);

  const openThread = async (threadId) => {
    setActiveId(threadId);
    try {
      const { data } = await api.get(`/support/admin/threads/${threadId}`);
      setActiveThread(data?.thread || null);
      setThreads((prev) =>
        prev.map((t) => (t._id === threadId ? { ...t, unreadByAdmin: 0 } : t))
      );
      queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
    } catch (err) {
      toast.error(err.message || "Could not load conversation");
      setActiveId(null);
      setActiveThread(null);
      loadThreads();
    }
  };

  // ONE persistent Socket.IO connection for the entire Admin Support Desk (never reconnects on thread click!)
  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      if (threadsRef.current.length > 0) {
        checkAllPresence(threadsRef.current);
      }
    });

    socket.on("support:message", (payload) => {
      if (!payload?.thread) return;
      const incomingThread = payload.thread;
      const ownerKey = getThreadOwnerKey(incomingThread);
      if (ownerKey && payload?.message?.senderRole === "user") {
        setTypingMap((prev) => ({ ...prev, [ownerKey]: false }));
      }
      setThreads((prev) => {
        const exists = prev.some((t) => t._id === incomingThread._id);
        const next = exists
          ? prev.map((t) => (t._id === incomingThread._id ? incomingThread : t))
          : [incomingThread, ...prev];
        return next.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
      });
      if (activeIdRef.current === incomingThread._id) {
        setActiveThread(incomingThread);
      }
      queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
    });

    socket.on("support:deleted", (payload) => {
      if (!payload?.threadId) return;
      setThreads((prev) => prev.filter((t) => t._id !== payload.threadId));
      if (activeIdRef.current === payload.threadId) {
        setActiveId(null);
        setActiveThread(null);
      }
    });

    socket.on("presence:update", ({ userId, status } = {}) => {
      if (!userId) return;
      setOnlineMap((prev) => ({ ...prev, [`u:${String(userId)}`]: status === "online" }));
    });

    socket.on("support:guest_presence", ({ guestToken, isOnline } = {}) => {
      if (!guestToken) return;
      setOnlineMap((prev) => ({ ...prev, [`g:${guestToken}`]: Boolean(isOnline) }));
    });

    socket.on("support:typing", ({ userId, guestToken, senderRole, isTyping } = {}) => {
      if (senderRole !== "user") return;
      const key = userId ? `u:${String(userId)}` : guestToken ? `g:${guestToken}` : "";
      if (!key) return;

      const prevTimer = typingTimersRef.current.get(key);
      if (prevTimer) clearTimeout(prevTimer);

      if (isTyping) {
        setTypingMap((prev) => ({ ...prev, [key]: true }));
        const timer = setTimeout(() => {
          typingTimersRef.current.delete(key);
          setTypingMap((prev) => ({ ...prev, [key]: false }));
        }, 4000);
        typingTimersRef.current.set(key, timer);
      } else {
        typingTimersRef.current.delete(key);
        setTypingMap((prev) => ({ ...prev, [key]: false }));
      }
    });

    return () => {
      for (const timer of typingTimersRef.current.values()) clearTimeout(timer);
      typingTimersRef.current.clear();
      if (outgoingTypingStopRef.current) clearTimeout(outgoingTypingStopRef.current);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [queryClient, checkAllPresence]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [activeThread?.messages?.length, activeThread?._id, typingMap]);

  const emitAdminTyping = useCallback((isTyping) => {
    const socket = socketRef.current;
    const t = activeThreadRef.current;
    if (!socket || !t) return;
    const targetUserId = t.user ? String(t.user?._id || t.user) : null;
    const payload = {
      threadId: t._id,
      channel: t.channel,
      targetUserId,
      guestToken: targetUserId ? null : t.guestToken || null,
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
  }, []);

  const handleImagePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const { data } = await api.post("/support/upload?folder=owners", formData);
      if (data?.url) setReplyImageUrl(data.url);
    } catch (err) {
      toast.error(err.message || "Image upload failed");
    } finally {
      setUploadingImage(false);
      if (e.target) e.target.value = "";
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!activeId) return;
    const cleanText = replyText.trim();
    const imgToSend = replyImageUrl;
    if (!cleanText && !imgToSend) return;

    const clientTempId = `adm_tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const optimisticMsg = {
      _id: clientTempId,
      senderRole: "admin",
      senderName: "Admin (You)",
      text: cleanText,
      imageUrl: imgToSend,
      createdAt: new Date().toISOString(),
      _pending: true,
    };

    // 0ms instant reply clear + bubble append!
    setReplyText("");
    setReplyImageUrl("");
    emitAdminTyping(false);
    setActiveThread((prev) =>
      prev ? { ...prev, messages: [...(prev.messages || []), optimisticMsg] } : prev
    );

    setSending(true);
    try {
      const { data } = await api.post(`/support/admin/threads/${activeId}/reply`, {
        text: cleanText,
        imageUrl: imgToSend,
        clientTempId,
      });
      if (data?.thread) setActiveThread(data.thread);
      queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
    } catch (err) {
      setActiveThread((prev) =>
        prev
          ? { ...prev, messages: (prev.messages || []).filter((m) => m._id !== clientTempId) }
          : prev
      );
      setReplyText(cleanText);
      if (imgToSend) setReplyImageUrl(imgToSend);
      toast.error(err.message || "Could not send reply");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteThread = async (threadId) => {
    if (!window.confirm("Remove this support chat now?")) return;
    try {
      await api.delete(`/support/admin/threads/${threadId}`);
      toast.success("Support conversation removed");
      setThreads((prev) => prev.filter((t) => t._id !== threadId));
      queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      if (activeId === threadId) {
        setActiveId(null);
        setActiveThread(null);
      }
    } catch (err) {
      toast.error(err.message || "Delete failed");
    }
  };

  const filtered = threads.filter(
    (t) => channelFilter === "all" || t.channel === channelFilter
  );

  const activeOwnerKey = getThreadOwnerKey(activeThread);
  const activeIsOnline = Boolean(
    activeOwnerKey && Object.prototype.hasOwnProperty.call(onlineMap, activeOwnerKey)
      ? onlineMap[activeOwnerKey]
      : activeThread?.isOnline
  );
  const activeIsTyping = Boolean(activeOwnerKey && typingMap[activeOwnerKey]);

  return (
    <section className="rounded-2xl sm:rounded-3xl bg-white p-3.5 sm:p-6 shadow-sm dark:bg-slate-900 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-forest dark:text-white flex items-center gap-2">
            <Headphones size={20} className="text-emerald-600" /> Admin Support Help Desk
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Separate live support channels for Customers and Shop Owners (Images &amp; Text only).
          </p>
        </div>
        <div className="flex gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
          {[
            ["all", "All Desks"],
            ["customer", "Customer Support"],
            ["owner", "Shop Owner Support"],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setChannelFilter(k)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                channelFilter === k ? "bg-forest text-white shadow-xs" : "text-slate-600"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Prominent 12-Hour Policy Notice */}
      <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
        <Clock size={15} className="shrink-0 text-amber-600" />
        <span>
          <strong>12-Hour Auto-Removal:</strong> Every support chat automatically deletes from the system 12 hours after it starts.
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left Thread List */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-2.5 max-h-[540px] overflow-y-auto space-y-2 dark:border-slate-800 dark:bg-slate-800/40">
          {loadingList ? (
            <p className="py-10 text-center text-xs text-slate-400">Loading support threads…</p>
          ) : !filtered.length ? (
            <p className="py-10 text-center text-xs text-slate-400">No active support chats right now.</p>
          ) : (
            filtered.map((t) => {
              const isSelected = activeId === t._id;
              const oKey = getThreadOwnerKey(t);
              const tOnline = Object.prototype.hasOwnProperty.call(onlineMap, oKey)
                ? onlineMap[oKey]
                : Boolean(t.isOnline);
              const tTyping = Boolean(oKey && typingMap[oKey]);
              return (
                <div
                  key={t._id}
                  onClick={() => openThread(t._id)}
                  className={`cursor-pointer rounded-2xl border p-3 transition ${
                    isSelected
                      ? "border-forest bg-white shadow-sm ring-1 ring-forest/20"
                      : "border-slate-200/80 bg-white/80 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        t.channel === "owner"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {t.channel === "owner" ? <Store size={10} /> : <UserCheck size={10} />}
                      {t.channel === "owner" ? "Owner Support" : "Customer Support"}
                    </span>
                    <span className="text-[10px] font-bold text-rose-600">
                      ⏳ {formatRemaining(t.expiresAt)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 truncate text-xs font-extrabold text-forest">
                      <span
                        className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                          tTyping ? "bg-emerald-500 animate-pulse" : tOnline ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                        title={tOnline ? "Online" : "Offline"}
                      />
                      <span className="truncate">{t.senderName || "Visitor"}</span>
                    </p>
                    {(t.unreadByAdmin > 0 || t.messages?.[t.messages.length - 1]?.senderRole === "user") && (
                      <span className="rounded-full bg-rose-600 px-2 py-0.2 text-[10px] font-black text-white">
                        {t.unreadByAdmin > 0 ? `${t.unreadByAdmin} Pending` : "Pending"}
                      </span>
                    )}
                  </div>
                  <p className={`mt-0.5 truncate text-[11px] ${tTyping ? "font-bold text-emerald-600" : "text-slate-500"}`}>
                    {tTyping
                      ? "typing…"
                      : `${t.senderUid ? `${t.senderUid} · ` : ""}${t.messages?.[t.messages.length - 1]?.text || "📷 Image"}`}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Right Active Conversation */}
        <div className="flex h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {!activeThread ? (
            <div className="grid flex-1 place-items-center p-8 text-center text-xs text-slate-400">
              Select a Customer or Shop Owner support conversation from the left to reply.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-4 py-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-extrabold text-forest">{activeThread.senderName}</p>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        activeIsTyping || activeIsOnline
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          activeIsTyping
                            ? "bg-emerald-500 animate-pulse"
                            : activeIsOnline
                              ? "bg-emerald-500"
                              : "bg-slate-400"
                        }`}
                      />
                      {activeIsTyping ? "typing…" : activeIsOnline ? "Online" : "Offline"}
                    </span>
                    {activeThread.senderUid && (
                      <span className="rounded bg-slate-200 px-2 py-0.5 font-mono text-[10px] font-bold">
                        {activeThread.senderUid}
                      </span>
                    )}
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      ⏳ {formatRemaining(activeThread.expiresAt)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Channel: {activeThread.channel === "owner" ? "Shop Owner Support" : "Customer Support"}
                    {activeThread.senderPhone ? ` · 📞 ${activeThread.senderPhone}` : ""}
                    {activeThread.senderEmail ? ` · ✉️ ${activeThread.senderEmail}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteThread(activeThread._id)}
                  className="btn btn-xs btn-ghost text-rose-600 rounded-xl"
                >
                  <Trash2 size={14} /> End Chat
                </button>
              </div>

              <div ref={messagesContainerRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4">
                {(activeThread.messages || []).map((m, i) => {
                  const isAdmin = m.senderRole === "admin";
                  return (
                    <div key={m._id || i} className={`flex flex-col ${isAdmin ? "items-end" : "items-start"}`}>
                      <span className="mb-0.5 flex items-center gap-1 text-[10px] font-bold text-slate-400">
                        {isAdmin ? "Admin (You)" : m.senderName} ·{" "}
                        {m._pending ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-600">
                            <Clock size={9} className="animate-pulse" /> Sending…
                          </span>
                        ) : (
                          new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        )}
                      </span>
                      <div
                        className={`max-w-[80%] overflow-hidden rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                          m._pending ? "opacity-85" : ""
                        } ${
                          isAdmin
                            ? "rounded-tr-sm bg-forest text-white"
                            : "rounded-tl-sm border border-slate-200 bg-white text-slate-800"
                        }`}
                      >
                        {m.imageUrl && (
                          <a href={getImageUrl(m.imageUrl)} target="_blank" rel="noreferrer" className="mb-1.5 block overflow-hidden rounded-xl">
                            <img src={getImageUrl(m.imageUrl)} alt="" className="max-h-52 w-full object-cover" />
                          </a>
                        )}
                        {m.text && <p data-message-body="true" data-no-i18n="true" className="whitespace-pre-wrap">{m.text}</p>}
                      </div>
                    </div>
                  );
                })}

                {activeIsTyping && (
                  <div className="flex items-start">
                    <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-emerald-200 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-xs">
                      <span className="font-semibold text-emerald-700">{activeThread.senderName} is typing</span>
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" />
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.2s]" />
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:0.4s]" />
                    </div>
                  </div>
                )}
              </div>

              {replyImageUrl && (
                <div className="flex items-center justify-between border-t bg-emerald-50 px-4 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <img src={getImageUrl(replyImageUrl)} alt="" className="h-9 w-9 rounded-lg object-cover" />
                    <span className="font-semibold text-emerald-900">Image ready to send</span>
                  </div>
                  <button type="button" onClick={() => setReplyImageUrl("")} className="btn btn-xs btn-ghost text-rose-600">
                    Remove
                  </button>
                </div>
              )}

              <form onSubmit={handleSendReply} className="flex items-center gap-2 border-t bg-white px-3.5 py-2.5">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleImagePick}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage || sending}
                  onClick={() => fileRef.current?.click()}
                  className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:border-forest hover:text-forest"
                  title="Send Image"
                >
                  <ImageIcon size={16} />
                </button>
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReplyText(val);
                    emitAdminTyping(Boolean(val.trim()));
                  }}
                  placeholder="Reply to support ticket (text & images only)..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-forest focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={uploadingImage || (!replyText.trim() && !replyImageUrl)}
                  className="btn btn-sm rounded-xl bg-forest text-white border-0"
                >
                  <Send size={14} /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
