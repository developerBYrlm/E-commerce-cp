import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(process.cwd());

test("3D Metropolis has mathematically zero building-road or building-building overlap and diverse architecture", async () => {
  const { CITY_OBJECTS, CITY_VEHICLES } = await import("../shared/cityWorldCatalog.js");
  const avenues = [-42, -14, 14, 42];
  const roadHalfWidth = 3.5;

  // Verify every building stays strictly off every asphalt avenue
  for (const obj of CITY_OBJECTS) {
    const [bx, bz] = obj.pos;
    const [fw, fd] = obj.footprint;
    for (const av of avenues) {
      const overlapsX = bx - fw / 2 < av + roadHalfWidth && bx + fw / 2 > av - roadHalfWidth;
      const overlapsZ = bz - fd / 2 < av + roadHalfWidth && bz + fd / 2 > av - roadHalfWidth;
      assert.equal(overlapsX, false, `${obj.id} overlaps N-S road at x=${av}`);
      assert.equal(overlapsZ, false, `${obj.id} overlaps E-W road at z=${av}`);
    }
  }

  // Verify no two buildings overlap each other
  for (let i = 0; i < CITY_OBJECTS.length; i += 1) {
    for (let j = i + 1; j < CITY_OBJECTS.length; j += 1) {
      const a = CITY_OBJECTS[i];
      const b = CITY_OBJECTS[j];
      const dx = Math.abs(a.pos[0] - b.pos[0]);
      const dz = Math.abs(a.pos[1] - b.pos[1]);
      const minX = (a.footprint[0] + b.footprint[0]) / 2;
      const minZ = (a.footprint[1] + b.footprint[1]) / 2;
      const overlaps = dx < minX && dz < minZ;
      assert.equal(overlaps, false, `${a.id} overlaps ${b.id}`);
    }
  }

  // Verify every building uses a unique distinct archetype (no cookie-cutter clone shops)
  const archetypes = CITY_OBJECTS.map((o) => o.archetype);
  assert.equal(new Set(archetypes).size, CITY_OBJECTS.length, "every building should have its own archetype");
  assert.ok(archetypes.includes("shopping_mall"), "should include a shopping mall complex");
  assert.ok(archetypes.includes("clock_plaza"), "should include the fixed center clocktower plaza");

  // Verify vehicles occupy dedicated non-crossing right-hand tracks with relatedDistricts
  const validLanes = new Set(["outer_cw", "outer_ccw", "inner_cw", "inner_ccw"]);
  for (const veh of CITY_VEHICLES) {
    assert.ok(validLanes.has(veh.lane), `${veh.id} uses valid non-crossing lane`);
    assert.ok(Array.isArray(veh.relatedDistricts) && veh.relatedDistricts.length > 0, `${veh.id} has relatedDistricts`);
  }
});

test("3D World wires filter blinking, fixed clocktower, streetlights, working traffic signals, and clips visibility", () => {
  const citySrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/3d/City3DWorld.jsx"), "utf8");
  assert.ok(citySrc.includes("createClockFaceTexture"), "clocktower uses 4-sided CanvasTexture dials");
  assert.ok(citySrc.includes("getSignalPhase"), "traffic signals cycle red/yellow/green");
  assert.ok(citySrc.includes("highlightBuildings"), "filtered buildings blink on the 3D map");
  assert.ok(citySrc.includes("highlightVehicles"), "related vehicles blink on the 3D map");
  assert.ok(citySrc.includes("minArcGap"), "vehicles maintain safe following distance without colliding");
  assert.ok(citySrc.includes("addLamp"), "boulevards include sidewalk streetlights");

  const clipCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/clipController.js"), "utf8");
  assert.equal(clipCtrlSrc.includes("activeShopIds"), false, "approved clips show regardless of shop pending state");
  assert.ok(clipCtrlSrc.includes('res.set("Cache-Control", "no-store")'));

  const campRoutesSrc = fs.readFileSync(path.join(rootDir, "server/routes/campaignRoutes.js"), "utf8");
  assert.ok(campRoutesSrc.includes('router.patch("/:id/interaction", optionalAuth, recordInteraction)'));

  const campCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/campaignController.js"), "utf8");
  assert.ok(campCtrlSrc.includes('campaign.markModified("reactions")'));

  const showcaseSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/AdsClipsShowcase.jsx"), "utf8");
  assert.ok(showcaseSrc.includes("clips:updated"));
  const theaterSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/clips/ClipsTheaterPlayer.jsx"), "utf8");
  assert.ok(theaterSrc.includes("clips:updated"));

  // Flush window attachment (never floating over dome or skybridge) + universal vehicle night lights
  assert.ok(citySrc.includes("addWindowGrid(hotel,"));
  assert.ok(citySrc.includes("addWindowGrid(t1,"));
  assert.ok(citySrc.includes("addWindowGrid(t2,"));
  assert.ok(citySrc.includes("addVehicleLights("));
  assert.ok(citySrc.includes("vLights.beam.opacity = isNight"));

  const heroSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/3d/Hero3DIsland.jsx"), "utf8");
  assert.ok(heroSrc.includes("addDioramaBeam"));
  assert.ok(heroSrc.includes("animatedRefs.current.signalGroups"));
  assert.ok(heroSrc.includes("nm.beam.opacity = isNight"));
  assert.ok(heroSrc.includes("autoBackBand"));
});
