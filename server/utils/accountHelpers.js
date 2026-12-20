import crypto from "node:crypto";

export const DRIFT_RETENTION_DAYS = 14;
export const DRIFT_RETENTION_MS = DRIFT_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/**
 * Normalize phone numbers consistently across Bangladesh (+8801... / 8801... / 01...)
 * and international numbers so duplicate phone registrations are prevented regardless
 * of spacing, punctuation, or country prefix formatting.
 */
export function normalizePhone(rawPhone) {
  if (typeof rawPhone !== "string" && typeof rawPhone !== "number") return "";
  const cleaned = String(rawPhone).trim().replace(/[\s\-().]+/g, "");
  if (!cleaned) return "";

  const digits = cleaned.replace(/[^\d+]/g, "");
  if (!digits) return "";

  if (/^\+?8801\d{9}$/.test(digits)) {
    return digits.replace(/^\+?88/, "");
  }
  if (/^01\d{9}$/.test(digits)) {
    return digits;
  }
  return digits.replace(/^\+/, "");
}

export function uidPrefixForRole(role) {
  if (role === "owner") return "LS-OWN";
  if (role === "admin") return "LS-ADM";
  return "LS-CUS";
}

export function generateCandidateUid(role = "customer") {
  const prefix = uidPrefixForRole(role);
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `${prefix}-${randomPart}`;
}

export async function allocateUniqueUid(UserModel, role = "customer") {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = generateCandidateUid(role);
    const exists = await UserModel.exists({ uid: candidate });
    if (!exists) return candidate;
  }
  const tsPart = Date.now().toString(36).toUpperCase().slice(-6);
  const randPart = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${uidPrefixForRole(role)}-${tsPart}${randPart}`;
}

/**
 * Enforce strict global uniqueness of email across ALL accounts
 * (owners, customers, admins, suspended, banned, or in 14-day Drift List).
 * Contact numbers (phone) may be shared across accounts, while still validating format.
 */
export async function assertEmailAndPhoneUnique(
  UserModel,
  { email, phone, excludeUserId = null } = {}
) {
  const excludeClause = excludeUserId ? { _id: { $ne: excludeUserId } } : {};

  if (email !== undefined && email !== null && String(email).trim()) {
    const normalizedEmail = String(email).toLowerCase().trim();
    const emailConflict = await UserModel.findOne({
      email: normalizedEmail,
      ...excludeClause,
    })
      .select("_id role email")
      .lean();
    if (emailConflict) {
      return {
        field: "email",
        message: "Email already exists. Please use a different email address.",
      };
    }
  }

  if (phone !== undefined && phone !== null && String(phone).trim()) {
    const phoneNormalized = normalizePhone(phone);
    if (!phoneNormalized || phoneNormalized.length < 7) {
      return {
        field: "phone",
        message: "Enter a valid phone number (at least 7 digits).",
      };
    }
  }

  return null;
}

export function computePurgeDate(fromDate = new Date()) {
  const base = fromDate instanceof Date ? fromDate.getTime() : new Date(fromDate).getTime();
  return new Date(base + DRIFT_RETENTION_MS);
}

export function computeRemainingDriftDays(purgeAt, now = new Date()) {
  if (!purgeAt) return 0;
  const diff = new Date(purgeAt).getTime() - new Date(now).getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export const SUBSCRIPTION_CATALOG = {
  starter: { id: "starter", name: "Starter", monthlyPrice: 0, yearlyPrice: 0 },
  growth: { id: "growth", name: "Growth Pro", monthlyPrice: 499, yearlyPrice: 5600 },
  elite: { id: "elite", name: "Business Elite", monthlyPrice: 849, yearlyPrice: 9500 },
};

export function computePlanDates(plan, now = new Date(), billingCycle = "monthly") {
  if (plan === "growth" || plan === "elite") {
    const started = new Date(now);
    const durationDays = billingCycle === "yearly" ? 365 : 30;
    const expires = new Date(started.getTime() + durationDays * 24 * 60 * 60 * 1000);
    return { planStartedAt: started, planExpiresAt: expires };
  }
  return { planStartedAt: null, planExpiresAt: null };
}

const VALID_PAYMENT_METHODS = new Set([
  "bkash",
  "nagad",
  "rocket",
  "card",
  "bank",
  "free",
  "admin_assigned",
]);

export function normalizeSubscriptionPaymentMethod(rawMethod, fallback = "bkash") {
  const clean = String(rawMethod || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (VALID_PAYMENT_METHODS.has(clean)) return clean;
  return fallback;
}

export function generatePaymentTrxId(method = "bkash") {
  return `${String(method || "PAY").toUpperCase().slice(0, 3)}-${Date.now().toString(36).toUpperCase().slice(-5)}${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;
}

export function buildSubscriptionRecord({
  plan,
  billingCycle = "monthly",
  amount,
  paymentMethod,
  paymentNumber = "",
  transactionId = "",
  paidAt = new Date(),
  startedAt,
  expiresAt,
  assignedByAdmin = false,
} = {}) {
  const meta = SUBSCRIPTION_CATALOG[plan] || SUBSCRIPTION_CATALOG.starter;
  const cycle = plan === "starter" ? "free" : billingCycle === "yearly" ? "yearly" : "monthly";
  const resolvedDates =
    startedAt !== undefined
      ? { planStartedAt: startedAt, planExpiresAt: expiresAt ?? null }
      : computePlanDates(plan, paidAt, cycle);

  const defaultAmount = cycle === "yearly" ? meta.yearlyPrice : meta.monthlyPrice;
  const resolvedAmount =
    amount !== undefined && amount !== null && Number.isFinite(Number(amount))
      ? Math.max(0, Number(amount))
      : defaultAmount;

  const resolvedMethod =
    plan === "starter"
      ? "free"
      : normalizeSubscriptionPaymentMethod(
          paymentMethod,
          assignedByAdmin ? "admin_assigned" : "bkash"
        );

  const cleanNumber =
    normalizePhone(paymentNumber) ||
    String(paymentNumber || "").trim().slice(0, 40) ||
    (assignedByAdmin ? "Admin Panel" : "");

  const cleanTrx =
    String(transactionId || "").trim().slice(0, 80) ||
    (plan === "starter" ? "" : generatePaymentTrxId(resolvedMethod));

  return {
    plan,
    planName: meta.name,
    billingCycle: cycle,
    amount: resolvedAmount,
    paymentMethod: resolvedMethod,
    paymentNumber: cleanNumber,
    transactionId: cleanTrx,
    paidAt: new Date(paidAt),
    startedAt: resolvedDates.planStartedAt || new Date(paidAt),
    expiresAt: resolvedDates.planExpiresAt || null,
    status: "active",
    assignedByAdmin: Boolean(assignedByAdmin),
  };
}

/**
 * Transitions an owner User document to the target subscription plan, closing any prior active
 * subscription history entry and appending a detailed payment/package log for paid upgrades.
 */
export function applySubscriptionTransition(
  userDoc,
  {
    plan,
    billingCycle = "monthly",
    amount,
    paymentMethod,
    paymentNumber = "",
    transactionId = "",
    paidAt = new Date(),
    assignedByAdmin = false,
  } = {}
) {
  if (!userDoc || !["starter", "growth", "elite"].includes(plan)) return null;
  if (!Array.isArray(userDoc.subscriptionHistory)) {
    userDoc.subscriptionHistory = [];
  }

  const isPaid = plan === "growth" || plan === "elite";
  const cycle = billingCycle === "yearly" ? "yearly" : "monthly";
  const { planStartedAt, planExpiresAt } = computePlanDates(plan, paidAt, cycle);

  for (const prev of userDoc.subscriptionHistory) {
    if (prev.status === "active") {
      prev.status = isPaid ? "superseded" : "cancelled";
    }
  }

  userDoc.subscriptionPlan = plan;
  userDoc.isVerified = isPaid;
  userDoc.planStartedAt = planStartedAt;
  userDoc.planExpiresAt = planExpiresAt;

  if (isPaid) {
    const entry = buildSubscriptionRecord({
      plan,
      billingCycle: cycle,
      amount,
      paymentMethod,
      paymentNumber: paymentNumber || userDoc.phone || "",
      transactionId,
      paidAt,
      startedAt: planStartedAt,
      expiresAt: planExpiresAt,
      assignedByAdmin,
    });
    userDoc.subscriptionHistory.push(entry);
    return entry;
  }
  return null;
}

export function summarizeSubscriptionHistory(ownerDoc) {
  if (!ownerDoc || ownerDoc.role !== "owner") {
    return {
      subscriptionHistory: [],
      totalPackagesCount: 0,
      paidPackagesCount: 0,
      growthCount: 0,
      eliteCount: 0,
      totalPaidAmount: 0,
      latestPayment: null,
      packageBreakdown: [],
    };
  }

  const rawHistory = Array.isArray(ownerDoc.subscriptionHistory)
    ? ownerDoc.subscriptionHistory.map((item) => ({
        _id: item._id ? String(item._id) : undefined,
        plan: item.plan,
        planName: item.planName || SUBSCRIPTION_CATALOG[item.plan]?.name || item.plan,
        billingCycle: item.billingCycle || "monthly",
        amount: Number(item.amount || 0),
        paymentMethod: item.paymentMethod || "bkash",
        paymentNumber: item.paymentNumber || "",
        transactionId: item.transactionId || "",
        paidAt: item.paidAt || item.startedAt || null,
        startedAt: item.startedAt || null,
        expiresAt: item.expiresAt || null,
        status: item.status || "active",
        assignedByAdmin: Boolean(item.assignedByAdmin),
        isLegacyFallback: false,
      }))
    : [];

  // Legacy fallback for existing pre-upgrade paid owners whose history wasn't logged yet
  if (
    rawHistory.length === 0 &&
    (ownerDoc.subscriptionPlan === "growth" || ownerDoc.subscriptionPlan === "elite")
  ) {
    const planMeta = SUBSCRIPTION_CATALOG[ownerDoc.subscriptionPlan];
    const started = ownerDoc.planStartedAt || ownerDoc.createdAt || new Date();
    rawHistory.push({
      _id: `legacy-${String(ownerDoc._id || ownerDoc.id || "plan")}`,
      plan: ownerDoc.subscriptionPlan,
      planName: planMeta.name,
      billingCycle: "monthly",
      amount: planMeta.monthlyPrice,
      paymentMethod: "bkash",
      paymentNumber: ownerDoc.phone || "On file",
      transactionId: "LEGACY-PLAN",
      paidAt: started,
      startedAt: started,
      expiresAt: ownerDoc.planExpiresAt || null,
      status: "active",
      assignedByAdmin: false,
      isLegacyFallback: true,
    });
  }

  const sorted = [...rawHistory].sort(
    (a, b) => new Date(b.paidAt || b.startedAt || 0).getTime() - new Date(a.paidAt || a.startedAt || 0).getTime()
  );

  const paidEntries = sorted.filter((entry) => entry.plan === "growth" || entry.plan === "elite");
  const growthEntries = paidEntries.filter((e) => e.plan === "growth");
  const eliteEntries = paidEntries.filter((e) => e.plan === "elite");
  const totalPaidAmount = paidEntries.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const packageBreakdown = [
    ...(growthEntries.length
      ? [{
          plan: "growth",
          planName: SUBSCRIPTION_CATALOG.growth.name,
          count: growthEntries.length,
          totalAmount: growthEntries.reduce((s, e) => s + Number(e.amount || 0), 0),
        }]
      : []),
    ...(eliteEntries.length
      ? [{
          plan: "elite",
          planName: SUBSCRIPTION_CATALOG.elite.name,
          count: eliteEntries.length,
          totalAmount: eliteEntries.reduce((s, e) => s + Number(e.amount || 0), 0),
        }]
      : []),
  ];

  return {
    subscriptionHistory: sorted,
    totalPackagesCount: sorted.length,
    paidPackagesCount: paidEntries.length,
    growthCount: growthEntries.length,
    eliteCount: eliteEntries.length,
    totalPaidAmount,
    latestPayment: sorted[0] || null,
    packageBreakdown,
  };
}

export function buildCampaignPaymentDetails({
  dailyBudget = 25,
  paidDays = 7,
  paymentAmount,
  paymentMethod,
  paymentNumber = "",
  transactionId = "",
  paidAt = new Date(),
  assignedByAdmin = false,
} = {}) {
  const computedBudget = Math.max(0, Number(dailyBudget) || 25) * Math.max(1, Number(paidDays) || 7);
  const resolvedAmount =
    paymentAmount !== undefined && paymentAmount !== null && Number.isFinite(Number(paymentAmount))
      ? Math.max(0, Number(paymentAmount))
      : computedBudget;

  const resolvedMethod =
    resolvedAmount === 0
      ? "free"
      : normalizeSubscriptionPaymentMethod(
          paymentMethod,
          assignedByAdmin ? "admin_assigned" : "bkash"
        );

  const cleanNumber =
    normalizePhone(paymentNumber) ||
    String(paymentNumber || "").trim().slice(0, 40) ||
    (assignedByAdmin ? "Admin Panel" : "");

  const cleanTrx =
    String(transactionId || "").trim().slice(0, 80) ||
    (resolvedAmount === 0 ? "" : generatePaymentTrxId(resolvedMethod));

  return {
    paymentAmount: resolvedAmount,
    paymentMethod: resolvedMethod,
    paymentNumber: cleanNumber,
    transactionId: cleanTrx,
    paymentStatus: resolvedAmount === 0 ? "free" : assignedByAdmin ? "admin_assigned" : "paid",
    paidAt: new Date(paidAt),
  };
}

export function summarizeCampaignPayments(campaigns = [], fallbackOwner = null) {
  const rows = (Array.isArray(campaigns) ? campaigns : []).map((c) => {
    const paidDaysNum = Math.max(1, Number(c.paidDays || c.days || 7));
    const budgetNum = Math.max(0, Number(c.dailyBudget || 25));
    const resolvedAmount =
      c.paymentAmount !== undefined && c.paymentAmount !== null && Number(c.paymentAmount) > 0
        ? Number(c.paymentAmount)
        : budgetNum * paidDaysNum;
    const isLegacyFallback = !c.paymentNumber && !c.transactionId && Number(c.paymentAmount || 0) === 0;
    const resolvedMethod = c.paymentMethod || "bkash";
    const resolvedNumber = c.paymentNumber || fallbackOwner?.phone || "On file";
    const resolvedTrx = c.transactionId || (isLegacyFallback ? "LEGACY-AD" : "");
    const resolvedPaidAt = c.paidAt || c.createdAt || null;

    return {
      _id: String(c._id || c.id || ""),
      campaignId: String(c._id || c.id || ""),
      title: c.title || c.name || "Ad Campaign",
      target: c.target || "",
      targetArea: c.targetArea || "সকল এলাকা",
      radius: c.radius || "1 km",
      dailyBudget: budgetNum,
      paidDays: paidDaysNum,
      bonusDays: Number(c.bonusDays || 0),
      days: Number(c.days || paidDaysNum),
      status: c.status || "pending",
      impressions: Number(c.impressions || 0),
      clicks: Number(c.clicks || 0),
      paymentAmount: resolvedAmount,
      paymentMethod: resolvedMethod,
      paymentNumber: resolvedNumber,
      transactionId: resolvedTrx,
      paymentStatus: c.paymentStatus || (resolvedAmount === 0 ? "free" : "paid"),
      paidAt: resolvedPaidAt,
      isLegacyFallback,
    };
  });

  const sorted = [...rows].sort(
    (a, b) => new Date(b.paidAt || 0).getTime() - new Date(a.paidAt || 0).getTime()
  );
  const paidRows = sorted.filter((r) => Number(r.paymentAmount || 0) > 0);
  const totalAdSpend = paidRows.reduce((sum, r) => sum + Number(r.paymentAmount || 0), 0);

  const methodMap = new Map();
  for (const r of paidRows) {
    const key = r.paymentMethod || "bkash";
    const cur = methodMap.get(key) || { method: key, count: 0, totalAmount: 0 };
    cur.count += 1;
    cur.totalAmount += Number(r.paymentAmount || 0);
    methodMap.set(key, cur);
  }

  return {
    adPaymentHistory: sorted,
    totalAdsCount: sorted.length,
    paidAdsCount: paidRows.length,
    totalAdSpend,
    latestAdPayment: sorted[0] || null,
    methodBreakdown: Array.from(methodMap.values()),
  };
}

export async function getBlockedOwnerIds(UserModel) {
  return UserModel.find({ status: { $ne: "active" } }).distinct("_id");
}
