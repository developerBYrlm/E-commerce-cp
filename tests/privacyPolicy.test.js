import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_PRIVACY_POLICY } from "../shared/privacyPolicyDefaults.js";

test("Default LocalSphere privacy policy includes tailored sections", () => {
  assert.equal(DEFAULT_PRIVACY_POLICY.title, "Privacy Policy");
  assert.ok(DEFAULT_PRIVACY_POLICY.sections.length >= 8);
  const combined = DEFAULT_PRIVACY_POLICY.sections.map((s) => `${s.title} ${s.content}`).join(" ");
  assert.match(combined, /1 minute/i);
  assert.match(combined, /12 hours/i);
  assert.match(combined, /14 days/i);
  assert.match(combined, /Find Me/i);
  assert.match(combined, /bKash/i);
});

test("Privacy policy API, Footer link, public route, Admin tab, and scrollbar-free 3D card are wired", () => {
  const routes = fs.readFileSync(path.resolve("server/routes/privacyPolicyRoutes.js"), "utf8");
  const server = fs.readFileSync(path.resolve("server/server.js"), "utf8");
  const footer = fs.readFileSync(path.resolve("frontend/src/components/Footer.jsx"), "utf8");
  const app = fs.readFileSync(path.resolve("frontend/src/App.jsx"), "utf8");
  const dashboard = fs.readFileSync(path.resolve("frontend/src/pages/DashboardPage.jsx"), "utf8");
  const modal = fs.readFileSync(path.resolve("frontend/src/components/3d/ThreeDVisitingCardModal.jsx"), "utf8");

  assert.match(routes, /router\.get\("\/", getPrivacyPolicy\)/);
  assert.match(routes, /router\.post\("\/sections", protect, authorize\("admin"\), addPrivacyPolicySection\)/);
  assert.match(routes, /router\.patch\("\/sections\/:sectionId", protect, authorize\("admin"\), updatePrivacyPolicySection\)/);
  assert.match(routes, /router\.delete\("\/sections\/:sectionId", protect, authorize\("admin"\), deletePrivacyPolicySection\)/);
  assert.match(server, /app\.use\("\/api\/privacy-policy", privacyPolicyRoutes\)/);
  assert.match(footer, /to="\/privacy-policy"/);
  assert.match(app, /path="privacy-policy"/);
  assert.match(dashboard, /\["privacy", "Privacy Policy", FileText\]/);
  assert.match(dashboard, /AdminPrivacyPolicySection/);
  assert.match(modal, /overflow-visible/);
  assert.equal(/max-h-\[92vh\] overflow-y-auto/.test(modal), false);
});
