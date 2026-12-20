import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Package,
  Radio,
  RefreshCw,
  ShieldCheck,
  Star,
  Store,
  Wrench,
} from "lucide-react";
import { computeDistanceKm, resolveEntityCoordinates } from "../../../shared/bangladeshCoordinates.js";
import { useAuth } from "../contexts/AuthContext";
import { useLiveLocation } from "../contexts/LiveLocationContext";
import { useCollection } from "../hooks/useApi";
import { formatCurrency } from "../utils/currency";
import { getImageUrl } from "../utils/imageUrl";
import { VerifiedBadge, isVerified } from "../utils/verification";
import { Loader } from "./Loader";
import MapView from "./MapView";

const RADIUS_OPTIONS = [
  { value: 1, label: "1 km" },
  { value: 2, label: "2 km" },
  { value: 5, label: "5 km" },
  { value: 10, label: "10 km" },
  { value: 25, label: "25 km" },
  { value: "all", label: "All Nearby" },
];

export default function FindMePanel({ embedded = false }) {
  const { user } = useAuth();
  const {
    isCustomer,
    liveCoords,
    permissionState,
    isWatching,
    loading: gpsLoading,
    error: gpsError,
    enableLiveLocation,
    stopLiveLocation,
  } = useLiveLocation();

  const [radiusKm, setRadiusKm] = useState(5);
  const [activeKind, setActiveKind] = useState("all"); // "all" | "shop" | "product" | "service"

  const shopsQuery = useCollection("/shops", { limit: 100 });
  const productsQuery = useCollection("/products", { limit: 100 });
  const servicesQuery = useCollection("/services", { limit: 100 });

  const catalogLoading = shopsQuery.isLoading || productsQuery.isLoading || servicesQuery.isLoading;

  const allResolvedWithDistance = useMemo(() => {
    if (!liveCoords) return [];

    const shops = (shopsQuery.data?.items || []).map((item) => ({ ...item, _mapKind: "shop" }));
    const products = (productsQuery.data?.items || []).map((item) => ({ ...item, _mapKind: "product" }));
    const services = (servicesQuery.data?.items || []).map((item) => ({ ...item, _mapKind: "service" }));

    return [...shops, ...products, ...services]
      .map((item) => {
        const coords = resolveEntityCoordinates(item, { withJitter: false });
        if (!coords) return null;
        const distKm = computeDistanceKm(liveCoords, coords);
        if (distKm === null) return null;
        return { item, kind: item._mapKind, coords, distKm };
      })
      .filter(Boolean)
      .sort((a, b) => a.distKm - b.distKm);
  }, [liveCoords, shopsQuery.data?.items, productsQuery.data?.items, servicesQuery.data?.items]);

  const withinRadius = useMemo(() => {
    if (radiusKm === "all") return allResolvedWithDistance;
    const limitKm = Number(radiusKm);
    return allResolvedWithDistance.filter((entry) => entry.distKm <= limitKm);
  }, [allResolvedWithDistance, radiusKm]);

  const typeCounts = useMemo(() => {
    const counts = { all: withinRadius.length, shop: 0, product: 0, service: 0 };
    for (const entry of withinRadius) {
      counts[entry.kind] = (counts[entry.kind] || 0) + 1;
    }
    return counts;
  }, [withinRadius]);

  const visibleEntries = useMemo(() => {
    if (activeKind === "all") return withinRadius;
    return withinRadius.filter((entry) => entry.kind === activeKind);
  }, [withinRadius, activeKind]);

  if (!isCustomer) {
    return (
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
        <LocateFixed className="mx-auto text-amber-700" size={32} />
        <h2 className="mt-3 text-xl font-bold text-forest">Customer Account Feature</h2>
        <p className="mt-2 text-sm text-slate-600">
          Live &ldquo;Find Me&rdquo; nearby discovery is exclusively enabled for logged-in Customer accounts.
        </p>
      </div>
    );
  }

  return (
    <div className={embedded ? "space-y-4 sm:space-y-6" : "mx-auto max-w-7xl px-4 py-6 sm:px-5 sm:py-12 lg:px-8 space-y-5 sm:space-y-6"}>
      {/* Header & Permission Control Banner */}
      <div className="overflow-hidden rounded-[24px] sm:rounded-[30px] border border-forest/15 bg-[#eaf0e4] dark:bg-[#12231b] p-4 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 sm:gap-5">
          <div className="max-w-2xl min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-forest px-3 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-lime">
              <LocateFixed size={13} />
              <span>Customer Live Find Me</span>
            </div>
            <h1 className="mt-2.5 sm:mt-3 text-2xl sm:text-4xl font-black tracking-tight text-forest">
              Around Your Home, Live on Map.
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Turn on your device location (GPS) and grant browser permission to see your live spot and explore nearby{" "}
              <strong className="text-forest">Shops, Products, and Services</strong> right around you{user?.name ? `, ${user.name}` : ""}.
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-800">
              আপনার বাসার আশেপাশের দোকান, পণ্য ও সার্ভিস লাইভ ম্যাপে দেখতে ডিভাইস লোকেশন অন করে নিচের বাটনে ক্লিক করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!liveCoords ? (
              <button
                type="button"
                onClick={() => enableLiveLocation({ watch: true })}
                disabled={gpsLoading}
                className="btn rounded-full border-0 bg-forest px-6 text-white shadow-lg hover:bg-forest/90"
              >
                {gpsLoading ? (
                  <span className="loading loading-spinner loading-sm" />
                ) : (
                  <LocateFixed size={17} className="text-lime" />
                )}
                <span>{gpsLoading ? "Getting Device GPS..." : "Enable Find Me (Allow Location)"}</span>
              </button>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900">
                  <Radio size={14} className={isWatching ? "animate-pulse text-emerald-600" : "text-slate-500"} />
                  <span>
                    {isWatching ? "Live GPS Active" : "GPS Pinned"} (±{Math.round(liveCoords.accuracy || 0)} m)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => enableLiveLocation({ watch: true })}
                  disabled={gpsLoading}
                  className="btn btn-sm rounded-full border border-forest/20 bg-white text-forest hover:bg-forest hover:text-white"
                  title="Refresh live GPS coordinates"
                >
                  <RefreshCw size={13} className={gpsLoading ? "animate-spin" : ""} />
                  <span>Refresh Live Location</span>
                </button>
                <button
                  type="button"
                  onClick={() => stopLiveLocation(true)}
                  className="btn btn-sm btn-ghost rounded-full text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                >
                  Turn Off
                </button>
              </>
            )}
          </div>
        </div>

        {/* Permission Status / Error Guidance */}
        {(gpsError || permissionState === "denied") && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 p-4 text-xs text-rose-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600" />
            <div className="space-y-1">
              <p className="font-bold">Location Permission / Device GPS Required</p>
              <p>{gpsError || "Browser location access is currently blocked."}</p>
              <p className="text-[11px] text-rose-700">
                Tip: Turn ON <strong>Location Services</strong> in your phone/Windows settings, then click the lock/tune icon beside the website URL and set <strong>Location → Allow</strong>, and tap Refresh.
              </p>
            </div>
          </div>
        )}

        {/* Active Live Location Controls: Radius & Entity Filter */}
        {liveCoords && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-forest/10 pt-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-bold text-forest flex items-center gap-1">
                <Compass size={13} className="text-emerald-700" /> Radius:
              </span>
              {RADIUS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRadiusKm(opt.value)}
                  className={`btn btn-xs rounded-full font-bold transition ${
                    radiusKm === opt.value
                      ? "border-0 bg-forest text-lime"
                      : "border border-slate-200 bg-white text-forest hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "all", label: `All (${typeCounts.all})` },
                { id: "shop", label: `🏪 Shops (${typeCounts.shop})` },
                { id: "product", label: `🛍️ Products (${typeCounts.product})` },
                { id: "service", label: `🛠️ Services (${typeCounts.service})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveKind(t.id)}
                  className={`btn btn-xs rounded-full font-bold transition ${
                    activeKind === t.id
                      ? "border-0 bg-emerald-700 text-white"
                      : "border border-slate-200 bg-white text-forest hover:bg-emerald-50"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Prompt State Before GPS Granted */}
      {!liveCoords && (
        <div className="rounded-3xl border border-dashed border-forest/20 bg-white p-10 text-center shadow-xs">
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-50 text-emerald-700">
            <LocateFixed size={32} />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-forest">
            Share Your Live Location to Discover Nearby
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            Your coordinates are only used live to measure distance from your home to local businesses and show nearby results on your map.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 rounded-full bg-cream px-3 py-1.5 font-semibold text-forest">
              <ShieldCheck size={13} className="text-emerald-700" /> Customer-Only Live GPS
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-cream px-3 py-1.5 font-semibold text-forest">
              <MapPin size={13} className="text-emerald-700" /> Instant Distance Calculation
            </span>
          </div>
          <button
            type="button"
            onClick={() => enableLiveLocation({ watch: true })}
            disabled={gpsLoading}
            className="btn mt-6 rounded-full border-0 bg-forest px-7 text-white shadow-md hover:bg-forest/90"
          >
            <LocateFixed size={16} className="text-lime" />
            <span>{gpsLoading ? "Requesting Permission..." : "Turn On Find Me Now"}</span>
          </button>
        </div>
      )}

      {/* Live Map & Nearby Listings */}
      {liveCoords && (
        catalogLoading ? (
          <Loader label="Finding nearby shops, products & services around your home…" />
        ) : (
          <div className="space-y-7">
            <MapView
              items={visibleEntries.map((entry) => entry.item)}
              userCoordinates={{
                lat: liveCoords.lat,
                lng: liveCoords.lng,
                label: "Your Live Home / Current GPS",
              }}
              radiusKm={radiusKm === "all" ? null : Number(radiusKm)}
              title="Live Neighborhood Radius Map"
              subtitle={`GPS: ${liveCoords.lat.toFixed(4)}° N, ${liveCoords.lng.toFixed(4)}° E · Showing ${
                visibleEntries.length
              } nearby ${activeKind === "all" ? "listings" : `${activeKind}s`}${
                radiusKm === "all" ? "" : ` within ${radiusKm} km`
              }`}
              heightClass="h-[460px]"
              emptyMessage={`No ${activeKind === "all" ? "shops, products, or services" : `${activeKind}s`} found within ${radiusKm} km. Try expanding your radius above!`}
            />

            {visibleEntries.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-forest/20 bg-white p-10 text-center">
                <MapPin className="mx-auto text-emerald-700" size={32} />
                <h3 className="mt-3 text-lg font-extrabold text-forest">
                  No results within {radiusKm} km of your current pin
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Expand your radius to discover the closest local shops, products, and services across Bangladesh.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRadiusKm(25)}
                    className="btn btn-sm rounded-full border border-forest/20 bg-white text-forest"
                  >
                    Expand to 25 km
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRadiusKm("all");
                      setActiveKind("all");
                    }}
                    className="btn btn-sm rounded-full border-0 bg-forest text-white"
                  >
                    Show Nearest Across Bangladesh ({allResolvedWithDistance.length})
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xl font-extrabold text-forest">
                    Closest Around You ({visibleEntries.length})
                  </h2>
                  <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                    Sorted closest to your live GPS first
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {visibleEntries.map(({ item, kind, coords, distKm }) => {
                    const shop = item.shop && typeof item.shop === "object" ? item.shop : item;
                    const thumb =
                      kind === "shop" ? item.logo || item.coverImage : item.images?.[0] || shop.logo;
                    const detailPath =
                      kind === "shop"
                        ? `/shops/${item.slug || item._id}`
                        : `/${kind === "product" ? "products" : "services"}/${item._id}`;
                    const effPrice =
                      Number(item.discountPrice) > 0 && Number(item.discountPrice) < Number(item.price || 0)
                        ? Number(item.discountPrice)
                        : Number(item.price || 0);
                    const verified = isVerified(item) || isVerified(shop);
                    const distanceText =
                      distKm < 1 ? `${Math.round(distKm * 1000)} m away` : `${distKm.toFixed(1)} km away`;

                    return (
                      <div
                        key={`${kind}-${item._id}`}
                        className="group flex flex-col justify-between overflow-hidden rounded-3xl border border-forest/10 bg-white p-3 shadow-xs transition hover:-translate-y-1 hover:shadow-lg"
                      >
                        <div>
                          <div className="relative h-40 overflow-hidden rounded-2xl bg-slate-100 grid place-items-center">
                            {thumb ? (
                              <img
                                src={getImageUrl(thumb)}
                                alt={item.name}
                                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              />
                            ) : kind === "shop" ? (
                              <Store size={28} className="text-emerald-700/40" />
                            ) : kind === "service" ? (
                              <Wrench size={28} className="text-sky-700/40" />
                            ) : (
                              <Package size={28} className="text-amber-700/40" />
                            )}
                            <span
                              className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white shadow-xs ${
                                kind === "shop"
                                  ? "bg-emerald-700"
                                  : kind === "service"
                                    ? "bg-sky-700"
                                    : "bg-amber-600"
                              }`}
                            >
                              {kind === "shop" ? "Shop" : kind === "service" ? "Service" : "Product"}
                            </span>
                            <span className="absolute right-2.5 top-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-extrabold text-blue-700 shadow-xs">
                              📍 {distanceText}
                            </span>
                          </div>

                          <div className="px-1.5 pt-3">
                            {kind !== "shop" && shop?.name && (
                              <p className="truncate text-[11px] font-bold text-emerald-700">{shop.name}</p>
                            )}
                            <h3 className="mt-0.5 flex items-center gap-1.5 truncate font-extrabold text-forest">
                              <span className="truncate">{item.name}</span>
                              {verified && <VerifiedBadge size={14} />}
                            </h3>
                            <p className="mt-1 flex items-center gap-1 truncate text-xs text-slate-500">
                              <MapPin size={11} className="shrink-0 text-emerald-700" />
                              <span className="truncate">
                                {[shop.area, shop.subDistrict, shop.district].filter(Boolean).join(", ") || coords.label}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 px-1.5 pt-2.5">
                          <div>
                            {kind === "shop" ? (
                              <span className="inline-flex items-center gap-1 text-xs font-bold text-forest">
                                <Star size={12} className="fill-amber-400 text-amber-400" />
                                {Number(item.rating || 0).toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-sm font-extrabold text-forest">
                                {item.isNegotiable && (!effPrice || effPrice === 0)
                                  ? "Negotiable"
                                  : formatCurrency(effPrice)}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-xs rounded-full border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                              title="Google Maps Directions"
                            >
                              <Navigation size={11} />
                              <ExternalLink size={10} />
                            </a>
                            <Link
                              to={detailPath}
                              className="btn btn-xs rounded-full border-0 bg-forest px-3 text-white hover:bg-forest/90"
                            >
                              View →
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
