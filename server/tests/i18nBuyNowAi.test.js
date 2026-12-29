import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { translateText } from "../../frontend/src/i18n/translations.js";
import {
  generateAiAssistantReply,
  getStarterQuestionsForRole,
} from "../services/aiAssistantEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

test("Buy Now button sits beside Add to cart for guests/customers and routes to delivery section", () => {
  const detail = readRepoFile("frontend/src/pages/DetailPage.jsx");
  const cart = readRepoFile("frontend/src/pages/CartPage.jsx");

  assert.match(detail, /data-testid="buy-now-btn"/);
  assert.match(detail, /Buy Now/);
  assert.match(detail, /\/cart\?focus=delivery/);
  assert.match(detail, /\(!user \|\| user\.role === "customer"\)/);

  assert.match(cart, /id="delivery-section"/);
  assert.match(cart, /focus.*delivery/);
});

test("Header EN | BN toggle, Ad content exclusions, and i18n dictionary behave cleanly", () => {
  const navbar = readRepoFile("frontend/src/components/Navbar.jsx");
  const clips = readRepoFile("frontend/src/components/AdsClipsShowcase.jsx");
  const dashboard = readRepoFile("frontend/src/pages/DashboardPage.jsx");

  assert.match(navbar, /data-testid="lang-en-btn"/);
  assert.match(navbar, /data-testid="lang-bn-btn"/);
  assert.match(clips, /data-ad-content="true"/);
  assert.match(dashboard, /data-ad-content="true"/);

  // EN -> BN & BN -> EN round-trip
  assert.equal(translateText("Home", "bn"), "হোম");
  assert.equal(translateText("Buy Now", "bn"), "এখনই কিনুন");
  assert.equal(translateText("ডেলিভারি চার্জ পেন্ডিং থাকবে:", "en"), "Delivery charge will remain pending:");
  assert.equal(translateText("Negotiable (আলোচনা সাপেক্ষ)", "en"), "Negotiable");
  assert.equal(translateText("Negotiable (আলোচনা সাপেক্ষ)", "bn"), "আলোচনা সাপেক্ষ");

  // Preserve URLs, emails, and UIDs untouched
  assert.equal(translateText("https://example.com/ad", "bn"), "https://example.com/ad");
  assert.equal(translateText("test@example.com", "bn"), "test@example.com");
  assert.equal(translateText("LS-CUS-ABC123", "bn"), "LS-CUS-ABC123");
});

test("AI Assistant returns language-matched starters and replies for en and bn", async () => {
  const enStarters = getStarterQuestionsForRole("guest", "/", "en");
  const bnStarters = getStarterQuestionsForRole("guest", "/", "bn");
  assert.ok(enStarters.length >= 3);
  assert.ok(bnStarters.length >= 3);
  assert.ok(!/[\u0980-\u09FF]/.test(enStarters.join(" ")));
  assert.ok(/[\u0980-\u09FF]/.test(bnStarters.join(" ")));

  const enReply = await generateAiAssistantReply({
    message: "I want to create an account",
    user: { role: "guest" },
    currentPath: "/",
    lang: "en",
  });
  const bnReply = await generateAiAssistantReply({
    message: "আমি একটা অ্যাকাউন্ট খুলতে চাই",
    user: { role: "guest" },
    currentPath: "/",
    lang: "bn",
  });

  assert.match(enReply.text, /customer/i);
  assert.match(enReply.text, /shop owner/i);
  assert.ok(!/[\u0980-\u09FF]/.test(enReply.text));
  assert.ok(/[\u0980-\u09FF]/.test(bnReply.text));

  const aiWidget = readRepoFile("frontend/src/components/ai/AiAssistantWidget.jsx");
  assert.match(aiWidget, /data-testid="ai-lang-prompt"/);
  assert.match(aiWidget, /data-testid="ai-choose-en-btn"/);
  assert.match(aiWidget, /data-testid="ai-choose-bn-btn"/);
});
