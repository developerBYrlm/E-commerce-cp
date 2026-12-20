/**
 * Fair Subscription-Tiered & Anti-Domination Randomized Catalog Ranking.
 *
 * Goals:
 * 1. Subscribed owners (`elite`, `growth`) rank above standard (`starter`) listings across Shops, Products, and Services.
 * 2. Anti-domination multi-shop interleaving ensures NO single shop can flood consecutive top slots with all its items.
 * 3. Weighted random permutation per round ensures every page refresh surfaces different leading shops, products, and services.
 */

const PLAN_WEIGHTS = {
  elite: 1.65,
  growth: 1.2,
  starter: 1.0,
};

export function getOwnerSubscriptionPlan(item) {
  if (!item || typeof item !== "object") return "starter";
  const plan =
    item.shop?.owner?.subscriptionPlan ||
    item.owner?.subscriptionPlan ||
    item.subscriptionPlan ||
    "starter";
  const normalized = String(plan || "starter").toLowerCase().trim();
  return PLAN_WEIGHTS[normalized] ? normalized : "starter";
}

export function isSubscribedListing(item) {
  const plan = getOwnerSubscriptionPlan(item);
  return plan === "elite" || plan === "growth";
}

export function getListingShopId(item) {
  if (!item || typeof item !== "object") return "unknown";
  if (item.shop && typeof item.shop === "object") {
    return String(item.shop._id || item.shop.id || item.shop.slug || "unknown");
  }
  if (item.shop) return String(item.shop);
  if (item._id || item.id) return String(item._id || item.id);
  if (item.owner && typeof item.owner === "object") {
    return String(item.owner._id || item.owner.id || "unknown");
  }
  if (item.owner) return String(item.owner);
  return "unknown";
}

export function computeListingProximityScore(item, user) {
  if (!user || (!user.area && !user.subDistrict && !user.district && !user.location?.coordinates)) {
    return 0;
  }

  const shopObj = item?.shop && typeof item.shop === "object" ? item.shop : item;
  const itemArea = String(shopObj?.area || item?.area || "").trim().toLowerCase();
  const itemSubDistrict = String(shopObj?.subDistrict || item?.subDistrict || "").trim().toLowerCase();
  const itemDistrict = String(shopObj?.district || item?.district || "").trim().toLowerCase();

  const userArea = String(user.area || "").trim().toLowerCase();
  const userSubDistrict = String(user.subDistrict || "").trim().toLowerCase();
  const userDistrict = String(user.district || "").trim().toLowerCase();

  let score = 0;

  if (userArea && itemArea) {
    if (userArea === itemArea || itemArea.includes(userArea) || userArea.includes(itemArea)) {
      score += 1000;
    }
  }
  if (userSubDistrict && itemSubDistrict) {
    if (
      userSubDistrict === itemSubDistrict ||
      itemSubDistrict.includes(userSubDistrict) ||
      userSubDistrict.includes(itemSubDistrict)
    ) {
      score += 500;
    }
  }
  if (userDistrict && itemDistrict) {
    if (
      userDistrict === itemDistrict ||
      itemDistrict.includes(userDistrict) ||
      userDistrict.includes(itemDistrict)
    ) {
      score += 200;
    }
  }

  const uCoords = user.location?.coordinates;
  const iCoords = shopObj?.location?.coordinates || item?.location?.coordinates;
  if (
    Array.isArray(uCoords) &&
    uCoords.length === 2 &&
    (uCoords[0] || uCoords[1]) &&
    Array.isArray(iCoords) &&
    iCoords.length === 2 &&
    (iCoords[0] || iCoords[1])
  ) {
    const [uLng, uLat] = uCoords;
    const [iLng, iLat] = iCoords;
    const dLat = ((iLat - uLat) * Math.PI) / 180;
    const dLon = ((iLng - uLng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((uLat * Math.PI) / 180) *
        Math.cos((iLat * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distKm = 6371 * c;
    if (distKm < 50) {
      score += Math.max(0, 100 - distKm * 2);
    }
  }

  return score;
}

export function fisherYatesShuffle(list, rng = Math.random) {
  const arr = [...(list || [])];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Group items by shop, randomly shuffle inside each shop, then draw
 * round-robin across active shops using weighted random keys (Efraimidis-Spirakis).
 * Guarantees fair shop rotation & no single-shop streak monopolizing top slots.
 */
export function interleaveFairlyByShop(items, user = null, rng = Math.random) {
  if (!Array.isArray(items) || items.length <= 1) return [...(items || [])];

  const byShop = new Map();
  for (const item of items) {
    const key = getListingShopId(item);
    if (!byShop.has(key)) byShop.set(key, []);
    byShop.get(key).push(item);
  }

  const buckets = [];
  for (const [shopId, shopItems] of byShop.entries()) {
    const shuffledItems = fisherYatesShuffle(shopItems, rng);
    const sample = shuffledItems[0];
    const plan = getOwnerSubscriptionPlan(sample);
    const baseWeight = PLAN_WEIGHTS[plan] || 1.0;
    const proximityScore = user ? computeListingProximityScore(sample, user) : 0;
    const proximityMult = 1 + Math.min(1.4, proximityScore / 700);
    buckets.push({
      shopId,
      weight: baseWeight * proximityMult,
      queue: shuffledItems,
    });
  }

  const output = [];
  while (buckets.length > 0) {
    // Weighted random draw order across all remaining shops in this round
    const scored = buckets.map((bucket) => ({
      bucket,
      key: -Math.log(Math.max(1e-7, rng())) / Math.max(0.1, bucket.weight),
    }));
    scored.sort((a, b) => a.key - b.key);

    for (const entry of scored) {
      const nextItem = entry.bucket.queue.shift();
      if (nextItem !== undefined) {
        output.push(nextItem);
      }
    }

    for (let i = buckets.length - 1; i >= 0; i--) {
      if (buckets[i].queue.length === 0) {
        buckets.splice(i, 1);
      }
    }
  }

  return output;
}

/**
 * Rank catalog items for Discover (/shops), Products (/products), and Services (/services):
 * - Paid subscribers (`elite`, `growth`) always occupy Tier 1 above free (`starter`) listings (Tier 2).
 * - Inside each tier, items are interleaved across different shops and randomly shuffled per request/refresh.
 */
export function rankCatalogForDiscovery(items, user = null, rng = Math.random) {
  if (!Array.isArray(items) || !items.length) return [];

  const subscribed = [];
  const standard = [];

  for (const item of items) {
    if (isSubscribedListing(item)) subscribed.push(item);
    else standard.push(item);
  }

  return [
    ...interleaveFairlyByShop(subscribed, user, rng),
    ...interleaveFairlyByShop(standard, user, rng),
  ];
}
