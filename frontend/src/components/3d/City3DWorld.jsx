import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Compass,
  ExternalLink,
  Moon,
  Package,
  Phone,
  RotateCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Sun,
  Sunset,
  Tag,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { useCollection } from "../../hooks/useApi";
import { useAuth } from "../../contexts/AuthContext";
import { getImageUrl } from "../../utils/imageUrl";
import { formatCurrency } from "../../utils/currency";
import { VerifiedBadge, isVerified } from "../../utils/verification";
import {
  CITY_DISTRICTS,
  CITY_OBJECTS,
  CITY_VEHICLES,
  matchCityObjectCatalog,
} from "../../../../shared/cityWorldCatalog.js";

function createLabelSprite(text, icon = "", bgHex = "#ffffff", textHex = "#143a2c") {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 136;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.25)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.roundRect(18, 12, 476, 86, 43);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(18, 12, 476, 86, 43);
  ctx.stroke();

  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.moveTo(238, 96);
  ctx.lineTo(274, 96);
  ctx.lineTo(256, 122);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = textHex;
  ctx.font = "800 28px 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fullText = `${icon ? `${icon} ` : ""}${text}`.trim();
  const clipped = fullText.length > 24 ? `${fullText.slice(0, 22)}…` : fullText;
  ctx.fillText(clipped, 256, 56);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  const spriteMat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(8.2, 2.15, 1);
  sprite.renderOrder = 15;
  return sprite;
}

function getBoulevardTrackPoint(lane, tRaw) {
  const t = ((tRaw % 1) + 1) % 1;
  const radius =
    lane === "outer"
      ? 37
      : lane === "inner"
        ? 13
        : lane === "crossA"
          ? 24.5
          : 49;

  // Rounded-corner rectangular city avenue path
  const seg = t * 4;
  const sideIdx = Math.floor(seg);
  const f = seg - sideIdx;
  const span = radius * 2;
  const d = -radius + f * span;

  let x = 0;
  let z = 0;
  let heading = 0;

  if (sideIdx === 0) {
    x = d;
    z = -radius;
    heading = Math.PI / 2;
  } else if (sideIdx === 1) {
    x = radius;
    z = d;
    heading = 0;
  } else if (sideIdx === 2) {
    x = -d;
    z = radius;
    heading = -Math.PI / 2;
  } else {
    x = -radius;
    z = -d;
    heading = Math.PI;
  }

  // Right-hand lane offset cleanly so outer & inner lanes look natural
  const offset = lane === "inner" || lane === "crossA" ? 1.45 : -1.45;
  if (sideIdx === 0) z += offset;
  else if (sideIdx === 1) x -= offset;
  else if (sideIdx === 2) z -= offset;
  else x += offset;

  return { x, z, heading };
}

function getDomainFavicon(url) {
  try {
    const parsed = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
  } catch {
    return "";
  }
}

export default function City3DWorld() {
  const mountRef = useRef(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const shopsQuery = useCollection("/shops", { limit: 150 });
  const productsQuery = useCollection("/products", { limit: 150 });
  const servicesQuery = useCollection("/services", { limit: 150 });
  const deliveryPartnersQuery = useCollection("/delivery-partners");

  const shops = shopsQuery.data?.items || [];
  const products = productsQuery.data?.items || [];
  const services = servicesQuery.data?.items || [];
  const deliveryPartners = deliveryPartnersQuery.data?.items || [];

  const [selectedObject, setSelectedObject] = useState(null);
  const [hoveredObject, setHoveredObject] = useState(null);
  const [districtFilter, setDistrictFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [timeOfDay, setTimeOfDay] = useState("day"); // day | sunset | night
  const [autoRotate, setAutoRotate] = useState(false);
  const [trafficSpeed, setTrafficSpeed] = useState(1);
  const [inspectorTab, setInspectorTab] = useState("matches");

  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const lightsRef = useRef({});
  const nightWindowMatsRef = useRef([]);
  const streetBulbMatRef = useRef(null);
  const selectionRingRef = useRef(null);
  const flyTargetRef = useRef(null);
  const animatedRefs = useRef({ vehicles: [], walkers: [], spinners: [], beacons: [] });
  const trafficSpeedRef = useRef(trafficSpeed);

  useEffect(() => {
    trafficSpeedRef.current = trafficSpeed;
  }, [trafficSpeed]);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("delivery-partners:updated", () => {
      queryClient.invalidateQueries({ queryKey: ["/delivery-partners"] });
    });
    return () => socket.disconnect();
  }, [queryClient]);

  const allCityEntries = useMemo(() => [...CITY_OBJECTS, ...CITY_VEHICLES], []);

  const filteredDirectory = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allCityEntries.filter((entry) => {
      if (districtFilter !== "all") {
        const isVeh = Boolean(entry.vehicleKind);
        if (districtFilter === "vehicle" && !isVeh) return false;
        if (districtFilter !== "vehicle" && entry.districtFilter !== districtFilter) return false;
      }
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.topicTitle.toLowerCase().includes(q) ||
        String(entry.buildingType || entry.vehicleKind || "").toLowerCase().includes(q) ||
        (entry.keywords || []).some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [allCityEntries, districtFilter, searchTerm]);

  const selectedCatalogMatch = useMemo(
    () =>
      matchCityObjectCatalog(selectedObject, {
        shops,
        products,
        services,
        deliveryPartners,
      }),
    [selectedObject, shops, products, services, deliveryPartners]
  );

  const focusCameraOnEntry = useCallback((entry) => {
    setSelectedObject(entry);
    setInspectorTab("matches");
    setAutoRotate(false);
    if (entry?.pos && controlsRef.current) {
      flyTargetRef.current = new THREE.Vector3(entry.pos[0], 2.5, entry.pos[1]);
    }
  }, []);

  // Sync glowing selection ring onto clicked static building
  useEffect(() => {
    const ring = selectionRingRef.current;
    if (!ring) return;
    if (!selectedObject?.pos) {
      ring.visible = false;
      return;
    }
    ring.position.set(selectedObject.pos[0], 0.36, selectedObject.pos[1]);
    const scale = selectedObject.footprint ? Math.max(...selectedObject.footprint) * 0.72 : 7;
    ring.scale.set(scale, scale, 1);
    ring.visible = true;
  }, [selectedObject]);

  // Build huge procedural 3D Metropolis scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e8f2ee");
    scene.fog = new THREE.Fog("#e8f2ee", 130, 290);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 420);
    camera.position.set(78, 62, 78);
    cameraRef.current = camera;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      return undefined;
    }

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.autoRotate = false;
    controls.autoRotateSpeed = 0.45;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.minPolarAngle = 0.16;
    controls.minDistance = 20;
    controls.maxDistance = 175;
    controls.target.set(0, 2.5, 0);
    controls.update();
    controlsRef.current = controls;

    // Lights
    const ambientLight = new THREE.AmbientLight("#fffaf0", 1.2);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight("#fff5df", 2.35);
    dirLight.position.set(55, 88, 52);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.left = -75;
    dirLight.shadow.camera.right = 75;
    dirLight.shadow.camera.top = 75;
    dirLight.shadow.camera.bottom = -75;
    dirLight.shadow.camera.far = 220;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight("#bae6fd", 0.85);
    fillLight.position.set(-55, 38, -50);
    scene.add(fillLight);
    lightsRef.current = { ambientLight, dirLight, fillLight };

    // Shared materials
    const mats = {
      earth: new THREE.MeshStandardMaterial({ color: "#5d4037", roughness: 0.95 }),
      grass: new THREE.MeshStandardMaterial({ color: "#a3d977", roughness: 0.92 }),
      sidewalk: new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.88 }),
      asphalt: new THREE.MeshStandardMaterial({ color: "#272f3d", roughness: 0.86 }),
      roadLine: new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.5 }),
      creamWall: new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.72 }),
      warmWall: new THREE.MeshStandardMaterial({ color: "#fef3c7", roughness: 0.75 }),
      slateWall: new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.65 }),
      glassFacade: new THREE.MeshStandardMaterial({
        color: "#38bdf8",
        roughness: 0.14,
        metalness: 0.55,
      }),
      darkGlass: new THREE.MeshStandardMaterial({
        color: "#0f172a",
        roughness: 0.2,
        metalness: 0.4,
      }),
      metalSilver: new THREE.MeshStandardMaterial({ color: "#94a3b8", roughness: 0.3, metalness: 0.65 }),
      wheelRubber: new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.85 }),
      goldAccent: new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.3, metalness: 0.5 }),
      redAccent: new THREE.MeshStandardMaterial({ color: "#ef4444", roughness: 0.4 }),
      emeraldAccent: new THREE.MeshStandardMaterial({ color: "#10b981", roughness: 0.45 }),
      waterMat: new THREE.MeshStandardMaterial({
        color: "#22d3ee",
        roughness: 0.15,
        metalness: 0.25,
        emissive: "#0891b2",
        emissiveIntensity: 0.35,
      }),
      treeGreen1: new THREE.MeshStandardMaterial({ color: "#2e7d32", roughness: 0.82 }),
      treeGreen2: new THREE.MeshStandardMaterial({ color: "#43a047", roughness: 0.82 }),
      trunk: new THREE.MeshStandardMaterial({ color: "#795548", roughness: 0.9 }),
      headlightGlow: new THREE.MeshStandardMaterial({
        color: "#fef08a",
        emissive: "#fef08a",
        emissiveIntensity: 1.3,
      }),
      taillightGlow: new THREE.MeshStandardMaterial({
        color: "#f87171",
        emissive: "#ef4444",
        emissiveIntensity: 1.0,
      }),
    };

    const streetBulbMat = new THREE.MeshStandardMaterial({
      color: "#fef3c7",
      emissive: "#fde047",
      emissiveIntensity: 0.25,
    });
    streetBulbMatRef.current = streetBulbMat;

    const createWindowMat = (emissiveColor = "#fde047") => {
      const m = new THREE.MeshStandardMaterial({
        color: "#7dd3fc",
        roughness: 0.18,
        metalness: 0.45,
        emissive: emissiveColor,
        emissiveIntensity: 0.08,
      });
      nightWindowMatsRef.current.push(m);
      return m;
    };
    const winMatWarm = createWindowMat("#fde047");
    const winMatCyan = createWindowMat("#38bdf8");

    const cityRoot = new THREE.Group();
    scene.add(cityRoot);

    // 1. Huge City Base Island & Greenery Platform
    const islandEarth = new THREE.Mesh(
      new RoundedBoxGeometry(132, 3.6, 132, 4, 1.5),
      mats.earth
    );
    islandEarth.position.y = -2.0;
    islandEarth.receiveShadow = true;
    cityRoot.add(islandEarth);

    const grassSlab = new THREE.Mesh(
      new RoundedBoxGeometry(130, 0.5, 130, 4, 0.25),
      mats.grass
    );
    grassSlab.position.y = 0.0;
    grassSlab.receiveShadow = true;
    cityRoot.add(grassSlab);

    // 2. City Boulevard Network (4 North-South & 4 East-West Boulevards + Outer Loop)
    const boulevardPositions = [-49, -37, -13, 13, 37, 49];
    const primaryAvenues = [-37, -13, 13, 37];
    const outerLoopCoord = 49;

    // Pavement grid helper
    const addRoadStrip = (w, d, x, z, isMain = true) => {
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.8, 0.1, d + 1.8),
        mats.sidewalk
      );
      bed.position.set(x, 0.26, z);
      bed.receiveShadow = true;
      cityRoot.add(bed);

      const tar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), mats.asphalt);
      tar.position.set(x, 0.28, z);
      tar.receiveShadow = true;
      cityRoot.add(tar);

      if (isMain) {
        const isHoriz = w > d;
        const count = Math.floor((isHoriz ? w : d) / 4.2);
        for (let i = 0; i < count; i += 1) {
          const offset = -(isHoriz ? w : d) / 2 + 2.1 + i * 4.2;
          const dash = new THREE.Mesh(
            new THREE.BoxGeometry(isHoriz ? 1.8 : 0.18, 0.03, isHoriz ? 0.18 : 1.8),
            mats.roadLine
          );
          dash.position.set(isHoriz ? x + offset : x, 0.36, isHoriz ? z : z + offset);
          cityRoot.add(dash);
        }
      }
    };

    // Draw East-West & North-South boulevards
    primaryAvenues.forEach((coord) => {
      addRoadStrip(106, 5.2, 0, coord, true);
      addRoadStrip(5.2, 106, coord, 0, true);
    });
    // Outer ring boulevard border
    addRoadStrip(106, 4.4, 0, -outerLoopCoord, true);
    addRoadStrip(106, 4.4, 0, outerLoopCoord, true);
    addRoadStrip(4.4, 106, -outerLoopCoord, 0, true);
    addRoadStrip(4.4, 106, outerLoopCoord, 0, true);

    // Intersections zebra stripes
    primaryAvenues.forEach((ix) => {
      primaryAvenues.forEach((iz) => {
        for (let s = -2; s <= 2; s += 1) {
          if (s === 0) continue;
          const stripeH = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.03, 1.8), mats.roadLine);
          stripeH.position.set(ix + s * 0.95, 0.36, iz - 3.3);
          const stripeV = stripeH.clone();
          stripeV.rotation.y = Math.PI / 2;
          stripeV.position.set(ix + 3.3, 0.36, iz + s * 0.95);
          cityRoot.add(stripeH, stripeV);
        }
      });
    });

    // Paved sidewalk pad beneath each city plot
    CITY_OBJECTS.forEach((obj) => {
      if (!obj.pos) return;
      const [fx, fz] = obj.footprint || [12, 12];
      const pad = new THREE.Mesh(
        new RoundedBoxGeometry(fx + 2.4, 0.18, fz + 2.4, 2, 0.25),
        mats.sidewalk
      );
      pad.position.set(obj.pos[0], 0.25, obj.pos[1]);
      pad.receiveShadow = true;
      cityRoot.add(pad);
    });

    // 3. Selection Ring beneath active building
    const ringGeo = new THREE.RingGeometry(0.86, 1.04, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: "#10b981",
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const selectionRing = new THREE.Mesh(ringGeo, ringMat);
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.visible = false;
    cityRoot.add(selectionRing);
    selectionRingRef.current = selectionRing;

    // 4. City Building Procedural Builders
    const clickableBuildings = [];
    const labelSprites = [];

    const addFloatingSign = (group, obj, topY) => {
      const sprite = createLabelSprite(obj.shortLabel || obj.name, obj.icon, "#ffffff", obj.badgeColor);
      sprite.position.set(0, topY + 2.1, 0);
      sprite.userData.baseY = topY + 2.1;
      sprite.userData.cityObject = obj;
      group.add(sprite);
      labelSprites.push(sprite);
    };

    const addWindowGrid = (parent, w, h, d, floors, cols, mat) => {
      for (let f = 0; f < floors; f += 1) {
        const y = 1.6 + f * (h / Math.max(1, floors));
        for (let c = 0; c < cols; c += 1) {
          const offset = -w * 0.36 + (cols > 1 ? (c / (cols - 1)) * w * 0.72 : 0);
          const wf = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.08), mat);
          wf.position.set(offset, y, d / 2 + 0.05);
          const wb = wf.clone();
          wb.position.z = -d / 2 - 0.05;
          parent.add(wf, wb);
        }
      }
    };

    const buildCityStructure = (obj) => {
      const g = new THREE.Group();
      const baseMat = new THREE.MeshStandardMaterial({ color: obj.color, roughness: 0.62 });
      const accMat = new THREE.MeshStandardMaterial({ color: obj.accentColor, roughness: 0.45 });
      let heightTop = 6;

      switch (obj.archetype) {
        case "clock_plaza": {
          // Octagonal fountain basin + glowing water + Clock Tower
          const basin = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.7, 16), mats.sidewalk);
          basin.position.y = 0.65;
          const water = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.2, 16), mats.waterMat);
          water.position.y = 0.92;
          const plinth = new THREE.Mesh(new RoundedBoxGeometry(3.2, 8.5, 3.2, 3, 0.2), mats.creamWall);
          plinth.position.y = 4.6;
          plinth.castShadow = true;
          const clockHead = new THREE.Mesh(new RoundedBoxGeometry(3.7, 3.2, 3.7, 3, 0.2), baseMat);
          clockHead.position.y = 10.2;
          const dial = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.85, 16), mats.goldAccent);
          dial.rotation.z = Math.PI / 2;
          dial.position.y = 10.2;
          const dial2 = dial.clone();
          dial2.rotation.y = Math.PI / 2;
          const spire = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.8, 4), accMat);
          spire.rotation.y = Math.PI / 4;
          spire.position.y = 13.7;
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 12), streetBulbMat);
          beacon.position.y = 15.8;
          animatedRefs.current.beacons.push(beacon);
          g.add(basin, water, plinth, clockHead, dial, dial2, spire, beacon);
          heightTop = 16.5;
          break;
        }

        case "modern_apartment": {
          // 9-story Modern Residential Apartment with cantilevered balconies & rooftop pergola
          const tower = new THREE.Mesh(new RoundedBoxGeometry(9.6, 17.5, 8.8, 3, 0.35), mats.creamWall);
          tower.position.y = 9.0;
          tower.castShadow = true;
          tower.receiveShadow = true;
          const coreBand = new THREE.Mesh(new THREE.BoxGeometry(3.2, 17.7, 9.05), baseMat);
          coreBand.position.y = 9.0;
          g.add(tower, coreBand);
          addWindowGrid(g, 9.6, 15.5, 8.8, 7, 4, winMatWarm);
          for (let fl = 1; fl <= 6; fl += 1) {
            const bal = new THREE.Mesh(new RoundedBoxGeometry(10.4, 0.32, 9.6, 2, 0.08), accMat);
            bal.position.y = 2.6 * fl + 1.0;
            g.add(bal);
          }
          const penthouse = new THREE.Mesh(new RoundedBoxGeometry(5.5, 2.0, 4.8, 2, 0.2), baseMat);
          penthouse.position.y = 18.6;
          const gardenPatch = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 3.5), mats.treeGreen1);
          gardenPatch.position.set(2.2, 17.9, 2.0);
          g.add(penthouse, gardenPatch);
          heightTop = 19.8;
          break;
        }

        case "twin_condo": {
          // Modern Twin Skyscraper Condos linked by skybridge
          const t1 = new THREE.Mesh(new RoundedBoxGeometry(5.0, 20.0, 6.8, 3, 0.3), baseMat);
          t1.position.set(-3.4, 10.2, 0);
          t1.castShadow = true;
          const t2 = new THREE.Mesh(new RoundedBoxGeometry(5.0, 16.5, 6.8, 3, 0.3), mats.slateWall);
          t2.position.set(3.4, 8.5, 0);
          t2.castShadow = true;
          const bridge = new THREE.Mesh(new RoundedBoxGeometry(4.2, 2.1, 4.0, 2, 0.2), mats.glassFacade);
          bridge.position.set(0, 11.5, 0);
          const strip1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 18.5, 0.2), accMat);
          strip1.position.set(-3.4, 10.2, 3.45);
          const helipad = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.2, 18), mats.goldAccent);
          helipad.position.set(-3.4, 20.3, 0);
          g.add(t1, t2, bridge, strip1, helipad);
          addWindowGrid(g, 11.4, 15.0, 6.8, 7, 5, winMatCyan);
          heightTop = 21.0;
          break;
        }

        case "glass_skyscraper": {
          // 11-Story Tall Glass Corporate Business Tower
          const podium = new THREE.Mesh(new RoundedBoxGeometry(10.8, 4.5, 10.8, 3, 0.25), mats.slateWall);
          podium.position.y = 2.5;
          const midTower = new THREE.Mesh(new RoundedBoxGeometry(8.6, 17.5, 8.6, 3, 0.25), mats.glassFacade);
          midTower.position.y = 13.0;
          midTower.castShadow = true;
          const topTier = new THREE.Mesh(new RoundedBoxGeometry(6.2, 5.5, 6.2, 3, 0.25), baseMat);
          topTier.position.y = 24.0;
          const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.35, 5.2, 10), mats.metalSilver);
          spire.position.y = 29.2;
          const glowRing = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.35, 8.8), accMat);
          glowRing.position.y = 21.6;
          g.add(podium, midTower, topTier, spire, glowRing);
          addWindowGrid(g, 8.6, 16.0, 8.6, 8, 4, winMatCyan);
          heightTop = 31.8;
          break;
        }

        case "modern_commercial": {
          // Architectural Builders / Office Modern Building + Mini Roof Crane
          const main = new THREE.Mesh(new RoundedBoxGeometry(9.8, 12.0, 8.8, 3, 0.3), mats.creamWall);
          main.position.y = 6.2;
          main.castShadow = true;
          const wing = new THREE.Mesh(new RoundedBoxGeometry(5.6, 14.2, 5.6, 3, 0.25), baseMat);
          wing.position.set(2.4, 7.3, -1.6);
          wing.castShadow = true;
          const craneMast = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.5, 0.45), accMat);
          craneMast.position.set(2.4, 17.0, -1.6);
          const craneBoom = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.4, 0.4), accMat);
          craneBoom.position.set(4.0, 19.5, -1.6);
          g.add(main, wing, craneMast, craneBoom);
          addWindowGrid(g, 9.8, 10.5, 8.8, 5, 4, winMatCyan);
          heightTop = 19.8;
          break;
        }

        case "sports_hotel": {
          // Hotel Tower + Futuristic Sports Dome
          const hotel = new THREE.Mesh(new RoundedBoxGeometry(6.2, 13.5, 8.4, 3, 0.3), baseMat);
          hotel.position.set(-2.8, 7.0, 0);
          hotel.castShadow = true;
          const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 2.2, 20), mats.creamWall);
          domeBase.position.set(2.8, 1.4, 0.5);
          const domeRoof = new THREE.Mesh(
            new THREE.SphereGeometry(4.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
            accMat
          );
          domeRoof.position.set(2.8, 2.5, 0.5);
          g.add(hotel, domeBase, domeRoof);
          addWindowGrid(g, 6.2, 11.5, 8.4, 5, 3, winMatWarm);
          heightTop = 14.5;
          break;
        }

        case "family_house":
        case "courtyard_villa":
        case "modern_duplex": {
          // Warm Residential Family House / Villa / Duplex
          const isDuplex = obj.archetype === "modern_duplex";
          const houseBody = new THREE.Mesh(
            new RoundedBoxGeometry(isDuplex ? 9.6 : 8.2, isDuplex ? 6.2 : 4.6, 7.2, 3, 0.25),
            mats.warmWall
          );
          houseBody.position.y = isDuplex ? 3.3 : 2.5;
          houseBody.castShadow = true;
          const roof = new THREE.Mesh(
            new THREE.ConeGeometry(isDuplex ? 6.8 : 5.9, 3.2, 4),
            baseMat
          );
          roof.rotation.y = Math.PI / 4;
          roof.position.y = isDuplex ? 7.9 : 6.3;
          roof.castShadow = true;
          const door = new THREE.Mesh(new RoundedBoxGeometry(1.5, 2.4, 0.2, 2, 0.05), baseMat);
          door.position.set(0, 1.5, 3.65);
          const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.9), mats.creamWall);
          chimney.position.set(2.3, isDuplex ? 8.2 : 6.6, -1.3);
          const fenceF = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.85, 0.25), accMat);
          fenceF.position.set(0, 0.7, 5.0);
          g.add(houseBody, roof, door, chimney, fenceF);
          addWindowGrid(g, isDuplex ? 9.6 : 8.2, isDuplex ? 5.2 : 3.4, 7.2, isDuplex ? 2 : 1, 3, winMatWarm);
          heightTop = isDuplex ? 9.8 : 8.2;
          break;
        }

        case "auto_service": {
          // Auto Mobile & EV Service Garage + Outdoor Lift Car + Rotating Tire
          const hall = new THREE.Mesh(new RoundedBoxGeometry(12.2, 6.2, 8.8, 3, 0.25), baseMat);
          hall.position.y = 3.3;
          hall.castShadow = true;
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(12.3, 0.65, 9.0), accMat);
          stripe.position.y = 5.4;
          const bay1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.5, 0.2), mats.darkGlass);
          bay1.position.set(-2.8, 2.0, 4.42);
          const bay2 = bay1.clone();
          bay2.position.x = 2.8;
          const roofTire = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.55, 14, 24), mats.wheelRubber);
          roofTire.position.set(-2.5, 7.9, 0);
          animatedRefs.current.spinners.push(roofTire);
          const liftCar = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.9, 3.2, 3, 0.2), mats.glassFacade);
          liftCar.position.set(2.8, 3.4, 6.2);
          const liftCols = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 0.35), mats.goldAccent);
          liftCols.position.set(2.8, 1.8, 6.2);
          g.add(hall, stripe, bay1, bay2, roofTire, liftCar, liftCols);
          heightTop = 9.8;
          break;
        }

        case "pharmacy_clinic": {
          // City Pharmacy & Clinic + Giant 3D Red Cross
          const clinic = new THREE.Mesh(new RoundedBoxGeometry(10.5, 6.6, 8.8, 3, 0.3), mats.creamWall);
          clinic.position.y = 3.5;
          clinic.castShadow = true;
          const topTrim = new THREE.Mesh(new THREE.BoxGeometry(10.7, 1.2, 9.0), baseMat);
          topTrim.position.y = 6.3;
          const crossV = new THREE.Mesh(new RoundedBoxGeometry(0.95, 2.8, 0.6, 2, 0.08), mats.redAccent);
          crossV.position.set(0, 8.4, 2.4);
          const crossH = new THREE.Mesh(new RoundedBoxGeometry(2.8, 0.95, 0.6, 2, 0.08), mats.redAccent);
          crossH.position.set(0, 8.4, 2.4);
          const crossSide = crossV.clone();
          crossSide.position.set(0, 4.2, 4.45);
          g.add(clinic, topTrim, crossV, crossH, crossSide);
          addWindowGrid(g, 10.5, 4.8, 8.8, 2, 4, winMatCyan);
          heightTop = 10.2;
          break;
        }

        case "repair_center": {
          // Appliance & AC Repair Hub + Giant Roof Wrench Prop
          const depot = new THREE.Mesh(new RoundedBoxGeometry(10.2, 6.0, 8.2, 3, 0.25), baseMat);
          depot.position.y = 3.2;
          depot.castShadow = true;
          const acSign = new THREE.Mesh(new RoundedBoxGeometry(10.4, 0.8, 8.4, 2, 0.1), accMat);
          acSign.position.y = 6.2;
          const wrenchShaft = new THREE.Mesh(new RoundedBoxGeometry(4.2, 0.7, 0.6, 2, 0.1), mats.metalSilver);
          wrenchShaft.position.set(0, 7.6, 0);
          wrenchShaft.rotation.z = 0.25;
          animatedRefs.current.spinners.push(wrenchShaft);
          g.add(depot, acSign, wrenchShaft);
          addWindowGrid(g, 10.2, 4.2, 8.2, 2, 3, winMatCyan);
          heightTop = 9.0;
          break;
        }

        default: {
          // Versatile Rich Shop House (Electronics, Fashion, Furniture, Grocery, Restaurant, Bookshop, Pet, Salon)
          const body = new THREE.Mesh(new RoundedBoxGeometry(9.6, 6.8, 8.6, 3, 0.3), mats.creamWall);
          body.position.y = 3.6;
          body.castShadow = true;
          body.receiveShadow = true;
          const cornice = new THREE.Mesh(new RoundedBoxGeometry(10.2, 1.4, 9.2, 2, 0.15), baseMat);
          cornice.position.y = 7.2;
          const awning = new THREE.Mesh(new RoundedBoxGeometry(9.2, 0.45, 2.2, 2, 0.1), accMat);
          awning.position.set(0, 3.1, 5.1);
          awning.rotation.x = 0.2;
          const storefrontGlass = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.4, 0.2), mats.glassFacade);
          storefrontGlass.position.set(0, 1.6, 4.35);
          // Rooftop themed 3D sculpture prop
          const propBase = new THREE.Mesh(new RoundedBoxGeometry(3.2, 1.5, 2.6, 3, 0.2), baseMat);
          propBase.position.set(0, 8.7, 0);
          const propAccent = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 1.5, 16), accMat);
          propAccent.position.set(2.4, 8.7, 0.5);
          animatedRefs.current.spinners.push(propBase);
          g.add(body, cornice, awning, storefrontGlass, propBase, propAccent);
          addWindowGrid(g, 9.6, 3.0, 8.6, 1, 3, winMatWarm);
          heightTop = 10.5;
        }
      }

      g.position.set(obj.pos[0], 0, obj.pos[1]);
      g.userData.cityObject = obj;
      clickableBuildings.push(g);
      cityRoot.add(g);
      addFloatingSign(g, obj, heightTop);
    };

    CITY_OBJECTS.forEach(buildCityStructure);

    // 5. Park Trees & Street Lamps across intersections
    const treeCoords = [
      [-18, -18], [18, -18], [-18, 18], [18, 18],
      [-43, -43], [43, -43], [-43, 43], [43, 43],
      [-43, -10], [43, 10], [-10, 43], [10, -43],
      [-56, -32], [56, -32], [-56, 32], [56, 32],
    ];
    treeCoords.forEach(([tx, tz], idx) => {
      const tGroup = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 8), mats.trunk);
      trunk.position.y = 1.4;
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.75, 1),
        idx % 2 === 0 ? mats.treeGreen1 : mats.treeGreen2
      );
      crown.position.y = 3.4;
      crown.castShadow = true;
      tGroup.add(trunk, crown);
      tGroup.position.set(tx, 0.25, tz);
      cityRoot.add(tGroup);
    });

    // Streetlamps at major intersection corners
    primaryAvenues.forEach((ax) => {
      primaryAvenues.forEach((az) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 4.8, 8), mats.metalSilver);
        pole.position.set(ax + 3.4, 2.6, az + 3.4);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), streetBulbMat);
        bulb.position.set(ax + 3.4, 5.1, az + 3.4);
        cityRoot.add(pole, bulb);
      });
    });

    // 6. Moving Multi-Lane City Vehicles Fleet (Cars, Bikes, CNG, Trucks, Bus, Ambulance)
    const vehicleGroup = new THREE.Group();
    cityRoot.add(vehicleGroup);

    const buildVehicleMesh = (veh) => {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: veh.color, roughness: 0.28, metalness: 0.25 });
      const wheels = [];

      const addWheel = (wx, wz, rad = 0.28) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.16, 14), mats.wheelRubber);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, rad, wz);
        g.add(w);
        wheels.push(w);
      };

      if (veh.vehicleKind === "bike") {
        const frame = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.55, 1.75, 2, 0.08), bodyMat);
        frame.position.y = 0.55;
        const rider = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.65, 0.36, 2, 0.06), mats.darkGlass);
        rider.position.set(0, 1.05, 0.05);
        const parcelBox = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.56, 0.56, 2, 0.06), mats.goldAccent);
        parcelBox.position.set(0, 1.05, -0.5);
        addWheel(0, 0.65, 0.26);
        addWheel(0, -0.65, 0.26);
        g.add(frame, rider, parcelBox);
      } else if (veh.vehicleKind === "truck" || veh.vehicleKind === "ambulance" || veh.vehicleKind === "bus") {
        const isBus = veh.vehicleKind === "bus";
        const isAmb = veh.vehicleKind === "ambulance";
        const cargo = new THREE.Mesh(
          new RoundedBoxGeometry(isBus ? 2.1 : 1.95, isBus ? 2.1 : 1.75, isBus ? 4.8 : 3.6, 3, 0.16),
          bodyMat
        );
        cargo.position.set(0, isBus ? 1.35 : 1.15, -0.25);
        cargo.castShadow = true;
        const cab = new THREE.Mesh(
          new RoundedBoxGeometry(1.85, 1.35, 1.4, 3, 0.16),
          isAmb ? mats.creamWall : mats.slateWall
        );
        cab.position.set(0, 0.95, isBus ? 1.8 : 1.7);
        if (isAmb) {
          const lightBar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.24, 0.35), mats.redAccent);
          lightBar.position.set(0, 2.15, 0.6);
          animatedRefs.current.beacons.push(lightBar);
          g.add(lightBar);
        }
        addWheel(-0.92, 1.3, 0.34);
        addWheel(0.92, 1.3, 0.34);
        addWheel(-0.92, -1.2, 0.34);
        addWheel(0.92, -1.2, 0.34);
        g.add(cargo, cab);
      } else if (veh.vehicleKind === "cng") {
        const chassis = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.55, 2.2, 3, 0.14), mats.emeraldAccent);
        chassis.position.y = 0.48;
        const canopy = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.85, 1.5, 3, 0.14), mats.goldAccent);
        canopy.position.set(0, 1.12, -0.2);
        addWheel(0, 0.85, 0.24);
        addWheel(-0.68, -0.65, 0.24);
        addWheel(0.68, -0.65, 0.24);
        g.add(chassis, canopy);
      } else {
        // Sleek City Sedan
        const body = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.65, 3.0, 4, 0.18), bodyMat);
        body.position.y = 0.55;
        body.castShadow = true;
        const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.54, 1.7, 4, 0.14), mats.darkGlass);
        cabin.position.set(0, 1.04, -0.15);
        const hl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.08), mats.headlightGlow);
        hl.position.set(0, 0.55, 1.52);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.08), mats.taillightGlow);
        tl.position.set(0, 0.55, -1.52);
        addWheel(-0.82, 0.9, 0.28);
        addWheel(0.82, 0.9, 0.28);
        addWheel(-0.82, -0.9, 0.28);
        addWheel(0.82, -0.9, 0.28);
        g.add(body, cabin, hl, tl);
      }

      // Generous invisible hitbox for responsive clicking while vehicles move
      const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 2.4, 4.4),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
        })
      );
      hitbox.position.y = 1.2;
      g.add(hitbox);

      g.userData.cityObject = { ...veh, districtFilter: "vehicle", buildingType: veh.vehicleKind.toUpperCase() };
      return { mesh: g, wheels, veh };
    };

    const fleetInstances = CITY_VEHICLES.map((v) => {
      const built = buildVehicleMesh(v);
      vehicleGroup.add(built.mesh);
      return built;
    });
    animatedRefs.current.vehicles = fleetInstances;

    // 7. Raycasting across ALL Buildings + Signs + Vehicles
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const interactiveTargets = [...clickableBuildings, ...vehicleGroup.children];

    const findCityHit = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(interactiveTargets, true);
      if (hits.length === 0) return null;
      let node = hits[0].object;
      while (node && !node.userData?.cityObject && node.parent) {
        node = node.parent;
      }
      return node?.userData?.cityObject || null;
    };

    let downX = 0;
    let downY = 0;
    let lastHoverId = null;

    const onPointerDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hitObj = findCityHit(e.clientX, e.clientY);
      if (hitObj) {
        setSelectedObject(hitObj);
        setInspectorTab("matches");
        setAutoRotate(false);
        if (hitObj.pos) {
          flyTargetRef.current = new THREE.Vector3(hitObj.pos[0], 2.5, hitObj.pos[1]);
        }
      }
    };

    const onPointerMove = (e) => {
      const hitObj = findCityHit(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hitObj ? "pointer" : "grab";
      const nextId = hitObj?.id || null;
      if (nextId !== lastHoverId) {
        lastHoverId = nextId;
        setHoveredObject(hitObj);
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    let animId;
    const startTime = performance.now();
    let lastTime = startTime;
    const roadY = 0.38;

    const renderLoop = () => {
      animId = requestAnimationFrame(renderLoop);
      const now = performance.now();
      const delta = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      const elapsed = (now - startTime) / 1000;
      lastTime = now;

      if (flyTargetRef.current) {
        controls.target.lerp(flyTargetRef.current, 0.08);
        if (controls.target.distanceTo(flyTargetRef.current) < 0.15) {
          flyTargetRef.current = null;
        }
      }

      controls.update();

      // Animate traffic fleet cleanly
      const spd = trafficSpeedRef.current;
      animatedRefs.current.vehicles.forEach((entry) => {
        if (spd > 0) {
          entry.veh.progress = (entry.veh.progress + entry.veh.speed * delta * spd) % 1;
        }
        const pt = getBoulevardTrackPoint(entry.veh.lane, entry.veh.progress);
        entry.mesh.position.set(pt.x, roadY, pt.z);
        entry.mesh.rotation.y = pt.heading;
        if (spd > 0) {
          entry.wheels.forEach((w) => {
            w.rotation.x += delta * 11 * spd;
          });
        }
      });

      // Bob floating building labels slightly
      labelSprites.forEach((spr, i) => {
        spr.position.y = spr.userData.baseY + Math.sin(elapsed * 2 + i * 0.4) * 0.16;
      });

      // Rotate rooftop props (tires, wrenches, sculptures)
      animatedRefs.current.spinners.forEach((mesh) => {
        mesh.rotation.y += delta * 0.65;
      });

      // Beacon pulse
      animatedRefs.current.beacons.forEach((b, i) => {
        const s = 1 + Math.sin(elapsed * 5 + i) * 0.18;
        b.scale.set(s, s, s);
      });

      if (selectionRingRef.current?.visible) {
        selectionRingRef.current.rotation.z = elapsed * 0.8;
      }

      renderer.render(scene, camera);
    };
    renderLoop();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      nightWindowMatsRef.current = [];
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Day / Sunset / Night Lighting & Building Glow Updates
  useEffect(() => {
    const lights = lightsRef.current;
    const scene = sceneRef.current;
    if (!lights.ambientLight || !scene) return;

    const isNight = timeOfDay === "night";
    const isSunset = timeOfDay === "sunset";

    if (timeOfDay === "day") {
      scene.background.set("#e8f2ee");
      scene.fog.color.set("#e8f2ee");
      lights.ambientLight.color.set("#fffaf0");
      lights.ambientLight.intensity = 1.25;
      lights.dirLight.color.set("#fff5df");
      lights.dirLight.intensity = 2.35;
      lights.fillLight.color.set("#bae6fd");
      lights.fillLight.intensity = 0.85;
    } else if (isSunset) {
      scene.background.set("#fdebd0");
      scene.fog.color.set("#fdebd0");
      lights.ambientLight.color.set("#fed7aa");
      lights.ambientLight.intensity = 1.35;
      lights.dirLight.color.set("#ea580c");
      lights.dirLight.intensity = 2.4;
      lights.fillLight.color.set("#c084fc");
      lights.fillLight.intensity = 0.9;
    } else {
      scene.background.set("#08101c");
      scene.fog.color.set("#08101c");
      lights.ambientLight.color.set("#1e293b");
      lights.ambientLight.intensity = 0.72;
      lights.dirLight.color.set("#38bdf8");
      lights.dirLight.intensity = 0.9;
      lights.fillLight.color.set("#6366f1");
      lights.fillLight.intensity = 0.65;
    }

    nightWindowMatsRef.current.forEach((m) => {
      m.emissiveIntensity = isNight ? 1.25 : isSunset ? 0.55 : 0.08;
    });
    if (streetBulbMatRef.current) {
      streetBulbMatRef.current.emissiveIntensity = isNight ? 2.4 : isSunset ? 1.1 : 0.25;
    }
  }, [timeOfDay]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const handleResetView = useCallback(() => {
    if (cameraRef.current && controlsRef.current) {
      flyTargetRef.current = null;
      cameraRef.current.position.set(78, 62, 78);
      controlsRef.current.target.set(0, 2.5, 0);
      controlsRef.current.update();
    }
  }, []);

  const totalLiveListings =
    selectedCatalogMatch.matchedShops.length +
    selectedCatalogMatch.matchedProducts.length +
    selectedCatalogMatch.matchedServices.length;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#08101c] select-none">
      {/* 3D WebGL City Canvas */}
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Top Floating Navigation & Keyword Filter Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-col gap-2 p-2.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand & Return Button */}
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-forest/15 bg-white/95 px-3 py-2 shadow-lg backdrop-blur-md">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-3 py-1.5 text-xs font-extrabold text-lime hover:bg-forest/90 transition"
            >
              <ArrowLeft size={14} />
              <span>Back Home</span>
            </Link>
            <div className="hidden sm:block pl-1">
              <p className="text-xs font-black text-forest leading-tight">
                LocalSphere 3D Interactive Metropolis
              </p>
              <p className="text-[10px] font-semibold text-emerald-700">
                {CITY_OBJECTS.length} Buildings, Apartments &amp; Houses · {CITY_VEHICLES.length} Live Vehicles
              </p>
            </div>
          </div>

          {/* Search City Keywords */}
          <div className="pointer-events-auto flex flex-1 max-w-md items-center gap-2 rounded-2xl border border-forest/15 bg-white/95 px-3 py-1.5 shadow-lg backdrop-blur-md">
            <Search size={15} className="shrink-0 text-emerald-700" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search keyword (Pizza, Apartment, AC Repair, Bike, Courier...)"
              className="w-full bg-transparent text-xs font-semibold text-forest placeholder:text-slate-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="text-slate-400 hover:text-forest"
                aria-label="Clear city search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Time of Day & Traffic Controls */}
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-forest/15 bg-white/95 p-1.5 shadow-lg backdrop-blur-md">
            <button
              type="button"
              onClick={() => setTimeOfDay("day")}
              className={`grid h-8 w-8 place-items-center rounded-xl transition ${
                timeOfDay === "day" ? "bg-amber-100 text-amber-900 font-bold" : "text-slate-500 hover:bg-slate-100"
              }`}
              title="Daylight City"
            >
              <Sun size={15} />
            </button>
            <button
              type="button"
              onClick={() => setTimeOfDay("sunset")}
              className={`grid h-8 w-8 place-items-center rounded-xl transition ${
                timeOfDay === "sunset" ? "bg-orange-100 text-orange-900 font-bold" : "text-slate-500 hover:bg-slate-100"
              }`}
              title="Sunset City"
            >
              <Sunset size={15} />
            </button>
            <button
              type="button"
              onClick={() => setTimeOfDay("night")}
              className={`grid h-8 w-8 place-items-center rounded-xl transition ${
                timeOfDay === "night" ? "bg-indigo-950 text-indigo-100 font-bold" : "text-slate-500 hover:bg-slate-100"
              }`}
              title="Neon Night Lights"
            >
              <Moon size={15} />
            </button>
            <span className="mx-0.5 h-5 w-px bg-slate-200" />
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                autoRotate ? "bg-forest text-lime" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <RotateCw size={12} className={autoRotate ? "animate-spin" : ""} />
              <span className="hidden md:inline">Orbit</span>
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 transition"
              title="Reset Camera View"
            >
              <Compass size={13} />
              <span className="hidden md:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={() => setTrafficSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 0 : 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-forest hover:bg-emerald-50 transition"
              title="Toggle Vehicle Traffic Speed"
            >
              <Truck size={12} />
              <span>{trafficSpeed === 0 ? "Paused" : trafficSpeed === 2 ? "2x" : "1x"}</span>
            </button>
          </div>
        </div>

        {/* Category Filter & Quick-Jump City Pills */}
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
          <div className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {CITY_DISTRICTS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDistrictFilter(d.id)}
                className={`whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-extrabold shadow-sm transition ${
                  districtFilter === d.id
                    ? "bg-forest text-lime ring-2 ring-lime/60"
                    : "bg-white/90 text-forest hover:bg-white"
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Live Hover Preview Pill */}
      {hoveredObject && hoveredObject.id !== selectedObject?.id && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full border border-emerald-400/50 bg-white/95 px-4 py-1.5 text-xs font-extrabold text-forest shadow-xl backdrop-blur-md">
          <span>{hoveredObject.icon}</span>
          <span>{hoveredObject.name}</span>
          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
            {hoveredObject.buildingType || hoveredObject.vehicleKind?.toUpperCase()}
          </span>
        </div>
      )}

      {/* Bottom Quick-Jump City Explorer Strip */}
      <div className="pointer-events-none fixed bottom-3 inset-x-3 z-20 flex flex-col gap-2">
        <div className="pointer-events-auto mx-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-forest/10 bg-white/92 p-1.5 shadow-xl backdrop-blur-md">
          {filteredDirectory.map((entry) => {
            const isSelected = selectedObject?.id === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => focusCameraOnEntry(entry)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                  isSelected
                    ? "bg-forest text-lime shadow-sm"
                    : "bg-slate-50 text-forest hover:bg-emerald-50"
                }`}
              >
                <span>{entry.icon}</span>
                <span className="max-w-36 truncate">{entry.shortLabel || entry.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right-Side Object / Building / Vehicle Topic & Catalog Inspector Drawer */}
      {selectedObject && (
        <aside
          data-testid="city3d-inspector-drawer"
          className="fixed inset-x-3 top-28 bottom-20 sm:inset-x-auto sm:right-4 sm:top-28 sm:bottom-20 z-30 sm:w-[400px] flex flex-col overflow-hidden rounded-3xl border border-forest/15 bg-white/96 text-forest shadow-2xl backdrop-blur-xl"
        >
          {/* Drawer Header */}
          <div className="border-b border-slate-100 bg-[#f4f8f1] p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white"
                    style={{ backgroundColor: selectedObject.badgeColor || selectedObject.color || "#14532d" }}
                  >
                    <span>{selectedObject.icon}</span>
                    <span>
                      {selectedObject.buildingType || `${selectedObject.vehicleKind} Vehicle`}
                    </span>
                  </span>
                  {selectedObject.zone && (
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 ring-1 ring-slate-200">
                      {selectedObject.zone}
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-base sm:text-lg font-black tracking-tight text-forest">
                  {selectedObject.name}
                </h2>
                <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                  Topic: {selectedObject.topicTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedObject(null)}
                aria-label="Close city object inspector"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-forest hover:text-white transition"
              >
                <X size={16} />
              </button>
            </div>

            <p className="mt-2 text-xs leading-5 text-slate-600">{selectedObject.desc}</p>

            {/* Drawer Sub-Tabs */}
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInspectorTab("matches")}
                className={`flex-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
                  inspectorTab === "matches"
                    ? "bg-forest text-lime"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-forest"
                }`}
              >
                {selectedObject.vehicleKind ? "Platform & Listings" : `Live Matches (${totalLiveListings})`}
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("keywords")}
                className={`flex-1 rounded-full px-3 py-1.5 text-[11px] font-extrabold transition ${
                  inspectorTab === "keywords"
                    ? "bg-forest text-lime"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-forest"
                }`}
              >
                Website Keywords ({selectedObject.keywords?.length || 0})
              </button>
            </div>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-cream/40">
            {inspectorTab === "keywords" ? (
              <div className="space-y-3">
                <div className="rounded-2xl border border-emerald-200/80 bg-white p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-forest">
                    <Tag size={13} className="text-emerald-700" />
                    Matched LocalSphere Website Keywords
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Click any keyword pill below to explore real LocalSphere listings matching this building or vehicle.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(selectedObject.keywords || []).map((kw) => (
                      <Link
                        key={kw}
                        to={`/search?q=${encodeURIComponent(kw)}`}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-bold text-forest hover:bg-forest hover:text-white transition"
                      >
                        <span>#{kw}</span>
                        <ExternalLink size={10} />
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Vehicle Delivery Partner Card (if vehicle clicked) */}
                {selectedObject.vehicleKind && selectedCatalogMatch.pairedPartner && (
                  <div className="rounded-2xl border border-emerald-300 bg-white p-3.5 shadow-xs">
                    {(() => {
                      const p = selectedCatalogMatch.pairedPartner;
                      const fav = p.logo ? getImageUrl(p.logo) : getDomainFavicon(p.url || p.portalUrl);
                      const portal = p.portalUrl || p.url;
                      return (
                        <>
                          <div className="flex items-center gap-3">
                            <span
                              className={`grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl text-sm font-black ${
                                p.accent || "bg-forest text-white"
                              }`}
                            >
                              {fav ? (
                                <img
                                  src={fav}
                                  alt={p.name}
                                  className="h-full w-full bg-white object-contain p-1"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : (
                                p.shortCode || p.name?.slice(0, 2).toUpperCase()
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                                Paired Delivery Platform
                              </span>
                              <h3 className="truncate text-sm font-black text-forest">{p.name}</h3>
                              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                                <ShieldCheck size={11} className="text-emerald-600" /> {p.category || "Courier"}
                                {p.hotline && (
                                  <span className="ml-1 inline-flex items-center gap-0.5">
                                    · <Phone size={10} /> {p.hotline}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          {p.tagline && <p className="mt-2 text-xs text-slate-600">{p.tagline}</p>}
                          <a
                            href={portal}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-xs sm:btn-sm mt-3 w-full rounded-xl border-0 bg-forest text-white hover:bg-forest/90"
                          >
                            <span>Open {p.name} Portal</span>
                            <ExternalLink size={12} />
                          </a>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Matched Live Products & Services */}
                {(selectedCatalogMatch.matchedProducts.length > 0 ||
                  selectedCatalogMatch.matchedServices.length > 0) && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Matching Products &amp; Services on LocalSphere
                    </p>
                    {[
                      ...selectedCatalogMatch.matchedProducts.map((it) => ({ ...it, _k: "product" })),
                      ...selectedCatalogMatch.matchedServices.map((it) => ({ ...it, _k: "service" })),
                    ]
                      .slice(0, 6)
                      .map((item) => {
                        const isSrv = item._k === "service";
                        const img = getImageUrl(item.images?.[0], "owners");
                        const ownerName =
                          item.owner?.name || item.shop?.ownerName || item.shop?.owner?.name;
                        return (
                          <Link
                            key={`${item._k}-${item._id}`}
                            to={`/${isSrv ? "services" : "products"}/${item._id}`}
                            className="flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-2xs hover:border-emerald-400 transition"
                          >
                            <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-cream">
                              {img ? (
                                <img src={img} alt={item.name} className="h-full w-full object-cover" />
                              ) : isSrv ? (
                                <Wrench size={18} className="text-sky-700" />
                              ) : (
                                <Package size={18} className="text-forest" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-extrabold text-forest flex items-center gap-1">
                                <span className="truncate">{item.name}</span>
                                {isVerified(item) && <VerifiedBadge size={12} />}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {item.shop?.name || "Local Seller"}
                                {user?.role === "admin" && ownerName ? ` · Owner: ${ownerName}` : ""}
                              </p>
                              <div className="mt-0.5 flex items-center justify-between">
                                <span className="text-xs font-black text-emerald-700">
                                  {item.isNegotiable
                                    ? "Negotiable"
                                    : formatCurrency(item.discountPrice || item.price)}
                                </span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                                  {isSrv ? "Service" : "Product"}
                                </span>
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                  </div>
                )}

                {/* Matched Live Shops */}
                {selectedCatalogMatch.matchedShops.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Matching Neighborhood Shops
                    </p>
                    {selectedCatalogMatch.matchedShops.map((shop) => (
                      <Link
                        key={shop._id}
                        to={`/shops/${shop.slug || shop._id}`}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 hover:border-emerald-400 transition"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-emerald-50 text-forest">
                            {shop.logo ? (
                              <img
                                src={getImageUrl(shop.logo, "owners")}
                                alt={shop.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Store size={15} />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-forest flex items-center gap-1">
                              <span className="truncate">{shop.name}</span>
                              {isVerified(shop) && <VerifiedBadge size={12} />}
                            </p>
                            <p className="truncate text-[10px] text-slate-500">
                              {shop.category?.name || selectedObject.buildingType}
                              {shop.area ? ` · ${shop.area}` : ""}
                            </p>
                          </div>
                        </div>
                        <ExternalLink size={13} className="shrink-0 text-emerald-700" />
                      </Link>
                    ))}
                  </div>
                )}

                {totalLiveListings === 0 && !selectedObject.vehicleKind && (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center">
                    <Building2 size={24} className="mx-auto text-emerald-700" />
                    <p className="mt-2 text-xs font-bold text-forest">
                      Topic Category: {selectedObject.topicTitle}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Search using this building&apos;s website keywords or explore all matching categories.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Drawer Footer */}
          <div className="border-t border-slate-100 bg-white p-3">
            <Link
              to={
                selectedObject.link ||
                (selectedObject.searchQuery
                  ? `/search?q=${encodeURIComponent(selectedObject.searchQuery)}`
                  : "/search")
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-extrabold text-lime shadow-sm hover:bg-forest/90 transition"
            >
              <Sparkles size={13} />
              <span>
                Explore Related {selectedObject.buildingType || "Topic"} Listings
              </span>
              <ArrowRight size={13} />
            </Link>
          </div>
        </aside>
      )}
    </div>
  );
}
