import test from "node:test";
import assert from "node:assert/strict";
import {
  getOwnerSubscriptionPlan,
  isSubscribedListing,
  rankCatalogForDiscovery,
} from "../shared/catalogRanking.js";

function makeShop(id, plan = "starter", area = "Mirpur", district = "Dhaka") {
  return {
    _id: id,
    name: `Shop-${id}`,
    area,
    district,
    owner: { _id: `owner-${id}`, subscriptionPlan: plan },
  };
}

function makeProduct(id, shop, price = 500) {
  return {
    _id: id,
    name: `Prod-${id}`,
    price,
    shop,
    owner: shop.owner,
  };
}

test("Subscribed shops, products, and services always rank above starter/free listings", () => {
  const eliteShop = makeShop("s-elite", "elite");
  const growthShop = makeShop("s-growth", "growth");
  const freeShop1 = makeShop("s-free-1", "starter");
  const freeShop2 = makeShop("s-free-2", "starter");

  const products = [
    makeProduct("p-free-1", freeShop1),
    makeProduct("p-elite-1", eliteShop),
    makeProduct("p-free-2", freeShop2),
    makeProduct("p-growth-1", growthShop),
    makeProduct("p-free-3", freeShop1),
  ];

  assert.equal(getOwnerSubscriptionPlan(eliteShop), "elite");
  assert.equal(isSubscribedListing(growthShop), true);
  assert.equal(isSubscribedListing(freeShop1), false);

  const loggedInUser = { area: "Mirpur", district: "Dhaka" };
  for (const viewer of [null, loggedInUser]) {
    const ranked = rankCatalogForDiscovery(products, viewer);
    assert.equal(ranked.length, products.length);
    // First 2 slots must exclusively be the 2 subscribed items
    const topPlans = ranked.slice(0, 2).map(getOwnerSubscriptionPlan);
    assert.ok(topPlans.every((p) => p === "elite" || p === "growth"));
    // Remaining slots must be starter
    assert.ok(ranked.slice(2).every((item) => getOwnerSubscriptionPlan(item) === "starter"));
  }
});

test("Multi-shop interleaving prevents a single subscribed shop from monopolizing top slots", () => {
  const shopA = makeShop("shop-A", "elite");
  const shopB = makeShop("shop-B", "growth");
  const shopC = makeShop("shop-C", "elite");

  // Shop A has 5 products, Shop B has 4, Shop C has 3
  const catalog = [
    ...Array.from({ length: 5 }, (_, i) => makeProduct(`A-${i}`, shopA)),
    ...Array.from({ length: 4 }, (_, i) => makeProduct(`B-${i}`, shopB)),
    ...Array.from({ length: 3 }, (_, i) => makeProduct(`C-${i}`, shopC)),
  ];

  const ranked = rankCatalogForDiscovery(catalog, null);
  const firstThreeShopIds = new Set(ranked.slice(0, 3).map((p) => p.shop._id));
  assert.equal(firstThreeShopIds.size, 3, "First 3 items must rotate cleanly across all 3 subscribed shops");
});

test("Every refresh produces fresh randomized ranking across subscribed shops for guests and logged-in users", () => {
  const s1 = makeShop("S1", "elite", "Banani", "Dhaka");
  const s2 = makeShop("S2", "elite", "Mirpur", "Dhaka");
  const s3 = makeShop("S3", "growth", "Uttara", "Dhaka");
  const s4 = makeShop("S4", "starter", "Banani", "Dhaka");
  const s5 = makeShop("S5", "starter", "Dhanmondi", "Dhaka");

  const items = [
    makeProduct("1a", s1), makeProduct("1b", s1),
    makeProduct("2a", s2), makeProduct("2b", s2),
    makeProduct("3a", s3), makeProduct("3b", s3),
    makeProduct("4a", s4), makeProduct("5a", s5),
  ];

  const loggedInUser = { area: "Mirpur", district: "Dhaka" };
  const firstSlots = new Set();
  const sequences = new Set();

  for (let i = 0; i < 20; i++) {
    const ranked = rankCatalogForDiscovery(items, loggedInUser);
    firstSlots.add(ranked[0].shop._id);
    sequences.add(ranked.map((x) => x._id).join(","));
  }

  assert.ok(firstSlots.size >= 2, "Repeated refreshes must surface different leading subscribed shops");
  assert.ok(sequences.size >= 5, "Repeated refreshes must yield varied item orderings");
});
