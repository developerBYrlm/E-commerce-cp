import {
  computeListingProximityScore,
  fisherYatesShuffle,
  getOwnerSubscriptionPlan,
  isSubscribedListing,
  rankCatalogForDiscovery,
} from "../../../shared/catalogRanking.js";

/**
 * Calculate proximity score between an item (shop, product, service) and a user.
 * - Same Area (neighborhood): 1000 pts
 * - Same SubDistrict (thana): 500 pts
 * - Same District (city): 200 pts
 * - GPS distance: up to 100 pts
 */
export function calculateLocationScore(item, user) {
  return computeListingProximityScore(item, user);
}

/**
 * Shuffle array randomly (Fisher-Yates).
 */
export function shuffleArray(array) {
  return fisherYatesShuffle(array);
}

export { getOwnerSubscriptionPlan, isSubscribedListing, rankCatalogForDiscovery };

/**
 * Rank items using fair subscription-tiered & anti-domination randomized interleaving:
 * - Subscribed shops/owners (`elite`, `growth`) rank above non-subscribed (`starter`).
 * - Items from multiple subscribed shops interleave fairly without any single shop dominating.
 * - Order refreshes dynamically on every load/shuffle for both logged-in users and guests.
 */
export function sortItemsByProximity(items, user) {
  return rankCatalogForDiscovery(items, user);
}
