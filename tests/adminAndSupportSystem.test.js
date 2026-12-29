import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import User from "../server/models/User.js";
import Shop from "../server/models/Shop.js";
import Product from "../server/models/Product.js";
import Service from "../server/models/Service.js";
import Campaign from "../server/models/Campaign.js";
import SupportThread, {
  SUPPORT_TTL_HOURS,
  SUPPORT_TTL_MS,
  isSupportThreadExpired,
} from "../server/models/SupportThread.js";
import AiChatSession from "../server/models/AiChatSession.js";
import {
  LOCALSPHERE_MASTER_PROMPT,
  SITE_NAVIGATION_KNOWLEDGE,
  generateAiAssistantReply,
  getStarterQuestionsForRole,
} from "../server/services/aiAssistantEngine.js";
import { INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD } from "../server/userseed.js";
import {
  DRIFT_RETENTION_DAYS,
  applySubscriptionTransition,
  buildCampaignPaymentDetails,
  computePlanDates,
  computePurgeDate,
  computeRemainingDriftDays,
  generateCandidateUid,
  normalizePhone,
  summarizeCampaignPayments,
  summarizeSubscriptionHistory,
  uidPrefixForRole,
} from "../server/utils/accountHelpers.js";

const rootDir = path.resolve(".");

test("userseed reads initial admin credentials from env with no hardcoded password and AuthPage login permits 6-char passwords", () => {
  const seedSrc = fs.readFileSync(path.join(rootDir, "server/userseed.js"), "utf8");
  assert.match(seedSrc, /process\.env\.ADMIN_SEED_EMAIL/);
  assert.match(seedSrc, /process\.env\.ADMIN_SEED_PASSWORD/);
  assert.doesNotMatch(seedSrc, /ADMIN_SEED_PASSWORD\s*\|\|\s*["'][^"']+["']/);
  assert.equal(typeof INITIAL_ADMIN_EMAIL, "string");
  assert.equal(typeof INITIAL_ADMIN_PASSWORD, "string");

  const authPageSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/AuthPage.jsx"), "utf8");
  assert.ok(authPageSrc.includes("registerMode || mode === \"reset\""));

  const authRoutesSrc = fs.readFileSync(path.join(rootDir, "server/routes/authRoutes.js"), "utf8");
  assert.match(authRoutesSrc, /isIn\(\["customer",\s*"owner"\]\)/);
  assert.equal(authRoutesSrc.includes('"admin"'), false);
});

test("phone normalization and UID helpers enforce unique cross-format phones and role prefixes", () => {
  assert.equal(normalizePhone("01712345678"), "01712345678");
  assert.equal(normalizePhone("+8801712345678"), "01712345678");
  assert.equal(normalizePhone("880 1712-345678"), "01712345678");
  assert.equal(normalizePhone(""), "");

  assert.equal(uidPrefixForRole("owner"), "LS-OWN");
  assert.equal(uidPrefixForRole("customer"), "LS-CUS");
  assert.equal(uidPrefixForRole("admin"), "LS-ADM");

  const ownerUid = generateCandidateUid("owner");
  const customerUid = generateCandidateUid("customer");
  const adminUid = generateCandidateUid("admin");
  assert.match(ownerUid, /^LS-OWN-[A-F0-9]{8}$/);
  assert.match(customerUid, /^LS-CUS-[A-F0-9]{8}$/);
  assert.match(adminUid, /^LS-ADM-[A-F0-9]{8}$/);
  assert.notEqual(ownerUid, customerUid);
});

test("14-day Drift List date calculations and subscription plan windows compute cleanly", () => {
  assert.equal(DRIFT_RETENTION_DAYS, 14);
  const start = new Date("2026-01-01T00:00:00.000Z");
  const purge = computePurgeDate(start);
  assert.equal(purge.toISOString(), "2026-01-15T00:00:00.000Z");
  assert.equal(computeRemainingDriftDays(purge, new Date("2026-01-10T00:00:00.000Z")), 5);
  assert.equal(computeRemainingDriftDays(purge, new Date("2026-01-16T00:00:00.000Z")), 0);

  const starterDates = computePlanDates("starter", start);
  assert.equal(starterDates.planStartedAt, null);
  assert.equal(starterDates.planExpiresAt, null);

  const growthDates = computePlanDates("growth", start);
  assert.equal(growthDates.planStartedAt.getTime(), start.getTime());
  assert.equal(growthDates.planExpiresAt.getTime(), start.getTime() + 30 * 86400000);
});

test("schemas support UID, moderation statuses, and 12-hour TTL support threads", () => {
  const userStatusEnum = User.schema.path("status").enumValues;
  assert.deepEqual(userStatusEnum, ["active", "suspended", "banned", "deleted"]);
  assert.ok(User.schema.path("uid"));
  assert.ok(User.schema.path("phoneNormalized"));

  for (const model of [Shop, Product, Service, Campaign]) {
    const values = model.schema.path("status").enumValues;
    assert.ok(values.includes("pending"), `${model.modelName} must support pending status`);
    assert.ok(values.includes("banned"), `${model.modelName} must support banned status`);
    assert.ok(values.includes("rejected"), `${model.modelName} must support rejected status`);
  }

  assert.equal(SUPPORT_TTL_HOURS, 12);
  const now = new Date("2026-05-01T10:00:00.000Z");
  const thread = new SupportThread({
    channel: "customer",
    startedAt: now,
    expiresAt: new Date(now.getTime() + SUPPORT_TTL_MS),
    messages: [{ senderRole: "user", text: "Hello admin", imageUrl: "" }],
  });
  assert.equal(isSupportThreadExpired(thread, new Date("2026-05-01T21:59:59.000Z")), false);
  assert.equal(isSupportThreadExpired(thread, new Date("2026-05-01T22:00:00.000Z")), true);

  const ttlIndex = SupportThread.schema
    .indexes()
    .find(([fields]) => fields.expiresAt === 1);
  assert.ok(ttlIndex);
  assert.equal(ttlIndex[1].expireAfterSeconds, 0);
});

test("marketplace creation puts new owner items under review and excludes blocked owners publicly", () => {
  const resourceCtrlSrc = fs.readFileSync(
    path.join(rootDir, "server/controllers/resourceController.js"),
    "utf8"
  );
  assert.ok(resourceCtrlSrc.includes('status: "pending"'));
  assert.ok(resourceCtrlSrc.includes('input.status = "pending"'));
  assert.ok(resourceCtrlSrc.includes("getBlockedOwnerIds"));

  const campaignCtrlSrc = fs.readFileSync(
    path.join(rootDir, "server/controllers/campaignController.js"),
    "utf8"
  );
  assert.ok(campaignCtrlSrc.includes('isOwnerSubmission ? "pending" : "active"'));
  assert.ok(campaignCtrlSrc.includes("getBlockedOwnerIds"));

  const footerSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/Footer.jsx"), "utf8");
  assert.ok(footerSrc.includes("Customer Support Live Chat"));
  assert.ok(footerSrc.includes("Shop Owner Support Live Chat"));
  assert.ok(footerSrc.includes("12h"));
  assert.ok(footerSrc.includes('user?.role !== "admin"'));
});

test("dedicated Inspect page, organized list cards, Admin search, Orders/Bookings ID search, and Settings password updates are wired", () => {
  const usersSectionSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/admin/AdminUsersSection.jsx"),
    "utf8"
  );
  assert.equal(usersSectionSrc.includes("Inspect A–Z"), false);
  assert.ok(usersSectionSrc.includes("Inspect"));
  assert.ok(usersSectionSrc.includes("/admin/inspect/"));

  const inspectPageSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/pages/AdminInspectPage.jsx"),
    "utf8"
  );
  assert.ok(inspectPageSrc.includes("/admin/resources/"));
  assert.ok(inspectPageSrc.includes("/admin/moderation/"));

  const appSrc = fs.readFileSync(path.join(rootDir, "frontend/src/App.jsx"), "utf8");
  assert.ok(appSrc.includes('path="admin/inspect/:role/:id"'));

  const dashboardSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"),
    "utf8"
  );
  assert.equal(dashboardSrc.includes('"verified-owners"'), false);
  assert.ok(dashboardSrc.includes('["bookings", "Bookings"'));
  assert.ok(dashboardSrc.includes('["profile", "Settings"'));
  assert.ok(dashboardSrc.includes("searchIdQuery"));

  const adminTeamSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/admin/AdminTeamSection.jsx"),
    "utf8"
  );
  assert.ok(adminTeamSrc.includes("Search admin by UID, Name, Email, or Phone"));

  const userCtrlSrc = fs.readFileSync(
    path.join(rootDir, "server/controllers/userController.js"),
    "utf8"
  );
  assert.ok(userCtrlSrc.includes("const minLen = 8;"));
  assert.equal(dashboardSrc.includes("No current password needed."), false);

  const hostingNoticeSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/HostingNoticeModal.jsx"),
    "utf8"
  );
  assert.equal(hostingNoticeSrc.includes("Project Under Processing"), false);
  assert.equal(hostingNoticeSrc.includes("97% Complete"), false);
  assert.equal(hostingNoticeSrc.includes("3% left"), false);
  assert.ok(hostingNoticeSrc.includes("Images"));
  assert.ok(hostingNoticeSrc.includes("Videos"));
  assert.ok(hostingNoticeSrc.includes("Clips"));

  assert.ok(dashboardSrc.includes('["inbox", "Inbox"'));
  const chatCtrlSrc = fs.readFileSync(
    path.join(rootDir, "server/controllers/chatController.js"),
    "utf8"
  );
  assert.ok(chatCtrlSrc.includes('if (req.user.role !== "admin")'));
  assert.ok(chatCtrlSrc.includes("Customer Support or Shop Owner Support Live Chat"));
  const newChatModalSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/chat/NewChatModal.jsx"),
    "utf8"
  );
  assert.ok(newChatModalSrc.includes("Message Owner or Customer"));
  assert.ok(newChatModalSrc.includes("openSupport"));

  const inspectorModalSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/admin/AdminResourceInspectorModal.jsx"),
    "utf8"
  );
  assert.ok(inspectorModalSrc.includes("<video"));
  assert.ok(inspectorModalSrc.includes("onApprove"));

  const moderationSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/admin/AdminModerationSection.jsx"),
    "utf8"
  );
  assert.ok(moderationSrc.includes("AdminResourceInspectorModal"));
  assert.ok(moderationSrc.includes("View Ad"));

  const adminCtrlSrc = fs.readFileSync(
    path.join(rootDir, "server/controllers/adminController.js"),
    "utf8"
  );
  assert.ok(adminCtrlSrc.includes("pendingSupportThreads"));
  assert.ok(adminCtrlSrc.includes("totalBookings"));
  assert.ok(adminCtrlSrc.includes("applyBanRetentionFields"));
  assert.ok(dashboardSrc.includes("Support Desk Pending"));
  assert.ok(dashboardSrc.includes("Total Bookings"));
  assert.ok(dashboardSrc.includes("Platform Administrator"));
  assert.ok(dashboardSrc.includes('["delivery", "Delivery"'));
  assert.ok(dashboardSrc.includes("ownerBannedAlerts"));

  for (const model of [Shop, Product, Service, Campaign]) {
    assert.ok(model.schema.path("bannedAt"), `${model.modelName} must have bannedAt`);
    assert.ok(model.schema.path("banPurgeAt"), `${model.modelName} must have banPurgeAt`);
  }

  assert.ok(appSrc.includes('path="admin/inspect/owner/:id/catalog"'));
  const sharedDeliverySrc = fs.readFileSync(
    path.join(rootDir, "shared/deliveryPartners.js"),
    "utf8"
  );
  assert.ok(sharedDeliverySrc.includes("Steadfast Courier"));
  assert.ok(sharedDeliverySrc.includes("Pathao Courier"));
  assert.ok(sharedDeliverySrc.includes("https://redx.com.bd/"));

  const deliveryPanelSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/DeliveryPartnersPanel.jsx"),
    "utf8"
  );
  assert.ok(deliveryPanelSrc.includes('useCollection("/delivery-partners")'));
  assert.ok(deliveryPanelSrc.includes("Send Delivery"));
  assert.ok(deliveryPanelSrc.includes("Copy Order Info"));
});

test("dashboard sidebar remains fixed while scrolling for all roles and Admin manages delivery websites dynamically", async () => {
  const DeliveryPartner = (await import("../server/models/DeliveryPartner.js")).default;
  assert.ok(DeliveryPartner.schema.path("name"));
  assert.ok(DeliveryPartner.schema.path("url"));
  assert.ok(DeliveryPartner.schema.path("portalUrl"));
  assert.ok(DeliveryPartner.schema.path("isActive"));

  const dashboardSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"), "utf8");
  assert.equal(dashboardSrc.includes("md:static"), false, "Dashboard sidebar must stay sticky across tablet and desktop");
  assert.ok(dashboardSrc.includes('["delivery-partners", "Delivery Sites"'));
  assert.ok(dashboardSrc.includes("<AdminDeliveryPartnersSection />"));

  const adminDeliverySrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/admin/AdminDeliveryPartnersSection.jsx"),
    "utf8"
  );
  assert.ok(adminDeliverySrc.includes("Add Delivery Website"));
  assert.ok(adminDeliverySrc.includes("handleDeletePartner"));
  assert.ok(adminDeliverySrc.includes("startEditPartner"));
  assert.ok(adminDeliverySrc.includes("handleSaveEditPartner"));
  assert.ok(adminDeliverySrc.includes("Update Website"));
  assert.ok(adminDeliverySrc.includes("/delivery-partners/restore-defaults"));

  const deliveryCtrlSrc = fs.readFileSync(
    path.join(rootDir, "server/controllers/deliveryPartnerController.js"),
    "utf8"
  );
  assert.ok(deliveryCtrlSrc.includes("req.body.shortCode !== undefined"));

  const deliveryRoutesSrc = fs.readFileSync(
    path.join(rootDir, "server/routes/deliveryPartnerRoutes.js"),
    "utf8"
  );
  assert.ok(deliveryRoutesSrc.includes('authorize("admin")'));
});

test("admin 3D badge, inner-container support chat scroll, admin cart/wishlist guards, owner visibility, and live red notification dot are wired", async () => {
  const Notification = (await import("../server/models/Notification.js")).default;
  const notifTypes = Notification.schema.path("type").enumValues;
  assert.ok(notifTypes.includes("support"), "Notification schema must support 'support' type");

  const dashboardSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"), "utf8");
  assert.ok(dashboardSrc.includes("border-b-[2.5px] border-b-emerald-950"));

  for (const relPath of [
    "frontend/src/components/admin/AdminSupportInbox.jsx",
    "frontend/src/components/support/SupportChatWidget.jsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, relPath), "utf8");
    assert.equal(src.includes("scrollIntoView"), false, `${relPath} must not call scrollIntoView which jumps outer window`);
    assert.ok(src.includes("messagesContainerRef.current"), `${relPath} must scroll inside messagesContainerRef`);
  }

  const userCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/userController.js"), "utf8");
  assert.ok(userCtrlSrc.includes('["admin", "owner"].includes(req.user.role)'));

  const cartContextSrc = fs.readFileSync(path.join(rootDir, "frontend/src/contexts/CartContext.jsx"), "utf8");
  assert.ok(cartContextSrc.includes('user?.role === "admin" || user?.role === "owner"'));
  assert.ok(cartContextSrc.includes("Cart is only available for Customer accounts"));

  const detailSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DetailPage.jsx"), "utf8");
  assert.ok(detailSrc.includes('(!user || user.role === "customer")'));
  assert.ok(detailSrc.includes("Owner: {ownerName}"));

  const heroSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/3d/Hero3DIsland.jsx"), "utf8");
  assert.ok(heroSrc.includes("DIORAMA_VEHICLES"));
  assert.ok(heroSrc.includes("assignVehicleDeliveryPartners"));
  assert.ok(heroSrc.includes('data-testid="vehicle-delivery-drawer"'));
  assert.ok(heroSrc.includes("node?.userData?.vehicle"));

  const collectionSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/CollectionPage.jsx"), "utf8");
  assert.ok(collectionSrc.includes("Owner: {ownerName}"));

  const navbarSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/Navbar.jsx"), "utf8");
  assert.ok(navbarSrc.includes('data-testid="unread-notification-dot"'));
  assert.ok(navbarSrc.includes("bg-rose-600"));
  assert.ok(navbarSrc.includes("notification:new"));

  const notifPageSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/NotificationsPage.jsx"), "utf8");
  assert.ok(notifPageSrc.includes("bg-rose-600"));
  assert.ok(notifPageSrc.includes("/notifications/read-all"));

  const supportCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/supportController.js"), "utf8");
  assert.ok(supportCtrlSrc.includes("Notification.create"));
  assert.ok(supportCtrlSrc.includes("notification:new"));
});

test("extended 3D City Metropolis links from blinking Hero3D badge and matches buildings, apartments, houses, and vehicles via website keywords", async () => {
  const { CITY_OBJECTS, CITY_VEHICLES, matchCityObjectCatalog } = await import(
    "../shared/cityWorldCatalog.js"
  );

  assert.ok(CITY_OBJECTS.length >= 20, "3D City should feature at least 20 distinct buildings/structures");
  assert.ok(CITY_VEHICLES.length >= 10, "3D City should feature at least 10 animated vehicles");
  assert.ok(CITY_OBJECTS.some((b) => b.buildingType.includes("Apartment")));
  assert.ok(CITY_OBJECTS.some((b) => b.buildingType.includes("House")));
  assert.ok(CITY_OBJECTS.some((b) => b.buildingType.includes("Service Center")));
  assert.ok(CITY_OBJECTS.some((b) => b.buildingType.includes("Shop House")));
  assert.ok(CITY_OBJECTS.some((b) => b.buildingType.includes("Modern")));

  const electronicsBuilding = CITY_OBJECTS.find((b) => b.id === "shop-electronics-plaza");
  const sampleProducts = [
    { _id: "p1", name: "Gaming Laptop Pro", keywords: ["Laptop", "Electronics"], status: "active", price: 95000 },
    { _id: "p2", name: "Silk Dress", keywords: ["Fashion"], status: "active", price: 2200 },
  ];
  const matched = matchCityObjectCatalog(electronicsBuilding, { products: sampleProducts });
  assert.equal(matched.matchedProducts.length, 1);
  assert.equal(matched.matchedProducts[0]._id, "p1");

  const bikeVehicle = CITY_VEHICLES.find((v) => v.vehicleKind === "bike");
  const vehicleMatch = matchCityObjectCatalog(bikeVehicle, {});
  assert.ok(vehicleMatch.pairedPartner?.name);

  const heroSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/3d/Hero3DIsland.jsx"), "utf8");
  assert.ok(heroSrc.includes('to="/city-3d"'));
  assert.ok(heroSrc.includes('data-testid="explore-3d-city-link"'));

  const appSrc = fs.readFileSync(path.join(rootDir, "frontend/src/App.jsx"), "utf8");
  assert.ok(appSrc.includes('path="city-3d"'));
});

test("email is strictly unique across roles with clear conflict message while phone numbers can be shared", async () => {
  const { assertEmailAndPhoneUnique } = await import("../server/utils/accountHelpers.js");

  assert.equal(User.schema.path("email").options.unique, true);
  const uniquePhoneIdx = User.schema
    .indexes()
    .find(([fields, opts]) => fields.phoneNormalized === 1 && opts?.unique === true);
  assert.equal(uniquePhoneIdx, undefined, "phoneNormalized must NOT have a unique index so contact numbers can be shared");

  const fakeUserModel = {
    findOne(query) {
      const existingEmail = query?.email === "taken@example.com";
      return {
        select() {
          return {
            lean: async () => (existingEmail ? { _id: "u1", role: "owner", email: "taken@example.com" } : null),
          };
        },
      };
    },
  };

  const dupEmailConflict = await assertEmailAndPhoneUnique(fakeUserModel, {
    email: "TAKEN@example.com",
    phone: "01712345678",
  });
  assert.equal(dupEmailConflict?.field, "email");
  assert.equal(dupEmailConflict?.message, "Email already exists. Please use a different email address.");

  const sharedPhoneAllowed = await assertEmailAndPhoneUnique(fakeUserModel, {
    email: "newcustomer@example.com",
    phone: "01712345678",
  });
  assert.equal(sharedPhoneAllowed, null, "Shared phone number with a unique email must be allowed");

  const userseedSrc = fs.readFileSync(path.join(rootDir, "server/userseed.js"), "utf8");
  assert.ok(userseedSrc.includes("dropIndex(idx.name)"));

  const authPageSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/AuthPage.jsx"), "utf8");
  assert.ok(authPageSrc.includes("formError"));
  assert.ok(authPageSrc.includes('setError("email"'));
});

test("admin and shop owner dashboards render animated 3D pie, dual-color sales, and courier charts backed by live telemetry", async () => {
  const DeliveryPartner = (await import("../server/models/DeliveryPartner.js")).default;
  assert.ok(DeliveryPartner.schema.path("usageCount"), "DeliveryPartner must track usageCount for most-used courier charts");

  const adminCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/adminController.js"), "utf8");
  for (const key of ["ownerMix", "shopTypeMix", "demandMix", "courierUsage", "salesTimeline"]) {
    assert.ok(adminCtrlSrc.includes(key), `adminOverviewStats must provide charts.${key}`);
  }

  const chartsSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/charts/Charts3D.jsx"), "utf8");
  assert.ok(chartsSrc.includes("Chart3DPieDonut"));
  assert.ok(chartsSrc.includes("Chart3DDualSalesBar"));
  assert.ok(chartsSrc.includes("Chart3DHorizontalBars"));
  assert.ok(chartsSrc.includes("ChartRadialRingsCard"));
  assert.ok(chartsSrc.includes("buildSmoothSplinePath"));

  const analyticsSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/DashboardAnalyticsSection.jsx"), "utf8");
  assert.ok(analyticsSrc.includes('data-testid="admin-analytics-3d"'));
  assert.ok(analyticsSrc.includes('data-testid="owner-analytics-3d"'));
  assert.ok(analyticsSrc.includes("Most Used Delivery Couriers"));
  assert.ok(analyticsSrc.includes("<ChartRadialRingsCard"));

  const dashboardSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"), "utf8");
  assert.ok(dashboardSrc.includes("<DashboardAnalyticsSection"));
  assert.ok(dashboardSrc.includes("AnimatePresence"));
});

test("AiChatSession schema defines TTL index, roleContext, pendingAccountChoice, and actions subdocs", () => {
  const indexes = AiChatSession.schema.indexes();
  assert.ok(
    indexes.some(([fields, opts]) => fields.expiresAt === 1 && opts?.expireAfterSeconds === 0),
    "Expected TTL expireAfterSeconds: 0 index on AiChatSession.expiresAt"
  );
  assert.deepEqual(AiChatSession.schema.path("roleContext").enumValues, [
    "guest",
    "customer",
    "owner",
    "admin",
  ]);
  assert.ok(AiChatSession.schema.path("pendingAccountChoice"));
  assert.ok(AiChatSession.schema.path("messages"));
});

test("AI assistant engine implements master prompt, role starter questions, bilingual onboarding, site navigation, and live search", async () => {
  assert.ok(LOCALSPHERE_MASTER_PROMPT.includes("Manage Shop"));
  assert.ok(LOCALSPHERE_MASTER_PROMPT.includes("Promote Store"));
  assert.ok(SITE_NAVIGATION_KNOWLEDGE.length >= 3);

  for (const role of ["guest", "customer", "owner", "admin"]) {
    const starters = getStarterQuestionsForRole(role, "/");
    assert.ok(Array.isArray(starters) && starters.length === 4);
  }
  assert.ok(getStarterQuestionsForRole("guest", "/").includes("আমি একটা অ্যাকাউন্ট খুলতে চাই"));
  assert.ok(
    getStarterQuestionsForRole("owner", "/dashboard").includes("আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?")
  );

  // Account creation prompt -> Customer / Owner multi-turn routing
  const askAccount = await generateAiAssistantReply({ message: "আমি একটা অ্যাকাউন্ট খুলতে চাই" });
  assert.equal(askAccount.intent, "account_type_prompt");
  assert.equal(askAccount.pendingAccountChoice, true);
  assert.ok(askAccount.text.includes("কাস্টমার"));
  assert.ok(askAccount.text.includes("শপ ওনার"));

  const pickCustomer = await generateAiAssistantReply({
    message: "কাস্টমার",
    pendingAccountChoice: true,
  });
  assert.equal(pickCustomer.intent, "account_customer");
  assert.equal(pickCustomer.pendingAccountChoice, false);
  assert.ok(pickCustomer.actions.some((a) => a.to === "/register?role=customer"));

  const pickOwner = await generateAiAssistantReply({
    message: "শপ ওনার",
    pendingAccountChoice: true,
  });
  assert.equal(pickOwner.intent, "account_owner");
  assert.equal(pickOwner.pendingAccountChoice, false);
  assert.ok(pickOwner.actions.some((a) => a.to === "/register?role=owner"));

  // Shop Owner onboarding 3-step guide
  const onboarding = await generateAiAssistantReply({
    message: "আমি অ্যাকাউন্ট সেটআপ করেছি, এখন কী করব?",
    user: { role: "owner" },
  });
  assert.equal(onboarding.intent, "owner_onboarding");
  assert.ok(onboarding.text.includes("ধাপ ১"));
  assert.ok(onboarding.text.includes("ধাপ ২"));
  assert.ok(onboarding.text.includes("ধাপ ৩"));
  assert.ok(onboarding.actions.some((a) => a.to === "/dashboard?tab=shop"));
  assert.ok(onboarding.actions.some((a) => a.to === "/dashboard?tab=products"));
  assert.ok(onboarding.actions.some((a) => a.to === "/dashboard?tab=pro"));

  // Site navigation locator ("কাছের দোকান ও Find Me কোথায় পাবো?")
  const findMeReply = await generateAiAssistantReply({
    message: "কাছের দোকান ও Find Me কোথায় পাবো?",
    user: { role: "customer" },
  });
  assert.equal(findMeReply.intent, "nav-find-me-map");
  assert.ok(findMeReply.actions.some((a) => a.to === "/shops?view=map"));
  assert.ok(findMeReply.actions.some((a) => a.to === "/find-me"));

  // Live catalog search fallback
  const searchReply = await generateAiAssistantReply({
    message: "Fresh Pizza",
    liveSearchFn: async () => ({
      products: [{ _id: "prod-1", name: "Fresh Pizza Box" }],
      services: [],
      shops: [{ _id: "shop-1", slug: "pizza-hut-bd", name: "Pizza Corner" }],
    }),
  });
  assert.equal(searchReply.intent, "live_catalog_search");
  assert.ok(searchReply.text.includes("Fresh Pizza Box"));
  assert.ok(searchReply.actions.some((a) => a.to === "/products/prod-1"));
  assert.ok(searchReply.actions.some((a) => a.to === "/shops/pizza-hut-bd"));
});

test("AI assistant backend route and corner frontend widget are mounted", () => {
  const serverSrc = fs.readFileSync(path.join(rootDir, "server/server.js"), "utf8");
  assert.ok(serverSrc.includes('app.use("/api/ai-assistant", aiAssistantRoutes)'));

  const layoutSrc = fs.readFileSync(path.join(rootDir, "frontend/src/layouts/MainLayout.jsx"), "utf8");
  assert.ok(layoutSrc.includes("<AiAssistantWidget />"));

  const widgetSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/ai/AiAssistantWidget.jsx"),
    "utf8"
  );
  assert.ok(widgetSrc.includes('data-testid="ai-assistant-trigger"'));
  assert.ok(widgetSrc.includes('data-testid="ai-assistant-panel"'));
  assert.ok(widgetSrc.includes("messagesContainerRef"));
});

test("owner subscription history tracks package count, payment method, payment number, and exact paid timestamps", () => {
  assert.ok(User.schema.path("subscriptionHistory"));

  const ownerDoc = {
    _id: "owner-sub-1",
    role: "owner",
    phone: "01700000000",
    subscriptionPlan: "starter",
    subscriptionHistory: [],
  };

  const t1 = new Date("2026-12-01T10:15:30Z");
  const firstPurchase = applySubscriptionTransition(ownerDoc, {
    plan: "growth",
    billingCycle: "monthly",
    amount: 499,
    paymentMethod: "bkash",
    paymentNumber: "01711112222",
    transactionId: "BKX1001",
    paidAt: t1,
  });
  assert.equal(firstPurchase.plan, "growth");
  assert.equal(firstPurchase.paymentMethod, "bkash");
  assert.equal(firstPurchase.paymentNumber, "01711112222");
  assert.equal(firstPurchase.transactionId, "BKX1001");
  assert.equal(new Date(firstPurchase.paidAt).toISOString(), t1.toISOString());

  const t2 = new Date("2026-12-10T15:45:10Z");
  const secondPurchase = applySubscriptionTransition(ownerDoc, {
    plan: "elite",
    billingCycle: "yearly",
    amount: 9500,
    paymentMethod: "nagad",
    paymentNumber: "+8801899990000",
    transactionId: "NGD2002",
    paidAt: t2,
  });
  assert.equal(secondPurchase.plan, "elite");
  assert.equal(secondPurchase.paymentMethod, "nagad");
  assert.equal(secondPurchase.paymentNumber, "01899990000");
  assert.equal(ownerDoc.subscriptionHistory[0].status, "superseded");
  assert.equal(ownerDoc.subscriptionHistory[1].status, "active");

  const yearlyDates = computePlanDates("elite", t2, "yearly");
  assert.equal(
    Math.round((yearlyDates.planExpiresAt.getTime() - yearlyDates.planStartedAt.getTime()) / 86400000),
    365
  );

  const summary = summarizeSubscriptionHistory(ownerDoc);
  assert.equal(summary.paidPackagesCount, 2);
  assert.equal(summary.growthCount, 1);
  assert.equal(summary.eliteCount, 1);
  assert.equal(summary.totalPaidAmount, 9999);
  assert.equal(summary.latestPayment.plan, "elite");
  assert.equal(summary.latestPayment.paymentMethod, "nagad");
  assert.equal(summary.latestPayment.paymentNumber, "01899990000");

  // Legacy fallback still surfaces existing subscribed owners without fake entries
  const legacySummary = summarizeSubscriptionHistory({
    _id: "legacy-1",
    role: "owner",
    phone: "01912345678",
    subscriptionPlan: "growth",
    planStartedAt: t1,
    subscriptionHistory: [],
  });
  assert.equal(legacySummary.paidPackagesCount, 1);
  assert.equal(legacySummary.subscriptionHistory[0].isLegacyFallback, true);
  assert.equal(legacySummary.subscriptionHistory[0].paymentNumber, "01912345678");
});

test("admin inspect page, owner checkout, and controllers wire subscription package & payment audit trail", () => {
  const userCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/userController.js"), "utf8");
  assert.ok(userCtrlSrc.includes("applySubscriptionTransition"));
  assert.ok(userCtrlSrc.includes("paymentMethod"));
  assert.ok(userCtrlSrc.includes("paymentNumber"));

  const adminCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/adminController.js"), "utf8");
  assert.ok(adminCtrlSrc.includes("summarizeSubscriptionHistory"));
  assert.ok(adminCtrlSrc.includes("subscriptionSummary"));
  assert.ok(adminCtrlSrc.includes("subscriptionHistory"));

  const dashSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"), "utf8");
  assert.ok(dashSrc.includes("paymentMethod: mfsProvider"));
  assert.ok(dashSrc.includes("paymentNumber: formatBdPhone(mfsNumber)"));

  const inspectSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/AdminInspectPage.jsx"), "utf8");
  assert.ok(inspectSrc.includes('data-testid="owner-subscription-history"'));
  assert.ok(inspectSrc.includes("Paid From Number"));
  assert.ok(inspectSrc.includes("Payment Date &amp; Time"));

  const ownersSectionSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/admin/AdminUsersSection.jsx"),
    "utf8"
  );
  assert.ok(ownersSectionSrc.includes("subscriptionCount"));
});

test("Campaign schema and helpers track ad campaign payments, method breakdown, sender number, and paid timestamp", () => {
  for (const field of ["paymentAmount", "paymentMethod", "paymentNumber", "transactionId", "paymentStatus", "paidAt"]) {
    assert.ok(Campaign.schema.path(field), `Expected Campaign schema field ${field}`);
  }

  const t1 = new Date("2026-12-08T11:20:00Z");
  const details1 = buildCampaignPaymentDetails({
    dailyBudget: 50,
    paidDays: 7,
    paymentMethod: "bkash",
    paymentNumber: "+8801712345678",
    transactionId: "ADBK101",
    paidAt: t1,
  });
  assert.equal(details1.paymentAmount, 350);
  assert.equal(details1.paymentMethod, "bkash");
  assert.equal(details1.paymentNumber, "01712345678");
  assert.equal(details1.transactionId, "ADBK101");
  assert.equal(details1.paymentStatus, "paid");

  const t2 = new Date("2026-12-10T16:10:00Z");
  const details2 = buildCampaignPaymentDetails({
    dailyBudget: 80,
    paidDays: 14,
    paymentMethod: "rocket",
    paymentNumber: "01855556666",
    transactionId: "ADRK202",
    paidAt: t2,
  });

  const summary = summarizeCampaignPayments(
    [
      { _id: "c-1", title: "Winter Flash Sale", dailyBudget: 50, paidDays: 7, days: 14, bonusDays: 7, status: "active", ...details1 },
      { _id: "c-2", title: "New Store Clips", dailyBudget: 80, paidDays: 14, days: 14, bonusDays: 0, status: "pending", ...details2 },
    ],
    { phone: "01700000000" }
  );
  assert.equal(summary.totalAdsCount, 2);
  assert.equal(summary.paidAdsCount, 2);
  assert.equal(summary.totalAdSpend, 1470);
  assert.equal(summary.latestAdPayment.campaignId, "c-2");
  assert.equal(summary.latestAdPayment.paymentMethod, "rocket");
  assert.equal(summary.latestAdPayment.paymentNumber, "01855556666");
  assert.equal(summary.methodBreakdown.length, 2);
});

test("owner ad checkout modal and admin inspect ad payment ledger are wired end-to-end", () => {
  const campCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/campaignController.js"), "utf8");
  assert.ok(campCtrlSrc.includes("buildCampaignPaymentDetails"));
  assert.ok(campCtrlSrc.includes("Payment mobile number is required"));

  const adminCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/adminController.js"), "utf8");
  assert.ok(adminCtrlSrc.includes("summarizeCampaignPayments"));
  assert.ok(adminCtrlSrc.includes("adPaymentSummary"));
  assert.ok(adminCtrlSrc.includes("adPaymentHistory"));

  const dashSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/DashboardPage.jsx"), "utf8");
  assert.ok(dashSrc.includes("handleConfirmCampaignPayment"));
  assert.ok(dashSrc.includes('data-testid="mfs-checkout-modal"'));
  assert.ok(dashSrc.includes("checkoutCampaign"));
  assert.ok(dashSrc.includes('data-testid="owner-ads-kpi-cards"'));
  assert.ok(dashSrc.includes("Total Views"));
  assert.ok(dashSrc.includes("Total Clicks"));
  assert.ok(dashSrc.includes("Total Likes"));
  assert.ok(dashSrc.includes("Total Shares"));
  assert.ok(!dashSrc.includes("Reach (Views) / Clicks (Messages)"));
  assert.ok(!dashSrc.includes("Likes / Shares"));
  const campaignsDeclIdx = dashSrc.indexOf("const [campaigns, setCampaigns] = useState");
  const adTotalsIdx = dashSrc.indexOf("const adTotals = (campaigns || []).reduce");
  assert.ok(campaignsDeclIdx > 0 && adTotalsIdx > campaignsDeclIdx, "adTotals must be computed after campaigns state");

  const inspectSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/AdminInspectPage.jsx"), "utf8");
  assert.ok(inspectSrc.includes("PaymentAuditGrid"));
  assert.ok(inspectSrc.includes('data-testid="owner-ad-payment-history"'));
  assert.ok(inspectSrc.includes("Ad Campaigns &amp; Payment Summary"));
});
