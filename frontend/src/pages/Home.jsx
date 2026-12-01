import { useState, useMemo, Component } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  LocateFixed,
  MapPin,
  MessageSquare,
  MoveUpRight,
  Package,
  Rotate3d,
  Sparkles,
  Star,
  Store,
  Users,
  WandSparkles,
  Wrench,
  X,
  Zap,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import SearchBar from "../components/SearchBar";
import ShopCard from "../components/ShopCard";
import { CardSkeleton } from "../components/Loader";
import ProductImageSlider from "../components/ProductImageSlider";
import { useCollection } from "../hooks/useApi";
import { useAuth } from "../contexts/AuthContext";
import { formatCurrency } from "../utils/currency";
import { getImageUrl } from "../utils/imageUrl";
import { calculateLocationScore } from "../utils/proximity";
import Hero3DIsland from "../components/3d/Hero3DIsland";
import DiscountDealsShowcase from "../components/DiscountDealsShowcase";
import ServiceDealsShowcase from "../components/ServiceDealsShowcase";
import SpatialNeighborhoodRadar from "../components/3d/SpatialNeighborhoodRadar";
import Card3DTilt from "../components/3d/Card3DTilt";
import Background3DParticles from "../components/3d/Background3DParticles";
import AdsClipsShowcase from "../components/AdsClipsShowcase";
import MapView from "../components/MapView";
import { BANGLADESH_DISTRICTS } from "../../../shared/bangladeshAdministrativeData.js";
import { VerifiedBadge, isVerified } from "../utils/verification";

class ClipsErrorBoundary extends Component {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(err) { console.warn("ClipsErrorBoundary caught:", err); }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function matchesCategory(item, primaryCats, matchWords) {
  const catNames = [
    item.category?.name,
    ...(item.categories?.map((c) => c?.name || c) || []),
  ]
    .filter(Boolean)
    .map((n) => n.toLowerCase());

  if (primaryCats.some((c) => catNames.includes(c))) return true;

  // Match title & description strictly before checking owner-chosen secondary tags
  const coreText = [item.name, item.description, ...catNames].filter(Boolean).join(" ").toLowerCase();
  if (matchWords.some((w) => new RegExp(`\\b${w}`, "i").test(coreText))) return true;

  // Check keywords only if item has no overriding primary category outside this group
  if (!item.category?.name) {
    const kwText = (item.keywords || []).join(" ").toLowerCase();
    return matchWords.some((w) => kwText.includes(w));
  }
  return false;
}

const CATEGORIES_DATA = [
  {
    id: "food-drink",
    icon: "🥐",
    title: "Food & drink",
    count: "Freshly made nearby",
    color: "from-amber-500/20 to-orange-500/10",
    glowColor: "border-amber-300 shadow-amber-500/10",
    badgeColor: "bg-amber-100 text-amber-900 border-amber-200",
    keywords: [
      "Restaurant", "Fast Food", "Cafe", "Bakery", "Biryani",
      "Burger", "Pizza", "Coffee", "Sweets", "Grocery"
    ],
    matcher: (item) =>
      matchesCategory(item, ["food & drink", "restaurant", "cafe", "grocery", "super shop"], [
        "food", "drink", "grocery", "restaurant", "cafe", "bakery", "sweet",
        "snack", "beverage", "super shop", "catering", "burger",
        "pizza", "shawarma", "sandwich", "pasta", "fries", "fried chicken",
        "biryani", "kacchi", "grill", "kebab", "tea", "coffee", "juice",
        "cake", "pastry", "donut", "misti", "bismillah"
      ]),
  },
  {
    id: "health-beauty",
    icon: "🌿",
    title: "Health & beauty",
    count: "Care close to home",
    color: "from-emerald-500/20 to-lime-500/10",
    glowColor: "border-emerald-300 shadow-emerald-500/10",
    badgeColor: "bg-emerald-100 text-emerald-900 border-emerald-200",
    keywords: [
      "Medicine", "Pharmacy", "Healthcare", "Doctor Appointment", "First Aid",
      "Beauty Salon", "Cosmetics", "Skincare", "Spa", "Fitness"
    ],
    matcher: (item) =>
      matchesCategory(item, ["pharmacy", "health & beauty"], [
        "health", "beauty", "cosmetic", "medicine", "pharmacy", "doctor",
        "clinic", "salon", "hair", "spa", "skincare", "fitness", "gym", "yoga",
        "wellness", "parlor", "massage", "dental", "vitamin", "saline",
        "first aid", "supplement", "maxpro", "gastric", "antiseptic", "medi"
      ]),
  },
  {
    id: "home-lifestyle",
    icon: "🧵",
    title: "Home & lifestyle",
    count: "Thoughtful local finds",
    color: "from-teal-500/20 to-emerald-500/10",
    glowColor: "border-teal-300 shadow-teal-500/10",
    badgeColor: "bg-teal-100 text-teal-900 border-teal-200",
    keywords: [
      "Furniture", "Home Decor", "Sofa", "Bed", "Home Appliances",
      "Fashion", "Clothing", "Shoes", "Watch", "Accessories"
    ],
    matcher: (item) =>
      matchesCategory(item, ["furniture", "home appliances", "fashion", "clothing"], [
        "furniture", "home decor", "table", "bed", "chair", "sofa", "fashion",
        "clothing", "cloth", "dress", "shirt", "pant", "shoe", "watch", "lifestyle",
        "wardrobe", "fridge", "cooker", "smart tv", "appliance", "decor"
      ]),
  },
  {
    id: "services",
    icon: "🔧",
    title: "Services",
    count: "A little help, nearby",
    color: "from-sky-500/20 to-blue-500/10",
    glowColor: "border-sky-300 shadow-sky-500/10",
    badgeColor: "bg-sky-100 text-sky-900 border-sky-200",
    keywords: [
      "Construction", "Builder", "Car Service", "Bike Service", "Electrician",
      "Plumber", "AC Repair", "Electronics Repair", "Home Cleaning", "Laundry"
    ],
    matcher: (item) => {
      if (item.shopType === "service" || item.durationMinutes !== undefined || item.bookingCount !== undefined) {
        return true;
      }
      return matchesCategory(item, ["repair services", "internet & broadband", "laundry", "construction & builder", "freelance services"], [
        "construction", "builder", "contractor", "renovation", "mason",
        "repair", "electrician", "plumber", "plumbing", "servicing",
        "bike service", "car service", "laundry", "wifi", "broadband", "technician"
      ]);
    },
  },
  {
    id: "arts-gifts",
    icon: "🎨",
    title: "Arts & gifts",
    count: "Made around the corner",
    color: "from-purple-500/20 to-pink-500/10",
    glowColor: "border-purple-300 shadow-purple-500/10",
    badgeColor: "bg-purple-100 text-purple-900 border-purple-200",
    keywords: [
      "Gift Shop", "Handicrafts", "Painting", "Jewelry", "Flowers",
      "Books & Stationery", "Photography", "Graphic Design", "Tailoring", "Artwork"
    ],
    matcher: (item) =>
      matchesCategory(item, ["art", "book shop", "books", "books & stationery", "bookstore", "stationery", "education"], [
        "art", "gift", "photo", "craft", "handmade", "pottery", "paint",
        "jewel", "flower", "stationery", "tailor", "book", "library", "novel", "notebook"
      ]),
  },
  {
    id: "pets-family",
    icon: "🐾",
    title: "Pets & family",
    count: "Good things for everyone",
    color: "from-rose-500/20 to-amber-500/10",
    glowColor: "border-rose-300 shadow-rose-500/10",
    badgeColor: "bg-rose-100 text-rose-900 border-rose-200",
    keywords: [
      "Pet Care", "Pet Food", "Cat", "Dog", "Bird",
      "Fish & Aquarium", "Veterinary", "Pet Grooming", "Baby Care", "Toys"
    ],
    matcher: (item) =>
      matchesCategory(item, ["pet care", "hotel & resort", "sports & fitness", "travel agency"], [
        "pet", "dog", "cat", "bird", "pigeon", "parrot", "cockatiel", "lovebird", "budgie",
        "finch", "canary", "macaw", "cockatoo", "aquarium", "vet", "grooming",
        "toy", "baby", "kid", "family"
      ]),
  },
];

function SectionHeading({ eyebrow, title, note, link, mapLink, action = "Explore all" }) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-6 rounded-full bg-lime" />
          <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-800">{eyebrow}</p>
        </div>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-forest sm:text-4xl">{title}</h2>
        {note && <p className="mt-2 text-sm text-slate-500">{note}</p>}
      </div>
      {(link || mapLink) && (
        <div className="flex flex-wrap items-center gap-3">
          {mapLink && (
            <Link
              to={mapLink}
              className="inline-flex items-center gap-1.5 rounded-full border border-forest/15 bg-white px-3.5 py-1.5 text-xs font-bold text-forest shadow-2xs transition hover:bg-forest hover:text-white"
            >
              <MapPin size={13} className="text-emerald-700" />
              <span>Map View</span>
            </Link>
          )}
          {link && (
            <Link
              to={link}
              className="inline-flex items-center gap-2 text-sm font-bold text-forest transition hover:text-emerald-700"
            >
              {action}
              <ArrowRight size={16} />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const shopsQuery = useCollection("/shops", { limit: 4, popular: true });
  const productsQuery = useCollection("/products", { limit: 4, trending: true });
  const servicesQuery = useCollection("/services", { limit: 4, trending: true });
  const postsQuery = useCollection("/posts", { limit: 3 });
  const shops = shopsQuery.data?.items || [];

  // Dedicated catalog collections for the 6 Category Interactive 3D Drawer
  const [activeCategory, setActiveCategory] = useState(null);
  const [categoryFilterType, setCategoryFilterType] = useState("all"); // "all" | "shop" | "product" | "service"
  const [categoryViewMode, setCategoryViewMode] = useState("grid"); // "grid" | "map"
  const [selectedKeywordFilter, setSelectedKeywordFilter] = useState(null);
  const [liveMapType, setLiveMapType] = useState("all"); // "all" | "shop" | "product" | "service" | "post"
  const [liveMapDistrict, setLiveMapDistrict] = useState("");

  const catalogShopsQuery = useCollection("/shops", { limit: 50 });
  const catalogProductsQuery = useCollection("/products", { limit: 50 });
  const catalogServicesQuery = useCollection("/services", { limit: 50 });

  const allCatalogShops = catalogShopsQuery.data?.items || [];
  const allCatalogProducts = catalogProductsQuery.data?.items || [];
  const allCatalogServices = catalogServicesQuery.data?.items || [];
  const allCatalogPosts = postsQuery.data?.items || [];

  const liveMapItems = useMemo(() => {
    const tagged = [
      ...allCatalogShops.map((s) => ({ ...s, _mapKind: "shop" })),
      ...allCatalogProducts.map((p) => ({ ...p, _mapKind: "product" })),
      ...allCatalogServices.map((s) => ({ ...s, _mapKind: "service" })),
      ...allCatalogPosts.map((post) => ({ ...post, _mapKind: "post" })),
    ];
    return tagged.filter((item) => {
      if (liveMapType !== "all" && item._mapKind !== liveMapType) return false;
      if (liveMapDistrict) {
        const shopObj = item.shop && typeof item.shop === "object" ? item.shop : item;
        if (String(shopObj.district || "").toLowerCase() !== liveMapDistrict.toLowerCase()) {
          return false;
        }
      }
      return true;
    });
  }, [allCatalogShops, allCatalogProducts, allCatalogServices, allCatalogPosts, liveMapType, liveMapDistrict]);

  const matchingShops = useMemo(() => {
    if (!activeCategory) return [];
    let list = allCatalogShops.filter((s) => activeCategory.matcher(s));
    if (selectedKeywordFilter) {
      const kw = selectedKeywordFilter.toLowerCase();
      list = list.filter((s) =>
        [s.name, s.description, s.category?.name, ...(s.keywords || [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(kw)
      );
    }
    return list;
  }, [activeCategory, allCatalogShops, selectedKeywordFilter]);

  const matchingProducts = useMemo(() => {
    if (!activeCategory) return [];
    let list = allCatalogProducts.filter((p) => activeCategory.matcher(p));
    if (selectedKeywordFilter) {
      const kw = selectedKeywordFilter.toLowerCase();
      list = list.filter((p) =>
        [p.name, p.description, p.category?.name, ...(p.keywords || [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(kw)
      );
    }
    return list;
  }, [activeCategory, allCatalogProducts, selectedKeywordFilter]);

  const matchingServices = useMemo(() => {
    if (!activeCategory) return [];
    let list = allCatalogServices.filter((s) => activeCategory.matcher(s));
    if (selectedKeywordFilter) {
      const kw = selectedKeywordFilter.toLowerCase();
      list = list.filter((s) =>
        [s.name, s.description, s.category?.name, ...(s.keywords || [])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(kw)
      );
    }
    return list;
  }, [activeCategory, allCatalogServices, selectedKeywordFilter]);

  const displayItems = useMemo(() => {
    if (!activeCategory) return [];
    const prods = matchingProducts.map((p) => ({ ...p, _kind: "product" }));
    const servs = matchingServices.map((s) => ({ ...s, _kind: "service" }));
    const shps = matchingShops.map((sh) => ({ ...sh, _kind: "shop" }));

    if (categoryFilterType === "product") return prods;
    if (categoryFilterType === "service") return servs;
    if (categoryFilterType === "shop") return shps;
    return [...prods, ...servs, ...shps];
  }, [activeCategory, categoryFilterType, matchingProducts, matchingServices, matchingShops]);

  // Featured shop logos for hero social proof (randomized on each reload/refresh)
  const featuredShopAvatars = useMemo(() => {
    if (!allCatalogShops || allCatalogShops.length === 0) return [];
    const withLogo = allCatalogShops.filter((s) => s.logo || s.coverImage);
    const pool = withLogo.length >= 4 ? withLogo : allCatalogShops;
    return [...pool].sort(() => 0.5 - Math.random()).slice(0, 4);
  }, [allCatalogShops]);

  function handleItemMessage(item) {
    const ownerId = item.owner?._id || item.owner || item.shop?.owner?._id || item.shop?.owner;
    if (!ownerId) {
      toast.error("Owner information unavailable");
      return;
    }
    if (!user) {
      toast("Please log in to message the shop owner", { icon: "🔒" });
      navigate(`/login?redirect=${encodeURIComponent(`/messages?with=${ownerId}`)}`);
      return;
    }
    if (String(user.id || user._id) === String(ownerId)) {
      toast.error("You own this listing");
      return;
    }
    if (user.role === "owner") {
      toast.error("Shop owners cannot message other shop owners");
      return;
    }
    navigate(`/messages?with=${ownerId}`);
  }

  return (
    <div className="relative overflow-hidden">
      {/* Ambient 3D Particle Cloud */}
      <Background3DParticles />

      {/* 3D HERO SECTION */}
      <section className="relative overflow-hidden pt-6 sm:pt-10">
        {/* Soft background glow orbs */}
        <div className="pointer-events-none absolute -right-28 -top-40 h-[540px] w-[540px] rounded-full bg-lime/30 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-96 w-96 rounded-full bg-emerald-200/40 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 lg:grid-cols-[1fr_1.05fr] lg:px-8 lg:pb-24">
          {/* Left Column: Headline, Search & Interactive Badges */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="z-10"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-forest/15 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-forest shadow-sm backdrop-blur-md">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-lime text-forest">
                <Rotate3d size={13} className="animate-spin" style={{ animationDuration: "10s" }} />
              </span>
              <span>Interactive 3D Neighborhood Experience</span>
            </div>

            <h1 className="mt-6 max-w-xl text-[clamp(2.75rem,5.8vw,5.2rem)] font-black leading-[.98] tracking-[-.055em] text-forest">
              Find your kind of{" "}
              <span className="relative whitespace-nowrap">
                local.
                <span className="absolute -bottom-2 left-0 h-3 w-full -rotate-2 rounded-[50%] bg-lime/80" />
              </span>
            </h1>

            <p className="mt-6 max-w-lg text-base leading-relaxed text-slate-600 sm:text-lg">
              Explore your community in physical 3D space: brilliant little shops, certified local makers, and friendly services right around you.
            </p>

            <div className="mt-8">
              <SearchBar large />
            </div>

            {/* Quick feature checklist */}
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2.5 text-xs text-slate-500">
              {user?.role === "customer" && (
                <Link
                  to="/find-me"
                  className="inline-flex items-center gap-1.5 rounded-full bg-forest px-3.5 py-1.5 font-bold text-lime shadow-sm transition hover:bg-forest/90"
                >
                  <LocateFixed size={13} />
                  <span>Find Me Live (Around Home)</span>
                </Link>
              )}
              <a
                href="#live-neighborhood-map"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100/80 px-3 py-1 font-bold text-emerald-900 transition hover:bg-forest hover:text-white"
              >
                <MapPin size={13} />
                <span>Live Neighborhood Map</span>
              </a>
              <span className="font-semibold text-slate-600">✦ 360° Product Viewer</span>
              <span className="font-semibold text-slate-600">✦ Verified Local Sellers</span>
            </div>

            {/* Neighbor shop avatar social proof */}
            <div className="mt-9 flex items-center gap-3.5">
              <div className="flex -space-x-3">
                {(featuredShopAvatars.length > 0
                  ? featuredShopAvatars
                  : [
                      { name: "Alpha Store", color: "bg-lime text-forest" },
                      { name: "Metro Market", color: "bg-amber-200 text-amber-950" },
                      { name: "Super Deals", color: "bg-sky-200 text-sky-950" },
                      { name: "Joy Crafts", color: "bg-emerald-200 text-emerald-950" },
                    ]
                ).map((shop, i) => {
                  const hasImg = Boolean(shop.logo || shop.coverImage);
                  const initial = (shop.name || "S").slice(0, 1).toUpperCase();
                  const fallbackColors = [
                    "bg-lime text-forest",
                    "bg-amber-200 text-amber-950",
                    "bg-sky-200 text-sky-950",
                    "bg-emerald-200 text-emerald-950",
                  ];
                  return (
                    <Link
                      key={shop._id || shop.name || i}
                      to={shop._id ? `/shops/${shop._id}` : "/shops"}
                      title={shop.name || "Verified Local Shop"}
                      className="group/avatar relative grid h-11 w-11 sm:h-12 sm:w-12 place-items-center rounded-full border-2 border-white bg-white shadow-md shadow-slate-200/50 transition-all duration-300 hover:z-20 hover:scale-115 hover:shadow-xl dark:border-slate-800 dark:bg-slate-800 overflow-hidden"
                    >
                      {hasImg ? (
                        <img
                          src={getImageUrl(shop.logo || shop.coverImage)}
                          alt={shop.name || "Shop"}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover/avatar:scale-110"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                            const fallback = e.currentTarget.parentElement?.querySelector(".avatar-fallback-initial");
                            if (fallback) fallback.classList.remove("hidden");
                          }}
                        />
                      ) : null}
                      <span
                        className={`avatar-fallback-initial grid h-full w-full place-items-center text-sm font-extrabold ${
                          fallbackColors[i % fallbackColors.length]
                        } ${hasImg ? "hidden" : ""}`}
                      >
                        {initial}
                      </span>
                    </Link>
                  );
                })}
              </div>
              <p className="text-sm sm:text-[15px] font-medium text-slate-600 dark:text-slate-300">
                <strong className="font-bold text-forest dark:text-emerald-400">Your community</strong> is already here exploring
              </p>
            </div>
          </motion.div>

          {/* Right Column: Interactive 3D Neighborhood Island */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="relative z-10 mx-auto w-full max-w-[680px] lg:max-w-none"
          >
            <Hero3DIsland
              shops={allCatalogShops}
              products={allCatalogProducts}
              services={allCatalogServices}
            />
          </motion.div>
        </div>
      </section>

      {/* ADS CLIPS (VIDEO SHOWCASE) */}
      <ClipsErrorBoundary>
        <AdsClipsShowcase />
      </ClipsErrorBoundary>

      {/* 3D CATEGORIES CAROUSEL WITH INTERACTIVE 3D DROPDOWN DRAWER */}
      <section className="relative z-10 bg-white py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <SectionHeading
            eyebrow="A good place to start"
            title="What's around you?"
            note="Click any category to reveal matching products, services, shops, and allocated keywords."
            link="/shops"
          />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {CATEGORIES_DATA.map((category) => {
              const isSelected = activeCategory?.id === category.id;
              return (
                <button
                  type="button"
                  key={category.id}
                  onClick={() => {
                    if (isSelected) {
                      setActiveCategory(null);
                      setSelectedKeywordFilter(null);
                    } else {
                      setActiveCategory(category);
                      setSelectedKeywordFilter(null);
                      setCategoryFilterType("all");
                    }
                  }}
                  className="group block text-left w-full relative focus:outline-none"
                >
                  <Card3DTilt
                    maxTilt={14}
                    scale={isSelected ? 1.05 : 1.03}
                    className={`h-full min-h-[175px] rounded-3xl border transition-all duration-300 p-4 sm:p-5 cursor-pointer relative ${isSelected
                      ? "border-forest bg-emerald-50/50 shadow-xl ring-2 ring-forest/20 dark:border-emerald-400 dark:bg-emerald-950/40"
                      : "border-slate-200/90 bg-white shadow-xs hover:border-emerald-500 hover:bg-white hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
                      }`}
                  >
                    <div className="flex flex-col items-start justify-between h-full" style={{ transform: "translateZ(20px)" }}>
                      <div className="flex w-full items-center justify-between">
                        <div
                          className={`grid h-12 w-12 sm:h-13 sm:w-13 place-items-center rounded-2xl bg-gradient-to-br ${category.color} text-2xl sm:text-3xl shadow-xs transition-transform duration-300 group-hover:scale-110`}
                          style={{ transform: "translateZ(30px)" }}
                        >
                          {category.icon}
                        </div>
                        <span
                          className={`grid h-7 w-7 place-items-center rounded-full transition-all duration-300 ${isSelected
                            ? "bg-forest text-white rotate-180 shadow-xs"
                            : "bg-slate-100 text-slate-500 group-hover:bg-emerald-100 group-hover:text-forest dark:bg-slate-800 dark:text-slate-400"
                            }`}
                        >
                          <ChevronDown size={15} />
                        </span>
                      </div>
                      <div className="mt-4 w-full" style={{ transform: "translateZ(15px)" }}>
                        <h3 className={`text-[15px] sm:text-base font-black tracking-tight leading-snug transition-colors ${isSelected ? "text-forest dark:text-emerald-400" : "text-slate-900 group-hover:text-forest dark:text-white dark:group-hover:text-emerald-400"}`}>
                          {category.title}
                        </h3>
                        <p className="mt-1 text-xs font-semibold leading-normal text-slate-600 dark:text-slate-400">
                          {category.count}
                        </p>
                      </div>
                    </div>
                  </Card3DTilt>
                  {/* Subtle 3D Pointer Arrow connecting active card to the drawer below */}
                  {isSelected && (
                    <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                      <div className="h-0 w-0 border-x-8 border-x-transparent border-t-8 border-t-forest drop-shadow-sm" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* 3D TRANSFORMATION DROPDOWN DRAWER */}
          < AnimatePresence mode="wait" >
            {activeCategory && (
              <motion.div
                key={activeCategory.id}
                initial={{ opacity: 0, y: -16, scale: 0.98, rotateX: -6 }}
                animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
                exit={{ opacity: 0, y: -12, scale: 0.98, rotateX: 6 }}
                transition={{ type: "spring", damping: 25, stiffness: 240, mass: 0.8 }}
                style={{ transformStyle: "preserve-3d", perspective: 1200 }}
                className="mt-7 overflow-hidden rounded-3xl border border-emerald-900/10 bg-gradient-to-b from-white via-[#fcfdfa] to-emerald-50/20 p-5 sm:p-7 shadow-2xl"
              >
                {/* Header Row */}
                <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${activeCategory.color} text-2xl shadow-sm`}>
                      {activeCategory.icon}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-extrabold text-forest">{activeCategory.title}</h3>
                        <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-xs font-bold text-forest">
                          {displayItems.length} active listings
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{activeCategory.count}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <Link
                      to={`/shops?q=${encodeURIComponent(selectedKeywordFilter || activeCategory.title)}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-cream/70 px-3 py-1.5 text-xs font-bold text-forest shadow-2xs transition hover:bg-forest hover:text-white"
                    >
                      Search in Directory <ArrowRight size={13} />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCategory(null);
                        setSelectedKeywordFilter(null);
                      }}
                      className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 hover:text-forest"
                      title="Close drawer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* Allocated Keywords Chips Bar */}
                <div className="mt-4 mb-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Predefined Keywords &amp; Tags for {activeCategory.title}:
                    </span>
                    {selectedKeywordFilter && (
                      <button
                        type="button"
                        onClick={() => setSelectedKeywordFilter(null)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline"
                      >
                        <X size={12} /> Clear Filter
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {activeCategory.keywords.slice(0, 10).map((kw) => {
                      const isKwActive = selectedKeywordFilter?.toLowerCase() === kw.toLowerCase();
                      return (
                        <button
                          key={kw}
                          type="button"
                          onClick={() => setSelectedKeywordFilter(isKwActive ? null : kw)}
                          className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-200 ${isKwActive
                            ? "bg-forest text-white shadow-sm ring-2 ring-forest/30 scale-105"
                            : "border border-slate-200 bg-white/90 text-slate-600 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-forest"
                            }`}
                        >
                          #{kw}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Filter Tabs (All / Products / Services / Shops) + Grid/Map Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {[
                      { id: "all", label: "All Items", count: matchingProducts.length + matchingServices.length + matchingShops.length },
                      { id: "product", label: "Products", count: matchingProducts.length },
                      { id: "service", label: "Services", count: matchingServices.length },
                      { id: "shop", label: "Shops", count: matchingShops.length },
                    ].map((tab) => {
                      const isTabActive = categoryFilterType === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setCategoryFilterType(tab.id)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${isTabActive
                            ? "bg-forest text-white shadow-xs"
                            : "text-slate-600 hover:bg-slate-100 hover:text-forest"
                            }`}
                        >
                          <span>{tab.label}</span>
                          <span
                            className={`rounded-full px-1.5 py-0.2 text-[10px] ${isTabActive ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                              }`}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {displayItems.length > 0 && (
                    <div className="join rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
                      {[
                        { id: "grid", label: "Cards" },
                        { id: "map", label: "Map View" },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setCategoryViewMode(mode.id)}
                          className={`btn btn-xs join-item rounded-full border-0 px-3 text-xs font-bold transition ${
                            categoryViewMode === mode.id
                              ? "bg-forest text-white"
                              : "bg-transparent text-forest hover:bg-slate-100"
                          }`}
                        >
                          {mode.id === "map" && <MapPin size={12} />}
                          <span>{mode.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Mini Cards Grid or Map View */}
                {categoryViewMode === "map" && displayItems.length > 0 ? (
                  <MapView
                    items={displayItems.map((item) => ({ ...item, _mapKind: item._kind }))}
                    title={`${activeCategory.title} — Map View`}
                    subtitle="Filtered products, services, and shops in this category"
                    heightClass="h-[420px]"
                  />
                ) : displayItems.length === 0 ? (
                  <div className="my-4 rounded-2xl border border-dashed border-slate-200 bg-white/60 p-8 text-center">
                    <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-cream text-2xl">
                      {activeCategory.icon}
                    </div>
                    <p className="mt-3 text-sm font-bold text-forest">
                      No listings currently found in {activeCategory.title}
                      {selectedKeywordFilter ? ` matching "${selectedKeywordFilter}"` : " yet"}.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {selectedKeywordFilter
                        ? "Try clearing the keyword filter or searching in the main directory."
                        : "New local makers and service providers are joining soon."}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {selectedKeywordFilter && (
                        <button
                          type="button"
                          onClick={() => setSelectedKeywordFilter(null)}
                          className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-forest shadow-xs hover:bg-slate-50"
                        >
                          Clear keyword filter
                        </button>
                      )}
                      <Link
                        to={`/shops?q=${encodeURIComponent(activeCategory.title)}`}
                        className="rounded-full bg-forest px-4 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-forest/90"
                      >
                        Search {activeCategory.title} in directory
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-4">
                    {displayItems.map((item) => {
                      const isProduct = item._kind === "product";
                      const isService = item._kind === "service";
                      const isShop = item._kind === "shop";
                      const targetUrl = isProduct
                        ? `/products/${item._id}`
                        : isService
                          ? `/services/${item._id}`
                          : `/shops/${item._id}`;
                      const imageSrc = isShop
                        ? item.logo || item.coverImage
                        : item.images?.[0];

                      return (
                        <motion.div
                          key={`${item._kind}-${item._id}`}
                          initial={{ opacity: 0, scale: 0.94 }}
                          animate={{ opacity: 1, scale: 1 }}
                          whileHover={{ y: -3, scale: 1.02 }}
                          transition={{ duration: 0.15 }}
                          onClick={() => navigate(targetUrl)}
                          className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-xs transition hover:border-emerald-500/40 hover:shadow-md cursor-pointer"
                        >
                          <div>
                            {/* Card Image Box */}
                            <div className="relative h-28 sm:h-32 w-full overflow-hidden rounded-xl bg-slate-100">
                              {imageSrc ? (
                                <img
                                  src={getImageUrl(imageSrc)}
                                  alt={item.name}
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="grid h-full w-full place-items-center bg-lime/20 text-forest">
                                  {isShop ? <Store size={24} /> : isService ? <Wrench size={24} /> : <Package size={24} />}
                                </div>
                              )}
                              {/* Type Badge */}
                              <span
                                className={`absolute left-2 top-2 z-10 rounded-md px-2 py-0.5 text-[9px] font-bold text-white shadow-xs backdrop-blur-xs ${isProduct
                                  ? "bg-emerald-800/90"
                                  : isService
                                    ? "bg-sky-800/90"
                                    : "bg-amber-800/90"
                                  }`}
                              >
                                {isProduct ? "Product" : isService ? "Service" : "Shop"}
                              </span>
                            </div>

                            {/* Title & Info */}
                            <div className="mt-2.5">
                              <h4 className="text-xs font-bold text-forest line-clamp-1 group-hover:text-emerald-700">
                                {item.name}
                              </h4>
                              <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                                {isShop
                                  ? [item.subDistrict, item.district].filter(Boolean).join(", ") || "Local Store"
                                  : item.shop?.name || "Independent Seller"}
                              </p>
                            </div>
                          </div>

                          {/* Footer / Price */}
                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
                            {isShop ? (
                              <>
                                <span className="text-[10px] font-semibold text-emerald-800">
                                  ★ {item.rating ? item.rating.toFixed(1) : "5.0"}
                                </span>
                                <span className="flex items-center gap-0.5 text-[10px] font-bold text-forest group-hover:text-emerald-700">
                                  View <ArrowRight size={10} />
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-extrabold text-forest">
                                  {item.isNegotiable
                                    ? "Negotiable"
                                    : formatCurrency(item.discountPrice || item.price)}
                                </span>
                                <ArrowUpRight size={13} className="text-slate-400 group-hover:text-emerald-700" />
                              </>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section >

      {/* EXCLUSIVE NEIGHBORHOOD DISCOUNTS: PRODUCTS & SERVICES AD SHOWCASE */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:py-20 lg:px-8 space-y-14">
        {/* 1. PRODUCT DISCOUNT AD SHOWCASE */}
        <div>
          <SectionHeading
            eyebrow="Special Product Deals & Offers"
            title="Exclusive Local Product Discounts"
            note="Handpicked products on discount directly from neighborhood shop owners. Ads rotate automatically!"
            link="/products"
            mapLink="/products?onSale=true&view=map"
            action="View All Products"
          />
          <DiscountDealsShowcase />
        </div>

        {/* 2. SERVICE DISCOUNT AD SHOWCASE (RIGHT BELOW PRODUCT SHOWCASE) */}
        <div>
          <SectionHeading
            eyebrow="Special Service Deals & Offers"
            title="Exclusive Local Service Discounts"
            note="Verified service discounts and special promotional rates from skilled local providers. Ads rotate automatically!"
            link="/services"
            mapLink="/services?view=map"
            action="View All Services"
          />
          <ServiceDealsShowcase />
        </div>
      </section>

      {/* LIVE NEIGHBORHOOD MAP EXPLORER (SHOPS, PRODUCTS, SERVICES & STORIES) */}
      <section id="live-neighborhood-map" className="relative z-10 mx-auto max-w-7xl px-5 py-10 sm:py-14 lg:px-8">
        <SectionHeading
          eyebrow="Explore Everything on Map"
          title="Live Neighborhood Map"
          note="Browse every registered shop, product, service, and community story pinned across Bangladesh."
          link="/search?view=map"
          action="Open Full Map"
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-forest/10 bg-white p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: "all", label: `All (${allCatalogShops.length + allCatalogProducts.length + allCatalogServices.length + allCatalogPosts.length})` },
              { id: "shop", label: `🏪 Shops (${allCatalogShops.length})` },
              { id: "product", label: `🛍️ Products (${allCatalogProducts.length})` },
              { id: "service", label: `🛠️ Services (${allCatalogServices.length})` },
              { id: "post", label: `📣 Stories (${allCatalogPosts.length})` },
            ].map((itemType) => (
              <button
                key={itemType.id}
                type="button"
                onClick={() => setLiveMapType(itemType.id)}
                className={`btn btn-xs sm:btn-sm rounded-full font-bold transition ${
                  liveMapType === itemType.id
                    ? "border-0 bg-forest text-white shadow-2xs"
                    : "border border-slate-200 bg-cream text-forest hover:bg-slate-100"
                }`}
              >
                {itemType.label}
              </button>
            ))}
          </div>

          <select
            value={liveMapDistrict}
            onChange={(e) => setLiveMapDistrict(e.target.value)}
            className="select select-bordered select-sm rounded-full bg-cream text-xs font-semibold text-forest"
            aria-label="Filter Live Neighborhood Map by District"
          >
            <option value="">All 64 Districts</option>
            {BANGLADESH_DISTRICTS.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
        </div>

        <MapView
          items={liveMapItems}
          title="All LocalSphere Listings Map"
          subtitle={
            liveMapDistrict
              ? `Showing pinned ${liveMapType === "all" ? "listings" : `${liveMapType}s`} in ${liveMapDistrict}`
              : "Click any pin to inspect pricing, shop info, or get Google Maps directions"
          }
          heightClass="h-[460px]"
          emptyMessage="No listings match that category or district filter on the map."
        />
      </section>

      {/* NEW: 3D SPATIAL NEIGHBORHOOD RADAR */}
      < section className="relative z-10 mx-auto max-w-7xl px-5 py-12 sm:py-16 lg:px-8" >
        <SpatialNeighborhoodRadar />
      </section >

      {/* NEIGHBORS' FAVORITES (SHOPS) */}
      < section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:py-20 lg:px-8" >
        <SectionHeading
          eyebrow="Neighbors' favorites"
          title="Worth a little detour"
          note="Local places with a lot of heart."
          link="/shops"
          mapLink="/shops?view=map"
        />
        {
          shopsQuery.isLoading ? (
            <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <CardSkeleton key={n} />
              ))}
            </div>
          ) : shops.length ? (
            <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {shops.map((shop) => (
                <Card3DTilt key={shop._id} maxTilt={10} scale={1.02} className="rounded-3xl">
                  <ShopCard shop={shop} isNearby={Boolean(user && calculateLocationScore(shop, user) >= 500)} />
                </Card3DTilt>
              ))}
            </div>
          ) : (
            <Card3DTilt maxTilt={8} className="rounded-3xl">
              <div className="rounded-3xl border border-dashed border-forest/20 bg-white/70 p-10 text-center shadow-sm">
                <Store className="mx-auto text-emerald-700" size={32} />
                <p className="mt-3 font-bold text-forest">Your neighborhood is ready to meet you</p>
                <p className="mt-1 text-sm text-slate-500">Be the first local business to join LocalSphere.</p>
                <Link
                  to={user ? (user.role === "owner" ? "/dashboard?tab=shop" : "/dashboard") : "/register"}
                  className="btn mt-5 rounded-full border-0 bg-forest text-white"
                >
                  Bring your business here
                </Link>
              </div>
            </Card3DTilt>
          )
        }
      </section >

      {/* MADE AROUND HERE (PRODUCTS) */}
      <section className="relative z-10 bg-[#e9f0e3] dark:bg-[#102018] py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <SectionHeading eyebrow="Made around here" title="Good finds. Close by." link="/products" mapLink="/products?view=map" />
          {productsQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <CardSkeleton key={n} />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(productsQuery.data?.items || []).map((item) => (
                <Link to={`/products/${item._id}`} key={item._id} className="block">
                  <Card3DTilt
                    maxTilt={14}
                    scale={1.03}
                    className="overflow-hidden rounded-3xl bg-white p-3 shadow-sm transition hover:shadow-lg"
                  >
                    <ProductImageSlider
                      images={item.images}
                      alt={item.name}
                      className="h-44 w-full"
                      rounded="rounded-2xl"
                      fallbackIcon={Sparkles}
                    />
                    <div className="px-2 pb-2 pt-4">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate font-bold text-forest flex items-center gap-1.5">
                          <span className="truncate">{item.name}</span>
                          {isVerified(item) && <VerifiedBadge size={14} title="Verified Product" />}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          {user && calculateLocationScore(item, user) >= 500 && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 border border-emerald-200">
                              📍 In your area
                            </span>
                          )}
                          {item.soldCount > 0 && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-200">
                              🔥 {item.soldCount} sold
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 text-sm text-slate-500 flex items-center gap-1.5">
                        <span className="truncate">{item.shop?.ownerName || item.shop?.name || "Independent maker"}</span>
                        {isVerified(item.shop) && <VerifiedBadge size={13} title="Verified Shop" />}
                      </p>
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {[item.shop?.category?.name, item.shop?.area, item.shop?.subDistrict, item.shop?.district]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="font-extrabold text-forest">
                          {item.isNegotiable ? "Negotiable" : formatCurrency(item.discountPrice || item.price)}
                        </span>
                        {user?.role !== "owner" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleItemMessage(item);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-forest/15 bg-cream/70 px-2.5 py-1 text-[11px] font-semibold text-forest shadow-xs transition hover:bg-forest hover:text-white"
                          >
                            <MessageSquare size={12} /> Message
                          </button>
                        )}
                      </div>
                    </div>
                  </Card3DTilt>
                </Link>
              ))}
            </div>
          )}
          {!productsQuery.isLoading && !productsQuery.data?.items?.length && (
            <p className="rounded-2xl bg-white/60 p-8 text-center text-sm text-slate-500">
              New local finds are on their way.
            </p>
          )}
        </div>
      </section>

      {/* LOCAL EXPERTISE (SERVICES) */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:py-20 lg:px-8">
        <SectionHeading
          eyebrow="Local expertise"
          title="Services from your neighbors"
          note="Book trusted help and talent close to home."
          link="/services"
          mapLink="/services?view=map"
        />
        {
          servicesQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <CardSkeleton key={n} />
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(servicesQuery.data?.items || []).map((item) => (
                <Link to={`/services/${item._id}`} key={item._id} className="block">
                  <Card3DTilt
                    maxTilt={14}
                    scale={1.03}
                    className="overflow-hidden rounded-3xl bg-white p-3 shadow-sm transition hover:shadow-lg"
                  >
                    <ProductImageSlider
                      images={item.images}
                      alt={item.name}
                      className="h-40 w-full"
                      rounded="rounded-2xl"
                      fallbackIcon={Store}
                    />
                    <div className="px-2 pb-2 pt-4">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate font-bold text-forest flex items-center gap-1.5">
                          <span className="truncate">{item.name}</span>
                          {isVerified(item) && <VerifiedBadge size={14} title="Verified Service" />}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          {user && calculateLocationScore(item, user) >= 500 && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 border border-emerald-200">
                              📍 In your area
                            </span>
                          )}
                          {item.bookingCount > 0 && (
                            <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-200">
                              ⭐ {item.bookingCount} booked
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 text-sm text-slate-500 flex items-center gap-1.5">
                        <span className="truncate">{item.shop?.name || "Local professional"}</span>
                        {isVerified(item.shop) && <VerifiedBadge size={13} title="Verified Shop" />}
                      </p>
                      <p className="mt-1 truncate text-xs text-slate-400">
                        {[item.shop?.category?.name, item.shop?.area, item.shop?.subDistrict, item.shop?.district]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="font-extrabold text-forest">
                          {item.isNegotiable ? "Negotiable" : formatCurrency(item.price)}
                        </span>
                        {user?.role !== "owner" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleItemMessage(item);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-forest/15 bg-cream/70 px-2.5 py-1 text-[11px] font-semibold text-forest shadow-xs transition hover:bg-forest hover:text-white"
                          >
                            <MessageSquare size={12} /> Message
                          </button>
                        )}
                      </div>
                    </div>
                  </Card3DTilt>
                </Link>
              ))}
            </div>
          )
        }
        {
          !servicesQuery.isLoading && !servicesQuery.data?.items?.length && (
            <p className="rounded-2xl bg-cream p-8 text-center text-sm text-slate-500">
              Local services will appear here soon.
            </p>
          )
        }
      </section >

      {/* COMMUNITY FEED STORY */}
      < section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:py-20 lg:px-8" >
        <div className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-emerald-800">
              The LocalSphere feeling
            </p>
            <h2 className="mt-3 text-4xl font-extrabold tracking-tight text-forest sm:text-5xl">
              Small business.
              <br />
              Big neighborhood energy.
            </h2>
            <p className="mt-5 max-w-md leading-relaxed text-slate-600">
              A haircut, a handmade gift, or a really good coffee. Find it nearby in 3D and let your next favorite know you found them here.
            </p>
            <Link
              to="/feed"
              className="btn mt-6 rounded-full border-0 bg-forest px-6 text-white shadow-lg transition hover:bg-forest/90"
            >
              See what's happening <ArrowRight size={16} />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {(postsQuery.data?.items || []).slice(0, 2).map((post) => (
              <Link key={post._id} to={`/feed/${post._id}`} className="block">
                <Card3DTilt maxTilt={10} className="overflow-hidden rounded-3xl bg-white shadow-sm">
                  {post.images?.[0] ? (
                    <img src={getImageUrl(post.images[0])} alt="" className="h-52 w-full object-cover" />
                  ) : (
                    <div className="grid h-52 place-items-center bg-lime/30">
                      <WandSparkles size={36} className="text-forest" />
                    </div>
                  )}
                  <div className="p-4">
                    <p className="line-clamp-2 text-sm font-semibold text-forest">{post.body}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500">
                      <Heart size={13} /> {post.likes?.length || 0} neighbors like this
                    </span>
                  </div>
                </Card3DTilt>
              </Link>
            ))}
            {!postsQuery.data?.items?.length && (
              <div className="col-span-2 rounded-3xl bg-white p-8 text-center shadow-sm">
                <Users className="mx-auto text-emerald-700" />
                <p className="mt-2 font-bold text-forest">A feed full of local stories</p>
                <p className="mt-1 text-sm text-slate-500">
                  Follow local shops to see what they are sharing.
                </p>
              </div>
            )}
          </div>
        </div>
      </section >

      {/* CTA BANNER */}
      < section className="relative z-10 px-5 pb-16 sm:pb-20" >
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-8 overflow-hidden rounded-[36px] bg-forest p-8 text-white shadow-2xl sm:p-12 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-lime/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-lime">
              <Sparkles size={12} />
              <span>Your neighborhood is waiting</span>
            </div>
            <h2 className="mt-3 max-w-xl text-3xl font-extrabold tracking-tight sm:text-4xl">
              Make a little more room for local.
            </h2>
            <p className="mt-3 text-sm text-white/70">
              Discover what's nearby in 3D, or put your own small business on the neighborhood map.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              to="/shops"
              className="btn rounded-full border-0 bg-lime px-6 text-forest shadow-lg transition hover:bg-lime/90"
            >
              Explore nearby <MoveUpRight size={16} />
            </Link>
            {user ? (
              <Link
                to={user.role === "owner" ? "/dashboard?tab=shop" : "/dashboard"}
                className="btn rounded-full border border-white/20 bg-white/10 px-6 text-white backdrop-blur-md transition hover:bg-white/20"
              >
                {user.role === "owner" ? "Manage my business" : "Go to dashboard"} <ArrowUpRight size={16} />
              </Link>
            ) : (
              <Link
                to="/register?role=owner"
                className="btn rounded-full border border-white/20 bg-white/10 px-6 text-white backdrop-blur-md transition hover:bg-white/20"
              >
                I run a business <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
        </div>
      </section >
    </div >
  );
}
