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

function createClockFaceTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = "#fffdf5";
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 14;
  ctx.stroke();

  ctx.strokeStyle = "#143a2c";
  ctx.lineWidth = 6;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    const r0 = i % 3 === 0 ? 80 : 90;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104);
    ctx.stroke();
  }

  // Hour hand (10:10 crisp classic look)
  ctx.strokeStyle = "#143a2c";
  ctx.lineWidth = 12;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(84, 96);
  ctx.stroke();

  // Minute hand
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(182, 82);
  ctx.stroke();

  ctx.fillStyle = "#d97706";
  ctx.beginPath();
  ctx.arc(128, 128, 11, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const CITY_AVENUES = [-42, -14, 14, 42];
const LANE_OFFSET = 1.75;
const SIGNAL_CYCLE_SEC = 14.0;

function getSignalPhase(elapsedSec) {
  const t = ((elapsedSec % SIGNAL_CYCLE_SEC) + SIGNAL_CYCLE_SEC) % SIGNAL_CYCLE_SEC;
  if (t < 5.5) return { ns: "green", ew: "red" };
  if (t < 7.0) return { ns: "yellow", ew: "red" };
  if (t < 12.5) return { ns: "red", ew: "green" };
  return { ns: "red", ew: "yellow" };
}

function getBoulevardTrackPoint(lane, tRaw) {
  const t = ((tRaw % 1) + 1) % 1;
  const isOuter = lane === "outer_cw" || lane === "outer_ccw";
  const isCW = lane === "outer_cw" || lane === "inner_cw";
  const baseR = isOuter ? 42 : 14;
  // Right-hand driving lane: CW stays on inside lane, CCW stays on outside lane
  const r = isCW ? baseR - LANE_OFFSET : baseR + LANE_OFFSET;
  const span = r * 2;
  const perimeter = span * 4;

  const seg = t * 4;
  const sideIdx = Math.floor(seg) % 4;
  const f = seg - Math.floor(seg);
  const d = -r + f * span;

  let x = 0;
  let z = 0;
  let heading = 0;
  let axis = "ew";
  let dir = 1;

  if (isCW) {
    if (sideIdx === 0) {
      // North edge, East (+X)
      x = d;
      z = -r;
      heading = Math.PI / 2;
      axis = "ew";
      dir = 1;
    } else if (sideIdx === 1) {
      // East edge, South (+Z)
      x = r;
      z = d;
      heading = 0;
      axis = "ns";
      dir = 1;
    } else if (sideIdx === 2) {
      // South edge, West (-X)
      x = -d;
      z = r;
      heading = -Math.PI / 2;
      axis = "ew";
      dir = -1;
    } else {
      // West edge, North (-Z)
      x = -r;
      z = -d;
      heading = Math.PI;
      axis = "ns";
      dir = -1;
    }
  } else {
    if (sideIdx === 0) {
      // North edge, West (-X)
      x = -d;
      z = -r;
      heading = -Math.PI / 2;
      axis = "ew";
      dir = -1;
    } else if (sideIdx === 1) {
      // West edge, South (+Z)
      x = -r;
      z = d;
      heading = 0;
      axis = "ns";
      dir = 1;
    } else if (sideIdx === 2) {
      // South edge, East (+X)
      x = d;
      z = r;
      heading = Math.PI / 2;
      axis = "ew";
      dir = 1;
    } else {
      // East edge, North (-Z)
      x = r;
      z = -d;
      heading = Math.PI;
      axis = "ns";
      dir = -1;
    }
  }

  return { x, z, heading, axis, dir, r, perimeter, sideIdx };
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
  const animatedRefs = useRef({
    vehicles: [],
    spinners: [],
    beacons: [],
    fountainRings: [],
    signalGroups: { ns: { r: [], y: [], g: [] }, ew: { r: [], y: [], g: [] } },
    highlightBuildings: [],
    highlightVehicles: [],
  });
  const trafficSpeedRef = useRef(trafficSpeed);
  const activeFilterRef = useRef({ hasFilter: false, matchingIds: new Set() });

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
        if (districtFilter !== "vehicle") {
          const isRelatedVeh = isVeh && Array.isArray(entry.relatedDistricts) && entry.relatedDistricts.includes(districtFilter);
          if (!isRelatedVeh && entry.districtFilter !== districtFilter) return false;
        }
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

  // Keep 3D blink highlight Set synced with active top-left filter pill + keyword search
  useEffect(() => {
    const hasFilter = districtFilter !== "all" || Boolean(searchTerm.trim());
    activeFilterRef.current = {
      hasFilter,
      matchingIds: new Set(filteredDirectory.map((e) => e.id)),
    };
  }, [districtFilter, searchTerm, filteredDirectory]);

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
    scene.fog = new THREE.Fog("#e8f2ee", 160, 340);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(39, width / height, 0.5, 480);
    camera.position.set(96, 76, 98);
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
    controls.maxDistance = 215;
    controls.target.set(0, 2.5, 0);
    controls.update();
    controlsRef.current = controls;

    // Lights
    const ambientLight = new THREE.AmbientLight("#fffaf0", 1.2);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight("#fff5df", 2.35);
    dirLight.position.set(70, 108, 65);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.left = -88;
    dirLight.shadow.camera.right = 88;
    dirLight.shadow.camera.top = 88;
    dirLight.shadow.camera.bottom = -88;
    dirLight.shadow.camera.far = 260;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);
    const fillLight = new THREE.DirectionalLight("#bae6fd", 0.85);
    fillLight.position.set(-70, 44, -62);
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
        emissiveIntensity: 0.55,
      }),
      taillightGlow: new THREE.MeshStandardMaterial({
        color: "#f87171",
        emissive: "#ef4444",
        emissiveIntensity: 0.45,
      }),
      headlightBeam: new THREE.MeshBasicMaterial({
        color: "#fef9c3",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
    const vehicleLightMatsRef = {
      headlight: mats.headlightGlow,
      taillight: mats.taillightGlow,
      beam: mats.headlightBeam,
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

    const yellowLineMat = new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.4 });
    const darkPoleMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.45, metalness: 0.65 });
    const warmTimberMat = new THREE.MeshStandardMaterial({ color: "#b45309", roughness: 0.72 });
    const clockFaceTex = createClockFaceTexture();
    const clockFaceMat = new THREE.MeshBasicMaterial({ map: clockFaceTex });

    // 1. Huge City Base Island & Greenery Platform (exact clearance around 5x5 block grid)
    const islandEarth = new THREE.Mesh(
      new RoundedBoxGeometry(154, 4.0, 154, 4, 1.8),
      mats.earth
    );
    islandEarth.position.y = -2.2;
    islandEarth.receiveShadow = true;
    cityRoot.add(islandEarth);

    const grassSlab = new THREE.Mesh(
      new RoundedBoxGeometry(150, 0.5, 150, 4, 0.25),
      mats.grass
    );
    grassSlab.position.y = 0.0;
    grassSlab.receiveShadow = true;
    cityRoot.add(grassSlab);

    // 2. Mathematically Exact 4×4 Two-Lane Boulevard Network (AV = [-42, -14, 14, 42])
    const ROAD_WIDTH = 7.0;
    const ROAD_LEN = 136;
    const addRoadStrip = (w, d, x, z) => {
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.8, 0.1, d + 1.8),
        mats.sidewalk
      );
      bed.position.set(x, 0.25, z);
      bed.receiveShadow = true;
      cityRoot.add(bed);

      const tar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), mats.asphalt);
      tar.position.set(x, 0.29, z);
      tar.receiveShadow = true;
      cityRoot.add(tar);
    };

    CITY_AVENUES.forEach((coord) => {
      addRoadStrip(ROAD_LEN, ROAD_WIDTH, 0, coord);
      addRoadStrip(ROAD_WIDTH, ROAD_LEN, coord, 0);
    });

    // Double yellow centerlines + dashed white lane edge guides outside intersections
    const isNearIntersection = (val) =>
      CITY_AVENUES.some((av) => Math.abs(val - av) < 5.0);

    CITY_AVENUES.forEach((av) => {
      for (let pos = -64; pos <= 64; pos += 4.0) {
        if (isNearIntersection(pos)) continue;
        // East-West double yellow center
        const y1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.03, 0.14), yellowLineMat);
        y1.position.set(pos, 0.37, av - 0.16);
        const y2 = y1.clone();
        y2.position.z = av + 0.16;
        // North-South double yellow center
        const y3 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 2.8), yellowLineMat);
        y3.position.set(av - 0.16, 0.37, pos);
        const y4 = y3.clone();
        y4.position.x = av + 0.16;
        cityRoot.add(y1, y2, y3, y4);
      }
    });

    // Crisp intersection box asphalt overlays + zebra crosswalks + stop lines
    CITY_AVENUES.forEach((ix) => {
      CITY_AVENUES.forEach((iz) => {
        const junc = new THREE.Mesh(
          new THREE.BoxGeometry(ROAD_WIDTH + 0.2, 0.15, ROAD_WIDTH + 0.2),
          mats.asphalt
        );
        junc.position.set(ix, 0.295, iz);
        cityRoot.add(junc);

        // Zebra crosswalks on all 4 approaches
        for (let s = -2.4; s <= 2.4; s += 1.2) {
          const zN = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 1.5), mats.roadLine);
          zN.position.set(ix + s, 0.375, iz - 4.4);
          const zS = zN.clone();
          zS.position.z = iz + 4.4;
          const zW = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.03, 0.5), mats.roadLine);
          zW.position.set(ix - 4.4, 0.375, iz + s);
          const zE = zW.clone();
          zE.position.x = ix + 4.4;
          cityRoot.add(zN, zS, zW, zE);
        }
        // White stop lines right before crosswalks (right-hand approach)
        const stopW = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 2.9), mats.roadLine);
        stopW.position.set(ix - 5.5, 0.375, iz + LANE_OFFSET);
        const stopE = stopW.clone();
        stopE.position.set(ix + 5.5, 0.375, iz - LANE_OFFSET);
        const stopN = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.03, 0.28), mats.roadLine);
        stopN.position.set(ix - LANE_OFFSET, 0.375, iz - 5.5);
        const stopS = stopN.clone();
        stopS.position.set(ix + LANE_OFFSET, 0.375, iz + 5.5);
        cityRoot.add(stopW, stopE, stopN, stopS);
      });
    });

    // Clean sidewalk plot pad strictly inside each 19.2×19.2 block (zero road touch!)
    CITY_OBJECTS.forEach((obj) => {
      if (!obj.pos) return;
      const [fx, fz] = obj.footprint || [13, 12];
      const padW = Math.min(17.6, fx + 2.4);
      const padD = Math.min(17.6, fz + 2.4);
      const pad = new THREE.Mesh(
        new RoundedBoxGeometry(padW, 0.18, padD, 2, 0.25),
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

    // 4. City Building Procedural Builders — EVERY Shop & Building has Distinct Architecture!
    const clickableBuildings = [];
    const labelSprites = [];
    animatedRefs.current.highlightBuildings = [];
    animatedRefs.current.highlightVehicles = [];
    animatedRefs.current.fountainRings = [];
    animatedRefs.current.signalGroups = { ns: { r: [], y: [], g: [] }, ew: { r: [], y: [], g: [] } };

    const addFloatingSign = (group, obj, topY) => {
      const sprite = createLabelSprite(obj.shortLabel || obj.name, obj.icon, "#ffffff", obj.badgeColor);
      sprite.position.set(0, topY + 2.2, 0);
      sprite.userData.baseY = topY + 2.2;
      sprite.userData.baseScaleX = 8.2;
      sprite.userData.baseScaleY = 2.15;
      sprite.userData.cityObject = obj;
      group.add(sprite);
      labelSprites.push(sprite);
      return sprite;
    };

    const addWindowGrid = (parent, w, h, d, floors, cols, mat, startY = 1.6) => {
      for (let f = 0; f < floors; f += 1) {
        const y = startY + f * (h / Math.max(1, floors));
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
      const baseMat = new THREE.MeshStandardMaterial({ color: obj.color, roughness: 0.56 });
      const accMat = new THREE.MeshStandardMaterial({ color: obj.accentColor, roughness: 0.42 });
      const blinkMats = [baseMat, accMat];
      let heightTop = 6;

      switch (obj.archetype) {
        case "clock_plaza": {
          // FIXED Grand Octagonal Fountain Plaza & 4-Faced Illuminated Clocktower
          const terrace = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.6, 0.45, 8), mats.creamWall);
          terrace.rotation.y = Math.PI / 8;
          terrace.position.y = 0.45;
          terrace.receiveShadow = true;

          const basinRim = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 0.65, 16), mats.slateWall);
          basinRim.position.y = 0.85;
          const water = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 4.9, 0.25, 16), mats.waterMat);
          water.position.y = 1.1;

          // Subtle animated water fountain rings
          for (let r = 0; r < 2; r += 1) {
            const spray = new THREE.Mesh(
              new THREE.RingGeometry(1.8 + r * 0.9, 2.05 + r * 0.9, 32),
              new THREE.MeshBasicMaterial({ color: "#e0f2fe", side: THREE.DoubleSide, transparent: true, opacity: 0.7 })
            );
            spray.rotation.x = -Math.PI / 2;
            spray.position.y = 1.28;
            spray.userData.phase = r * 1.4;
            animatedRefs.current.fountainRings.push(spray);
            g.add(spray);
          }

          // Classical stepped stone plinth
          const pedestal = new THREE.Mesh(new RoundedBoxGeometry(4.2, 1.8, 4.2, 2, 0.16), mats.creamWall);
          pedestal.position.y = 2.0;
          pedestal.castShadow = true;
          const shaft = new THREE.Mesh(new RoundedBoxGeometry(3.0, 8.0, 3.0, 3, 0.18), mats.creamWall);
          shaft.position.y = 6.6;
          shaft.castShadow = true;
          const shaftTrim = new THREE.Mesh(new RoundedBoxGeometry(3.35, 0.55, 3.35, 2, 0.1), baseMat);
          shaftTrim.position.y = 9.2;

          // Vertical recessed emerald pilasters
          [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].forEach(([px, pz]) => {
            const pil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 7.6, 0.42), baseMat);
            pil.position.set(px, 6.4, pz);
            g.add(pil);
          });

          // Belfry / Clock Chamber with 4 outward-facing CanvasTexture Clock Dials
          const clockBox = new THREE.Mesh(new RoundedBoxGeometry(3.9, 3.5, 3.9, 3, 0.18), baseMat);
          clockBox.position.y = 11.2;
          clockBox.castShadow = true;
          const dialGeo = new THREE.CircleGeometry(1.18, 28);
          const dialDirs = [
            { pos: [0, 11.2, 1.98], rot: [0, 0, 0] },
            { pos: [0, 11.2, -1.98], rot: [0, Math.PI, 0] },
            { pos: [1.98, 11.2, 0], rot: [0, Math.PI / 2, 0] },
            { pos: [-1.98, 11.2, 0], rot: [0, -Math.PI / 2, 0] },
          ];
          dialDirs.forEach((d) => {
            const face = new THREE.Mesh(dialGeo, clockFaceMat);
            face.position.set(...d.pos);
            face.rotation.set(...d.rot);
            g.add(face);
          });

          const cornice = new THREE.Mesh(new RoundedBoxGeometry(4.4, 0.55, 4.4, 2, 0.12), mats.goldAccent);
          cornice.position.y = 13.1;
          const copperRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 3.8, 4), baseMat);
          copperRoof.rotation.y = Math.PI / 4;
          copperRoof.position.y = 15.25;
          copperRoof.castShadow = true;
          const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, 2.2, 10), mats.goldAccent);
          finial.position.y = 17.8;
          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 14), streetBulbMat);
          beacon.position.y = 19.1;
          animatedRefs.current.beacons.push(beacon);

          // 4 Plaza corner bollard lamps
          [[-6.2, -6.2], [6.2, -6.2], [-6.2, 6.2], [6.2, 6.2]].forEach(([bx, bz]) => {
            const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 8), darkPoleMat);
            bPost.position.set(bx, 1.2, bz);
            const bGlow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), streetBulbMat);
            bGlow.position.set(bx, 2.05, bz);
            g.add(bPost, bGlow);
          });

          g.add(terrace, basinRim, water, pedestal, shaft, shaftTrim, clockBox, cornice, copperRoof, finial, beacon);
          heightTop = 19.8;
          break;
        }

        case "shopping_mall": {
          // Grand Multi-Tier Shopping Mall Complex w/ Curved Glass Atrium & Dome Skylight
          const podium = new THREE.Mesh(new RoundedBoxGeometry(14.2, 4.6, 12.2, 3, 0.3), mats.creamWall);
          podium.position.y = 2.5;
          podium.castShadow = true;
          const glassAtrium = new THREE.Mesh(new RoundedBoxGeometry(8.8, 7.6, 9.6, 3, 0.4), mats.glassFacade);
          glassAtrium.position.set(0, 6.4, 0.2);
          glassAtrium.castShadow = true;
          const upperWingL = new THREE.Mesh(new RoundedBoxGeometry(4.2, 8.2, 9.0, 2, 0.25), baseMat);
          upperWingL.position.set(-4.8, 6.6, -0.5);
          upperWingL.castShadow = true;
          const upperWingR = new THREE.Mesh(new RoundedBoxGeometry(4.2, 6.8, 9.0, 2, 0.25), mats.slateWall);
          upperWingR.position.set(4.8, 5.9, -0.5);
          upperWingR.castShadow = true;
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(3.8, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: "#7dd3fc", transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.5 })
          );
          dome.position.set(0, 10.2, 0.2);
          const fascia = new THREE.Mesh(new RoundedBoxGeometry(14.6, 0.85, 12.6, 2, 0.14), accMat);
          fascia.position.y = 4.9;
          const entranceCanopy = new THREE.Mesh(new RoundedBoxGeometry(6.6, 0.42, 2.8, 2, 0.1), baseMat);
          entranceCanopy.position.set(0, 2.8, 6.4);
          g.add(podium, glassAtrium, upperWingL, upperWingR, dome, fascia, entranceCanopy);
          addWindowGrid(g, 13.8, 3.2, 12.2, 1, 5, winMatCyan, 1.4);
          heightTop = 14.3;
          break;
        }

        case "fashion_shop": {
          // Luxury Parisian Boutique w/ Curved Mansard Roof & Colonnade
          const base = new THREE.Mesh(new RoundedBoxGeometry(11.6, 6.4, 9.4, 3, 0.25), mats.creamWall);
          base.position.y = 3.4;
          base.castShadow = true;
          const mansard = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 7.6, 3.0, 4), baseMat);
          mansard.rotation.y = Math.PI / 4;
          mansard.scale.set(1.06, 1, 0.86);
          mansard.position.y = 8.0;
          mansard.castShadow = true;
          const crest = new THREE.Mesh(new RoundedBoxGeometry(6.8, 0.45, 4.8, 2, 0.1), mats.goldAccent);
          crest.position.y = 9.6;
          for (let c = -4.2; c <= 4.2; c += 2.8) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 6.2, 12), accMat);
            col.position.set(c, 3.3, 4.85);
            g.add(col);
          }
          const canopy = new THREE.Mesh(new RoundedBoxGeometry(9.6, 0.35, 1.8, 2, 0.08), baseMat);
          canopy.position.set(0, 3.1, 5.4);
          canopy.rotation.x = 0.22;
          g.add(base, mansard, crest, canopy);
          addWindowGrid(g, 11.4, 4.8, 9.4, 2, 4, winMatWarm, 1.7);
          heightTop = 10.6;
          break;
        }

        case "furniture_shop": {
          // Cantilevered Modern Timber-Louver Glass Showroom Gallery
          const ground = new THREE.Mesh(new RoundedBoxGeometry(10.8, 4.0, 9.2, 2, 0.2), mats.glassFacade);
          ground.position.y = 2.2;
          ground.castShadow = true;
          const upper = new THREE.Mesh(new RoundedBoxGeometry(13.2, 4.6, 10.2, 3, 0.25), warmTimberMat);
          upper.position.set(0, 6.3, 0.6);
          upper.castShadow = true;
          // Architectural vertical timber louver fins
          for (let lx = -5.6; lx <= 5.6; lx += 1.4) {
            const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.4, 0.6), accMat);
            fin.position.set(lx, 6.3, 5.8);
            g.add(fin);
          }
          const deck = new THREE.Mesh(new RoundedBoxGeometry(13.4, 0.35, 10.4, 2, 0.08), baseMat);
          deck.position.set(0, 8.75, 0.6);
          const skylight = new THREE.Mesh(new RoundedBoxGeometry(6.2, 1.1, 4.4, 2, 0.14), mats.glassFacade);
          skylight.position.set(-1.5, 9.4, 0.2);
          g.add(ground, upper, deck, skylight);
          heightTop = 10.5;
          break;
        }

        case "grocery_shop": {
          // Corner Market Arcade w/ Alternating Striped Awnings & Clerestory Roof
          const main = new THREE.Mesh(new RoundedBoxGeometry(11.8, 5.4, 9.8, 2, 0.25), mats.creamWall);
          main.position.y = 2.9;
          main.castShadow = true;
          const clerestory = new THREE.Mesh(new RoundedBoxGeometry(8.2, 2.2, 6.0, 2, 0.2), baseMat);
          clerestory.position.y = 6.5;
          clerestory.castShadow = true;
          const roofTrim = new THREE.Mesh(new RoundedBoxGeometry(8.6, 0.35, 6.4, 2, 0.08), accMat);
          roofTrim.position.y = 7.75;
          // Alternating green & cream striped market awning bays
          for (let i = 0; i < 6; i += 1) {
            const stripe = new THREE.Mesh(
              new THREE.BoxGeometry(1.75, 0.25, 2.2),
              i % 2 === 0 ? baseMat : mats.creamWall
            );
            stripe.position.set(-4.4 + i * 1.76, 3.0, 5.6);
            stripe.rotation.x = 0.28;
            g.add(stripe);
          }
          // Outdoor produce crates
          for (let cx = -3.6; cx <= 3.6; cx += 2.4) {
            const crate = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.65, 1.0, 2, 0.06), warmTimberMat);
            crate.position.set(cx, 0.7, 5.8);
            g.add(crate);
          }
          g.add(main, clerestory, roofTrim);
          addWindowGrid(g, 11.4, 2.6, 9.8, 1, 4, winMatWarm, 1.4);
          heightTop = 8.8;
          break;
        }

        case "restaurant_shop": {
          // Terraced Rooftop Bistro w/ Pergola & Outdoor Patio Umbrellas
          const lower = new THREE.Mesh(new RoundedBoxGeometry(12.2, 4.4, 10.6, 2, 0.25), baseMat);
          lower.position.y = 2.4;
          lower.castShadow = true;
          const upper = new THREE.Mesh(new RoundedBoxGeometry(8.4, 3.8, 7.2, 2, 0.2), mats.warmWall);
          upper.position.set(-1.6, 6.3, -1.2);
          upper.castShadow = true;
          const rail = new THREE.Mesh(new RoundedBoxGeometry(12.4, 0.7, 10.8, 2, 0.1), mats.creamWall);
          rail.position.y = 4.95;
          // Rooftop patio umbrellas on open terrace!
          [[3.8, 2.4], [3.8, -2.0]].forEach(([ux, uz]) => {
            const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 8), darkPoleMat);
            uPole.position.set(ux, 5.7, uz);
            const uTop = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.85, 8), accMat);
            uTop.position.set(ux, 7.1, uz);
            g.add(uPole, uTop);
          });
          // Cozy timber rooftop pergola
          const perg = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.26, 5.2), warmTimberMat);
          perg.position.set(-1.6, 9.6, -1.2);
          g.add(lower, upper, rail, perg);
          addWindowGrid(g, 11.8, 2.8, 10.6, 1, 4, winMatWarm, 1.4);
          heightTop = 10.4;
          break;
        }

        case "book_shop": {
          // Classical Pillared Library & Giant Stacked 3D Books Sculpture
          const hall = new THREE.Mesh(new RoundedBoxGeometry(11.6, 6.8, 9.4, 2, 0.2), mats.creamWall);
          hall.position.y = 3.6;
          hall.castShadow = true;
          const pedRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.6, 4), baseMat);
          pedRoof.rotation.y = Math.PI / 4;
          pedRoof.scale.set(1.12, 1, 0.9);
          pedRoof.position.y = 8.2;
          // Entrance colonnade
          for (let px = -3.8; px <= 3.8; px += 1.9) {
            const pCol = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 5.4, 10), mats.slateWall);
            pCol.position.set(px, 3.0, 5.1);
            g.add(pCol);
          }
          // Stacked giant colorful books sculpture beside roof
          [
            { color: "#7c3aed", y: 7.4, rot: 0.1 },
            { color: "#f59e0b", y: 8.15, rot: -0.18 },
            { color: "#0284c7", y: 8.9, rot: 0.08 },
          ].forEach((bk) => {
            const book = new THREE.Mesh(
              new RoundedBoxGeometry(3.4, 0.68, 2.2, 2, 0.08),
              new THREE.MeshStandardMaterial({ color: bk.color, roughness: 0.55 })
            );
            book.position.set(3.2, bk.y, 1.4);
            book.rotation.y = bk.rot;
            g.add(book);
          });
          g.add(hall, pedRoof);
          addWindowGrid(g, 11.2, 4.4, 9.4, 2, 4, winMatWarm, 1.8);
          heightTop = 10.3;
          break;
        }

        case "appliances_shop": {
          // Industrial-Chic Sawtooth-Roof Shopping Complex & Loading Bay
          const complex = new THREE.Mesh(new RoundedBoxGeometry(12.8, 5.6, 10.8, 2, 0.25), mats.slateWall);
          complex.position.y = 3.0;
          complex.castShadow = true;
          const banner = new THREE.Mesh(new RoundedBoxGeometry(13.1, 1.1, 11.1, 2, 0.12), baseMat);
          banner.position.y = 5.95;
          // 3 angled sawtooth skylight bays on the roof
          for (let sx = -3.8; sx <= 3.8; sx += 3.8) {
            const tooth = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 9.6, 3), accMat);
            tooth.rotation.x = Math.PI / 2;
            tooth.rotation.z = 0.28;
            tooth.position.set(sx, 7.1, 0);
            g.add(tooth);
          }
          const rollerDoor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.0, 0.2), mats.darkGlass);
          rollerDoor.position.set(-3.4, 1.8, 5.45);
          const entranceBox = new THREE.Mesh(new RoundedBoxGeometry(4.4, 3.2, 1.4, 2, 0.1), mats.glassFacade);
          entranceBox.position.set(2.8, 1.9, 5.6);
          g.add(complex, banner, rollerDoor, entranceBox);
          heightTop = 9.2;
          break;
        }

        case "pet_shop": {
          // Arched Glass Conservatory Greenhouse & Garden Deck
          const timberBase = new THREE.Mesh(new RoundedBoxGeometry(11.6, 2.4, 9.4, 2, 0.2), warmTimberMat);
          timberBase.position.y = 1.4;
          timberBase.castShadow = true;
          const glassVault = new THREE.Mesh(
            new THREE.CylinderGeometry(4.6, 4.6, 11.0, 20, 1, false, 0, Math.PI),
            new THREE.MeshStandardMaterial({ color: "#bbf7d0", transparent: true, opacity: 0.72, roughness: 0.14, metalness: 0.3 })
          );
          glassVault.rotation.z = Math.PI / 2;
          glassVault.position.y = 2.6;
          // Decorative curved greenhouse ribs
          for (let rx = -4.8; rx <= 4.8; rx += 2.4) {
            const rib = new THREE.Mesh(new THREE.TorusGeometry(4.65, 0.16, 8, 20, Math.PI), baseMat);
            rib.rotation.y = Math.PI / 2;
            rib.position.set(rx, 2.6, 0);
            g.add(rib);
          }
          const hedge1 = new THREE.Mesh(new RoundedBoxGeometry(3.2, 1.1, 1.2, 2, 0.2), mats.treeGreen2);
          hedge1.position.set(-3.6, 0.85, 5.2);
          const hedge2 = hedge1.clone();
          hedge2.position.x = 3.6;
          g.add(timberBase, glassVault, hedge1, hedge2);
          heightTop = 8.4;
          break;
        }

        case "salon_studio": {
          // Sculptural Curved Oval White & Rose Spa Pavilion
          const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 3.8, 24), mats.creamWall);
          tier1.scale.set(1.06, 1, 0.82);
          tier1.position.y = 2.1;
          tier1.castShadow = true;
          const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(5.72, 5.72, 1.1, 24), baseMat);
          ribbon.scale.set(1.06, 1, 0.82);
          ribbon.position.y = 4.1;
          const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(4.1, 4.4, 3.2, 24), accMat);
          tier2.scale.set(1.06, 1, 0.82);
          tier2.position.y = 6.1;
          tier2.castShadow = true;
          const lotus = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.3, 1.4, 12), baseMat);
          lotus.position.y = 8.3;
          g.add(tier1, ribbon, tier2, lotus);
          heightTop = 9.8;
          break;
        }

        case "art_gallery": {
          // Sawtooth Skylight Art Gallery Loft w/ Giant Colorful Canvas Easel
          const loft = new THREE.Mesh(new RoundedBoxGeometry(11.4, 5.6, 9.2, 2, 0.2), mats.creamWall);
          loft.position.y = 3.0;
          loft.castShadow = true;
          const roofBox = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 10.6, 3), baseMat);
          roofBox.rotation.x = Math.PI / 2;
          roofBox.rotation.z = 0.2;
          roofBox.position.y = 6.5;
          const easel = new THREE.Mesh(new RoundedBoxGeometry(4.4, 3.0, 0.3, 2, 0.06), accMat);
          easel.position.set(0, 3.5, 4.9);
          const paintBlob1 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), mats.goldAccent);
          paintBlob1.scale.set(1, 1, 0.28);
          paintBlob1.position.set(-1.1, 3.6, 5.1);
          const paintBlob2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 10), mats.glassFacade);
          paintBlob2.scale.set(1, 1, 0.28);
          paintBlob2.position.set(1.0, 3.3, 5.1);
          g.add(loft, roofBox, easel, paintBlob1, paintBlob2);
          heightTop = 9.4;
          break;
        }

        case "modern_apartment": {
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
          addWindowGrid(t1, 4.4, 16.0, 6.8, 7, 2, winMatCyan, -7.8);
          addWindowGrid(t2, 4.4, 13.0, 6.8, 6, 2, winMatCyan, -6.2);
          g.add(t1, t2, bridge, strip1, helipad);
          heightTop = 21.0;
          break;
        }

        case "glass_skyscraper": {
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
          addWindowGrid(g, 8.2, 15.2, 8.6, 7, 4, winMatCyan, 6.0);
          g.add(podium, midTower, topTier, spire, glowRing);
          heightTop = 31.8;
          break;
        }

        case "modern_commercial": {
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
          const hotel = new THREE.Mesh(new RoundedBoxGeometry(6.2, 13.5, 8.4, 3, 0.3), baseMat);
          hotel.position.set(-2.8, 7.0, 0);
          hotel.castShadow = true;
          // Attach windows locally to `hotel` so they sit flush on its walls (never floating over the dome!)
          addWindowGrid(hotel, 5.4, 10.6, 8.4, 5, 2, winMatWarm, -4.8);
          const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 2.2, 20), mats.creamWall);
          domeBase.position.set(2.8, 1.4, 0.5);
          const domeRoof = new THREE.Mesh(
            new THREE.SphereGeometry(4.1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
            accMat
          );
          domeRoof.position.set(2.8, 2.5, 0.5);
          g.add(hotel, domeBase, domeRoof);
          heightTop = 14.5;
          break;
        }

        case "courtyard_villa": {
          // L-Shaped Courtyard Villa w/ Pool & Hedge
          const wingA = new THREE.Mesh(new RoundedBoxGeometry(9.8, 4.4, 4.6, 2, 0.2), mats.warmWall);
          wingA.position.set(0, 2.4, -2.5);
          wingA.castShadow = true;
          const wingB = new THREE.Mesh(new RoundedBoxGeometry(4.4, 4.4, 5.2, 2, 0.2), mats.warmWall);
          wingB.position.set(-2.7, 2.4, 2.0);
          wingB.castShadow = true;
          const roofA = new THREE.Mesh(new RoundedBoxGeometry(10.2, 0.85, 5.0, 2, 0.12), baseMat);
          roofA.position.set(0, 4.9, -2.5);
          const roofB = new THREE.Mesh(new RoundedBoxGeometry(4.8, 0.85, 5.6, 2, 0.12), baseMat);
          roofB.position.set(-2.7, 4.9, 2.0);
          const pool = new THREE.Mesh(new RoundedBoxGeometry(4.0, 0.18, 3.8, 2, 0.08), mats.waterMat);
          pool.position.set(2.4, 0.45, 2.2);
          const hedge = new THREE.Mesh(new RoundedBoxGeometry(10.0, 0.9, 0.5, 2, 0.16), accMat);
          hedge.position.set(0, 0.78, 5.0);
          g.add(wingA, wingB, roofA, roofB, pool, hedge);
          heightTop = 6.8;
          break;
        }

        case "modern_duplex": {
          // Flat-Roof Cantilevered Modern Duplex w/ Solar Panels
          const d1 = new THREE.Mesh(new RoundedBoxGeometry(10.2, 3.2, 7.6, 2, 0.18), mats.creamWall);
          d1.position.y = 1.9;
          d1.castShadow = true;
          const d2 = new THREE.Mesh(new RoundedBoxGeometry(11.0, 3.4, 6.2, 2, 0.2), baseMat);
          d2.position.set(0.4, 5.1, -0.5);
          d2.castShadow = true;
          const terrace = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.3, 8.2), accMat);
          terrace.position.set(0, 3.6, 0);
          const solar1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 2.0), mats.darkGlass);
          solar1.position.set(-2.0, 7.2, -0.6);
          solar1.rotation.x = 0.25;
          const solar2 = solar1.clone();
          solar2.position.x = 2.0;
          g.add(d1, d2, terrace, solar1, solar2);
          addWindowGrid(g, 9.8, 2.6, 7.6, 1, 3, winMatCyan, 1.8);
          heightTop = 8.4;
          break;
        }

        case "family_house": {
          const houseBody = new THREE.Mesh(new RoundedBoxGeometry(8.6, 4.8, 7.2, 3, 0.25), mats.warmWall);
          houseBody.position.y = 2.6;
          houseBody.castShadow = true;
          const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3.4, 4), baseMat);
          roof.rotation.y = Math.PI / 4;
          roof.position.y = 6.5;
          roof.castShadow = true;
          const door = new THREE.Mesh(new RoundedBoxGeometry(1.5, 2.4, 0.2, 2, 0.05), baseMat);
          door.position.set(0, 1.5, 3.65);
          const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.9), mats.creamWall);
          chimney.position.set(2.3, 6.8, -1.3);
          const fenceF = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.85, 0.25), accMat);
          fenceF.position.set(0, 0.7, 5.0);
          g.add(houseBody, roof, door, chimney, fenceF);
          addWindowGrid(g, 8.6, 3.2, 7.2, 1, 3, winMatWarm);
          heightTop = 8.6;
          break;
        }

        case "auto_service": {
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
          liftCar.position.set(2.8, 3.4, 5.6);
          const liftCols = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, 0.35), mats.goldAccent);
          liftCols.position.set(2.8, 1.8, 5.6);
          g.add(hall, stripe, bay1, bay2, roofTire, liftCar, liftCols);
          heightTop = 9.8;
          break;
        }

        case "pharmacy_clinic": {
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

        case "repair_center":
        default: {
          const depot = new THREE.Mesh(new RoundedBoxGeometry(10.6, 6.0, 8.6, 3, 0.25), baseMat);
          depot.position.y = 3.2;
          depot.castShadow = true;
          const acSign = new THREE.Mesh(new RoundedBoxGeometry(10.8, 0.85, 8.8, 2, 0.1), accMat);
          acSign.position.y = 6.2;
          const wrenchShaft = new THREE.Mesh(new RoundedBoxGeometry(4.2, 0.7, 0.6, 2, 0.1), mats.metalSilver);
          wrenchShaft.position.set(0, 7.6, 0);
          wrenchShaft.rotation.z = 0.25;
          animatedRefs.current.spinners.push(wrenchShaft);
          g.add(depot, acSign, wrenchShaft);
          addWindowGrid(g, 10.4, 4.2, 8.6, 2, 3, winMatCyan);
          heightTop = 9.0;
        }
      }

      // Per-building blinking highlight ring (visible when matched by top-left filter/search!)
      const bRadius = obj.footprint ? Math.max(...obj.footprint) * 0.56 : 7.0;
      const blinkMat = new THREE.MeshBasicMaterial({
        color: "#d2f36b",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const blinkRing = new THREE.Mesh(new THREE.RingGeometry(bRadius, bRadius + 1.05, 40), blinkMat);
      blinkRing.rotation.x = -Math.PI / 2;
      blinkRing.position.y = 0.42;
      blinkRing.visible = false;
      g.add(blinkRing);

      g.position.set(obj.pos[0], 0, obj.pos[1]);
      g.userData.cityObject = obj;
      clickableBuildings.push(g);
      cityRoot.add(g);
      const labelSprite = addFloatingSign(g, obj, heightTop);
      animatedRefs.current.highlightBuildings.push({
        id: obj.id,
        blinkRing,
        blinkMat,
        mats: blinkMats,
        labelSprite,
      });
    };

    CITY_OBJECTS.forEach(buildCityStructure);

    // 5. Three Scenic Corner Mini-Parks (strictly inside unused block plots — ZERO trees on roads!)
    const parkPlots = [
      [-56, -56],
      [56, -56],
      [-56, 56],
    ];
    parkPlots.forEach(([px, pz]) => {
      const pPad = new THREE.Mesh(new RoundedBoxGeometry(16.6, 0.2, 16.6, 2, 0.35), mats.treeGreen2);
      pPad.position.set(px, 0.26, pz);
      pPad.receiveShadow = true;
      cityRoot.add(pPad);

      const pathX = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.08, 2.0), mats.sidewalk);
      pathX.position.set(px, 0.36, pz);
      const pathZ = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 15.6), mats.sidewalk);
      pathZ.position.set(px, 0.36, pz);
      const pond = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 0.16, 20), mats.waterMat);
      pond.position.set(px, 0.39, pz);
      cityRoot.add(pathX, pathZ, pond);

      [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]].forEach(([ox, oz], idx) => {
        const tGroup = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 2.4, 8), mats.trunk);
        trunk.position.y = 1.4;
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.7, 1),
          idx % 2 === 0 ? mats.treeGreen1 : mats.treeGreen2
        );
        crown.position.y = 3.4;
        crown.castShadow = true;
        tGroup.add(trunk, crown);
        tGroup.position.set(px + ox, 0.32, pz + oz);
        cityRoot.add(tGroup);
      });
    });

    // Neat Perimeter Lawn Trees strictly outside the road network (±69.5)
    [-56, -28, 0, 28, 56].forEach((coord, i) => {
      [[coord, -70], [coord, 70], [-70, coord], [70, coord]].forEach(([tx, tz], j) => {
        const tGroup = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.1, 8), mats.trunk);
        trunk.position.y = 1.25;
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.45, 1),
          (i + j) % 2 === 0 ? mats.treeGreen1 : mats.treeGreen2
        );
        crown.position.y = 2.9;
        crown.castShadow = true;
        tGroup.add(trunk, crown);
        tGroup.position.set(tx, 0.25, tz);
        cityRoot.add(tGroup);
      });
    });

    // 5B. Realistic Overhanging Sidewalk Streetlights along every boulevard!
    const lampOffsets = [-28, 0, 28];
    CITY_AVENUES.forEach((av) => {
      lampOffsets.forEach((pos) => {
        // North/South boulevard lamp pairs
        const addLamp = (lx, lz, armRotY) => {
          const lg = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 4.9, 8), darkPoleMat);
          pole.position.y = 2.65;
          const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.12), darkPoleMat);
          arm.position.set(0.55, 5.05, 0);
          const hood = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.28), darkPoleMat);
          hood.position.set(1.0, 4.98, 0);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), streetBulbMat);
          bulb.position.set(1.0, 4.86, 0);
          lg.add(pole, arm, hood, bulb);
          lg.position.set(lx, 0.25, lz);
          lg.rotation.y = armRotY;
          cityRoot.add(lg);
        };
        addLamp(pos, av - 4.45, -Math.PI / 2);
        addLamp(pos, av + 4.45, Math.PI / 2);
        addLamp(av - 4.45, pos, 0);
        addLamp(av + 4.45, pos, Math.PI);
      });
    });

    // 5C. Working 4-Way Traffic Signals at ALL 16 Intersections (Red / Yellow / Green)
    const addSignalHead = (parent, offsetX, offsetZ, rotY, axisKey) => {
      const box = new THREE.Mesh(new RoundedBoxGeometry(0.58, 1.55, 0.42, 2, 0.06), darkPoleMat);
      box.position.set(offsetX, 4.5, offsetZ);
      box.rotation.y = rotY;
      parent.add(box);

      const lensGeo = new THREE.SphereGeometry(0.16, 10, 10);
      const rMat = new THREE.MeshStandardMaterial({ color: "#450a0a", emissive: "#ef4444", emissiveIntensity: 0.1 });
      const yMat = new THREE.MeshStandardMaterial({ color: "#451a03", emissive: "#f59e0b", emissiveIntensity: 0.1 });
      const gMat = new THREE.MeshStandardMaterial({ color: "#052e16", emissive: "#22c55e", emissiveIntensity: 0.1 });

      const rMesh = new THREE.Mesh(lensGeo, rMat);
      const yMesh = new THREE.Mesh(lensGeo, yMat);
      const gMesh = new THREE.Mesh(lensGeo, gMat);
      rMesh.position.set(0, 0.45, 0.21);
      yMesh.position.set(0, 0, 0.21);
      gMesh.position.set(0, -0.45, 0.21);
      box.add(rMesh, yMesh, gMesh);

      animatedRefs.current.signalGroups[axisKey].r.push(rMat);
      animatedRefs.current.signalGroups[axisKey].y.push(yMat);
      animatedRefs.current.signalGroups[axisKey].g.push(gMat);
    };

    CITY_AVENUES.forEach((ix) => {
      CITY_AVENUES.forEach((iz) => {
        const sigGroup = new THREE.Group();
        sigGroup.position.set(ix, 0.25, iz);
        // Place corner signal poles cleanly on diagonal sidewalk corners
        [
          { px: 4.35, pz: 4.35, rot: 0, axis: "ns" },
          { px: -4.35, pz: -4.35, rot: Math.PI, axis: "ns" },
          { px: -4.35, pz: 4.35, rot: -Math.PI / 2, axis: "ew" },
          { px: 4.35, pz: -4.35, rot: Math.PI / 2, axis: "ew" },
        ].forEach((c) => {
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 5.2, 8), darkPoleMat);
          mast.position.set(c.px, 2.6, c.pz);
          sigGroup.add(mast);
          addSignalHead(sigGroup, c.px, c.pz, c.rot, c.axis);
        });
        cityRoot.add(sigGroup);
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

      const addVehicleLights = (halfW, frontZ, rearZ, y = 0.55, isSingleHead = false) => {
        if (isSingleHead) {
          const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.1), mats.headlightGlow);
          hl.position.set(0, y, frontZ);
          const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.1), mats.taillightGlow);
          tl.position.set(0, y, rearZ);
          g.add(hl, tl);
        } else {
          [-halfW, halfW].forEach((lx) => {
            const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.1), mats.headlightGlow);
            hl.position.set(lx, y, frontZ);
            const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.1), mats.taillightGlow);
            tl.position.set(lx, y, rearZ);
            g.add(hl, tl);
          });
        }
        // Soft forward ground light cone visible during Sunset / Night
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(isSingleHead ? 1.5 : 2.6, 4.4), mats.headlightBeam);
        beam.rotation.x = -Math.PI / 2;
        beam.position.set(0, 0.06, frontZ + 2.2);
        g.add(beam);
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
        addVehicleLights(0, 0.9, -0.9, 0.62, true);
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
        addVehicleLights(0.68, isBus ? 2.52 : 2.42, isBus ? -2.68 : -2.08, 0.62, false);
        g.add(cargo, cab);
      } else if (veh.vehicleKind === "cng") {
        const chassis = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.55, 2.2, 3, 0.14), mats.emeraldAccent);
        chassis.position.y = 0.48;
        const canopy = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.85, 1.5, 3, 0.14), mats.goldAccent);
        canopy.position.set(0, 1.12, -0.2);
        addWheel(0, 0.85, 0.24);
        addWheel(-0.68, -0.65, 0.24);
        addWheel(0.68, -0.65, 0.24);
        addVehicleLights(0.42, 1.12, -1.12, 0.5, false);
        g.add(chassis, canopy);
      } else {
        // Sleek City Sedan
        const body = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.65, 3.0, 4, 0.18), bodyMat);
        body.position.y = 0.55;
        body.castShadow = true;
        const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.54, 1.7, 4, 0.14), mats.darkGlass);
        cabin.position.set(0, 1.04, -0.15);
        addWheel(-0.82, 0.9, 0.28);
        addWheel(0.82, 0.9, 0.28);
        addWheel(-0.82, -0.9, 0.28);
        addWheel(0.82, -0.9, 0.28);
        addVehicleLights(0.5, 1.52, -1.52, 0.55, false);
        g.add(body, cabin);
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

      // Per-vehicle blinking ring when matched by top-left filter/search
      const vBlinkMat = new THREE.MeshBasicMaterial({
        color: "#d2f36b",
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const vBlinkRing = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.85, 28), vBlinkMat);
      vBlinkRing.rotation.x = -Math.PI / 2;
      vBlinkRing.position.y = 0.08;
      vBlinkRing.visible = false;
      g.add(vBlinkRing);

      g.userData.cityObject = { ...veh, districtFilter: "vehicle", buildingType: veh.vehicleKind.toUpperCase() };
      animatedRefs.current.highlightVehicles.push({
        id: veh.id,
        blinkRing: vBlinkRing,
        blinkMat: vBlinkMat,
        bodyMat,
      });
      return { mesh: g, wheels, veh, curSpeed: veh.speed };
    };

    animatedRefs.current.vehicleLightMats = vehicleLightMatsRef;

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

      // 1. Update 4-Way Intersection Traffic Signals (Red -> Yellow -> Green cycle)
      const phase = getSignalPhase(elapsed);
      const sg = animatedRefs.current.signalGroups;
      const setLens = (matsArr, on) => {
        for (let i = 0; i < matsArr.length; i += 1) {
          matsArr[i].emissiveIntensity = on ? 2.4 : 0.06;
        }
      };
      setLens(sg.ns.r, phase.ns === "red");
      setLens(sg.ns.y, phase.ns === "yellow");
      setLens(sg.ns.g, phase.ns === "green");
      setLens(sg.ew.r, phase.ew === "red");
      setLens(sg.ew.y, phase.ew === "yellow");
      setLens(sg.ew.g, phase.ew === "green");

      // 2. Animate rule-following vehicles (right-hand lanes + signal stops + safe spacing)
      const spd = trafficSpeedRef.current;
      const fleet = animatedRefs.current.vehicles;
      for (let i = 0; i < fleet.length; i += 1) {
        const entry = fleet[i];
        const pt = getBoulevardTrackPoint(entry.veh.lane, entry.veh.progress);
        const travelLight = pt.axis === "ns" ? phase.ns : phase.ew;

        let targetSpeed = entry.veh.speed * spd;

        if (spd > 0) {
          // A) Obey red/yellow signals cleanly BEFORE the intersection stop line
          if (travelLight !== "green") {
            const coord = pt.axis === "ew" ? pt.x : pt.z;
            for (let k = 0; k < CITY_AVENUES.length; k += 1) {
              const av = CITY_AVENUES[k];
              const stopLine = av - pt.dir * 6.0;
              const distToStop = (stopLine - coord) * pt.dir;
              // Only brake if approaching the stop line on the outer side (not already inside intersection)
              if (distToStop >= -0.4 && distToStop <= 5.2 && Math.abs(pt.axis === "ew" ? pt.z : pt.x) > 0) {
                if (distToStop < 1.2) {
                  targetSpeed = 0;
                } else {
                  targetSpeed = Math.min(targetSpeed, entry.veh.speed * spd * ((distToStop - 0.8) / 4.4));
                }
                break;
              }
            }
          }

          // B) Maintain safe following distance behind any vehicle ahead in the same lane
          const minArcGap = entry.veh.vehicleKind === "bus" || entry.veh.vehicleKind === "truck" ? 11.5 : entry.veh.vehicleKind === "bike" ? 7.2 : 9.0;
          for (let j = 0; j < fleet.length; j += 1) {
            if (i === j) continue;
            const other = fleet[j];
            if (other.veh.lane !== entry.veh.lane) continue;
            let dtFrac = (other.veh.progress - entry.veh.progress) % 1;
            if (dtFrac < 0) dtFrac += 1;
            const arcGap = dtFrac * pt.perimeter;
            if (arcGap > 0 && arcGap < minArcGap) {
              targetSpeed = 0;
              break;
            }
            if (arcGap >= minArcGap && arcGap < minArcGap + 4.5) {
              targetSpeed = Math.min(targetSpeed, entry.veh.speed * spd * ((arcGap - minArcGap) / 4.5));
            }
          }

          // Smooth accel/decel for realistic relaxed driving
          entry.curSpeed += (targetSpeed - entry.curSpeed) * Math.min(1, delta * 6.5);
          entry.veh.progress = (entry.veh.progress + entry.curSpeed * delta) % 1;
        }

        const nextPt = getBoulevardTrackPoint(entry.veh.lane, entry.veh.progress);
        entry.mesh.position.set(nextPt.x, roadY, nextPt.z);
        entry.mesh.rotation.y = nextPt.heading;
        if (spd > 0 && entry.curSpeed > 0.001) {
          entry.wheels.forEach((w) => {
            w.rotation.x += delta * 12 * (entry.curSpeed / entry.veh.speed);
          });
        }
      }

      // 3. Filter / Search Blinking Highlight Effect across Buildings AND Related Vehicles
      const { hasFilter, matchingIds } = activeFilterRef.current;
      const blinkPulse = 0.5 + 0.5 * Math.sin(elapsed * 7.5);
      animatedRefs.current.highlightBuildings.forEach((hb) => {
        const matched = hasFilter && matchingIds.has(hb.id);
        if (matched) {
          hb.blinkRing.visible = true;
          const sc = 1.0 + blinkPulse * 0.14;
          hb.blinkRing.scale.set(sc, sc, 1);
          hb.blinkMat.opacity = 0.35 + blinkPulse * 0.65;
          hb.blinkMat.color.setHex(blinkPulse > 0.5 ? 0xd2f36b : 0x10b981);
          hb.mats.forEach((m) => {
            m.emissive.setHex(0x10b981);
            m.emissiveIntensity = 0.1 + blinkPulse * 0.48;
          });
          hb.labelSprite.material.opacity = 1;
          const ls = 1.0 + blinkPulse * 0.12;
          hb.labelSprite.scale.set(hb.labelSprite.userData.baseScaleX * ls, hb.labelSprite.userData.baseScaleY * ls, 1);
        } else {
          hb.blinkRing.visible = false;
          hb.mats.forEach((m) => {
            m.emissiveIntensity = 0;
          });
          hb.labelSprite.material.opacity = hasFilter ? 0.25 : 1;
          hb.labelSprite.scale.set(hb.labelSprite.userData.baseScaleX, hb.labelSprite.userData.baseScaleY, 1);
        }
      });

      animatedRefs.current.highlightVehicles.forEach((hv) => {
        const matched = hasFilter && matchingIds.has(hv.id);
        if (matched) {
          hv.blinkRing.visible = true;
          const sc = 1.0 + blinkPulse * 0.28;
          hv.blinkRing.scale.set(sc, sc, 1);
          hv.blinkMat.opacity = 0.4 + blinkPulse * 0.6;
          hv.blinkMat.color.setHex(blinkPulse > 0.5 ? 0xfacc15 : 0x22c55e);
          hv.bodyMat.emissive.setHex(0xfde047);
          hv.bodyMat.emissiveIntensity = 0.15 + blinkPulse * 0.55;
        } else {
          hv.blinkRing.visible = false;
          hv.bodyMat.emissiveIntensity = 0;
        }
      });

      // 4. Fountain animated spray rings in Central Clocktower Plaza
      animatedRefs.current.fountainRings.forEach((ring) => {
        const t = (elapsed * 0.9 + ring.userData.phase) % 2;
        const sc = 0.55 + t * 0.45;
        ring.scale.set(sc, sc, 1);
        ring.material.opacity = Math.max(0, 0.72 * (1 - t / 2));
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
      streetBulbMatRef.current.emissiveIntensity = isNight ? 2.6 : isSunset ? 1.1 : 0.25;
    }
    const vLights = animatedRefs.current.vehicleLightMats;
    if (vLights) {
      vLights.headlight.emissiveIntensity = isNight ? 3.2 : isSunset ? 1.6 : 0.45;
      vLights.taillight.emissiveIntensity = isNight ? 2.8 : isSunset ? 1.4 : 0.35;
      vLights.beam.opacity = isNight ? 0.28 : isSunset ? 0.1 : 0;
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
      cameraRef.current.position.set(96, 76, 98);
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
