import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  Sun,
  Moon,
  Sunset,
  RotateCw,
  ArrowRight,
  X,
  Compass,
  Expand,
  ShoppingBag,
  Store,
  Package,
  Phone,
  ShieldCheck,
  Truck,
  Wrench,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../../contexts/AuthContext";
import { useCart } from "../../contexts/CartContext";
import { useCollection } from "../../hooks/useApi";
import { getImageUrl } from "../../utils/imageUrl";
import { VerifiedBadge, isVerified } from "../../utils/verification";
import { DEFAULT_DELIVERY_PARTNERS } from "../../../../shared/deliveryPartners.js";

const DIORAMA_VEHICLES = [
  {
    id: "red-car",
    label: "Red Express Car",
    vehicleType: "Express Parcel Sedan",
    preferredKeys: ["steadfast", "ecourier", "redx"],
    color: "#dc2626",
    icon: "🚗",
  },
  {
    id: "blue-car",
    label: "Blue City Car",
    vehicleType: "Metro Delivery Car",
    preferredKeys: ["redx", "paperfly", "steadfast"],
    color: "#2563eb",
    icon: "🚙",
  },
  {
    id: "yellow-car",
    label: "Yellow Courier Cab",
    vehicleType: "SME Express Cab",
    preferredKeys: ["deliverytiger", "paperfly", "bangladeshpost"],
    color: "#ca8a04",
    icon: "🚕",
  },
  {
    id: "cng-van",
    label: "Neighborhood CNG Van",
    vehicleType: "Local Zone Carrier",
    preferredKeys: ["sundarban", "saparibahan", "paperfly"],
    color: "#15803d",
    icon: "🛺",
  },
  {
    id: "delivery-bike",
    label: "Rapid Delivery Bike",
    vehicleType: "Two-Wheeler Rider",
    preferredKeys: ["pathao", "ecourier", "steadfast"],
    color: "#ea580c",
    icon: "🏍️",
  },
];

function getPartnerDomainFavicon(url) {
  try {
    const parsed = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
  } catch {
    return "";
  }
}

function assignVehicleDeliveryPartners(partners = []) {
  const result = {};
  if (!partners.length) return result;
  const usedIndices = new Set();

  for (let i = 0; i < DIORAMA_VEHICLES.length; i += 1) {
    const vehicle = DIORAMA_VEHICLES[i];
    let pickedIndex = -1;

    for (const prefKey of vehicle.preferredKeys) {
      const idx = partners.findIndex(
        (p, pIdx) =>
          !usedIndices.has(pIdx) &&
          (String(p.key || "").toLowerCase() === prefKey ||
            String(p.name || "").toLowerCase().includes(prefKey))
      );
      if (idx !== -1) {
        pickedIndex = idx;
        break;
      }
    }

    if (pickedIndex === -1) {
      pickedIndex = partners.findIndex((_, pIdx) => !usedIndices.has(pIdx));
    }
    if (pickedIndex === -1) {
      pickedIndex = i % partners.length;
    }

    usedIndices.add(pickedIndex);
    result[vehicle.id] = partners[pickedIndex];
  }
  return result;
}

// Shop & Landmark definitions mapped cleanly to website categories & 3D diorama positions
const LANDMARKS = [
  {
    id: "home",
    name: "My Home",
    fullName: "My Home — Connected Neighborhood Center",
    category: "Featured Nearby",
    rating: "Center Point",
    distance: "Neighborhood Core",
    status: "Live Community Hub",
    badgeColor: "#1e293b",
    pinBg: "#ffffff",
    pinText: "#0f172a",
    icon: "🏠",
    position: [0, 4.3, 0],
    buildingCenter: [0, 0],
    ringRadius: 4.5,
    link: "/shops",
    desc: "Cozy residential heart surrounded by local shops, services, and instant deliveries.",
  },
  {
    id: "auto-service",
    name: "Auto Mobile Services",
    fullName: "Auto Mobile Services — Car & Bike Garage",
    category: "Automobile & Bike",
    rating: "4.9 ★",
    distance: "North Avenue",
    status: "Hydraulic Bays Active",
    badgeColor: "#dc2626",
    pinBg: "#fef2f2",
    pinText: "#991b1b",
    icon: "🚗",
    position: [-1.0, 5.7, -13.4],
    buildingCenter: [-1.0, -13.4],
    ringRadius: 5.8,
    link: "/services?q=Car",
    desc: "Car servicing, bike maintenance, oil change, battery check, and detailing garage.",
  },
  {
    id: "pharmacy",
    name: "Pharmacy",
    fullName: "24/7 Wellness & Medicine Pharmacy",
    category: "Pharmacy & Health",
    rating: "4.8 ★",
    distance: "West North Plaza",
    status: "Open 24/7 · Rx Stocked",
    badgeColor: "#10b981",
    pinBg: "#ecfdf5",
    pinText: "#065f46",
    icon: "💊",
    position: [-13.4, 4.5, -6.2],
    buildingCenter: [-13.4, -6.2],
    ringRadius: 3.8,
    link: "/products?q=Pharmacy",
    desc: "Prescription medicines, first-aid kits, healthcare tablets, and wellness essentials.",
  },
  {
    id: "services",
    name: "Services",
    fullName: "Tech, Electrical & Home Services Hub",
    category: "Repair & Tech Services",
    rating: "4.9 ★",
    distance: "West South Plaza",
    status: "Same-Day Experts",
    badgeColor: "#0284c7",
    pinBg: "#f0f9ff",
    pinText: "#075985",
    icon: "🛠️",
    position: [-13.4, 4.8, 5.8],
    buildingCenter: [-13.4, 5.8],
    ringRadius: 3.9,
    link: "/services",
    desc: "Electricians, AC & fridge repair, TV/laptop repair, plumbing, and WiFi setup pros.",
  },
  {
    id: "home-items",
    name: "Home Items",
    fullName: "Home Items & Smart Appliances Mart",
    category: "Home Appliances",
    rating: "4.9 ★",
    distance: "East North Plaza",
    status: "In Stock · Fast Delivery",
    badgeColor: "#0d9488",
    pinBg: "#f0fdfa",
    pinText: "#115e59",
    icon: "🏡",
    position: [13.4, 4.6, -6.2],
    buildingCenter: [13.4, -6.2],
    ringRadius: 4.1,
    link: "/products?q=Home",
    desc: "Refrigerators, Smart TVs, air conditioners, kitchen cookers, and household essentials.",
  },
  {
    id: "dress",
    name: "Dress",
    fullName: "Dress Boutique & Fashion Studio",
    category: "Dress & Clothing",
    rating: "4.8 ★",
    distance: "East South Plaza",
    status: "New Arrivals Live",
    badgeColor: "#db2777",
    pinBg: "#fdf2f8",
    pinText: "#831843",
    icon: "👗",
    position: [13.4, 4.6, 4.8],
    buildingCenter: [13.4, 4.8],
    ringRadius: 3.8,
    link: "/products?q=dress",
    desc: "Curated women's, men's, and kids' dresses, boutiques, apparel, and seasonal fashion.",
  },
  {
    id: "restaurant",
    name: "Restaurant",
    fullName: "Neighborhood Bistro, Grill & Cafe",
    category: "Restaurant & Food",
    rating: "5.0 ★",
    distance: "South-East Corner",
    status: "Hot Kitchen Open",
    badgeColor: "#ea580c",
    pinBg: "#fff7ed",
    pinText: "#9a3412",
    icon: "🍽️",
    position: [12.2, 4.5, 12.8],
    buildingCenter: [12.2, 12.8],
    ringRadius: 3.9,
    link: "/products?q=Food",
    desc: "Freshly baked pizza, burgers, grilled specialties, snacks, and outdoor cafe seating.",
  },
  {
    id: "furniture",
    name: "Furniture",
    fullName: "Timber & Living Furniture Gallery",
    category: "Furniture & Decor",
    rating: "4.9 ★",
    distance: "South Center Plaza",
    status: "Showroom Open",
    badgeColor: "#b45309",
    pinBg: "#fffbeb",
    pinText: "#78350f",
    icon: "🛋️",
    position: [2.2, 4.6, 13.4],
    buildingCenter: [2.2, 13.4],
    ringRadius: 4.1,
    link: "/products?q=Furniture",
    desc: "Solid-wood beds, dining tables, living sofas, desks, and custom furniture crafting.",
  },
  {
    id: "others",
    name: "Others",
    fullName: "Mobiles, Books, Pets & Variety Mart",
    category: "Others & Specialties",
    rating: "4.8 ★",
    distance: "South-West Plaza",
    status: "Multi-Category Store",
    badgeColor: "#7c3aed",
    pinBg: "#f5f3ff",
    pinText: "#4c1d95",
    icon: "🛍️",
    position: [-7.0, 4.5, 13.4],
    buildingCenter: [-7.0, 13.4],
    ringRadius: 3.8,
    link: "/products",
    desc: "Smartphones, laptops, books & stationery, pet care & birds, gifts, and properties.",
  },
];

const LANDMARK_BY_ID = Object.fromEntries(LANDMARKS.map((l) => [l.id, l]));

function extractSearchText(item) {
  return [
    item.name,
    item.description,
    item.category?.name,
    ...(item.categories || []).map((c) => (typeof c === "string" ? c : c?.name)),
    ...(item.keywords || []),
    item.shop?.name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function classifyItemToShopId(item, itemKind) {
  const primaryCat = (item.category?.name || "").toLowerCase();
  const shopCat = (item.shop?.category?.name || "").toLowerCase();
  const multiCats = (item.categories || []).map((c) => (typeof c === "string" ? c : c?.name || "").toLowerCase());
  const allCatNames = [primaryCat, shopCat, ...multiCats].filter(Boolean).join(" ");
  const titleText = `${item.name || ""} ${allCatNames} ${item.shop?.name || ""}`.toLowerCase();

  // 1. Auto Mobile Services (checked early for car/bike services & automotive category)
  if (
    primaryCat.includes("automotive") ||
    /\b(auto|car|bike|motorcycle|vehicle|tire|automotive|oil change|detailing)\b/.test(titleText)
  ) {
    return "auto-service";
  }

  // 2. Furniture Services or Furniture Category
  if (
    allCatNames.includes("furniture") ||
    /\b(furniture|bed|table|chair|sofa|desk|wardrobe|cabinet|almirah|couch|carpentry)\b/.test(titleText)
  ) {
    return "furniture";
  }

  // 3. Repair / General Services
  if (
    itemKind === "service" ||
    primaryCat.includes("repair") ||
    primaryCat.includes("broadband")
  ) {
    return "services";
  }

  // 4. Pharmacy
  if (
    primaryCat.includes("pharmacy") ||
    /\b(pharmacy|medicine|medical|tablet|capsule|syrup|maxpro|medi life)\b/.test(titleText)
  ) {
    return "pharmacy";
  }

  // 5. Dress & Clothing
  if (
    primaryCat === "clothing" ||
    primaryCat === "fashion" ||
    /\b(dress|clothing|fashion|apparel|shirt|pant|saree|panjabi|boutique|garment)\b/.test(titleText)
  ) {
    return "dress";
  }

  // 6. Restaurant & Food
  if (
    ["food & drink", "restaurant", "cafe"].includes(primaryCat) ||
    /\b(restaurant|pizza|burger|kebab|grill|sandwich|nachos|biryani|bismillah|bistro)\b/.test(titleText)
  ) {
    return "restaurant";
  }

  // 7. Home Items (Home Appliances, Grocery, Daily Essentials)
  if (
    ["home appliances", "grocery", "super shop"].includes(primaryCat) ||
    /\b(home appliances|fridge|refrigerator|smart tv|cooker|kitchen|grocery|walton|minister|\btv\b|\bac\b)\b/.test(
      titleText
    )
  ) {
    return "home-items";
  }

  // 8. Furniture name fallback
  if (/\b(furniture|bed|table|chair|sofa|desk|wardrobe|cabinet|almirah)\b/.test(titleText)) {
    return "furniture";
  }

  // 9. Explicit Other specialties (Mobile Shop, Computer Shop, Books, Pet Care, Real Estate, Others)
  const othersCats = [
    "others",
    "mobile shop",
    "computer shop",
    "book shop",
    "books",
    "books & stationery",
    "bookstore",
    "stationery",
    "pet care",
    "real estate",
    "art",
    "education",
    "hotel & resort",
  ];
  if (othersCats.includes(primaryCat)) {
    return "others";
  }

  // 10. Full keyword fallback only when primary category/title wasn't decisive
  const fullText = extractSearchText(item);
  if (/\b(medicine|pharmacy)\b/.test(fullText)) return "pharmacy";
  if (/\b(dress|fashion|clothing)\b/.test(fullText)) return "dress";
  if (/\b(restaurant|pizza|burger|cafe)\b/.test(fullText)) return "restaurant";
  if (/\b(furniture|sofa|bed|table)\b/.test(fullText)) return "furniture";
  if (/\b(appliance|fridge|grocery)\b/.test(fullText)) return "home-items";
  return "others";
}

function classifyShopPrimaryId(shop) {
  const shopName = (shop.name || "").toLowerCase();
  const primaryCat = (shop.category?.name || "").toLowerCase();
  const allCats = (shop.categories || []).map((c) => (c?.name || "").toLowerCase());

  if (/\b(fashion|dress|cloth|boutique|hand art)\b/.test(shopName)) return "dress";
  if (/\b(medi|pharmacy)\b/.test(shopName) || primaryCat.includes("pharmacy")) return "pharmacy";
  if (/\b(auto|car|bike|garage|motor)\b/.test(shopName) || primaryCat.includes("automotive")) return "auto-service";
  if (/\b(electric|repair|plumber|wifi)\b/.test(shopName) || primaryCat.includes("repair")) return "services";
  if (/\b(all services)\b/.test(shopName)) return "services";
  if (/\b(walton|minister)\b/.test(shopName) || primaryCat === "home appliances" || primaryCat === "grocery") {
    return "home-items";
  }
  if (/\b(bismillah|restaurant|cafe|bistro)\b/.test(shopName) || ["food & drink", "restaurant", "cafe"].includes(primaryCat)) {
    return "restaurant";
  }
  if (/\bfurniture\b/.test(shopName) || primaryCat === "furniture") return "furniture";
  if (allCats.includes("clothing") || allCats.includes("fashion")) return "dress";
  return "others";
}

function shopMatchesLandmark(shop, landmarkId) {
  const primaryLandmark = classifyShopPrimaryId(shop);
  if (primaryLandmark === landmarkId) return true;
  // Multi-service hub also supports Auto Mobile Services
  if (landmarkId === "auto-service" && /\ball services\b/i.test(shop.name || "")) return true;
  if (landmarkId === "services" && /\b(rupayan)\b/i.test(shop.name || "")) return false;
  return false;
}

// Continuous Looping Road Track (Superellipse for smooth vehicle navigation)
function getRoadTrackPoint(progress) {
  const t = ((progress % 1) + 1) % 1;
  const angle = t * Math.PI * 2;
  const R = 8.6;

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const px = THREE.MathUtils.clamp(Math.sign(cosA) * Math.min(R, Math.abs(cosA) * (R * 1.36)), -R, R);
  const pz = THREE.MathUtils.clamp(Math.sign(sinA) * Math.min(R, Math.abs(sinA) * (R * 1.36)), -R, R);

  const dt = 0.005;
  const nAngle = ((t + dt) % 1) * Math.PI * 2;
  const nCos = Math.cos(nAngle);
  const nSin = Math.sin(nAngle);
  const nx = THREE.MathUtils.clamp(Math.sign(nCos) * Math.min(R, Math.abs(nCos) * (R * 1.36)), -R, R);
  const nz = THREE.MathUtils.clamp(Math.sign(nSin) * Math.min(R, Math.abs(nSin) * (R * 1.36)), -R, R);

  const heading = Math.atan2(nx - px, nz - pz);
  return { x: px, z: pz, heading };
}

/**
 * Create a high-resolution floating teardrop pin sprite with crisp auto-sized typography.
 */
function createPinSprite(lm) {
  const canvas = document.createElement("canvas");
  canvas.width = 560;
  canvas.height = 148;
  const ctx = canvas.getContext("2d");

  const labelText = `${lm.icon} ${lm.name}`;
  let fontSize = 33;
  ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(labelText).width > 470 && fontSize > 22) {
    fontSize -= 2;
    ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  }

  const textWidth = ctx.measureText(labelText).width;
  const pillW = Math.max(250, Math.min(524, textWidth + 68));
  const pillH = 82;
  const x = (canvas.width - pillW) / 2;
  const y = 10;
  const r = pillH / 2;

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;

  ctx.fillStyle = lm.pinBg;
  ctx.strokeStyle = lm.badgeColor;
  ctx.lineWidth = 6;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + pillW - r, y);
  ctx.quadraticCurveTo(x + pillW, y, x + pillW, y + r);
  ctx.lineTo(x + pillW, y + pillH - r);
  ctx.quadraticCurveTo(x + pillW, y + pillH, x + pillW - r, y + pillH);
  ctx.lineTo(canvas.width / 2 + 16, y + pillH);
  ctx.lineTo(canvas.width / 2, y + pillH + 24);
  ctx.lineTo(canvas.width / 2 - 16, y + pillH);
  ctx.lineTo(x + r, y + pillH);
  ctx.quadraticCurveTo(x, y + pillH, x, y + pillH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = lm.pinText;
  ctx.font = `800 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(labelText, canvas.width / 2, y + pillH / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(5.2, 1.38, 1);
  sprite.position.y = 0.78;
  sprite.renderOrder = 10;
  return sprite;
}

export default function Hero3DIsland({ shops: propShops, products: propProducts, services: propServices }) {
  const mountRef = useRef(null);
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { addItem } = useCart();

  // Optional internal catalog fallback so Hero3DIsland stays self-contained even without props
  const fallbackShopsQuery = useCollection("/shops", { limit: 100 }, { enabled: !propShops });
  const fallbackProductsQuery = useCollection("/products", { limit: 100 }, { enabled: !propProducts });
  const fallbackServicesQuery = useCollection("/services", { limit: 100 }, { enabled: !propServices });
  const deliveryPartnersQuery = useCollection("/delivery-partners");

  const allShops = propShops || fallbackShopsQuery.data?.items || [];
  const allProducts = propProducts || fallbackProductsQuery.data?.items || [];
  const allServices = propServices || fallbackServicesQuery.data?.items || [];

  const [activeLandmark, setActiveLandmark] = useState(null);
  const [activeVehicle, setActiveVehicle] = useState(null);
  const [hoveredVehicle, setHoveredVehicle] = useState(null);
  const [boxTab, setBoxTab] = useState("items"); // 'items' | 'shops'
  const [timeOfDay, setTimeOfDay] = useState("day"); // 'day' | 'sunset' | 'night'
  const [autoRotate, setAutoRotate] = useState(true);
  const [hasInteracted, setHasInteracted] = useState(false);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("delivery-partners:updated", () => {
      queryClient.invalidateQueries({ queryKey: ["/delivery-partners"] });
    });
    return () => socket.disconnect();
  }, [queryClient]);

  const activeDeliveryPartners = useMemo(() => {
    if (deliveryPartnersQuery.isSuccess && Array.isArray(deliveryPartnersQuery.data?.items)) {
      return deliveryPartnersQuery.data.items;
    }
    return DEFAULT_DELIVERY_PARTNERS;
  }, [deliveryPartnersQuery.isSuccess, deliveryPartnersQuery.data]);

  const vehiclePartnerMap = useMemo(
    () => assignVehicleDeliveryPartners(activeDeliveryPartners),
    [activeDeliveryPartners]
  );

  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const rendererRef = useRef(null);
  const controlsRef = useRef(null);
  const lightsRef = useRef({});
  const animatedRefs = useRef({});
  const selectionRingRef = useRef(null);

  // Reset sub-tab when switching selected 3D shop
  useEffect(() => {
    setBoxTab("items");
  }, [activeLandmark?.id]);

  // Move glowing ground selection ring onto the clicked 3D shop
  useEffect(() => {
    const ring = selectionRingRef.current;
    if (!ring) return;
    if (!activeLandmark) {
      ring.visible = false;
      return;
    }
    const [cx, cz] = activeLandmark.buildingCenter || [0, 0];
    const scaleRadius = activeLandmark.ringRadius || 3.8;
    ring.position.set(cx, 0.24, cz);
    ring.scale.set(scaleRadius, scaleRadius, 1);
    ring.visible = true;
  }, [activeLandmark]);

  // Compute 5 showcase items & matching shops for the active 3D landmark across all devices
  const shopShowcase = useMemo(() => {
    if (!activeLandmark) return { items: [], shops: [] };
    const MAX_SHOWCASE_ITEMS = 5;
    const id = activeLandmark.id;

    const tagProducts = allProducts.map((p) => ({ ...p, _kind: "product" }));
    const tagServices = allServices.map((s) => ({ ...s, _kind: "service" }));
    const catalogPool = [];
    const maxLen = Math.max(tagProducts.length, tagServices.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < tagProducts.length) catalogPool.push(tagProducts[i]);
      if (i < tagServices.length) catalogPool.push(tagServices[i]);
    }

    if (id === "home") {
      const sortedProducts = [...tagProducts].sort(
        (a, b) => Number(Boolean(b.discountPrice)) - Number(Boolean(a.discountPrice))
      );
      const selected = [
        ...sortedProducts.slice(0, 3),
        ...tagServices.slice(0, 2),
      ];
      const seenIds = new Set(selected.map((it) => String(it._id)));
      for (const candidate of [...sortedProducts, ...tagServices]) {
        if (selected.length >= MAX_SHOWCASE_ITEMS) break;
        const cid = String(candidate._id);
        if (!seenIds.has(cid)) {
          seenIds.add(cid);
          selected.push(candidate);
        }
      }
      return {
        items: selected.slice(0, MAX_SHOWCASE_ITEMS),
        shops: allShops.slice(0, MAX_SHOWCASE_ITEMS),
      };
    }

    const matchedProducts = tagProducts.filter((p) => classifyItemToShopId(p, "product") === id);
    const matchedServices = tagServices.filter((s) => {
      if (id === "services") return classifyItemToShopId(s, "service") !== "auto-service";
      return classifyItemToShopId(s, "service") === id;
    });

    // Interleave matched products and services so both appear when available, capped at 5
    const primaryMatches = [];
    const matchMax = Math.max(matchedProducts.length, matchedServices.length);
    for (let i = 0; i < matchMax; i++) {
      if (i < matchedProducts.length) primaryMatches.push(matchedProducts[i]);
      if (i < matchedServices.length) primaryMatches.push(matchedServices[i]);
    }

    const showcaseItems = primaryMatches.slice(0, MAX_SHOWCASE_ITEMS);
    if (showcaseItems.length < MAX_SHOWCASE_ITEMS && catalogPool.length > 0) {
      const seenIds = new Set(showcaseItems.map((it) => String(it._id)));
      for (const candidate of catalogPool) {
        if (showcaseItems.length >= MAX_SHOWCASE_ITEMS) break;
        const cid = String(candidate._id);
        if (!seenIds.has(cid)) {
          seenIds.add(cid);
          showcaseItems.push({ ...candidate, _supplemental: true });
        }
      }
    }

    const matchedShops = allShops.filter((shop) => shopMatchesLandmark(shop, id));

    return {
      items: showcaseItems,
      shops: matchedShops,
    };
  }, [activeLandmark, allProducts, allServices, allShops]);

  const handleQuickAddCart = useCallback(
    (e, product) => {
      e.preventDefault();
      e.stopPropagation();
      if (user?.role === "admin" || user?.role === "owner") {
        toast.error("Cart is disabled for Shop Owner and Admin accounts");
        return;
      }
      if (!user) {
        toast.error("Please sign in to add products to your cart");
        return;
      }
      addItem(product);
      toast.success(`Added ${product.name} to your cart`);
    },
    [user, addItem]
  );

  // Initialize ultra-detailed interactive 3D diorama
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 700;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#F8F9FA");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.5, 220);
    camera.position.set(32, 25, 32);
    cameraRef.current = camera;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      container.innerHTML = "";
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;
    } catch (e) {
      console.error("WebGL initialization failed:", e);
      return;
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.14;
    controls.minPolarAngle = Math.PI / 7;
    controls.minDistance = 12;
    controls.maxDistance = 58;
    controls.target.set(0, 1.6, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.42;
    controlsRef.current = controls;

    controls.addEventListener("start", () => {
      setHasInteracted(true);
      setAutoRotate(false);
    });

    // Studio Warm Lighting
    const ambientLight = new THREE.AmbientLight("#fff8ee", 1.25);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight("#fff4e0", 2.55);
    dirLight.position.set(24, 34, 20);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 95;
    dirLight.shadow.camera.left = -26;
    dirLight.shadow.camera.right = 26;
    dirLight.shadow.camera.top = 26;
    dirLight.shadow.camera.bottom = -26;
    dirLight.shadow.bias = -0.0002;
    dirLight.shadow.radius = 2.0;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight("#c2dcff", 0.95);
    fillLight.position.set(-22, 16, -22);
    scene.add(fillLight);

    const groundHemiLight = new THREE.HemisphereLight("#fffaf0", "#c8bda8", 0.65);
    scene.add(groundHemiLight);

    lightsRef.current = { ambientLight, dirLight, fillLight, groundHemiLight };

    // Shared PBR Material Palette
    const mats = {
      dirtCore: new THREE.MeshStandardMaterial({ color: "#4a311f", roughness: 0.75, metalness: 0.05 }),
      dirtMid: new THREE.MeshStandardMaterial({ color: "#8a5e3c", roughness: 0.72, metalness: 0.04 }),
      dirtLip: new THREE.MeshStandardMaterial({ color: "#ded4c7", roughness: 0.68, metalness: 0.06 }),
      grassLawn: new THREE.MeshStandardMaterial({ color: "#b9d89a", roughness: 0.85, metalness: 0.02 }),
      grassDark: new THREE.MeshStandardMaterial({ color: "#92b770", roughness: 0.85, metalness: 0.02 }),
      sidewalk: new THREE.MeshStandardMaterial({ color: "#eee6d9", roughness: 0.75, metalness: 0.04 }),
      plazaPave: new THREE.MeshStandardMaterial({ color: "#e4dbcb", roughness: 0.75, metalness: 0.05 }),
      roadAsphalt: new THREE.MeshStandardMaterial({ color: "#2d3440", roughness: 0.82, metalness: 0.06 }),
      roadDashes: new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.6, metalness: 0.02 }),
      crosswalk: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, metalness: 0.02 }),

      villaWall: new THREE.MeshStandardMaterial({ color: "#fcf7ef", roughness: 0.68, metalness: 0.02 }),
      villaRoof: new THREE.MeshStandardMaterial({ color: "#c45330", roughness: 0.58, metalness: 0.04 }),
      villaTrim: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.5, metalness: 0.05 }),
      villaFence: new THREE.MeshStandardMaterial({ color: "#9c6842", roughness: 0.7, metalness: 0.02 }),
      villaGlass: new THREE.MeshStandardMaterial({
        color: "#93c5fd",
        roughness: 0.12,
        metalness: 0.35,
        transparent: true,
        opacity: 0.85,
      }),
      villaChimney: new THREE.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.6, metalness: 0.02 }),

      pharmMint: new THREE.MeshStandardMaterial({ color: "#10b981", roughness: 0.5, metalness: 0.06 }),
      pharmLight: new THREE.MeshStandardMaterial({ color: "#ecfdf5", roughness: 0.6, metalness: 0.03 }),
      pharmGreen: new THREE.MeshStandardMaterial({ color: "#059669", roughness: 0.45, metalness: 0.05 }),
      hospBlue: new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.5, metalness: 0.08 }),
      hospRed: new THREE.MeshStandardMaterial({ color: "#ef4444", roughness: 0.45, metalness: 0.05 }),

      autoGray: new THREE.MeshStandardMaterial({ color: "#8a99ac", roughness: 0.65, metalness: 0.12 }),
      autoDark: new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.65, metalness: 0.2 }),
      autoRed: new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.4, metalness: 0.15 }),
      autoYellow: new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.4, metalness: 0.12 }),
      metalPlate: new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.25, metalness: 0.85 }),

      // Services Hub
      servIndigo: new THREE.MeshStandardMaterial({ color: "#0284c7", roughness: 0.48, metalness: 0.14 }),
      servSlate: new THREE.MeshStandardMaterial({ color: "#e0f2fe", roughness: 0.55, metalness: 0.06 }),
      servCyan: new THREE.MeshStandardMaterial({ color: "#06b6d4", roughness: 0.4, metalness: 0.2 }),

      // Home Items
      homeTeal: new THREE.MeshStandardMaterial({ color: "#0d9488", roughness: 0.5, metalness: 0.08 }),
      homeCream: new THREE.MeshStandardMaterial({ color: "#f0fdfa", roughness: 0.55, metalness: 0.04 }),
      awningGreen: new THREE.MeshStandardMaterial({ color: "#16a34a", roughness: 0.6, metalness: 0.02 }),
      awningBlue: new THREE.MeshStandardMaterial({ color: "#2563eb", roughness: 0.6, metalness: 0.02 }),
      awningRed: new THREE.MeshStandardMaterial({ color: "#e11d48", roughness: 0.6, metalness: 0.02 }),
      awningYellow: new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.6, metalness: 0.02 }),

      // Dress Boutique
      dressPink: new THREE.MeshStandardMaterial({ color: "#db2777", roughness: 0.48, metalness: 0.06 }),
      dressBlush: new THREE.MeshStandardMaterial({ color: "#fdf2f8", roughness: 0.58, metalness: 0.03 }),
      dressGold: new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.3, metalness: 0.65 }),

      // Restaurant
      restTerracotta: new THREE.MeshStandardMaterial({ color: "#ea580c", roughness: 0.58, metalness: 0.04 }),
      fountainWater: new THREE.MeshStandardMaterial({
        color: "#0ea5e9",
        roughness: 0.15,
        metalness: 0.15,
        transparent: true,
        opacity: 0.85,
      }),

      // Furniture Showroom
      furnWalnut: new THREE.MeshStandardMaterial({ color: "#78350f", roughness: 0.55, metalness: 0.06 }),
      furnOak: new THREE.MeshStandardMaterial({ color: "#d97706", roughness: 0.6, metalness: 0.05 }),
      furnCream: new THREE.MeshStandardMaterial({ color: "#fef3c7", roughness: 0.62, metalness: 0.03 }),
      furnSofa: new THREE.MeshStandardMaterial({ color: "#0f766e", roughness: 0.72, metalness: 0.04 }),

      // Others Variety Mart
      othersPurple: new THREE.MeshStandardMaterial({ color: "#7c3aed", roughness: 0.48, metalness: 0.08 }),
      othersLavender: new THREE.MeshStandardMaterial({ color: "#f5f3ff", roughness: 0.58, metalness: 0.04 }),
      crateWood: new THREE.MeshStandardMaterial({ color: "#b48356", roughness: 0.78, metalness: 0.03 }),

      // Vehicles, Infrastructure & People
      poleWood: new THREE.MeshStandardMaterial({ color: "#61432b", roughness: 0.8, metalness: 0.02 }),
      wireMat: new THREE.LineBasicMaterial({ color: "#334155" }),
      treeTrunk: new THREE.MeshStandardMaterial({ color: "#543a25", roughness: 0.8, metalness: 0.02 }),
      leafLight: new THREE.MeshStandardMaterial({ color: "#5bbd50", roughness: 0.72, metalness: 0.02 }),
      leafMid: new THREE.MeshStandardMaterial({ color: "#3f9c35", roughness: 0.72, metalness: 0.02 }),
      leafDark: new THREE.MeshStandardMaterial({ color: "#2d7525", roughness: 0.72, metalness: 0.02 }),
      lampMetal: new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.4, metalness: 0.6 }),
      lampGlow: new THREE.MeshStandardMaterial({
        color: "#fef08a",
        emissive: "#fde047",
        emissiveIntensity: 0.35,
      }),

      carRed: new THREE.MeshStandardMaterial({ color: "#dc2626", roughness: 0.2, metalness: 0.22 }),
      carBlue: new THREE.MeshStandardMaterial({ color: "#2563eb", roughness: 0.2, metalness: 0.22 }),
      carYellow: new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.2, metalness: 0.22 }),
      cngGreen: new THREE.MeshStandardMaterial({ color: "#16a34a", roughness: 0.35, metalness: 0.1 }),
      cngYellow: new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.4, metalness: 0.05 }),
      wheelRubber: new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.85, metalness: 0.05 }),
      wheelHub: new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.2, metalness: 0.85 }),
      headlightGlow: new THREE.MeshStandardMaterial({
        color: "#fef08a",
        emissive: "#fef08a",
        emissiveIntensity: 0.45,
      }),
      taillightGlow: new THREE.MeshStandardMaterial({
        color: "#f87171",
        emissive: "#ef4444",
        emissiveIntensity: 0.35,
      }),
      headlightBeam: new THREE.MeshBasicMaterial({
        color: "#fef9c3",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),

      skinTone: new THREE.MeshStandardMaterial({ color: "#fed7aa", roughness: 0.65, metalness: 0.02 }),
      skinToneAlt: new THREE.MeshStandardMaterial({ color: "#fbcfe8", roughness: 0.65, metalness: 0.02 }),
      clothesNavy: new THREE.MeshStandardMaterial({ color: "#1e3a8a", roughness: 0.7, metalness: 0.02 }),
      clothesDark: new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.7, metalness: 0.02 }),
      clothesRed: new THREE.MeshStandardMaterial({ color: "#e11d48", roughness: 0.7, metalness: 0.02 }),
      clothesGreen: new THREE.MeshStandardMaterial({ color: "#10b981", roughness: 0.7, metalness: 0.02 }),
      clothesBlue: new THREE.MeshStandardMaterial({ color: "#3b82f6", roughness: 0.7, metalness: 0.02 }),
      clothesYellow: new THREE.MeshStandardMaterial({ color: "#eab308", roughness: 0.7, metalness: 0.02 }),
      clothesWhite: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.65, metalness: 0.02 }),
      hairDark: new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.8, metalness: 0.05 }),
    };

    const diorama = new THREE.Group();
    scene.add(diorama);

    // Track all clickable shop building groups separately from pins
    const clickableBuildings = [];
    const registerShopBuilding = (group, landmarkId) => {
      group.userData.landmark = LANDMARK_BY_ID[landmarkId];
      diorama.add(group);
      clickableBuildings.push(group);
    };

    // ========================================================
    // 1. EXPANSIVE 35.6x35.6 DIORAMA BASE
    // ========================================================
    const baseSize = 35.6;
    const baseH = 2.2;

    const earthCore = new THREE.Mesh(
      new RoundedBoxGeometry(baseSize, baseH, baseSize, 4, 0.4),
      mats.dirtCore
    );
    earthCore.position.y = -baseH / 2;
    earthCore.receiveShadow = true;
    diorama.add(earthCore);

    const earthMid = new THREE.Mesh(
      new RoundedBoxGeometry(baseSize + 0.3, 0.4, baseSize + 0.3, 4, 0.15),
      mats.dirtMid
    );
    earthMid.position.y = -0.45;
    earthMid.receiveShadow = true;
    diorama.add(earthMid);

    const earthLip = new THREE.Mesh(
      new RoundedBoxGeometry(baseSize + 0.5, 0.28, baseSize + 0.5, 4, 0.12),
      mats.dirtLip
    );
    earthLip.position.y = -0.14;
    earthLip.receiveShadow = true;
    diorama.add(earthLip);

    const topGrass = new THREE.Mesh(
      new RoundedBoxGeometry(baseSize - 0.1, 0.22, baseSize - 0.1, 4, 0.1),
      mats.grassLawn
    );
    topGrass.position.y = 0.05;
    topGrass.receiveShadow = true;
    diorama.add(topGrass);

    // ========================================================
    // 2. LOOPING TWO-LANE BOULEVARD & PLAZAS
    // ========================================================
    const roadGroup = new THREE.Group();
    diorama.add(roadGroup);

    const roadW = 3.4;
    const roadY = 0.16;
    const loopR = 8.6;

    const makeRoadSegment = (w, d, x, z) => {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mats.roadAsphalt);
      seg.position.set(x, roadY, z);
      seg.receiveShadow = true;
      roadGroup.add(seg);
    };
    makeRoadSegment(20.6, roadW, 0, loopR);
    makeRoadSegment(20.6, roadW, 0, -loopR);
    makeRoadSegment(roadW, 20.6, -loopR, 0);
    makeRoadSegment(roadW, 20.6, loopR, 0);

    const makeIntersection = (x, z) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.04, roadW), mats.roadAsphalt);
      box.position.set(x, roadY, z);
      box.receiveShadow = true;
      roadGroup.add(box);
    };
    makeIntersection(-loopR, -loopR);
    makeIntersection(loopR, -loopR);
    makeIntersection(-loopR, loopR);
    makeIntersection(loopR, loopR);

    const drawDashedLines = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const dist = Math.hypot(dx, dz);
      const steps = Math.floor(dist / 1.4);
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(dx !== 0 ? 0.75 : 0.15, 0.05, dz !== 0 ? 0.75 : 0.15),
          mats.roadDashes
        );
        dash.position.set(x1 + dx * frac, roadY + 0.01, z1 + dz * frac);
        roadGroup.add(dash);
      }
    };
    drawDashedLines(-6.8, loopR, 6.8, loopR);
    drawDashedLines(-6.8, -loopR, 6.8, -loopR);
    drawDashedLines(-loopR, -6.8, -loopR, 6.8);
    drawDashedLines(loopR, -6.8, loopR, 6.8);

    const makeCrosswalk = (cx, cz, isVertical = false) => {
      for (let offset = -1.3; offset <= 1.3; offset += 0.42) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(isVertical ? roadW - 0.4 : 0.24, 0.052, isVertical ? 0.24 : roadW - 0.4),
          mats.crosswalk
        );
        stripe.position.set(isVertical ? cx : cx + offset, roadY + 0.012, isVertical ? cz + offset : cz);
        roadGroup.add(stripe);
      }
    };
    makeCrosswalk(0, loopR, false);
    makeCrosswalk(-loopR, 0, true);
    makeCrosswalk(0, -loopR, false);
    makeCrosswalk(loopR, 0, true);

    const makePavedPlaza = (w, d, x, z) => {
      const p = new THREE.Mesh(new RoundedBoxGeometry(w, 0.14, d, 3, 0.08), mats.sidewalk);
      p.position.set(x, 0.12, z);
      p.receiveShadow = true;
      diorama.add(p);
    };
    makePavedPlaza(12.6, 12.6, 0, 0); // Center Home
    makePavedPlaza(6.8, 18.6, -13.4, -0.2); // West Promenade (Pharmacy + Services)
    makePavedPlaza(15.2, 6.6, -1.0, -13.4); // North Garage Plaza (Auto Mobile Services)
    makePavedPlaza(6.8, 17.6, 13.4, -0.6); // East Promenade (Home Items + Dress)
    makePavedPlaza(8.4, 6.8, 12.2, 13.2); // South-East Bistro Plaza (Restaurant)
    makePavedPlaza(15.6, 6.4, -2.4, 13.4); // South Front Gap Plazas (Furniture + Others!)

    // Glowing Emerald Selection Ring rendered beneath currently selected 3D Shop
    const selectionRingGeo = new THREE.RingGeometry(0.86, 1.0, 48);
    selectionRingGeo.rotateX(-Math.PI / 2);
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: "#10b981",
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const selectionRing = new THREE.Mesh(selectionRingGeo, selectionRingMat);
    selectionRing.visible = false;
    diorama.add(selectionRing);
    selectionRingRef.current = selectionRing;

    // ========================================================
    // 3. CENTERPIECE — "MY HOME" BUNGALOW
    // ========================================================
    const homeGroup = new THREE.Group();
    const homeLawn = new THREE.Mesh(new RoundedBoxGeometry(10.8, 0.15, 10.8, 3, 0.08), mats.grassDark);
    homeLawn.position.set(0, 0.13, 0);
    homeLawn.receiveShadow = true;
    const walkStone = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.16, 4.4, 2, 0.04), mats.plazaPave);
    walkStone.position.set(0, 0.14, 3.2);
    const houseBody = new THREE.Mesh(new RoundedBoxGeometry(5.4, 2.3, 4.6, 4, 0.12), mats.villaWall);
    houseBody.position.set(0, 1.3, -0.4);
    houseBody.castShadow = true;
    const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.6, 4), mats.villaRoof);
    houseRoof.position.set(0, 3.25, -0.4);
    houseRoof.rotation.y = Math.PI / 4;
    houseRoof.scale.set(1.18, 0.85, 1.05);
    houseRoof.castShadow = true;
    const chimney = new THREE.Mesh(new RoundedBoxGeometry(0.55, 1.2, 0.55, 2, 0.05), mats.villaChimney);
    chimney.position.set(1.4, 3.4, -0.8);
    const chimneyCap = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.12, 0.7, 2, 0.03), mats.villaRoof);
    chimneyCap.position.set(1.4, 4.05, -0.8);
    const porchRoof = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.15, 1.4, 2, 0.04), mats.villaRoof);
    porchRoof.position.set(0, 2.3, 2.2);
    const post1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 16), mats.villaTrim);
    post1.position.set(-1.0, 1.15, 2.7);
    const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 16), mats.villaTrim);
    post2.position.set(1.0, 1.15, 2.7);
    const frontDoor = new THREE.Mesh(new RoundedBoxGeometry(0.9, 1.6, 0.08, 2, 0.02), mats.villaFence);
    frontDoor.position.set(0, 0.95, 1.92);
    homeGroup.add(homeLawn, walkStone, houseBody, houseRoof, chimney, chimneyCap, porchRoof, post1, post2, frontDoor);

    const makeHomeWindow = (wx, wy, wz) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.9, 0.06, 2, 0.02), mats.villaTrim);
      const glass = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.7, 0.08, 2, 0.02), mats.villaGlass);
      g.add(frame, glass);
      g.position.set(wx, wy, wz);
      return g;
    };
    homeGroup.add(makeHomeWindow(-1.8, 1.4, 1.92), makeHomeWindow(1.8, 1.4, 1.92));

    const makeFenceRail = (w, d, x, z) => {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(w, 0.65, d, 2, 0.04), mats.villaWall);
      rail.position.set(x, 0.48, z);
      rail.castShadow = true;
      homeGroup.add(rail);
    };
    makeFenceRail(10.8, 0.18, 0, -5.3);
    makeFenceRail(0.18, 10.8, -5.3, 0);
    makeFenceRail(0.18, 10.8, 5.3, 0);
    makeFenceRail(4.2, 0.18, -3.3, 5.3);
    makeFenceRail(4.2, 0.18, 3.3, 5.3);

    const yardTree1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 16), mats.leafDark);
    yardTree1.position.set(-3.2, 1.6, -3.2);
    const yardTree2 = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 16), mats.leafMid);
    yardTree2.position.set(-3.4, 2.3, -3.2);
    homeGroup.add(yardTree1, yardTree2);
    registerShopBuilding(homeGroup, "home");

    // ========================================================
    // 4. AUTO MOBILE SERVICES (NORTH GARAGE WORKSHOP)
    // ========================================================
    const autoGroup = new THREE.Group();
    autoGroup.position.set(-1.0, 0, -13.4);

    const autoBody = new THREE.Mesh(new RoundedBoxGeometry(11.6, 4.3, 5.2, 4, 0.16), mats.autoGray);
    autoBody.position.set(0, 2.25, 0);
    autoBody.castShadow = true;
    const autoRoof = new THREE.Mesh(new RoundedBoxGeometry(12.0, 0.35, 5.6, 3, 0.08), mats.autoDark);
    autoRoof.position.set(0, 4.5, 0);
    const autoSign = new THREE.Mesh(new RoundedBoxGeometry(10.0, 0.85, 0.16, 2, 0.04), mats.autoRed);
    autoSign.position.set(0, 3.9, 2.65);
    // Wrap red trim band & recessed showroom windows onto the rear and sides so 360° orbit looks architectural
    const autoBackBand = new THREE.Mesh(new RoundedBoxGeometry(11.75, 0.5, 0.16, 2, 0.04), mats.autoRed);
    autoBackBand.position.set(0, 3.9, -2.62);
    const autoSideBandL = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.5, 5.3, 2, 0.04), mats.autoRed);
    autoSideBandL.position.set(-5.82, 3.9, 0);
    const autoSideBandR = autoSideBandL.clone();
    autoSideBandR.position.x = 5.82;
    autoGroup.add(autoBackBand, autoSideBandL, autoSideBandR);
    [-3.6, -1.2, 1.2, 3.6].forEach((wx) => {
      const rw = new THREE.Mesh(new RoundedBoxGeometry(1.6, 1.25, 0.1, 2, 0.02), mats.villaGlass);
      rw.position.set(wx, 2.35, -2.62);
      autoGroup.add(rw);
    });
    const autoSolar = new THREE.Mesh(new RoundedBoxGeometry(3.2, 0.12, 1.8, 2, 0.03), mats.autoDark);
    autoSolar.position.set(3.5, 4.82, -0.8);
    autoSolar.rotation.x = 0.18;
    autoGroup.add(autoSolar);

    // Rooftop Giant Tire + Golden Wrench Roof Icon
    const roofTire = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.28, 16, 28), mats.wheelRubber);
    roofTire.position.set(-1.8, 5.35, 0.4);
    const roofRim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.25, 20), mats.metalPlate);
    roofRim.rotation.x = Math.PI / 2;
    roofRim.position.set(-1.8, 5.35, 0.4);
    const roofWrenchShaft = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.22, 0.2, 2, 0.04), mats.autoYellow);
    roofWrenchShaft.position.set(1.3, 5.1, 0.4);
    roofWrenchShaft.rotation.z = 0.2;

    // Two Open Bays
    const bay1 = new THREE.Mesh(new RoundedBoxGeometry(3.4, 2.9, 0.2, 2, 0.05), mats.autoDark);
    bay1.position.set(-3.0, 1.55, 2.55);
    const bay2 = new THREE.Mesh(new RoundedBoxGeometry(3.4, 2.9, 0.2, 2, 0.05), mats.autoDark);
    bay2.position.set(3.0, 1.55, 2.55);

    // Hydraulic Lift Raising Car
    const liftCol1 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 16), mats.metalPlate);
    liftCol1.position.set(-4.2, 1.2, 3.1);
    const liftCol2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.3, 16), mats.metalPlate);
    liftCol2.position.set(-1.8, 1.2, 3.1);
    const liftPlat = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.1, 2.8, 2, 0.04), mats.metalPlate);
    liftPlat.position.set(-3.0, 1.9, 3.1);
    const elevatedCar = new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.78, 2.6, 4, 0.16), mats.carBlue);
    elevatedCar.position.set(-3.0, 2.38, 3.1);
    elevatedCar.castShadow = true;

    // Motorcycle Tuning Bay + Tire Stack + Oil Barrels
    const bikeBench = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.65, 1.5, 2, 0.06), mats.carRed);
    bikeBench.position.set(3.0, 0.6, 3.2);
    const bw1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16), mats.wheelRubber);
    bw1.rotation.z = Math.PI / 2;
    bw1.position.set(3.0, 0.24, 2.5);
    const bw2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16), mats.wheelRubber);
    bw2.rotation.z = Math.PI / 2;
    bw2.position.set(3.0, 0.24, 3.9);
    const barrelRed = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 20), mats.autoRed);
    barrelRed.position.set(0.4, 0.5, 3.1);
    const barrelYellow = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 20), mats.autoYellow);
    barrelYellow.position.set(1.1, 0.5, 3.0);

    autoGroup.add(
      autoBody, autoRoof, autoSign, roofTire, roofRim, roofWrenchShaft,
      bay1, bay2, liftCol1, liftCol2, liftPlat, elevatedCar,
      bikeBench, bw1, bw2, barrelRed, barrelYellow
    );
    for (let ty = 0.25; ty <= 1.0; ty += 0.26) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 12, 20), mats.wheelRubber);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(4.8, ty, 3.3);
      autoGroup.add(tire);
    }
    registerShopBuilding(autoGroup, "auto-service");

    // ========================================================
    // 5. PHARMACY (WEST-NORTH HERBAL RX STORE)
    // ========================================================
    const pharmGroup = new THREE.Group();
    pharmGroup.position.set(-13.4, 0, -6.2);

    const pharmBody = new THREE.Mesh(new RoundedBoxGeometry(4.8, 3.3, 5.0, 4, 0.14), mats.pharmLight);
    pharmBody.position.set(0, 1.75, 0);
    pharmBody.castShadow = true;
    const pharmFascia = new THREE.Mesh(new RoundedBoxGeometry(5.0, 0.52, 5.2, 3, 0.1), mats.pharmMint);
    pharmFascia.position.set(0, 3.48, 0);

    // 3D Cross Helper
    const makeCross = (x, y, z, rotY, mat) => {
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.36, 0.16, 2, 0.04), mat);
      const b2 = new THREE.Mesh(new RoundedBoxGeometry(0.36, 1.15, 0.16, 2, 0.04), mat);
      g.add(b1, b2);
      g.position.set(x, y, z);
      g.rotation.y = rotY;
      return g;
    };
    const pharmRoofCross = makeCross(-0.6, 4.35, 0, Math.PI / 4, mats.pharmGreen);
    const pharmFrontCross = makeCross(2.48, 2.75, 0, Math.PI / 2, mats.hospRed);

    // 3D Giant Capsule Pill Sculpture on Roof
    const pillGroup = new THREE.Group();
    const pillHalf1 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 18), mats.hospRed);
    pillHalf1.position.y = 0.32;
    const pillHalf2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 18), mats.villaTrim);
    pillHalf2.position.y = -0.32;
    pillGroup.add(pillHalf1, pillHalf2);
    pillGroup.rotation.z = 0.7;
    pillGroup.position.set(0.8, 4.25, 0.9);

    const pharmGlass = new THREE.Mesh(new RoundedBoxGeometry(0.08, 1.85, 3.5, 2, 0.02), mats.villaGlass);
    pharmGlass.position.set(2.44, 1.25, 0);
    const pharmAwning = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.14, 4.0, 2, 0.04), mats.pharmMint);
    pharmAwning.position.set(2.95, 2.25, 0);
    pharmAwning.rotation.z = -0.22;

    pharmGroup.add(pharmBody, pharmFascia, pharmRoofCross, pharmFrontCross, pillGroup, pharmGlass, pharmAwning);
    for (let sy = 0.72; sy <= 1.8; sy += 0.45) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.05, 3.1), mats.villaTrim);
      shelf.position.set(2.15, sy, 0);
      pharmGroup.add(shelf);
      for (let sz = -1.2; sz <= 1.2; sz += 0.55) {
        const medBox = new THREE.Mesh(
          new RoundedBoxGeometry(0.2, 0.2, 0.22, 2, 0.02),
          sz > 0 ? mats.hospBlue : mats.pharmGreen
        );
        medBox.position.set(2.15, sy + 0.13, sz);
        pharmGroup.add(medBox);
      }
    }
    registerShopBuilding(pharmGroup, "pharmacy");

    // ========================================================
    // 6. SERVICES HUB (WEST-SOUTH TECH, REPAIR & WIFI CENTER)
    // ========================================================
    const servGroup = new THREE.Group();
    servGroup.position.set(-13.4, 0, 5.8);

    const servBody = new THREE.Mesh(new RoundedBoxGeometry(5.0, 3.6, 5.2, 4, 0.15), mats.servSlate);
    servBody.position.set(0, 1.9, 0);
    servBody.castShadow = true;
    const servParapet = new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.46, 5.4, 3, 0.1), mats.servIndigo);
    servParapet.position.set(0, 3.85, 0);
    const servCanopy = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.16, 3.6, 2, 0.04), mats.servIndigo);
    servCanopy.position.set(3.0, 2.25, 0);
    servCanopy.rotation.z = -0.22;

    // Rooftop AC Fan Unit + WiFi Dish
    const acUnit = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.85, 1.1, 2, 0.06), mats.metalPlate);
    acUnit.position.set(-0.8, 4.45, -0.9);
    const acFan = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 18), mats.autoDark);
    acFan.rotation.x = Math.PI / 2;
    acFan.position.set(-0.8, 4.45, -0.32);

    const wifiDish = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.35, 20), mats.villaTrim);
    wifiDish.position.set(1.1, 4.45, 0.9);
    wifiDish.rotation.x = -0.6;
    const wifiMast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.7, 12), mats.metalPlate);
    wifiMast.position.set(1.1, 4.2, 0.9);

    // Facade Silver Wrench Emblem & Display TV/Laptop Window
    const servWrench = new THREE.Mesh(new RoundedBoxGeometry(0.16, 1.25, 0.32, 2, 0.05), mats.servCyan);
    servWrench.position.set(2.58, 2.95, 0);
    servWrench.rotation.x = 0.55;
    const servGlass = new THREE.Mesh(new RoundedBoxGeometry(0.08, 1.75, 3.4, 2, 0.02), mats.villaGlass);
    servGlass.position.set(2.54, 1.2, 0);

    // Exterior Tool Chest + Technician Ladder + Technician
    const toolChest = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.95, 0.75, 2, 0.04), mats.autoRed);
    toolChest.position.set(3.0, 0.62, 1.8);
    const techTorso = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.44, 0.22, 2, 0.04), mats.servIndigo);
    techTorso.position.set(3.1, 0.56, -1.6);
    const techHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), mats.skinTone);
    techHead.position.set(3.1, 0.9, -1.6);

    servGroup.add(
      servBody, servParapet, servCanopy, acUnit, acFan, wifiDish, wifiMast,
      servWrench, servGlass, toolChest, techTorso, techHead
    );
    registerShopBuilding(servGroup, "services");

    // ========================================================
    // 7. HOME ITEMS (EAST-NORTH APPLIANCES & ESSENTIALS MART)
    // ========================================================
    const homeItemsGroup = new THREE.Group();
    homeItemsGroup.position.set(13.4, 0, -6.2);

    const homeItemsBody = new THREE.Mesh(new RoundedBoxGeometry(4.8, 3.3, 5.6, 4, 0.14), mats.homeCream);
    homeItemsBody.position.set(0, 1.75, 0);
    homeItemsBody.castShadow = true;
    const homeItemsFascia = new THREE.Mesh(new RoundedBoxGeometry(5.0, 0.48, 5.8, 3, 0.1), mats.homeTeal);
    homeItemsFascia.position.set(0, 3.48, 0);

    // Tiered Awnings
    [
      [-1.7, mats.awningGreen],
      [0, mats.homeTeal],
      [1.7, mats.awningBlue],
    ].forEach(([az, mat]) => {
      const awn = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.14, 1.75, 2, 0.04), mat);
      awn.position.set(-2.65, 2.35, az);
      awn.rotation.z = 0.24;
      homeItemsGroup.add(awn);
    });

    // Mini 3D Refrigerator + Smart TV + Rice Cooker Outside Display
    const miniFridge = new THREE.Mesh(new RoundedBoxGeometry(0.65, 1.45, 0.65, 2, 0.06), mats.metalPlate);
    miniFridge.position.set(-2.95, 0.85, -1.6);
    const miniTVScreen = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.85, 1.45, 2, 0.03), mats.autoDark);
    miniTVScreen.position.set(-2.9, 1.15, 0.1);
    const miniTVStand = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.55, 1.35, 2, 0.04), mats.crateWood);
    miniTVStand.position.set(-2.9, 0.42, 0.1);
    const miniCooker = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.4, 18), mats.hospRed);
    miniCooker.position.set(-2.9, 0.88, 1.5);
    const cookerStand = new THREE.Mesh(new RoundedBoxGeometry(0.65, 0.55, 0.8, 2, 0.04), mats.crateWood);
    cookerStand.position.set(-2.9, 0.42, 1.5);

    // Rooftop Giant Home Appliance Cube
    const roofBox = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.9, 1.6, 3, 0.08), mats.homeTeal);
    roofBox.position.set(0, 4.15, 0);

    homeItemsGroup.add(
      homeItemsBody, homeItemsFascia, miniFridge, miniTVScreen,
      miniTVStand, miniCooker, cookerStand, roofBox
    );
    registerShopBuilding(homeItemsGroup, "home-items");

    // ========================================================
    // 8. DRESS BOUTIQUE (EAST-SOUTH FASHION STUDIO)
    // ========================================================
    const dressGroup = new THREE.Group();
    dressGroup.position.set(13.4, 0, 4.8);

    const dressBody = new THREE.Mesh(new RoundedBoxGeometry(4.6, 3.4, 4.8, 4, 0.16), mats.dressBlush);
    dressBody.position.set(0, 1.8, 0);
    dressBody.castShadow = true;
    const dressParapet = new THREE.Mesh(new RoundedBoxGeometry(4.8, 0.45, 5.0, 3, 0.1), mats.dressPink);
    dressParapet.position.set(0, 3.6, 0);
    const dressCanopy = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.16, 4.0, 2, 0.04), mats.dressPink);
    dressCanopy.position.set(-2.6, 2.35, 0);
    dressCanopy.rotation.z = 0.24;

    // Couture Rooftop Dress Mannequin Crown Emblem
    const roofSkirt = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.25, 20), mats.dressPink);
    roofSkirt.position.set(0, 4.45, 0);
    const roofBodice = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.6, 16), mats.dressGold);
    roofBodice.position.set(0, 5.2, 0);

    // Storefront Boutique Glass Window with 2 Styled Fashion Mannequins
    const dressWindow = new THREE.Mesh(new RoundedBoxGeometry(0.1, 2.0, 3.6, 2, 0.02), mats.villaGlass);
    dressWindow.position.set(-2.34, 1.25, 0);
    const makeMannequin = (mz, skirtMat) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.18, 16), mats.dressGold);
      base.position.y = 0.2;
      const gown = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 18), skirtMat);
      gown.position.y = 0.8;
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), mats.skinTone);
      top.position.y = 1.4;
      g.add(base, gown, top);
      g.position.set(-2.75, 0.14, mz);
      return g;
    };
    dressGroup.add(
      dressBody, dressParapet, dressCanopy, roofSkirt, roofBodice, dressWindow,
      makeMannequin(-1.1, mats.awningRed),
      makeMannequin(1.1, mats.awningBlue)
    );
    registerShopBuilding(dressGroup, "dress");

    // ========================================================
    // 9. RESTAURANT (SOUTH-EAST BISTRO & OUTDOOR PATIO)
    // ========================================================
    const restGroup = new THREE.Group();
    restGroup.position.set(12.2, 0, 12.8);

    const restBuilding = new THREE.Mesh(new RoundedBoxGeometry(4.6, 3.3, 4.4, 4, 0.14), mats.restTerracotta);
    restBuilding.position.set(0, 1.75, 0);
    restBuilding.castShadow = true;
    const restCanopy = new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.16, 4.2, 2, 0.04), mats.awningGreen);
    restCanopy.position.set(-2.5, 2.3, 0);
    restCanopy.rotation.z = 0.24;

    // Rooftop 3D Giant Coffee Mug + Saucer Sign
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 0.14, 24), mats.villaTrim);
    saucer.position.set(0, 3.48, 0);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.45, 0.85, 22), mats.villaTrim);
    mug.position.set(0, 3.95, 0);
    const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 12, 18), mats.villaTrim);
    mugHandle.position.set(0.62, 3.95, 0);

    restGroup.add(restBuilding, restCanopy, saucer, mug, mugHandle);

    const makeDinerTable = (tx, tz, umbrellaMat) => {
      const tableGroup = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.65, 14), mats.furnWalnut);
      pole.position.set(tx, 0.42, tz);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 20), mats.villaTrim);
      top.position.set(tx, 0.75, tz);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.05, 0.55, 20), umbrellaMat);
      canopy.position.set(tx, 2.15, tz);
      const uPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.0, 14), mats.villaTrim);
      uPole.position.set(tx, 1.15, tz);
      const d1 = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.34, 0.2, 2, 0.04), mats.clothesRed);
      d1.position.set(tx - 0.55, 0.5, tz);
      const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), mats.skinTone);
      h1.position.set(tx - 0.55, 0.76, tz);
      tableGroup.add(pole, top, uPole, canopy, d1, h1);
      restGroup.add(tableGroup);
    };
    // Patio positioned safely in South-East plaza away from loop road
    makeDinerTable(-3.4, -1.0, mats.awningGreen);
    makeDinerTable(-3.4, 1.3, mats.restTerracotta);
    registerShopBuilding(restGroup, "restaurant");

    // ========================================================
    // 10. FURNITURE SHOWROOM (NEW SHOP IN FRONT SOUTH-CENTER GAP!)
    // ========================================================
    const furnGroup = new THREE.Group();
    furnGroup.position.set(2.2, 0, 13.4);

    const furnBody = new THREE.Mesh(new RoundedBoxGeometry(5.6, 3.2, 4.6, 4, 0.14), mats.furnCream);
    furnBody.position.set(0, 1.7, 0);
    furnBody.castShadow = true;
    const furnRoof = new THREE.Mesh(new RoundedBoxGeometry(5.8, 0.42, 4.8, 3, 0.08), mats.furnWalnut);
    furnRoof.position.set(0, 3.45, 0);
    const furnFascia = new THREE.Mesh(new RoundedBoxGeometry(4.6, 0.55, 0.15, 2, 0.04), mats.furnOak);
    furnFascia.position.set(0, 2.95, -2.35);

    // Front Glass Showcase Facing North (-Z toward loop road)
    const furnGlass = new THREE.Mesh(new RoundedBoxGeometry(4.4, 1.85, 0.08, 2, 0.02), mats.villaGlass);
    furnGlass.position.set(0, 1.15, -2.32);

    // Rooftop 3D Wooden Lounge Sofa/Chair Sculpture
    const roofSofaBase = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.4, 0.9, 2, 0.06), mats.furnSofa);
    roofSofaBase.position.set(0, 3.88, 0);
    const roofSofaBack = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.65, 0.22, 2, 0.06), mats.furnSofa);
    roofSofaBack.position.set(0, 4.25, 0.35);
    const roofArmL = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.55, 0.9, 2, 0.04), mats.furnWalnut);
    roofArmL.position.set(-0.75, 4.05, 0);
    const roofArmR = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.55, 0.9, 2, 0.04), mats.furnWalnut);
    roofArmR.position.set(0.75, 4.05, 0);

    // Outdoor Showroom Wooden Deck Displaying Mini Table, Chairs & Sofa
    const deckSofa = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.42, 0.72, 2, 0.06), mats.furnSofa);
    deckSofa.position.set(-1.3, 0.4, -2.85);
    const deckTableTop = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.1, 0.75, 2, 0.03), mats.furnWalnut);
    deckTableTop.position.set(1.2, 0.65, -2.85);
    const deckTableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 12), mats.furnWalnut);
    deckTableLeg.position.set(1.2, 0.35, -2.85);

    furnGroup.add(
      furnBody, furnRoof, furnFascia, furnGlass,
      roofSofaBase, roofSofaBack, roofArmL, roofArmR,
      deckSofa, deckTableTop, deckTableLeg
    );
    registerShopBuilding(furnGroup, "furniture");

    // ========================================================
    // 11. OTHERS VARIETY BAZAAR (NEW SHOP IN SOUTH-WEST GAP!)
    // ========================================================
    const othersGroup = new THREE.Group();
    othersGroup.position.set(-7.0, 0, 13.4);

    const othersBody = new THREE.Mesh(new RoundedBoxGeometry(5.0, 3.1, 4.5, 4, 0.14), mats.othersLavender);
    othersBody.position.set(0, 1.65, 0);
    othersBody.castShadow = true;
    const othersRoof = new THREE.Mesh(new RoundedBoxGeometry(5.2, 0.45, 4.7, 3, 0.08), mats.othersPurple);
    othersRoof.position.set(0, 3.35, 0);
    const othersCanopy = new THREE.Mesh(new RoundedBoxGeometry(4.4, 0.16, 1.4, 2, 0.04), mats.autoYellow);
    othersCanopy.position.set(0, 2.25, -2.55);
    othersCanopy.rotation.x = -0.24;

    // Rooftop 3D Gift Cube + Golden Ribbon Emblem (Variety / Lifestyle "Others")
    const giftCube = new THREE.Mesh(new RoundedBoxGeometry(1.25, 1.05, 1.25, 3, 0.08), mats.othersPurple);
    giftCube.position.set(0, 4.1, 0);
    const ribbon1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 0.22), mats.dressGold);
    ribbon1.position.set(0, 4.1, 0);
    const ribbon2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 1.3), mats.dressGold);
    ribbon2.position.set(0, 4.1, 0);

    // Outdoor Display Booths: Smartphone/Tech Kiosk + Book/Gift Stand + Pet Corner
    const kioskBase = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.72, 0.65, 2, 0.04), mats.crateWood);
    kioskBase.position.set(-1.3, 0.48, -2.7);
    const displayLaptop = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.34, 0.06, 2, 0.02), mats.hospBlue);
    displayLaptop.position.set(-1.3, 1.0, -2.7);
    const petHouse = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.85, 0.8, 2, 0.06), mats.awningRed);
    petHouse.position.set(1.2, 0.54, -2.7);

    othersGroup.add(
      othersBody, othersRoof, othersCanopy, giftCube, ribbon1, ribbon2,
      kioskBase, displayLaptop, petHouse
    );
    registerShopBuilding(othersGroup, "others");

    // ========================================================
    // 12. UTILITY POLES, STREETLAMPS & TREES
    // ========================================================
    const utilityGroup = new THREE.Group();
    diorama.add(utilityGroup);

    const polePositions = [
      [-10.6, -10.6],
      [10.6, -10.6],
      [10.6, 10.6],
      [-10.6, 10.6],
    ];
    const poleTops = [];
    polePositions.forEach(([px, pz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.4, 16), mats.poleWood);
      pole.position.set(px, 2.2, pz);
      pole.castShadow = true;
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.08, 0.08, 2, 0.02), mats.poleWood);
      arm.position.set(px, 4.2, pz);
      utilityGroup.add(pole, arm);
      poleTops.push(new THREE.Vector3(px, 4.2, pz));
    });

    for (let i = 0; i < poleTops.length; i++) {
      const p1 = poleTops[i];
      const p2 = poleTops[(i + 1) % poleTops.length];
      const mid = p1.clone().lerp(p2, 0.5);
      mid.y -= 0.35;
      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const wireGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
      utilityGroup.add(new THREE.Line(wireGeo, mats.wireMat));
    }

    const makeStreetlamp = (lx, lz) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.8, 16), mats.lampMetal);
      pole.position.set(lx, 1.9, lz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.06), mats.lampMetal);
      arm.position.set(lx + 0.3, 3.75, lz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), mats.lampGlow);
      bulb.position.set(lx + 0.65, 3.65, lz);
      utilityGroup.add(pole, arm, bulb);
    };
    makeStreetlamp(-8.6, -8.6);
    makeStreetlamp(8.6, -8.6);
    makeStreetlamp(-8.6, 8.6);
    makeStreetlamp(8.6, 8.6);

    // Working miniature 4-corner traffic signal posts matching the full 3D City rules
    const signalGroups = { r: [], y: [], g: [] };
    [
      [-6.5, -6.5],
      [6.5, -6.5],
      [6.5, 6.5],
      [-6.5, 6.5],
    ].forEach(([sx, sz]) => {
      const sigPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 10), mats.lampMetal);
      sigPost.position.set(sx, 1.35, sz);
      const sigHead = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.82, 0.24, 2, 0.04), mats.lampMetal);
      sigHead.position.set(sx, 2.55, sz);
      const lensGeo = new THREE.SphereGeometry(0.085, 10, 10);
      const rM = new THREE.MeshStandardMaterial({ color: "#450a0a", emissive: "#ef4444", emissiveIntensity: 0.1 });
      const yM = new THREE.MeshStandardMaterial({ color: "#451a03", emissive: "#f59e0b", emissiveIntensity: 0.1 });
      const gM = new THREE.MeshStandardMaterial({ color: "#052e16", emissive: "#22c55e", emissiveIntensity: 0.1 });
      const rS = new THREE.Mesh(lensGeo, rM);
      const yS = new THREE.Mesh(lensGeo, yM);
      const gS = new THREE.Mesh(lensGeo, gM);
      rS.position.set(0, 0.24, 0.12);
      yS.position.set(0, 0, 0.12);
      gS.position.set(0, -0.24, 0.12);
      sigHead.add(rS, yS, gS);
      utilityGroup.add(sigPost, sigHead);
      signalGroups.r.push(rM);
      signalGroups.y.push(yM);
      signalGroups.g.push(gM);
    });
    animatedRefs.current.signalGroups = signalGroups;

    const natureGroup = new THREE.Group();
    diorama.add(natureGroup);
    const makePuffyClayTree = (tx, tz, scale = 1.0, leafMat = mats.leafMid) => {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14 * scale, 0.19 * scale, 1.4 * scale, 16),
        mats.treeTrunk
      );
      trunk.position.y = 0.8 * scale;
      trunk.castShadow = true;
      const f1 = new THREE.Mesh(new THREE.SphereGeometry(1.15 * scale, 22, 18), leafMat);
      f1.position.y = 1.7 * scale;
      f1.castShadow = true;
      const f2 = new THREE.Mesh(new THREE.SphereGeometry(0.88 * scale, 20, 16), mats.leafLight);
      f2.position.set(0.2 * scale, 2.38 * scale, 0);
      tree.add(trunk, f1, f2);
      tree.position.set(tx, 0.1, tz);
      natureGroup.add(tree);
      return tree;
    };
    animatedRefs.current.trees = [
      makePuffyClayTree(-15.2, 14.8, 1.35, mats.leafDark),
      makePuffyClayTree(-15.6, -0.2, 1.15, mats.leafMid),
      makePuffyClayTree(-15.0, -14.8, 1.4, mats.leafLight),
      makePuffyClayTree(15.0, -14.8, 1.35, mats.leafDark),
      makePuffyClayTree(15.6, -0.8, 1.2, mats.leafMid),
      makePuffyClayTree(15.8, 14.8, 1.35, mats.leafLight),
      makePuffyClayTree(-9.2, -15.2, 1.15, mats.leafDark),
      makePuffyClayTree(7.4, -15.2, 1.2, mats.leafMid),
    ];

    // ========================================================
    // 13. DYNAMIC TRAFFIC FLEET
    // ========================================================
    const vehicleGroup = new THREE.Group();
    diorama.add(vehicleGroup);

    const addDioramaBeam = (parent, frontZ, width = 1.6, len = 3.2) => {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(width, len), mats.headlightBeam);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0.05, frontZ + len / 2);
      parent.add(beam);
    };

    const createSedan = (bodyMat) => {
      const car = new THREE.Group();
      const body = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.58, 2.6, 4, 0.18), bodyMat);
      body.position.y = 0.52;
      body.castShadow = true;
      const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.48, 1.5, 4, 0.14), mats.autoDark);
      cabin.position.set(0, 0.94, -0.15);
      const hl1 = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.12, 0.05, 2, 0.02), mats.headlightGlow);
      hl1.position.set(-0.46, 0.52, 1.31);
      const hl2 = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.12, 0.05, 2, 0.02), mats.headlightGlow);
      hl2.position.set(0.46, 0.52, 1.31);
      const tl = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.08, 0.05, 2, 0.02), mats.taillightGlow);
      tl.position.set(0, 0.52, -1.31);
      addDioramaBeam(car, 1.32, 1.8, 3.2);
      car.add(body, cabin, hl1, hl2, tl);

      const wheels = [];
      for (const wx of [-0.72, 0.72]) {
        for (const wz of [-0.75, 0.75]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 18), mats.wheelRubber);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.24, wz);
          car.add(w);
          wheels.push(w);
        }
      }
      return { car, wheels };
    };

    const createCNG = () => {
      const cng = new THREE.Group();
      const lower = new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.5, 2.0, 4, 0.15), mats.cngGreen);
      lower.position.y = 0.42;
      const hood = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.65, 1.3, 4, 0.14), mats.cngYellow);
      hood.position.set(0, 0.95, -0.25);
      const hl1 = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.12, 0.05, 2, 0.02), mats.headlightGlow);
      hl1.position.set(-0.34, 0.44, 1.01);
      const hl2 = hl1.clone();
      hl2.position.x = 0.34;
      const tl = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.08, 0.05, 2, 0.02), mats.taillightGlow);
      tl.position.set(0, 0.44, -1.01);
      addDioramaBeam(cng, 1.02, 1.4, 2.8);
      cng.add(lower, hood, hl1, hl2, tl);
      const wheels = [];
      [
        [0, 0.8],
        [-0.62, -0.6],
        [0.62, -0.6],
      ].forEach(([x, z]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 14), mats.wheelRubber);
        w.rotation.z = Math.PI / 2;
        w.position.set(x, 0.2, z);
        cng.add(w);
        wheels.push(w);
      });
      return { car: cng, wheels };
    };

    const createDeliveryBike = (bikeMat) => {
      const bike = new THREE.Group();
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.35, 0.45, 1.4, 2, 0.06), bikeMat);
      frame.position.y = 0.46;
      const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14), mats.wheelRubber);
      w1.rotation.z = Math.PI / 2;
      w1.position.set(0, 0.24, 0.6);
      const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14), mats.wheelRubber);
      w2.rotation.z = Math.PI / 2;
      w2.position.set(0, 0.24, -0.6);
      const rider = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.48, 0.26, 2, 0.04), mats.clothesGreen);
      rider.position.set(0, 0.86, 0);
      const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), mats.hospRed);
      helmet.position.set(0, 1.25, 0);
      const bag = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.45, 0.38, 2, 0.04), mats.leafLight);
      bag.position.set(0, 0.9, -0.32);
      const hl = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.12, 0.06, 2, 0.02), mats.headlightGlow);
      hl.position.set(0, 0.52, 0.72);
      const tl = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.1, 0.06, 2, 0.02), mats.taillightGlow);
      tl.position.set(0, 0.52, -0.72);
      addDioramaBeam(bike, 0.72, 1.0, 2.5);
      bike.add(frame, w1, w2, rider, helmet, bag, hl, tl);
      return { car: bike, wheels: [w1, w2] };
    };

    const redCar = createSedan(mats.carRed);
    const blueCar = createSedan(mats.carBlue);
    const yellowCar = createSedan(mats.carYellow);
    const cngVeh = createCNG();
    const deliveryBike = createDeliveryBike(mats.carRed);

    const addVehicleHitbox = (group, w, h, d) => {
      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
        })
      );
      hitMesh.position.y = h * 0.5;
      group.add(hitMesh);
    };

    addVehicleHitbox(redCar.car, 1.9, 1.6, 3.0);
    addVehicleHitbox(blueCar.car, 1.9, 1.6, 3.0);
    addVehicleHitbox(yellowCar.car, 1.9, 1.6, 3.0);
    addVehicleHitbox(cngVeh.car, 1.7, 1.7, 2.5);
    addVehicleHitbox(deliveryBike.car, 1.2, 1.7, 2.1);

    const fleet = [
      { mesh: redCar.car, wheels: redCar.wheels, progress: 0.0, speed: 0.032, curSpeed: 0.032, meta: DIORAMA_VEHICLES[0] },
      { mesh: blueCar.car, wheels: blueCar.wheels, progress: 0.2, speed: 0.032, curSpeed: 0.032, meta: DIORAMA_VEHICLES[1] },
      { mesh: yellowCar.car, wheels: yellowCar.wheels, progress: 0.4, speed: 0.031, curSpeed: 0.031, meta: DIORAMA_VEHICLES[2] },
      { mesh: cngVeh.car, wheels: cngVeh.wheels, progress: 0.6, speed: 0.029, curSpeed: 0.029, meta: DIORAMA_VEHICLES[3] },
      { mesh: deliveryBike.car, wheels: deliveryBike.wheels, progress: 0.8, speed: 0.035, curSpeed: 0.035, meta: DIORAMA_VEHICLES[4] },
    ];
    fleet.forEach((v) => {
      v.mesh.userData.vehicle = v.meta;
      vehicleGroup.add(v.mesh);
    });
    animatedRefs.current.fleet = fleet;
    animatedRefs.current.nightMats = {
      headlight: mats.headlightGlow,
      taillight: mats.taillightGlow,
      beam: mats.headlightBeam,
      lamp: mats.lampGlow,
      glass: mats.villaGlass,
    };

    // ========================================================
    // 14. ANIMATED NEIGHBORHOOD WALKERS
    // ========================================================
    const peopleGroup = new THREE.Group();
    diorama.add(peopleGroup);
    const makePedestrian = (shirtMat, pantsMat, pathX, pathZ, dirZ = 1, phase = 0) => {
      const person = new THREE.Group();
      const leg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 10), pantsMat);
      leg1.position.set(-0.08, 0.19, 0);
      const leg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.38, 10), pantsMat);
      leg2.position.set(0.08, 0.19, 0);
      const torso = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.42, 0.2, 2, 0.04), shirtMat);
      torso.position.y = 0.52;
      const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 10), shirtMat);
      arm1.position.set(-0.19, 0.48, 0);
      const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 10), shirtMat);
      arm2.position.set(0.19, 0.48, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), mats.skinTone);
      head.position.y = 0.82;
      person.add(leg1, leg2, torso, arm1, arm2, head);
      person.position.set(pathX, 0.12, pathZ);
      peopleGroup.add(person);
      return { person, leg1, leg2, arm1, arm2, torso, baseZ: pathZ, dirZ, phase };
    };
    animatedRefs.current.walkers = [
      makePedestrian(mats.clothesBlue, mats.clothesDark, -3.8, 6.8, 1, 0),
      makePedestrian(mats.clothesRed, mats.clothesNavy, 3.8, 6.8, -1, 1.4),
      makePedestrian(mats.clothesGreen, mats.clothesDark, -10.5, 2.5, 1, 2.6),
      makePedestrian(mats.clothesYellow, mats.clothesNavy, 10.5, -2.5, 1, 3.2),
      makePedestrian(mats.clothesRed, mats.clothesNavy, 10.5, 2.5, -1, 1.8),
      makePedestrian(mats.clothesGreen, mats.clothesDark, 2.0, -10.5, 1, 0.6),
    ];

    // ========================================================
    // 15. FLOATING BOBBING SHOP NAME PINS
    // ========================================================
    const pinsGroup = new THREE.Group();
    diorama.add(pinsGroup);

    const pinObjects = LANDMARKS.map((lm) => {
      const pinObj = new THREE.Group();
      pinObj.position.set(lm.position[0], lm.position[1], lm.position[2]);
      pinObj.add(createPinSprite(lm));

      const targetOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 12),
        new THREE.MeshBasicMaterial({ color: lm.badgeColor })
      );
      targetOrb.position.y = 0.06;
      pinObj.add(targetOrb);

      pinObj.userData = { landmark: lm, baseY: lm.position[1] };
      pinsGroup.add(pinObj);
      return pinObj;
    });
    animatedRefs.current.pinObjects = pinObjects;

    // ========================================================
    // 16. CLICK & HOVER RAYCASTING FOR ALL 3D SHOPS + PINS + VEHICLES
    // ========================================================
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const interactiveTargets = [...pinsGroup.children, ...clickableBuildings, ...vehicleGroup.children];

    const findInteractiveHit = (clientX, clientY) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const hits = raycaster.intersectObjects(interactiveTargets, true);
      if (hits.length === 0) return null;
      let node = hits[0].object;
      while (node && !node.userData?.landmark && !node.userData?.vehicle && node.parent) {
        node = node.parent;
      }
      if (node?.userData?.vehicle) {
        return { kind: "vehicle", data: node.userData.vehicle };
      }
      if (node?.userData?.landmark) {
        return { kind: "landmark", data: node.userData.landmark };
      }
      return null;
    };

    let downX = 0;
    let downY = 0;
    let lastHoveredVehicleId = null;
    const onPointerDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e) => {
      // Distinguish tap/click from camera drag
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const hit = findInteractiveHit(e.clientX, e.clientY);
      if (hit?.kind === "vehicle") {
        setActiveLandmark(null);
        setActiveVehicle(hit.data);
        setHasInteracted(true);
        setAutoRotate(false);
      } else if (hit?.kind === "landmark") {
        setActiveVehicle(null);
        setActiveLandmark(hit.data);
        setHasInteracted(true);
        setAutoRotate(false);
      }
    };

    const onPointerMove = (e) => {
      const hit = findInteractiveHit(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      const nextVehicleId = hit?.kind === "vehicle" ? hit.data.id : null;
      if (nextVehicleId !== lastHoveredVehicleId) {
        lastHoveredVehicleId = nextVehicleId;
        setHoveredVehicle(hit?.kind === "vehicle" ? hit.data : null);
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    // Animation Loop
    let animId;
    const startTime = performance.now();
    let lastTime = startTime;
    const renderLoop = () => {
      animId = requestAnimationFrame(renderLoop);
      const now = performance.now();
      const delta = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      const time = (now - startTime) / 1000;
      lastTime = now;

      controls.update();

      // Animate miniature traffic signals (Red -> Yellow -> Green)
      const sigCycle = time % 12;
      const sigPhase = sigCycle < 5 ? "green" : sigCycle < 6.5 ? "yellow" : "red";
      const sg = animatedRefs.current.signalGroups;
      if (sg) {
        sg.r.forEach((m) => { m.emissiveIntensity = sigPhase === "red" ? 2.4 : 0.08; });
        sg.y.forEach((m) => { m.emissiveIntensity = sigPhase === "yellow" ? 2.4 : 0.08; });
        sg.g.forEach((m) => { m.emissiveIntensity = sigPhase === "green" ? 2.4 : 0.08; });
      }

      if (animatedRefs.current.fleet) {
        const fleetArr = animatedRefs.current.fleet;
        const crosswalkStops = [0.22, 0.72]; // stop cleanly ahead of zebra crosswalks on red/yellow
        for (let i = 0; i < fleetArr.length; i += 1) {
          const v = fleetArr[i];
          let targetSpeed = v.speed;

          // Obey red/yellow signal just before crosswalks
          if (sigPhase !== "green") {
            for (const stopP of crosswalkStops) {
              let dist = (stopP - v.progress) % 1;
              if (dist < 0) dist += 1;
              if (dist < 0.035) {
                targetSpeed = 0;
                break;
              }
            }
          }

          // Safe following distance behind vehicle ahead on loop (zero collisions!)
          for (let j = 0; j < fleetArr.length; j += 1) {
            if (i === j) continue;
            let gap = (fleetArr[j].progress - v.progress) % 1;
            if (gap < 0) gap += 1;
            if (gap < 0.115) {
              targetSpeed = 0;
              break;
            }
            if (gap < 0.175) {
              targetSpeed = Math.min(targetSpeed, v.speed * ((gap - 0.115) / 0.06));
            }
          }

          v.curSpeed += (targetSpeed - v.curSpeed) * Math.min(1, delta * 7);
          v.progress = (v.progress + v.curSpeed * delta) % 1;
          const { x, z, heading } = getRoadTrackPoint(v.progress);
          v.mesh.position.set(x, roadY, z);
          v.mesh.rotation.y = heading;
          if (v.curSpeed > 0.001) {
            v.wheels?.forEach((w) => {
              w.rotation.x += delta * 12 * (v.curSpeed / v.speed);
            });
          }
        }
      }

      if (animatedRefs.current.pinObjects) {
        animatedRefs.current.pinObjects.forEach((pin, i) => {
          pin.position.y = pin.userData.baseY + Math.sin(time * 2.5 + i * 0.75) * 0.14;
        });
      }

      if (animatedRefs.current.walkers) {
        animatedRefs.current.walkers.forEach((w) => {
          const walkPhase = Math.sin(time * 7 + w.phase);
          w.leg1.rotation.x = walkPhase * 0.55;
          w.leg2.rotation.x = -walkPhase * 0.55;
          w.arm1.rotation.x = -walkPhase * 0.5;
          w.arm2.rotation.x = walkPhase * 0.5;
          w.torso.position.y = 0.52 + Math.abs(Math.sin(time * 7 + w.phase)) * 0.04;
          w.person.position.z = w.baseZ + Math.sin(time * 0.7 + w.phase) * 0.8 * w.dirZ;
        });
      }

      if (animatedRefs.current.trees) {
        animatedRefs.current.trees.forEach((tree, idx) => {
          tree.rotation.z = Math.sin(time * 1.5 + idx) * 0.02;
        });
      }

      if (selectionRingRef.current?.visible) {
        selectionRingRef.current.rotation.y = time * 1.2;
        selectionRingRef.current.material.opacity = 0.55 + Math.sin(time * 4) * 0.3;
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
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Time of Day Lighting
  useEffect(() => {
    const lights = lightsRef.current;
    const scene = sceneRef.current;
    if (!lights || !scene) return;

    if (timeOfDay === "day") {
      scene.background.set("#F8F9FA");
      lights.ambientLight.color.set("#fff8ee");
      lights.ambientLight.intensity = 1.25;
      lights.dirLight.color.set("#fff4e0");
      lights.dirLight.intensity = 2.55;
      lights.fillLight.color.set("#c2dcff");
      lights.fillLight.intensity = 0.95;
    } else if (timeOfDay === "sunset") {
      scene.background.set("#fef2f2");
      lights.ambientLight.color.set("#fed7aa");
      lights.ambientLight.intensity = 1.5;
      lights.dirLight.color.set("#ea580c");
      lights.dirLight.intensity = 2.8;
      lights.fillLight.color.set("#c084fc");
      lights.fillLight.intensity = 1.1;
    } else {
      scene.background.set("#090d16");
      lights.ambientLight.color.set("#1e1b4b");
      lights.ambientLight.intensity = 0.65;
      lights.dirLight.color.set("#38bdf8");
      lights.dirLight.intensity = 0.95;
      lights.fillLight.color.set("#6366f1");
      lights.fillLight.intensity = 0.55;
    }

    // Turn ON vehicle headlights, taillights, soft headlight beams & streetlights in night mode
    const nm = animatedRefs.current.nightMats;
    if (nm) {
      const isNight = timeOfDay === "night";
      const isSunset = timeOfDay === "sunset";
      nm.headlight.emissiveIntensity = isNight ? 3.2 : isSunset ? 1.6 : 0.45;
      nm.taillight.emissiveIntensity = isNight ? 2.8 : isSunset ? 1.4 : 0.35;
      nm.beam.opacity = isNight ? 0.32 : isSunset ? 0.12 : 0;
      nm.lamp.emissiveIntensity = isNight ? 2.6 : isSunset ? 1.15 : 0.35;
      nm.glass.emissive.set("#fde047");
      nm.glass.emissiveIntensity = isNight ? 0.9 : isSunset ? 0.38 : 0.0;
    }
  }, [timeOfDay]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  const handleResetCamera = useCallback(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(32, 25, 32);
      controlsRef.current.target.set(0, 1.6, 0);
      controlsRef.current.update();
      setAutoRotate(true);
    }
  }, []);

  return (
    <div
      className={`relative select-none transition-all duration-300 mx-auto w-full max-w-[700px] sm:h-[600px] lg:h-[640px] ${
        activeLandmark || activeVehicle ? "h-[560px]" : "h-[380px]"
      }`}
    >
      {/* 3D WebGL Canvas */}
      <div
        ref={mountRef}
        className="h-full w-full overflow-hidden bg-[#F8F9FA] ring-1 ring-forest/10 cursor-grab active:cursor-grabbing transition-colors duration-500 shadow-2xl rounded-[24px] sm:rounded-[36px]"
      />

      {/* Top Left Clickable Blinking Pill -> Opens Full 3D Metropolis World */}
      <Link
        to="/city-3d"
        data-testid="explore-3d-city-link"
        title="Click to open the full interactive 3D City World"
        className="group absolute left-3 top-3 sm:left-4 sm:top-4 z-20 flex items-center gap-1.5 sm:gap-2 rounded-full border-2 border-emerald-400/80 bg-white/96 px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-[0_0_20px_rgba(16,185,129,0.45)] backdrop-blur-md transition-all duration-300 hover:scale-105 hover:border-lime hover:bg-forest hover:text-white animate-pulse hover:animate-none"
      >
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-90" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-emerald-200" />
        </span>
        <span className="text-[10px] sm:text-xs font-extrabold tracking-tight text-forest group-hover:text-white">
          3D Neighborhood Diorama · Live
        </span>
        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white group-hover:bg-lime group-hover:text-forest transition">
          <Expand size={9} />
          <span className="hidden sm:inline">3D City</span>
        </span>
      </Link>

      {/* Top Right Controls (Day / Sunset / Night) */}
      <div className="absolute right-3 top-3 sm:right-4 sm:top-4 z-10 flex items-center gap-1.5">
        <div className="flex items-center gap-1 rounded-full border border-forest/10 bg-white/92 p-1 shadow-sm backdrop-blur-md">
          <button
            type="button"
            onClick={() => setTimeOfDay("day")}
            className={`grid h-7 w-7 place-items-center rounded-full transition ${
              timeOfDay === "day"
                ? "bg-amber-100 text-amber-900 shadow-xs font-bold"
                : "text-slate-500 hover:text-slate-800"
            }`}
            title="Sunny Daylight"
          >
            <Sun size={14} />
          </button>
          <button
            type="button"
            onClick={() => setTimeOfDay("sunset")}
            className={`grid h-7 w-7 place-items-center rounded-full transition ${
              timeOfDay === "sunset"
                ? "bg-orange-100 text-orange-900 shadow-xs font-bold"
                : "text-slate-500 hover:text-slate-800"
            }`}
            title="Golden Sunset"
          >
            <Sunset size={14} />
          </button>
          <button
            type="button"
            onClick={() => setTimeOfDay("night")}
            className={`grid h-7 w-7 place-items-center rounded-full transition ${
              timeOfDay === "night"
                ? "bg-indigo-900 text-indigo-100 shadow-xs font-bold"
                : "text-slate-500 hover:text-slate-800"
            }`}
            title="Cozy Night"
          >
            <Moon size={14} />
          </button>
        </div>
      </div>

      {/* Bottom Control Dock */}
      <div className="absolute bottom-3 inset-x-3 sm:bottom-4 sm:inset-x-4 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => setAutoRotate((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-bold transition shadow-sm backdrop-blur-md ${
              autoRotate
                ? "bg-forest text-lime shadow-forest/20"
                : "border border-forest/15 bg-white/90 text-forest hover:bg-forest hover:text-white"
            }`}
          >
            <RotateCw size={12} className={autoRotate ? "animate-spin" : ""} />
            {autoRotate ? "Auto-Spin ON" : "Auto-Spin"}
          </button>
          <button
            type="button"
            onClick={handleResetCamera}
            className="inline-flex items-center gap-1 rounded-full border border-forest/15 bg-white/90 px-3 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-forest shadow-sm backdrop-blur-md transition hover:bg-forest hover:text-white"
          >
            <Compass size={13} /> Reset View
          </button>
        </div>

        <span className="rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-forest/80 backdrop-blur-md shadow-xs hidden sm:inline-block">
          🔍 Click any Shop or Vehicle · Scroll to Zoom
        </span>
      </div>

      {/* Live Hover Preview Pill for 3D Vehicles */}
      {hoveredVehicle && !activeVehicle && !activeLandmark && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full border border-emerald-300/70 bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-forest shadow-lg backdrop-blur-md">
          <span>{hoveredVehicle.icon}</span>
          <span>{hoveredVehicle.label}</span>
          <span className="text-slate-300">·</span>
          <span className="text-emerald-700">
            {vehiclePartnerMap[hoveredVehicle.id]?.name || "Delivery Partner"}
          </span>
        </div>
      )}

      {/* MINIMAL SHOP SHOWCASE DRAWER MATCHING WEBSITE DESIGN */}
      {activeLandmark && (
        <div className="absolute inset-2 sm:inset-auto sm:right-3 sm:top-3 sm:bottom-12 z-30 sm:w-[355px] flex flex-col overflow-hidden rounded-[20px] sm:rounded-[26px] border border-forest/15 bg-white/96 text-forest shadow-2xl shadow-forest/15 backdrop-blur-xl ring-1 ring-black/5 dark:border-white/10 dark:bg-slate-900/96 dark:text-white animate-in fade-in slide-in-from-right-4 duration-200">
          {/* Minimal Panel Header */}
          <div className="border-b border-slate-100 bg-[#f5f8f2]/90 px-3.5 py-2.5 dark:border-white/10 dark:bg-slate-800/70">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs"
                    style={{ backgroundColor: activeLandmark.badgeColor }}
                  >
                    {activeLandmark.icon} {activeLandmark.category}
                  </span>
                  <span className="rounded-full bg-lime/60 px-2 py-0.5 text-[10px] font-extrabold text-forest dark:bg-emerald-900/50 dark:text-lime">
                    {activeLandmark.rating}
                  </span>
                </div>
                <h3 className="mt-1 truncate text-sm sm:text-base font-black tracking-tight text-forest dark:text-white">
                  {activeLandmark.name}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                  {activeLandmark.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLandmark(null)}
                aria-label="Close shop details"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-slate-500 shadow-2xs ring-1 ring-slate-200/80 hover:bg-forest hover:text-white transition dark:bg-slate-800 dark:text-slate-300 dark:ring-white/10"
              >
                <X size={15} />
              </button>
            </div>

            {/* Clean Single-Line Sub-Tabs (No Multi-Line Wrapping) */}
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBoxTab("items")}
                className={`flex-1 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  boxTab === "items"
                    ? "bg-forest text-lime shadow-sm"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-forest dark:bg-slate-800 dark:text-slate-300 dark:ring-white/10"
                }`}
              >
                Items ({shopShowcase.items.length})
              </button>
              <button
                type="button"
                onClick={() => setBoxTab("shops")}
                className={`flex-1 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  boxTab === "shops"
                    ? "bg-forest text-lime shadow-sm"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-forest dark:bg-slate-800 dark:text-slate-300 dark:ring-white/10"
                }`}
              >
                Shops ({shopShowcase.shops.length})
              </button>
            </div>
          </div>

          {/* Scrollable Catalog Body (sized so all 5 cards fit visibly across devices) */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 space-y-1.5 bg-cream/40 dark:bg-slate-900/40">
            {boxTab === "items" ? (
              shopShowcase.items.length > 0 ? (
                shopShowcase.items.map((item) => {
                  const isService = item._kind === "service";
                  const route = isService ? `/services/${item._id}` : `/products/${item._id}`;
                  const imgSrc = getImageUrl(item.images?.[0], "owners");
                  const effectivePrice =
                    item.discountPrice && item.discountPrice < item.price
                      ? item.discountPrice
                      : item.price;

                  const compactPrice = (val) => `৳${Number(val).toLocaleString("en-IN")}`;

                  return (
                    <div
                      key={item._id}
                      className="group rounded-2xl border border-slate-200/80 bg-white p-1.5 sm:p-2 text-slate-900 shadow-2xs transition hover:border-emerald-500/40 hover:shadow-md dark:border-white/10 dark:bg-slate-800/90 dark:text-white"
                    >
                      <div className="flex items-center gap-2 sm:gap-2.5">
                        <Link
                          to={route}
                          className="relative h-11 w-11 sm:h-12 sm:w-12 shrink-0 overflow-hidden rounded-xl bg-cream border border-slate-100 grid place-items-center dark:bg-slate-700 dark:border-white/10"
                        >
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={item.name}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                          ) : isService ? (
                            <Wrench size={17} className="text-emerald-700 dark:text-lime" />
                          ) : (
                            <Package size={17} className="text-emerald-700 dark:text-lime" />
                          )}
                        </Link>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <Link
                              to={route}
                              className="min-w-0 truncate text-xs font-extrabold text-forest hover:text-emerald-700 flex items-center gap-1 dark:text-white dark:hover:text-lime"
                            >
                              <span className="truncate">{item.name}</span>
                              {isVerified(item) && <VerifiedBadge size={12} title="Verified" />}
                            </Link>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                                isService
                                  ? "bg-sky-50 text-sky-700 border border-sky-200/70 dark:bg-sky-900/40 dark:text-sky-300"
                                  : "bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-900/40 dark:text-emerald-300"
                              }`}
                            >
                              {isService ? "Service" : "Product"}
                            </span>
                          </div>

                          <p className="mt-0.5 truncate text-[10px] font-semibold text-slate-500 flex items-center gap-1 dark:text-slate-400">
                            <Store size={10} className="text-emerald-600 shrink-0 dark:text-emerald-400" />
                            <span className="truncate">
                              {item.shop?.name || activeLandmark.name}
                              {user?.role === "admin" && (item.owner?.name || item.shop?.ownerName || item.shop?.owner?.name)
                                ? ` · Owner: ${item.owner?.name || item.shop?.ownerName || item.shop?.owner?.name}`
                                : ""}
                            </span>
                            {isVerified(item.shop) && <VerifiedBadge size={10} />}
                          </p>

                          <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
                            <div className="flex flex-wrap items-baseline gap-1 min-w-0">
                              <span className="text-xs font-black text-forest dark:text-lime whitespace-nowrap">
                                {Number(effectivePrice) > 0
                                  ? compactPrice(effectivePrice)
                                  : item.isNegotiable
                                  ? "Negotiable"
                                  : isService
                                  ? "Call / Book"
                                  : compactPrice(0)}
                              </span>
                              {item.discountPrice && item.discountPrice < item.price && (
                                <span className="text-[10px] text-slate-400 line-through whitespace-nowrap">
                                  {compactPrice(item.price)}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {!isService && Number(effectivePrice) > 0 && (!user || user.role === "customer") && (
                                <button
                                  type="button"
                                  onClick={(e) => handleQuickAddCart(e, item)}
                                  className="inline-flex items-center gap-1 rounded-full bg-forest px-2 py-0.5 text-[10px] font-bold text-lime hover:bg-emerald-800 transition whitespace-nowrap"
                                >
                                  <ShoppingBag size={10} /> + Cart
                                </button>
                              )}
                              <Link
                                to={route}
                                className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-forest hover:bg-lime/50 transition whitespace-nowrap dark:bg-slate-700 dark:text-slate-100"
                              >
                                {isService && (!user || user.role === "customer") ? "Book" : "View"} <ArrowRight size={10} />
                              </Link>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-2xl border border-dashed border-forest/20 bg-white/80 p-5 text-center text-forest dark:border-white/15 dark:bg-slate-800/60 dark:text-white">
                  <Sparkles className="mx-auto mb-2 text-emerald-700 dark:text-lime" size={22} />
                  <p className="text-xs font-bold">No items listed yet in {activeLandmark.name}</p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Explore registered local shops or browse all neighborhood listings.
                  </p>
                </div>
              )
            ) : shopShowcase.shops.length > 0 ? (
              shopShowcase.shops.map((shop) => {
                const logoSrc = getImageUrl(shop.logo || shop.coverImage, "owners");
                return (
                  <Link
                    key={shop._id}
                    to={`/shops/${shop._id}`}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 text-slate-900 shadow-2xs transition hover:border-emerald-500/40 hover:shadow-md dark:border-white/10 dark:bg-slate-800/90 dark:text-white"
                  >
                    <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-lime/30 border border-forest/10 text-forest font-black dark:bg-emerald-900/40 dark:text-lime">
                      {logoSrc ? (
                        <img src={logoSrc} alt={shop.name} className="h-full w-full object-cover" />
                      ) : (
                        (shop.name || "S").slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-extrabold text-forest flex items-center gap-1 dark:text-white">
                        <span className="truncate">{shop.name}</span>
                        {isVerified(shop) && <VerifiedBadge size={12} title="Verified Shop" />}
                      </p>
                      <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {shop.category?.name || activeLandmark.category}
                        {shop.area ? ` · ${shop.area}` : ""}
                      </p>
                    </div>
                    <ExternalLink size={14} className="shrink-0 text-emerald-700 dark:text-lime" />
                  </Link>
                );
              })
            ) : (
              <div className="rounded-2xl border border-dashed border-forest/20 bg-white/80 p-5 text-center text-forest dark:border-white/15 dark:bg-slate-800/60 dark:text-white">
                <Store className="mx-auto mb-2 text-emerald-700 dark:text-lime" size={22} />
                <p className="text-xs font-bold">No shops registered under {activeLandmark.name} yet</p>
              </div>
            )}
          </div>

          {/* Minimal Panel Footer */}
          <div className="border-t border-slate-100 bg-white/95 p-2.5 dark:border-white/10 dark:bg-slate-900">
            <Link
              to={activeLandmark.link}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-1.5 text-xs font-extrabold text-lime shadow-md transition hover:bg-forest/90"
            >
              Explore All {activeLandmark.name} <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      )}

      {/* VEHICLE DELIVERY PARTNER CARD OVERLAY */}
      {activeVehicle && (
        <div
          data-testid="vehicle-delivery-drawer"
          className="absolute inset-2 sm:inset-auto sm:right-3 sm:top-3 sm:bottom-12 z-30 sm:w-[355px] flex flex-col overflow-hidden rounded-[20px] sm:rounded-[26px] border border-forest/15 bg-white/96 text-forest shadow-2xl shadow-forest/15 backdrop-blur-xl ring-1 ring-black/5 dark:border-white/10 dark:bg-slate-900/96 dark:text-white animate-in fade-in slide-in-from-right-4 duration-200"
        >
          <div className="border-b border-slate-100 bg-[#f5f8f2]/90 px-4 py-3 dark:border-white/10 dark:bg-slate-800/70">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
                  style={{ backgroundColor: activeVehicle.color }}
                >
                  <span>{activeVehicle.icon}</span>
                  <span>{activeVehicle.vehicleType}</span>
                </span>
                <h3 className="mt-1.5 truncate text-sm sm:text-base font-black tracking-tight text-forest dark:text-white">
                  {activeVehicle.label}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-300">
                  Assigned Live Delivery Platform
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveVehicle(null)}
                aria-label="Close delivery vehicle details"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-slate-500 shadow-2xs ring-1 ring-slate-200/80 hover:bg-forest hover:text-white transition dark:bg-slate-800 dark:text-slate-300 dark:ring-white/10"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-cream/40 dark:bg-slate-900/40">
            {(() => {
              const partner = vehiclePartnerMap[activeVehicle.id];
              if (!partner) {
                return (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-800">
                    <Truck size={26} className="mx-auto text-slate-400" />
                    <p className="mt-2 text-xs font-bold text-forest dark:text-white">
                      No delivery website active right now
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Delivery platforms added from the Admin Panel will appear here automatically.
                    </p>
                  </div>
                );
              }
              const favicon = partner.logo
                ? getImageUrl(partner.logo)
                : getPartnerDomainFavicon(partner.url || partner.portalUrl);
              const portalTarget = partner.portalUrl || partner.url;

              return (
                <div className="rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <div className="flex items-center gap-3">
                    <span
                      className={`grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl text-sm font-black shadow-2xs ${
                        partner.accent || "bg-forest text-white"
                      }`}
                    >
                      {favicon ? (
                        <img
                          src={favicon}
                          alt={partner.name}
                          className="h-full w-full bg-white object-contain p-1.5"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <span>{partner.shortCode || partner.name?.slice(0, 2).toUpperCase()}</span>
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-lime">
                        Delivery Platform
                      </p>
                      <h4 className="truncate text-base font-black text-forest dark:text-white">
                        {partner.name}
                      </h4>
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                        <ShieldCheck size={10} className="text-emerald-600" />
                        {partner.category || "Courier"}
                      </span>
                    </div>
                  </div>

                  {partner.tagline && (
                    <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
                      {partner.tagline}
                    </p>
                  )}

                  {partner.hotline && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <Phone size={11} className="text-emerald-700 dark:text-lime" /> Hotline: {partner.hotline}
                    </p>
                  )}

                  {partner.features?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {partner.features.map((feat) => (
                        <span
                          key={feat}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
                    <a
                      href={portalTarget}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-xs sm:btn-sm flex-1 rounded-xl border-0 bg-forest text-white hover:bg-forest/90"
                    >
                      <span>Open Delivery Website</span>
                      <ExternalLink size={12} />
                    </a>
                    {partner.url && partner.url !== portalTarget && (
                      <a
                        href={partner.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-xs sm:btn-sm rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      >
                        Home
                      </a>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Quick Vehicle Switcher */}
            <div>
              <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Inspect Other Delivery Vehicles
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {DIORAMA_VEHICLES.map((v) => {
                  const paired = vehiclePartnerMap[v.id];
                  const isCurrent = activeVehicle.id === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setActiveVehicle(v)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                        isCurrent
                          ? "border-forest bg-emerald-50 font-extrabold text-forest dark:border-lime dark:bg-emerald-950/60 dark:text-white"
                          : "border-slate-200/80 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span>{v.icon}</span>
                        <span className="truncate">{v.label}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-slate-700 dark:text-lime">
                        {paired?.name || "Courier"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Initial Interaction Guidance Hint */}
      {!hasInteracted && !activeLandmark && !activeVehicle && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <div className="animate-bounce rounded-full border border-forest/15 bg-white/92 px-4 py-2 text-xs font-semibold text-forest shadow-xl backdrop-blur-md">
            ✦ Click any 3D shop or vehicle · Drag to explore
          </div>
        </div>
      )}
    </div>
  );
}
