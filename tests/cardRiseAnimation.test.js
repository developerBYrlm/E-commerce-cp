import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(process.cwd());

test("SectionMotion staggered upward card rise is wired across Home, Discover, Products, Services, Community, and Search", () => {
  const motionSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/components/SectionMotion.jsx"),
    "utf8"
  );
  assert.ok(motionSrc.includes("export function RiseCard"));
  assert.ok(motionSrc.includes("export function RiseSection"));
  assert.ok(motionSrc.includes("useReducedMotion"));
  assert.ok(motionSrc.includes('amount: "some"'));
  assert.ok(motionSrc.includes('direction = "up"'));
  assert.ok(motionSrc.includes("RELAX_EASE"));

  const collectionSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/pages/CollectionPage.jsx"),
    "utf8"
  );
  assert.ok(collectionSrc.includes("<RiseCard"));
  assert.ok(collectionSrc.includes('key={`${kind}-${viewMode}-${shuffleTick}`}'));
  assert.ok(collectionSrc.includes('key={`hero-${kind}`}'));
  assert.ok(collectionSrc.includes("max-w-7xl"));
  assert.ok(collectionSrc.includes("lg:grid-cols-5"));
  assert.ok(collectionSrc.includes("h-[126px]"));
  assert.ok(collectionSrc.includes("refetchOnWindowFocus: false"));
  assert.ok(collectionSrc.includes("enabled: !authLoading"));
  assert.ok(collectionSrc.includes('key={`map-view-${viewMode}`}'));

  const feedSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/pages/FeedPage.jsx"),
    "utf8"
  );
  assert.ok(feedSrc.includes("<RiseCard"));
  assert.ok(feedSrc.includes("key={`${activeTab}-${directoryViewMode}-${selectedDistrict}-${shopTypeFilter}-${sortBy}`}"));
  assert.ok(feedSrc.includes("key={`${activeTab}-${feedViewMode}-${postTypeFilter}`}"));

  const homeSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/pages/Home.jsx"),
    "utf8"
  );
  assert.ok(homeSrc.includes("<RiseCard"));
  assert.ok(homeSrc.includes("<RiseSection"));

  const searchSrc = fs.readFileSync(
    path.join(rootDir, "frontend/src/pages/SearchPage.jsx"),
    "utf8"
  );
  assert.ok(searchSrc.includes("<RiseCard"));
});
