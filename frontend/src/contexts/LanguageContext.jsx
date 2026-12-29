import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { translateText } from "../i18n/translations";

const LANG_KEY = "ls_lang";
const LanguageContext = createContext(null);

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "SVG", "PATH", "CIRCLE", "RECT", "LINE", "TEXTAREA"]);
const ATTRS = ["placeholder", "title", "aria-label"];

function shouldSkipElement(el) {
  if (!el || el.nodeType !== 1) return true;
  if (SKIP_TAGS.has((el.tagName || "").toUpperCase())) return true;
  if (el.closest?.('svg, [data-no-i18n="true"], [data-ad-content="true"], [data-message-body="true"], [contenteditable="true"]')) {
    return true;
  }
  return false;
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === "bn" ? "bn" : "en";
    } catch {
      return "en";
    }
  });

  // Track original source text per DOM text node / element attr so EN <-> BN toggling never drifts!
  const textOriginsRef = useRef(new WeakMap());
  const attrOriginsRef = useRef(new WeakMap());
  const isApplyingRef = useRef(false);

  const setLang = useCallback((next) => {
    const valid = next === "bn" ? "bn" : "en";
    setLangState(valid);
    try {
      localStorage.setItem(LANG_KEY, valid);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next = prev === "bn" ? "en" : "bn";
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const t = useCallback((en, bn) => (lang === "bn" ? bn : en), [lang]);

  // Safely translate UI chrome DOM nodes while preserving Ad titles/descriptions, AI chat & user messages verbatim
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dataset.lang = lang;

    const textOrigins = textOriginsRef.current;
    const attrOrigins = attrOriginsRef.current;

    const processTextNode = (node) => {
      if (!node || node.nodeType !== 3) return;
      const parent = node.parentElement;
      if (!parent || shouldSkipElement(parent)) return;
      const current = node.nodeValue || "";
      if (!current.trim()) return;

      let record = textOrigins.get(node);
      if (!record || record.lastWritten !== current) {
        record = { orig: current, lastWritten: current };
        textOrigins.set(node, record);
      }
      const nextVal = translateText(record.orig, lang);
      if (nextVal !== current) {
        record.lastWritten = nextVal;
        node.nodeValue = nextVal;
      }
    };

    const processAttrs = (el) => {
      if (!el || el.nodeType !== 1 || shouldSkipElement(el)) return;
      let map = attrOrigins.get(el);
      for (const attr of ATTRS) {
        if (!el.hasAttribute(attr)) continue;
        const current = el.getAttribute(attr) || "";
        if (!current.trim()) continue;
        if (!map) {
          map = new Map();
          attrOrigins.set(el, map);
        }
        let rec = map.get(attr);
        if (!rec || rec.lastWritten !== current) {
          rec = { orig: current, lastWritten: current };
          map.set(attr, rec);
        }
        const nextVal = translateText(rec.orig, lang);
        if (nextVal !== current) {
          rec.lastWritten = nextVal;
          el.setAttribute(attr, nextVal);
        }
      }
    };

    const translateSubtree = (root) => {
      if (!root) return;
      if (root.nodeType === 3) {
        processTextNode(root);
        return;
      }
      if (root.nodeType !== 1 || shouldSkipElement(root)) return;
      processAttrs(root);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let node = walker.nextNode();
      while (node) {
        if (node.nodeType === 3) processTextNode(node);
        else if (node.nodeType === 1 && !shouldSkipElement(node)) processAttrs(node);
        node = walker.nextNode();
      }
    };

    const run = (nodes) => {
      if (isApplyingRef.current) return;
      isApplyingRef.current = true;
      try {
        for (const n of nodes) translateSubtree(n);
      } finally {
        isApplyingRef.current = false;
      }
    };

    run([document.body]);

    const observer = new MutationObserver((mutations) => {
      if (isApplyingRef.current) return;
      const targets = new Set();
      for (const m of mutations) {
        if (m.type === "childList") {
          for (const added of m.addedNodes) targets.add(added);
        } else if (m.type === "characterData" && m.target) {
          targets.add(m.target);
        } else if (m.type === "attributes" && m.target) {
          targets.add(m.target);
        }
      }
      if (targets.size > 0) run(targets);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });

    return () => observer.disconnect();
  }, [lang]);

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, isBn: lang === "bn", t }),
    [lang, setLang, toggleLang, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: "en",
      setLang: () => {},
      toggleLang: () => {},
      isBn: false,
      t: (en) => en,
    };
  }
  return ctx;
}
