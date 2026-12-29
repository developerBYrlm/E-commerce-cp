import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import {
  ArrowRight,
  Compass,
  Minus,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { useLanguage } from "../../contexts/LanguageContext";
import { useSupportChat } from "../support/SupportChatContext";

const AI_GUEST_TOKEN_KEY = "ls_ai_assistant_guest_token";
const AI_HEAD_POS_KEY = "ls_ai_assistant_head_pos";
const AI_LANG_KEY = "ls_ai_assistant_lang";
const HEAD_SIZE_DESKTOP = 58;
const HEAD_SIZE_MOBILE = 52;
const EDGE_MARGIN = 12;
const DEFAULT_OFFSET = 20;
const PANEL_GAP = 14;
const DRAG_THRESHOLD_PX = 6;

function getViewportSize() {
  if (typeof window === "undefined") {
    return { vw: 1280, vh: 800 };
  }
  return { vw: window.innerWidth, vh: window.innerHeight };
}

function getHeadSize(vw) {
  return vw < 640 ? HEAD_SIZE_MOBILE : HEAD_SIZE_DESKTOP;
}

function clampHeadPosition(x, y, vw, vh) {
  const size = getHeadSize(vw);
  const maxX = Math.max(EDGE_MARGIN, vw - size - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, vh - size - EDGE_MARGIN);
  return {
    x: Math.min(Math.max(Math.round(x), EDGE_MARGIN), maxX),
    y: Math.min(Math.max(Math.round(y), EDGE_MARGIN), maxY),
  };
}

function getDefaultHeadPosition(vw, vh) {
  const size = getHeadSize(vw);
  return clampHeadPosition(
    vw - size - DEFAULT_OFFSET,
    vh - size - DEFAULT_OFFSET,
    vw,
    vh
  );
}

function readStoredHeadPosition(vw, vh) {
  if (typeof window === "undefined") return getDefaultHeadPosition(vw, vh);
  try {
    const raw = localStorage.getItem(AI_HEAD_POS_KEY);
    if (!raw) return getDefaultHeadPosition(vw, vh);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return getDefaultHeadPosition(vw, vh);
    }

    const size = getHeadSize(vw);
    const usableW = Math.max(1, vw - size - EDGE_MARGIN * 2);
    const usableH = Math.max(1, vh - size - EDGE_MARGIN * 2);

    const hasExact =
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y) &&
      Number.isFinite(parsed.vw) &&
      Number.isFinite(parsed.vh);
    const hasNorm = Number.isFinite(parsed.nx) && Number.isFinite(parsed.ny);

    if (hasExact && Math.abs(parsed.vw - vw) <= 24 && Math.abs(parsed.vh - vh) <= 24) {
      return clampHeadPosition(parsed.x, parsed.y, vw, vh);
    }
    if (hasNorm) {
      return clampHeadPosition(
        EDGE_MARGIN + parsed.nx * usableW,
        EDGE_MARGIN + parsed.ny * usableH,
        vw,
        vh
      );
    }
    if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return clampHeadPosition(parsed.x, parsed.y, vw, vh);
    }
  } catch {
    // ignore corrupted storage entry
  }
  return getDefaultHeadPosition(vw, vh);
}

function writeStoredHeadPosition(pos, vw, vh) {
  if (typeof window === "undefined") return;
  try {
    const size = getHeadSize(vw);
    const clamped = clampHeadPosition(pos.x, pos.y, vw, vh);
    const usableW = Math.max(1, vw - size - EDGE_MARGIN * 2);
    const usableH = Math.max(1, vh - size - EDGE_MARGIN * 2);
    const payload = {
      x: clamped.x,
      y: clamped.y,
      nx: Math.min(1, Math.max(0, (clamped.x - EDGE_MARGIN) / usableW)),
      ny: Math.min(1, Math.max(0, (clamped.y - EDGE_MARGIN) / usableH)),
      vw,
      vh,
    };
    localStorage.setItem(AI_HEAD_POS_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function computeAnchoredPanelLayout(headPos, vw, vh) {
  const size = getHeadSize(vw);
  const headCenterX = headPos.x + size / 2;
  const headCenterY = headPos.y + size / 2;

  const isCompact = vw < 460;
  const panelWidth = isCompact ? Math.max(280, vw - 20) : Math.min(400, vw - 24);
  const preferredHeight = 540;
  const minPanelHeight = 270;

  let left;
  if (isCompact) {
    left = Math.round((vw - panelWidth) / 2);
  } else if (headCenterX >= vw / 2) {
    left = headPos.x + size - panelWidth;
  } else {
    left = headPos.x;
  }
  left = Math.round(Math.min(Math.max(left, 10), Math.max(10, vw - panelWidth - 10)));

  const spaceAbove = headPos.y - PANEL_GAP - EDGE_MARGIN;
  const spaceBelow = vh - (headPos.y + size) - PANEL_GAP - EDGE_MARGIN;
  const openAbove = spaceAbove >= 360 || spaceAbove >= spaceBelow;

  const maxHeight = openAbove
    ? Math.max(minPanelHeight, Math.min(preferredHeight, Math.floor(spaceAbove)))
    : Math.max(minPanelHeight, Math.min(preferredHeight, Math.floor(spaceBelow)));

  let top;
  if (openAbove) {
    const tentativeTop = headPos.y - PANEL_GAP - maxHeight;
    top = Math.max(EDGE_MARGIN, tentativeTop);
  } else {
    top = Math.min(
      Math.max(EDGE_MARGIN, vh - EDGE_MARGIN - maxHeight),
      headPos.y + size + PANEL_GAP
    );
  }
  top = Math.round(top);

  const caretLeft = Math.round(
    Math.min(Math.max(headCenterX - left - 7, 18), Math.max(18, panelWidth - 32))
  );
  const originX = Math.round(Math.min(Math.max(headCenterX - left, 16), panelWidth - 16));
  const originY = openAbove
    ? Math.round(Math.min(Math.max(headCenterY - top, maxHeight - 40), maxHeight + PANEL_GAP + size))
    : Math.round(Math.max(-(PANEL_GAP + size), headCenterY - top));

  return {
    left,
    top,
    width: Math.round(panelWidth),
    height: Math.round(maxHeight),
    openAbove,
    caretLeft,
    originX,
    originY,
    headSize: size,
  };
}

function AiChatHeadIcon({ isOpen }) {
  return (
    <span className="relative flex h-full w-full items-center justify-center">
      {/* Subtle AI neural aura pulse */}
      <motion.span
        aria-hidden="true"
        animate={
          isOpen
            ? { scale: 1, opacity: 0.25 }
            : { scale: [1, 1.18, 1], opacity: [0.42, 0, 0.42] }
        }
        transition={
          isOpen
            ? { duration: 0.2 }
            : { duration: 2.8, repeat: Infinity, ease: "easeInOut" }
        }
        className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-lime/70"
      />

      {/* Sleek AI Assistant Bot + Sparkle Glyph */}
      <svg
        viewBox="0 0 36 36"
        fill="none"
        className="relative h-8 w-8 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.28)] transition-transform duration-200 group-hover:scale-105"
        aria-hidden="true"
      >
        {/* Antenna / Signal node */}
        <line x1="18" y1="6.5" x2="18" y2="10.5" stroke="#d2f36b" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="18" cy="5.4" r="2.1" fill="#d2f36b" />

        {/* Speech-shaped AI Head Body */}
        <path
          d="M11.5 10.8h13c3.9 0 7 3.05 7 6.85v2.2c0 3.8-3.1 6.85-7 6.85h-6.6l-4.55 3.65c-.55.44-1.35.04-1.35-.66v-3H11.5c-3.9 0-7-3.05-7-6.85v-2.2c0-3.8 3.1-6.85 7-6.85Z"
          fill="currentColor"
        />

        {/* Dark Visor Screen */}
        <rect x="8.5" y="14.2" width="19" height="9.2" rx="4.6" fill="#102b20" />

        {/* Glowing AI Eyes */}
        <rect x="12.2" y="16.9" width="3.2" height="3.8" rx="1.6" fill="#d2f36b" />
        <rect x="20.6" y="16.9" width="3.2" height="3.8" rx="1.6" fill="#d2f36b" />

        {/* Center mini smile pulse / neural bar */}
        <path
          d="M16.5 21.1c.95.65 2.05.65 3 0"
          stroke="#6ee7b7"
          strokeWidth="1.35"
          strokeLinecap="round"
        />

        {/* Top-right AI 4-point sparkle star */}
        <path
          d="M29.8 3.8l.9 2.35 2.35.9-2.35.9-.9 2.35-.9-2.35-2.35-.9 2.35-.9.9-2.35Z"
          fill="#d2f36b"
        />
      </svg>

      {/* Distinct "AI" micro badge so it's unmistakably an AI chat head */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-0.5 -top-0.5 inline-flex h-[18px] min-w-[22px] items-center justify-center rounded-full border-2 border-white bg-lime px-1 text-[8.5px] font-black leading-none tracking-tight text-forest shadow-sm dark:border-slate-900"
      >
        AI
      </span>
    </span>
  );
}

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

const DEFAULT_STARTERS_EN = {
  guest: [
    "I want to create an account",
    "What benefits do I get as a customer?",
    "I want to open a shop as a shop owner",
    "Where can I find buttons and features on this site?",
  ],
  customer: [
    "Where can I find nearby shops and Find Me?",
    "Where are my orders, bookings, and cart?",
    "How do I message a seller or contact Admin Support?",
    "Where can I see the 3D City and active offers?",
  ],
  owner: [
    "I set up my account, what should I do next?",
    "How do I pin my shop location and add products?",
    "Where are Local Ads (Promote Store) and Pro Mode?",
    "Where do I set courier delivery sites and charges?",
  ],
  admin: [
    "Where are shop/product approvals and bans?",
    "How do I add or remove courier delivery sites?",
    "Where is the 12h Live Support Desk & analytics?",
    "Where are the 14d Drift List and admin management?",
  ],
};

function getLocalStarters(role, aiLang) {
  const bank = aiLang === "en" ? DEFAULT_STARTERS_EN : DEFAULT_STARTERS;
  return bank[role] || bank.guest;
}

export default function AiAssistantWidget() {
  const { user } = useAuth();
  const { lang: siteLang } = useLanguage();
  const { isOpen: isSupportOpen } = useSupportChat();
  const location = useLocation();
  const navigate = useNavigate();

  const role = user?.role || "guest";
  const [isOpen, setIsOpen] = useState(false);
  const [aiLang, setAiLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(AI_LANG_KEY);
      return saved === "en" || saved === "bn" ? saved : "";
    } catch {
      return "";
    }
  });
  const [messages, setMessages] = useState([]);
  const [starterQuestions, setStarterQuestions] = useState(() => getLocalStarters(role, "bn"));
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);

  const chooseAiLang = useCallback((nextLang) => {
    const clean = nextLang === "en" ? "en" : "bn";
    setAiLangState(clean);
    setStarterQuestions(getLocalStarters(role, clean));
    try {
      localStorage.setItem(AI_LANG_KEY, clean);
    } catch {
      // ignore storage error
    }
  }, [role]);

  const sessionToken = useMemo(() => getOrCreateAiSessionToken(), []);
  const messagesContainerRef = useRef(null);

  const [viewport, setViewport] = useState(() => getViewportSize());
  const [headPos, setHeadPos] = useState(() => {
    const vp = getViewportSize();
    return readStoredHeadPosition(vp.vw, vp.vh);
  });
  const [isDragging, setIsDragging] = useState(false);
  const [bounceRipple, setBounceRipple] = useState({ seq: 0, x: 0, y: 0 });
  const bounceControls = useAnimationControls();

  const dragStateRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
    latestX: 0,
    latestY: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    vx: 0,
    vy: 0,
  });
  const suppressClickRef = useRef(false);

  // Keep chat head inside viewport on resize/orientation change and sync across tabs
  useEffect(() => {
    function handleResize() {
      const nextVp = getViewportSize();
      setViewport(nextVp);
      setHeadPos(() => readStoredHeadPosition(nextVp.vw, nextVp.vh));
    }

    function handleStorage(e) {
      if (e.key !== AI_HEAD_POS_KEY) return;
      const nextVp = getViewportSize();
      setViewport(nextVp);
      setHeadPos(readStoredHeadPosition(nextVp.vw, nextVp.vh));
    }

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const handlePointerDown = useCallback((e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") {
      return;
    }
    bounceControls.stop();
    bounceControls.set({ x: 0, y: 0, scaleX: 1, scaleY: 1, rotate: 0 });
    const target = e.currentTarget;
    const now = performance.now();
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: headPos.x,
      originY: headPos.y,
      moved: false,
      latestX: headPos.x,
      latestY: headPos.y,
      lastX: e.clientX,
      lastY: e.clientY,
      lastTime: now,
      vx: 0,
      vy: 0,
    };
    suppressClickRef.current = false;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable in synthetic environments
    }
  }, [bounceControls, headPos.x, headPos.y]);

  const handlePointerMove = useCallback((e) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
      return;
    }

    const now = performance.now();
    const dt = Math.max(8, now - st.lastTime);
    st.vx = (e.clientX - st.lastX) / dt;
    st.vy = (e.clientY - st.lastY) / dt;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.lastTime = now;

    if (!st.moved) {
      st.moved = true;
      suppressClickRef.current = true;
      setIsDragging(true);
      bounceControls.set({ x: 0, y: 0, scaleX: 1.09, scaleY: 1.09, rotate: 0 });
    }

    const nextVp = getViewportSize();
    const clamped = clampHeadPosition(st.originX + dx, st.originY + dy, nextVp.vw, nextVp.vh);
    st.latestX = clamped.x;
    st.latestY = clamped.y;
    setHeadPos(clamped);
  }, [bounceControls]);

  const finishDrag = useCallback((e) => {
    const st = dragStateRef.current;
    if (!st.active || (e.pointerId !== undefined && st.pointerId !== e.pointerId)) {
      return;
    }
    try {
      if (e.currentTarget?.hasPointerCapture?.(st.pointerId)) {
        e.currentTarget.releasePointerCapture(st.pointerId);
      }
    } catch {
      // ignore release failure
    }

    const wasMoved = st.moved;
    const finalPos = { x: st.latestX, y: st.latestY };
    const releaseVx = st.vx;
    const releaseVy = st.vy;
    st.active = false;
    st.pointerId = null;
    st.moved = false;

    if (wasMoved) {
      setIsDragging(false);
      const nextVp = getViewportSize();
      const clamped = clampHeadPosition(finalPos.x, finalPos.y, nextVp.vw, nextVp.vh);
      setHeadPos(clamped);
      writeStoredHeadPosition(clamped, nextVp.vw, nextVp.vh);

      // Velocity-aware rubber ball bounce + squash/stretch right at the drop point
      const speed = Math.hypot(releaseVx, releaseVy);
      const intensity = Math.min(1.55, Math.max(0.9, 0.9 + speed * 0.42));
      const pushX = Math.max(-10, Math.min(10, releaseVx * 14));
      const pushY = Math.max(-10, Math.min(10, releaseVy * 14));

      setBounceRipple((prev) => ({ seq: prev.seq + 1, x: clamped.x, y: clamped.y }));
      bounceControls.stop();
      bounceControls.start({
        x: [0, pushX, -pushX * 0.35, pushX * 0.18, -pushX * 0.08, 0, 0, 0],
        y: [
          0,
          pushY * 0.3 + 4.5 * intensity,
          -19 * intensity,
          2.5 * intensity,
          -9.5 * intensity,
          1.2 * intensity,
          -3.5 * intensity,
          0,
        ],
        scaleX: [1, 1.18, 0.86, 1.14, 0.92, 1.06, 0.97, 1],
        scaleY: [1, 0.82, 1.16, 0.86, 1.09, 0.94, 1.03, 1],
        rotate: [0, pushX * 0.7, -pushX * 0.35, pushX * 0.16, -pushX * 0.06, 0, 0, 0],
        transition: {
          duration: 0.68,
          times: [0, 0.13, 0.3, 0.48, 0.64, 0.78, 0.9, 1],
          ease: "easeOut",
        },
      });
    }
  }, [bounceControls]);

  const handleHeadClick = useCallback((e) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
      return;
    }
    setIsOpen((prev) => !prev);
  }, []);

  const panelLayout = useMemo(
    () => computeAnchoredPanelLayout(headPos, viewport.vw, viewport.vh),
    [headPos, viewport.vw, viewport.vh]
  );

  const loadAiSession = useCallback(async () => {
    setLoadingSession(true);
    const activeLang = aiLang || "bn";
    try {
      const { data } = await api.get("/ai-assistant/session", {
        params: { currentPath: location.pathname, sessionToken, lang: activeLang },
        headers: { "x-ai-session": sessionToken },
      });
      if (Array.isArray(data?.starterQuestions) && data.starterQuestions.length > 0) {
        setStarterQuestions(data.starterQuestions);
      } else {
        setStarterQuestions(getLocalStarters(role, activeLang));
      }
      setMessages(Array.isArray(data?.session?.messages) ? data.session.messages : []);
    } catch {
      setStarterQuestions(getLocalStarters(role, activeLang));
    } finally {
      setLoadingSession(false);
    }
  }, [aiLang, location.pathname, role, sessionToken]);

  useEffect(() => {
    setStarterQuestions(getLocalStarters(role, aiLang || "bn"));
    if (isOpen) {
      loadAiSession();
    }
  }, [isOpen, role, aiLang, user?._id, user?.id, loadAiSession]);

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

    const activeLang = aiLang || (/[\u0980-\u09FF]/.test(clean) ? "bn" : "en");
    if (!aiLang) {
      chooseAiLang(activeLang);
    }

    try {
      const { data } = await api.post(
        "/ai-assistant/message",
        {
          message: clean,
          currentPath: location.pathname,
          sessionToken,
          lang: activeLang,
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
      setStarterQuestions(getLocalStarters(role, aiLang || "bn"));
      toast.success(aiLang === "en" ? "Started a fresh AI session" : "নতুন AI সেশন শুরু হয়েছে");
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
      {/* Landing bounce ripple rings anchored at the exact drop point */}
      {bounceRipple.seq > 0 && (
        <div
          key={`bounce-ripple-${bounceRipple.seq}`}
          aria-hidden="true"
          style={{
            left: `${bounceRipple.x}px`,
            top: `${bounceRipple.y}px`,
            width: `${panelLayout.headSize}px`,
            height: `${panelLayout.headSize}px`,
          }}
          className="pointer-events-none fixed z-[65]"
        >
          <motion.span
            initial={{ scale: 0.85, opacity: 0.7 }}
            animate={{ scale: 1.8, opacity: 0 }}
            transition={{ duration: 0.62, ease: "easeOut" }}
            className="absolute inset-0 rounded-full ring-2 ring-lime"
          />
          <motion.span
            initial={{ scale: 0.9, opacity: 0.5 }}
            animate={{ scale: 2.15, opacity: 0 }}
            transition={{ duration: 0.78, delay: 0.09, ease: "easeOut" }}
            className="absolute inset-0 rounded-full ring-2 ring-emerald-400/75"
          />
        </div>
      )}

      {/* Draggable Messenger-Style AI Chat Head (always stays in viewport, never removable) */}
      <motion.button
        type="button"
        data-testid="ai-assistant-trigger"
        animate={bounceControls}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={handleHeadClick}
        whileTap={!isDragging ? { scale: 0.91 } : undefined}
        title="AI Assistant (Drag to move • Click to chat)"
        aria-label={isOpen ? "Minimize LocalSphere AI Assistant" : "Open LocalSphere AI Assistant"}
        aria-expanded={isOpen}
        style={{
          left: `${headPos.x}px`,
          top: `${headPos.y}px`,
          width: `${panelLayout.headSize}px`,
          height: `${panelLayout.headSize}px`,
          transformOrigin: "center bottom",
        }}
        className={`group fixed z-[66] grid select-none touch-none place-items-center rounded-full bg-gradient-to-br from-emerald-500 via-forest to-emerald-950 text-white ring-[3px] focus:outline-none focus-visible:ring-4 focus-visible:ring-lime/80 ${
          isDragging
            ? "cursor-grabbing ring-lime shadow-[0_18px_38px_rgba(16,185,129,0.52)]"
            : isOpen
              ? "cursor-grab ring-lime/90 shadow-[0_12px_28px_rgba(16,185,129,0.42)]"
              : "cursor-grab ring-white shadow-[0_12px_28px_rgba(20,58,44,0.38)] hover:shadow-[0_16px_36px_rgba(16,185,129,0.48)] dark:ring-slate-900"
        }`}
      >
        <AiChatHeadIcon isOpen={isOpen} />
      </motion.button>

      {/* Expandable Messenger-Style AI Chat Box anchored right to the Chat Head */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            data-testid="ai-assistant-panel"
            initial={{ opacity: 0, scale: 0.18 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.18 }}
            transition={{ type: "spring", stiffness: 390, damping: 30, mass: 0.85 }}
            style={{
              left: `${panelLayout.left}px`,
              top: `${panelLayout.top}px`,
              width: `${panelLayout.width}px`,
              height: `${panelLayout.height}px`,
              transformOrigin: `${panelLayout.originX}px ${panelLayout.originY}px`,
            }}
            role="dialog"
            aria-label="LocalSphere AI Assistant"
            data-no-i18n="true"
            className="fixed z-[64] flex flex-col rounded-3xl border border-forest/15 bg-white shadow-[0_24px_60px_rgba(15,23,42,0.28)] dark:border-slate-700 dark:bg-slate-900"
          >
            {/* Speech-tail caret pointing directly at the floating AI chat head */}
            <span
              aria-hidden="true"
              style={{ left: `${panelLayout.caretLeft}px` }}
              className={`pointer-events-none absolute h-3.5 w-3.5 rotate-45 ${
                panelLayout.openAbove
                  ? "-bottom-[7px] border-b border-r border-forest/15 bg-white dark:border-slate-700 dark:bg-slate-900"
                  : `-top-[7px] border-l border-t border-white/10 ${
                      panelLayout.caretLeft < panelLayout.width * 0.35
                        ? "bg-forest"
                        : panelLayout.caretLeft > panelLayout.width * 0.65
                          ? "bg-teal-900"
                          : "bg-emerald-800"
                    }`
              }`}
            />

            <div className="flex h-full w-full flex-col overflow-hidden rounded-3xl">
              {/* Header */}
              <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-forest via-emerald-800 to-teal-900 px-4 py-3 text-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-lime text-forest shadow-inner">
                    <Sparkles size={18} strokeWidth={2.4} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-sm font-black tracking-tight">
                        LocalSphere AI
                      </h3>
                      <span className="rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-extrabold uppercase text-lime">
                        {role}
                      </span>
                    </div>
                    <p className="truncate text-[10.5px] text-emerald-100/85">
                      {(aiLang || siteLang) === "en" ? "Account guide, products & navigator" : "অ্যাকাউন্ট গাইড, প্রোডাক্ট ও ন্যাভিগেটর"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <div className="inline-flex items-center rounded-full bg-black/25 p-0.5 text-[9.5px] font-extrabold mr-0.5">
                    <button
                      type="button"
                      data-testid="ai-lang-bn"
                      onClick={() => chooseAiLang("bn")}
                      className={`rounded-full px-2 py-0.5 transition ${aiLang === "bn" ? "bg-lime text-forest" : "text-white/75 hover:text-white"}`}
                    >
                      বাং
                    </button>
                    <button
                      type="button"
                      data-testid="ai-lang-en"
                      onClick={() => chooseAiLang("en")}
                      className={`rounded-full px-2 py-0.5 transition ${aiLang === "en" ? "bg-lime text-forest" : "text-white/75 hover:text-white"}`}
                    >
                      EN
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetChat}
                    title={aiLang === "en" ? "Start new conversation" : "নতুন কথোপকথন শুরু করুন"}
                    className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition"
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title={aiLang === "en" ? "Minimize" : "মিনিমাইজ করুন"}
                    aria-label="Minimize AI Assistant"
                    className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/85 hover:bg-white/20 hover:text-white transition"
                  >
                    <Minus size={16} />
                  </button>
                </div>
              </div>

            {/* Conversation Feed */}
            <div
              ref={messagesContainerRef}
              className="flex-1 space-y-3 overflow-y-auto bg-slate-50/80 p-3.5 dark:bg-slate-950/60"
            >
              {/* First-time Language Selection Question */}
              {!aiLang && (
                <div
                  data-testid="ai-lang-prompt"
                  className="rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm dark:border-emerald-600/50 dark:from-slate-900 dark:to-slate-900"
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold text-forest dark:text-lime">
                    <Sparkles size={14} className="text-emerald-700 dark:text-lime" />
                    <span>ভাষা বেছে নিন / Choose Language</span>
                  </div>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed font-semibold text-slate-700 dark:text-slate-200">
                    আপনি কি <strong>বাংলায়</strong> চ্যাট করতে চান নাকি <strong>English</strong>-এ?
                    <br />
                    <span className="text-slate-500 dark:text-slate-400 font-normal">
                      Would you like to chat in Bangla or English?
                    </span>
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="ai-choose-bn-btn"
                      onClick={() => chooseAiLang("bn")}
                      className="btn btn-sm rounded-xl border-0 bg-forest text-lime font-extrabold hover:bg-emerald-800"
                    >
                      বাংলায় চ্যাট করুন
                    </button>
                    <button
                      type="button"
                      data-testid="ai-choose-en-btn"
                      onClick={() => chooseAiLang("en")}
                      className="btn btn-sm rounded-xl border border-forest/25 bg-white text-forest font-extrabold hover:bg-forest hover:text-white dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                    >
                      Chat in English
                    </button>
                  </div>
                </div>
              )}

              {/* Welcome & Starter Pre-Generated Questions */}
              {aiLang && (
              <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-xs font-extrabold text-forest dark:text-lime">
                  <Compass size={14} className="text-emerald-700 dark:text-lime" />
                  <span>{aiLang === "en" ? "Welcome! How can I help you?" : "স্বাগতম! কীভাবে সাহায্য করতে পারি?"}</span>
                </div>
                <p className="mt-1 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                  {aiLang === "en"
                    ? role === "owner"
                      ? "Pick a quick question below for shop setup, map pinning, products/services, or local ads."
                      : role === "customer"
                        ? "Tap any question below to find nearby shops, track orders, or navigate the site."
                        : "Ask about opening a Customer or Shop Owner account, or locating any feature on LocalSphere:"
                    : role === "owner"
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
              )}

              {loadingSession && messages.length === 0 && (
                <p className="py-4 text-center text-[11px] text-slate-400">
                  {aiLang === "en" ? "Preparing assistant…" : "অ্যাসিস্ট্যান্ট প্রস্তুত হচ্ছে…"}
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
                    <span>{aiLang === "en" ? "Typing reply…" : "উত্তর তৈরি হচ্ছে…"}</span>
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
                id="ai-assistant-input"
                name="aiMessage"
                type="text"
                autoComplete="off"
                aria-label="Ask LocalSphere AI Assistant"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={(aiLang || siteLang) === "en" ? "Ask anything (e.g., create account, where is Cart?)" : "যেকোনো প্রশ্ন লিখুন (যেমন: অ্যাকাউন্ট খুলব, বাটন কোথায়?)"}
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
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
