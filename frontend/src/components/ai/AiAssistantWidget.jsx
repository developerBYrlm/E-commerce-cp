import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Bot,
  Compass,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useSupportChat } from "../support/SupportChatContext";

const AI_GUEST_TOKEN_KEY = "ls_ai_assistant_guest_token";

function getOrCreateAiSessionToken() {
  if (typeof window === "undefined") return "guest-ai-session";
  let token = localStorage.getItem(AI_GUEST_TOKEN_KEY);
  if (!token || token.length < 8) {
    token = `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(AI_GUEST_TOKEN_KEY, token);
  }
  return token;
}

const DEFAULT_STARTERS = {
  guest: [
    "আমি একটা অ্যাকাউন্ট খুলতে চাই",
    "আমি কাস্টমার হিসেবে কী কী সুবিধা পাবো?",
    "আমি শপ ওনার হিসেবে দোকান খুলতে চাই",
    "সাইটের কোন অপশন বা বাটন কোথায় আছে?",
  ],
  customer: [
    "কাছের দোকান ও Find Me কোথায় পাবো?",
    "আমার অর্ডার, বুকিং ও কার্ট অপশন কোথায় আছে?",
    "দোকানদারকে সরাসরি মেসেজ বা এডমিন সাপোর্ট কোথায় করব?",
    "3D সিটি মডেল ও চলমান ডিসকাউন্ট কোথায় দেখব?",
  ],
  owner: [
    "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
    "দোকানের লোকেশন পিন ও প্রোডাক্ট যোগ করব কীভাবে?",
    "লোকাল অ্যাডস (Promote Store) ও Pro মোড কোথায় পাবো?",
    "কুরিয়ার ডেলিভারি সাইট ও অর্ডার চার্জ কোথায় সেট করব?",
  ],
  admin: [
    "শপ ওনার / কাস্টমার অ্যাপ্রুভাল ও ব্যান অপশন কোথায়?",
    "ডেলিভারি কুরিয়ার ওয়েবসাইট কীভাবে অ্যাড বা রিমুভ করব?",
    "12h লাইভ সাপোর্ট ডেস্ক ও অ্যানালিটিক্স চার্ট কোথায়?",
    "ড্রিফট লিস্ট (14d) এবং নতুন এডমিন অ্যাড কোথায় করব?",
  ],
};

function renderFormattedText(text = "") {
  return String(text)
    .split("\n")
    .map((line, lineIdx) => {
      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
      return (
        <span key={lineIdx} className="block min-h-[0.85rem]">
          {parts.map((part, pIdx) => {
            if (part.startsWith("**") && part.endsWith("**")) {
              return (
                <strong key={pIdx} className="font-extrabold">
                  {part.slice(2, -2)}
                </strong>
              );
            }
            if (part.startsWith("`") && part.endsWith("`")) {
              return (
                <code
                  key={pIdx}
                  className="rounded bg-emerald-100/80 px-1 py-0.2 font-mono text-[10.5px] font-bold text-forest dark:bg-slate-700 dark:text-lime"
                >
                  {part.slice(1, -1)}
                </code>
              );
            }
            return <Fragment key={pIdx}>{part}</Fragment>;
          })}
        </span>
      );
    });
}

export default function AiAssistantWidget() {
  const { user } = useAuth();
  const { isOpen: isSupportOpen } = useSupportChat();
  const location = useLocation();
  const navigate = useNavigate();

  const role = user?.role || "guest";
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [starterQuestions, setStarterQuestions] = useState(() => DEFAULT_STARTERS[role] || DEFAULT_STARTERS.guest);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);

  const sessionToken = useMemo(() => getOrCreateAiSessionToken(), []);
  const messagesContainerRef = useRef(null);

  const loadAiSession = useCallback(async () => {
    setLoadingSession(true);
    try {
      const { data } = await api.get("/ai-assistant/session", {
        params: { currentPath: location.pathname, sessionToken },
        headers: { "x-ai-session": sessionToken },
      });
      if (Array.isArray(data?.starterQuestions) && data.starterQuestions.length > 0) {
        setStarterQuestions(data.starterQuestions);
      } else {
        setStarterQuestions(DEFAULT_STARTERS[role] || DEFAULT_STARTERS.guest);
      }
      setMessages(Array.isArray(data?.session?.messages) ? data.session.messages : []);
    } catch {
      setStarterQuestions(DEFAULT_STARTERS[role] || DEFAULT_STARTERS.guest);
    } finally {
      setLoadingSession(false);
    }
  }, [location.pathname, role, sessionToken]);

  useEffect(() => {
    setStarterQuestions(DEFAULT_STARTERS[role] || DEFAULT_STARTERS.guest);
    if (isOpen) {
      loadAiSession();
    }
  }, [isOpen, role, user?._id, user?.id, loadAiSession]);

  // Keep scrolling strictly inside the AI messages feed
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, sending, isOpen]);

  async function submitMessage(rawText) {
    const clean = String(rawText || "").trim();
    if (!clean || sending) return;

    const tempUserMsg = {
      _id: `tmp-u-${Date.now()}`,
      sender: "user",
      text: clean,
      actions: [],
      suggestions: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setInputText("");
    setSending(true);

    // Random realistic typing delay between 2 and 3 seconds (counting API round-trip)
    const targetDelayMs = 2000 + Math.floor(Math.random() * 1001);
    const startMs = Date.now();

    try {
      const { data } = await api.post(
        "/ai-assistant/message",
        {
          message: clean,
          currentPath: location.pathname,
          sessionToken,
        },
        { headers: { "x-ai-session": sessionToken } }
      );
      const elapsed = Date.now() - startMs;
      const remaining = Math.max(0, targetDelayMs - elapsed);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
      if (Array.isArray(data?.session?.messages)) {
        setMessages(data.session.messages);
      } else if (data?.reply) {
        setMessages((prev) => [...prev, data.reply]);
      }
    } catch (err) {
      toast.error(err.message || "AI Assistant সাময়িকভাবে উত্তর দিতে পারেনি");
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitMessage(inputText);
  }

  async function handleResetChat() {
    try {
      await api.delete("/ai-assistant/session", {
        data: { sessionToken },
        headers: { "x-ai-session": sessionToken },
      });
      setMessages([]);
      setStarterQuestions(DEFAULT_STARTERS[role] || DEFAULT_STARTERS.guest);
      toast.success("নতুন AI সেশন শুরু হয়েছে");
    } catch {
      setMessages([]);
    }
  }

  function handleActionClick(to) {
    if (!to) return;
    navigate(to);
    if (window.innerWidth < 640) {
      setIsOpen(false);
    }
  }

  const lastAssistantMsg = [...messages].reverse().find((m) => m.sender === "assistant");
  const activeQuickReplies =
    lastAssistantMsg?.suggestions?.length > 0
      ? lastAssistantMsg.suggestions
      : starterQuestions;

  // Avoid overlap if Admin Help-Desk modal is open on screen
  if (isSupportOpen && !isOpen) return null;

  return (
    <>
      {/* Floating Bottom-Right Corner Chat-Head Trigger */}
      {!isOpen && (
        <motion.button
          type="button"
          data-testid="ai-assistant-trigger"
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.08, y: -2 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => setIsOpen(true)}
          title="AI Assistant"
          aria-label="Open LocalSphere AI Assistant"
          className="group fixed bottom-5 right-5 z-[62] grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-emerald-500 via-forest to-emerald-950 text-white ring-[3px] ring-white shadow-[0_12px_28px_rgba(20,58,44,0.36)] transition hover:shadow-[0_16px_34px_rgba(16,185,129,0.46)] dark:ring-slate-900"
        >
          {/* Clean circular chat-head bubble glyph */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-7 w-7 text-white drop-shadow-xs transition-transform duration-200 group-hover:scale-105"
            aria-hidden="true"
          >
            <path
              d="M12 3C6.75 3 2.5 6.82 2.5 11.53c0 2.66 1.36 5.04 3.52 6.6-.22 1.28-.85 2.42-1.45 3.12-.17.2.01.49.26.44 1.69-.34 3.31-.94 4.35-1.58.88.24 1.83.37 2.82.37 5.25 0 9.5-3.82 9.5-8.53S17.25 3 12 3Z"
              fill="currentColor"
            />
            <circle cx="8.5" cy="11.5" r="1.25" fill="#143A2C" />
            <circle cx="12" cy="11.5" r="1.25" fill="#143A2C" />
            <circle cx="15.5" cy="11.5" r="1.25" fill="#143A2C" />
          </svg>
          <span className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-lime shadow-xs dark:border-slate-900" />
        </motion.button>
      )}

      {/* Expandable Modern AI Assistant Chat Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            data-testid="ai-assistant-panel"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="LocalSphere AI Assistant"
            className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-[64] flex h-[545px] max-h-[84vh] w-[calc(100vw-1.5rem)] sm:w-[405px] flex-col overflow-hidden rounded-3xl border border-forest/15 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-forest via-emerald-800 to-teal-900 px-4 py-3 text-white">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-lime text-forest shadow-inner">
                  <Bot size={19} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-sm font-black tracking-tight">
                      LocalSphere AI Agent
                    </h3>
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-extrabold uppercase text-lime">
                      {role}
                    </span>
                  </div>
                  <p className="truncate text-[10.5px] text-emerald-100/85">
                    অ্যাকাউন্ট গাইড, প্রোডাক্ট ও সাইট ন্যাভিগেটর
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="নতুন কথোপকথন শুরু করুন"
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close AI Assistant"
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Conversation Feed */}
            <div
              ref={messagesContainerRef}
              className="flex-1 space-y-3 overflow-y-auto bg-slate-50/80 p-3.5 dark:bg-slate-950/60"
            >
              {/* Welcome & Starter Pre-Generated Questions */}
              <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-xs font-extrabold text-forest dark:text-lime">
                  <Compass size={14} className="text-emerald-700 dark:text-lime" />
                  <span>স্বাগতম! কীভাবে সাহায্য করতে পারি?</span>
                </div>
                <p className="mt-1 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                  {role === "owner"
                    ? "আপনার দোকান সেটআপ, ম্যাপ পিন, প্রোডাক্ট/সার্ভিস যোগ বা লোকাল অ্যাডস নিয়ে নিচের যেকোনো প্রশ্ন বেছে নিন।"
                    : role === "customer"
                      ? "কাছের দোকান খোঁজা, অর্ডার ট্র্যাকিং বা সাইটের যেকোনো অপশন খুঁজে পেতে নিচে ক্লিক করুন বা লিখুন।"
                      : "অ্যাকাউন্ট খোলা (কাস্টমার বা শপ ওনার) কিংবা সাইটের কোন অপশন কোথায় আছে তা জানতে নিচের প্রশ্নে ট্যাপ করুন:"}
                </p>

                {messages.length === 0 && !loadingSession && (
                  <div className="mt-2.5 space-y-1.5">
                    {starterQuestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => submitMessage(q)}
                        className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-left text-[11.5px] font-bold text-forest transition hover:bg-forest hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-emerald-700"
                      >
                        <span className="line-clamp-2">{q}</span>
                        <ArrowRight size={13} className="shrink-0 opacity-75" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {loadingSession && messages.length === 0 && (
                <p className="py-4 text-center text-[11px] text-slate-400">
                  অ্যাসিস্ট্যান্ট প্রস্তুত হচ্ছে…
                </p>
              )}

              {messages.map((msg, idx) => {
                const isUser = msg.sender === "user";
                return (
                  <div
                    key={msg._id || idx}
                    className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                        isUser
                          ? "rounded-tr-sm bg-forest text-white"
                          : "rounded-tl-sm border border-slate-200/80 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                      }`}
                    >
                      <div className="space-y-1">{renderFormattedText(msg.text)}</div>

                      {/* Interactive Deep-Link Route Buttons inside AI Reply */}
                      {!isUser && msg.actions?.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                          {msg.actions.map((act) => (
                            <button
                              key={`${act.to}-${act.label}`}
                              type="button"
                              onClick={() => handleActionClick(act.to)}
                              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                                act.variant === "primary"
                                  ? "bg-forest text-lime hover:bg-emerald-800 shadow-2xs"
                                  : "border border-emerald-200 bg-emerald-50 text-forest hover:bg-forest hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              }`}
                            >
                              <span>{act.label}</span>
                              <ArrowRight size={11} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-500 shadow-2xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                    <span className="loading loading-dots loading-xs text-emerald-600" />
                    <span>উত্তর তৈরি হচ্ছে…</span>
                  </div>
                </div>
              )}
            </div>

            {/* Dynamic Follow-up Quick Suggestion Chips */}
            {messages.length > 0 && activeQuickReplies?.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                {activeQuickReplies.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => submitMessage(q)}
                    className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50/90 px-2.5 py-1 text-[10.5px] font-bold text-forest transition hover:bg-forest hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Input Form */}
            <form
              onSubmit={handleFormSubmit}
              className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="যেকোনো প্রশ্ন লিখুন (যেমন: অ্যাকাউন্ট খুলব, বাটন কোথায়?)"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-forest focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                aria-label="Send message to AI Assistant"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest text-lime transition hover:bg-forest/90 disabled:opacity-40"
              >
                <Send size={15} />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
