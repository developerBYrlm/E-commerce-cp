import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(process.cwd());

test("AI chat head uses unmistakable AI icon, draggable Messenger-style positioning, and persistent storage", () => {
  const widgetSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/ai/AiAssistantWidget.jsx"),
    "utf8"
  );

  // Unmistakable AI icon + AI badge
  assert.ok(widgetSrc.includes("AiChatHeadIcon"), "should render custom AI chat head icon");
  assert.ok(widgetSrc.includes("Sparkles"), "should include AI sparkle branding in header");
  assert.ok(widgetSrc.includes(">\n        AI\n      </span>"), "should display AI badge pill on chat head");

  // Persistent Messenger-style drag across refreshes, routes, and tabs
  assert.ok(widgetSrc.includes("ls_ai_assistant_head_pos"), "should persist chat head position in localStorage");
  assert.ok(widgetSrc.includes("onPointerDown"), "should support mouse + touch pointer dragging");
  assert.ok(widgetSrc.includes("setPointerCapture"), "should capture pointer for smooth dragging");
  assert.ok(widgetSrc.includes("DRAG_THRESHOLD_PX"), "should separate drag from click/tap");
  assert.ok(widgetSrc.includes("clampHeadPosition"), "should keep chat head clamped inside viewport (cannot be removed)");
  assert.ok(widgetSrc.includes('window.addEventListener("storage"'), "should sync position across open tabs");
  assert.ok(widgetSrc.includes("touch-none"), "should prevent mobile scroll from hijacking chat head drag");

  // Anchored Messenger-style popup opening from wherever the chat head sits
  assert.ok(widgetSrc.includes("computeAnchoredPanelLayout"), "should anchor drawer relative to chat head");
  assert.ok(widgetSrc.includes("transformOrigin"), "should animate panel outward from chat head location");
  assert.ok(widgetSrc.includes("caretLeft"), "should show speech pointer connecting drawer to chat head");
  assert.ok(widgetSrc.includes('data-testid="ai-assistant-trigger"'));
  assert.ok(widgetSrc.includes('data-testid="ai-assistant-panel"'));

  // Never offers remove/hide drop-zone
  assert.equal(/removeChatHead|hideChatHead|dismissWidget/i.test(widgetSrc), false);

  // Rubber-ball bounce + squash/stretch + landing ripple on drag drop
  assert.ok(widgetSrc.includes("useAnimationControls"), "should animate ball bounce via Framer Motion controls");
  assert.ok(widgetSrc.includes("bounceRipple"), "should trigger landing ripple rings anchored at drop point");
  assert.ok(widgetSrc.includes("scaleX:") && widgetSrc.includes("scaleY:"), "should include squash-and-stretch keyframes");
  assert.ok(widgetSrc.includes('transformOrigin: "center bottom"'), "should squash from bottom edge like a bouncing ball");
});
