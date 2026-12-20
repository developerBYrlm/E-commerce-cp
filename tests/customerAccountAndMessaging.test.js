import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { transformSync } from "esbuild";

const rootDir = path.resolve(".");

test("customer and admin accounts are strictly regular and never marked verified", async () => {
  const srcPath = path.join(rootDir, "frontend/src/utils/verification.jsx");
  const jsxSource = fs.readFileSync(srcPath, "utf8");
  const { code } = transformSync(jsxSource, { loader: "jsx", format: "esm", jsx: "transform" });
  const tmpModUrl = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  const { isVerified } = await import(pathToFileURL(srcPath).href.startsWith("data:") ? srcPath : tmpModUrl);

  assert.equal(
    isVerified({ role: "customer", isVerified: true, verified: true, subscriptionPlan: "elite" }),
    false
  );
  assert.equal(isVerified({ role: "admin", isVerified: true, verified: true }), false);
  assert.equal(isVerified({ role: "owner", subscriptionPlan: "starter", isVerified: false }), false);
  assert.equal(isVerified({ role: "owner", subscriptionPlan: "growth" }), true);
  assert.equal(isVerified({ verified: true, owner: { role: "owner", subscriptionPlan: "elite" } }), true);
});

test("customer verification badges and subscription route access are removed for customers", () => {
  const dashboardSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"), "utf8");
  assert.equal(dashboardSrc.includes("Verified Customer"), false);
  assert.equal(dashboardSrc.includes("Verified Buyer"), false);

  const userRoutesSrc = fs.readFileSync(path.join(rootDir, "server/routes/userRoutes.js"), "utf8");
  assert.match(userRoutesSrc, /\/subscription.*authorize\(["']owner["']\)/);

  const userControllerSrc = fs.readFileSync(path.join(rootDir, "server/controllers/userController.js"), "utf8");
  assert.match(userControllerSrc, /req\.user\.role !== ["']owner["']/);
});

test("direct message shop owner options are available across Discover, Products, Services, Cart, and Chat backend", () => {
  const shopCardSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/ShopCard.jsx"), "utf8");
  const collectionSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/CollectionPage.jsx"), "utf8");
  const cartSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/CartPage.jsx"), "utf8");
  const detailSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DetailPage.jsx"), "utf8");
  const chatControllerSrc = fs.readFileSync(path.join(rootDir, "server/controllers/chatController.js"), "utf8");

  for (const src of [shopCardSrc, collectionSrc, detailSrc]) {
    assert.equal(src.includes("Shop owners cannot message other shop owners"), false);
  }
  assert.ok(cartSrc.includes("handleMessageShop") && cartSrc.includes("Message Owner"));
  assert.equal(chatControllerSrc.includes('if (req.user.role === "owner")'), false);
  assert.ok(chatControllerSrc.includes('if (req.user.role !== "admin")'));
  assert.ok(chatControllerSrc.includes('recipient.role === "admin"'));
  assert.ok(chatControllerSrc.includes('recipient.role !== "owner"'));
});
