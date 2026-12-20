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
  const fileRef = useRef(null);
  const messagesContainerRef = useRef(null);

  const loadThreads = useCallback(async () => {
    setLoadingList(true);
    try {
      const { data } = await api.get("/support/admin/threads", {
        params: { channel: channelFilter },
      });
      setThreads(data?.items || []);
    } catch (err) {
      toast.error(err.message || "Failed to load support inbox");
    } finally {
      setLoadingList(false);
    }
  }, [channelFilter]);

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

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socket.on("support:message", (payload) => {
      if (payload?.thread) {
        setThreads((prev) => {
          const exists = prev.some((t) => t._id === payload.thread._id);
          const next = exists
            ? prev.map((t) => (t._id === payload.thread._id ? payload.thread : t))
            : [payload.thread, ...prev];
          return next.sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
        });
        if (activeId === payload.thread._id) {
          setActiveThread(payload.thread);
        }
      }
    });
    socket.on("support:deleted", (payload) => {
      if (payload?.threadId) {
        setThreads((prev) => prev.filter((t) => t._id !== payload.threadId));
        if (activeId === payload.threadId) {
          setActiveId(null);
          setActiveThread(null);
        }
      }
    });
    return () => socket.disconnect();
  }, [activeId]);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [activeThread?.messages?.length, activeThread?._id]);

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
    if (!replyText.trim() && !replyImageUrl) return;
    setSending(true);
    try {
      const { data } = await api.post(`/support/admin/threads/${activeId}/reply`, {
        text: replyText.trim(),
        imageUrl: replyImageUrl,
      });
      if (data?.thread) setActiveThread(data.thread);
      setReplyText("");
      setReplyImageUrl("");
      queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
    } catch (err) {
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
                    <p className="truncate text-xs font-extrabold text-forest">
                      {t.senderName || "Visitor"}
                    </p>
                    {(t.unreadByAdmin > 0 || t.messages?.[t.messages.length - 1]?.senderRole === "user") && (
                      <span className="rounded-full bg-rose-600 px-2 py-0.2 text-[10px] font-black text-white">
                        {t.unreadByAdmin > 0 ? `${t.unreadByAdmin} Pending` : "Pending"}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                    {t.senderUid ? `${t.senderUid} · ` : ""}
                    {t.messages?.[t.messages.length - 1]?.text || "📷 Image"}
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
                      <span className="mb-0.5 text-[10px] font-bold text-slate-400">
                        {isAdmin ? "Admin (You)" : m.senderName} ·{" "}
                        {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <div
                        className={`max-w-[80%] overflow-hidden rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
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
                        {m.text && <p className="whitespace-pre-wrap">{m.text}</p>}
                      </div>
                    </div>
                  );
                })}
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
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Reply to support ticket (text & images only)..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs focus:border-forest focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || uploadingImage || (!replyText.trim() && !replyImageUrl)}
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
