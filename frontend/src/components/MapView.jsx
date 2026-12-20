import { useEffect, useMemo, useState } from "react";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { Link } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import {
  Compass,
  ExternalLink,
  Layers,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Package,
  Sparkles,
  Star,
  Store,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  BANGLADESH_CENTER,
  computeDistanceKm,
  resolveEntityCoordinates,
} from "../../../shared/bangladeshCoordinates.js";
import { useAuth } from "../contexts/AuthContext";
import { formatCurrency } from "../utils/currency";
import { getImageUrl } from "../utils/imageUrl";
import { VerifiedBadge, isVerified } from "../utils/verification";

L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

const KIND_STYLES = {
  shop: {
    label: "Shop",
    color: "#059669",
    badgeBg: "bg-emerald-700 text-white",
    pillBg: "bg-emerald-50 text-emerald-800 border-emerald-200",
    emoji: "🏪",
  },
  product: {
    label: "Product",
    color: "#d97706",
    badgeBg: "bg-amber-600 text-white",
    pillBg: "bg-amber-50 text-amber-900 border-amber-200",
    emoji: "🛍️",
  },
  service: {
    label: "Service",
    color: "#0284c7",
    badgeBg: "bg-sky-600 text-white",
    pillBg: "bg-sky-50 text-sky-800 border-sky-200",
    emoji: "🛠️",
  },
  post: {
    label: "Story / Offer",
    color: "#7c3aed",
    badgeBg: "bg-violet-600 text-white",
    pillBg: "bg-violet-50 text-violet-800 border-violet-200",
    emoji: "📣",
  },
};

const iconCache = new Map();

const KIND_GLYPHS = {
  shop: `<path d="M12.5 14h13l1.2 4.2a2.1 2.1 0 0 1-2 2.7 2.1 2.1 0 0 1-2-.9 2.1 2.1 0 0 1-3.7 0 2.1 2.1 0 0 1-3.7 0 2.1 2.1 0 0 1-2 .9 2.1 2.1 0 0 1-2-2.7L12.5 14Zm1.5 7v5.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V21" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  product: `<path d="M13 17.5h12l1 9.5a1.5 1.5 0 0 1-1.5 1.7h-11a1.5 1.5 0 0 1-1.5-1.7l1-9.5Zm3 0v-1.2a3 3 0 0 1 6 0v1.2" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  service: `<path d="M23.5 15.2a3.6 3.6 0 0 1-4.8 4.8l-5 5a1.4 1.4 0 0 1-2-2l5-5a3.6 3.6 0 0 1 4.8-4.8l-1.9 1.9 2 2 1.9-1.9Z" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  post: `<path d="M24 14.5v9l-4.5-2H14a2 2 0 0 1-2-2v-1a2 2 0 0 1 2-2h5.5l4.5-2Z" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
};

function getKindMarkerIcon(kind, isExact) {
  const key = `${kind}:${isExact ? "1" : "0"}:v2`;
  if (iconCache.has(key)) return iconCache.get(key);

  const meta = KIND_STYLES[kind] || KIND_STYLES.shop;
  const ringColor = isExact ? "#d2f36b" : "#ffffff";
  const glyph = KIND_GLYPHS[kind] || KIND_GLYPHS.shop;

  const icon = L.divIcon({
    className: "localsphere-map-pin",
    html: `<div style="position:relative;width:38px;height:48px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 5px 9px rgba(15,23,42,0.34));">
      <svg width="38" height="48" viewBox="0 0 38 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="19" cy="44.5" rx="7.5" ry="2.5" fill="rgba(15,23,42,0.2)"/>
        <path d="M19 2C9.611 2 2 9.611 2 19c0 10.67 13.792 23.43 16.082 25.492a1.38 1.38 0 0 0 1.836 0C22.208 42.43 36 29.67 36 19 36 9.611 28.389 2 19 2Z" fill="${meta.color}" stroke="${ringColor}" stroke-width="2.4"/>
        ${glyph}
      </svg>
    </div>`,
    iconSize: [38, 48],
    iconAnchor: [19, 45],
    popupAnchor: [0, -42],
  });
  iconCache.set(key, icon);
  return icon;
}

const userLocationIcon = L.divIcon({
  className: "localsphere-user-pin",
  html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:24px;height:24px;">
    <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.22);"></span>
    <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(37,99,235,0.45);"></span>
  </div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
  popupAnchor: [0, -14],
});

function detectKind(item, defaultKind) {
  if (item._mapKind && KIND_STYLES[item._mapKind]) return item._mapKind;
  if (defaultKind) {
    const normalized = String(defaultKind).replace(/s$/, "").toLowerCase();
    if (KIND_STYLES[normalized]) return normalized;
  }
  if (item.body !== undefined && item.shop) return "post";
  if (item.durationMinutes !== undefined || item.bookingCount !== undefined || item.serviceArea !== undefined) {
    return "service";
  }
  if (item.stock !== undefined || item.condition !== undefined || item.soldCount !== undefined) {
    return "product";
  }
  return "shop";
}

function getDetailPath(item, kind) {
  if (kind === "shop") return `/shops/${item.slug || item._id}`;
  if (kind === "product") return `/products/${item._id}`;
  if (kind === "service") return `/services/${item._id}`;
  return item.shop?._id ? `/feed/${item._id}` : "/feed";
}

function MapViewportController({ points, userPoint, fitTrigger, singleItem }) {
  const map = useMap();
  const signature = useMemo(
    () => points.map((p) => `${p.id}:${p.coords.lat.toFixed(4)},${p.coords.lng.toFixed(4)}`).join("|"),
    [points]
  );

  useEffect(() => {
    if (!points.length) {
      if (userPoint) map.setView([userPoint.lat, userPoint.lng], 13);
      return;
    }
    if (points.length === 1) {
      map.setView([points[0].coords.lat, points[0].coords.lng], singleItem ? 15 : 13, { animate: true });
      return;
    }
    const latLngs = points.map((p) => [p.coords.lat, p.coords.lng]);
    if (userPoint && fitTrigger > 0) latLngs.push([userPoint.lat, userPoint.lng]);
    const bounds = L.latLngBounds(latLngs);
    map.fitBounds(bounds, { padding: [46, 46], maxZoom: 15, animate: true });
  }, [map, signature, fitTrigger, singleItem, points, userPoint]);

  return null;
}

export default function MapView({
  items = [],
  defaultKind = "",
  title = "Interactive Location Map",
  subtitle = "",
  heightClass = "h-[430px]",
  singleItem = false,
  compact = false,
  userCoordinates = null,
  radiusKm = null,
  showControls = true,
  emptyMessage = "No items match the current location filters.",
}) {
  const { user } = useAuth();
  const [tileMode, setTileMode] = useState("street"); // "street" | "satellite"
  const [typeFilter, setTypeFilter] = useState("all");
  const [fitTrigger, setFitTrigger] = useState(0);
  const [liveGps, setLiveGps] = useState(null);
  const [locating, setLocating] = useState(false);

  const effectiveUserPoint = useMemo(() => {
    if (liveGps) return liveGps;
    if (userCoordinates && Number.isFinite(userCoordinates.lat) && Number.isFinite(userCoordinates.lng)) {
      return { ...userCoordinates, label: "Selected GPS location" };
    }
    if (user) {
      return resolveEntityCoordinates(user, { withJitter: false });
    }
    return null;
  }, [liveGps, userCoordinates, user]);

  const resolvedPoints = useMemo(() => {
    const raw = items
      .map((item) => {
        const kind = detectKind(item, defaultKind);
        const coords = resolveEntityCoordinates(item, { withJitter: false });
        if (!coords) return null;
        return {
          id: `${kind}-${item._id || item.slug || item.name}`,
          item,
          kind,
          coords,
        };
      })
      .filter(Boolean);

    if (singleItem || raw.length <= 1) return raw;

    // Spiderfy only pins sharing the exact same coordinate spot so multiple items from 1 shop remain clickable
    const bucketCounts = new Map();
    return raw.map((entry) => {
      const coordKey = `${entry.coords.lat.toFixed(5)},${entry.coords.lng.toFixed(5)}`;
      const index = bucketCounts.get(coordKey) || 0;
      bucketCounts.set(coordKey, index + 1);
      if (index === 0) return entry;

      const angle = ((index * 137.5) * Math.PI) / 180;
      const ringOffset = 0.00018 * Math.ceil(index / 6);
      return {
        ...entry,
        coords: {
          ...entry.coords,
          lat: Number((entry.coords.lat + Math.sin(angle) * ringOffset).toFixed(6)),
          lng: Number((entry.coords.lng + Math.cos(angle) * ringOffset).toFixed(6)),
        },
      };
    });
  }, [items, defaultKind, singleItem]);

  const typeCounts = useMemo(() => {
    const counts = { shop: 0, product: 0, service: 0, post: 0 };
    for (const pt of resolvedPoints) {
      counts[pt.kind] = (counts[pt.kind] || 0) + 1;
    }
    return counts;
  }, [resolvedPoints]);

  const activeKinds = useMemo(
    () => Object.entries(typeCounts).filter(([, count]) => count > 0).map(([k]) => k),
    [typeCounts]
  );

  const visiblePoints = useMemo(() => {
    if (typeFilter === "all" || activeKinds.length <= 1) return resolvedPoints;
    return resolvedPoints.filter((p) => p.kind === typeFilter);
  }, [resolvedPoints, typeFilter, activeKinds.length]);

  function handleLocateMe() {
    if (!navigator.geolocation) {
      toast.error("Browser geolocation is not supported");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLiveGps({
          lat: coords.latitude,
          lng: coords.longitude,
          label: "Your current GPS location",
        });
        setFitTrigger((n) => n + 1);
        setLocating(false);
        toast.success("Map centered near your GPS location");
      },
      () => {
        setLocating(false);
        toast.error("Unable to get GPS location. Check browser permission.");
      },
      { timeout: 8000, maximumAge: 60_000 }
    );
  }

  const initialCenter = visiblePoints[0]
    ? [visiblePoints[0].coords.lat, visiblePoints[0].coords.lng]
    : effectiveUserPoint
      ? [effectiveUserPoint.lat, effectiveUserPoint.lng]
      : BANGLADESH_CENTER;

  if (!resolvedPoints.length) {
    return (
      <div className={`grid ${compact ? "h-56" : "h-72"} place-items-center rounded-3xl border border-dashed border-forest/20 bg-white/80 p-6 text-center`}>
        <div>
          <MapPin className="mx-auto text-emerald-700" size={28} />
          <p className="mt-2.5 text-sm font-bold text-forest">{emptyMessage}</p>
          <p className="mt-1 text-xs text-slate-500">
            Select a broader district or clear filters to explore local pins on the map.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl sm:rounded-3xl border border-forest/15 bg-white shadow-sm">
      {showControls && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-cream/60 px-3 py-2.5 sm:gap-2.5 sm:px-4 sm:py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-forest text-lime">
                <Compass size={14} />
              </span>
              <h3 className="text-sm font-extrabold text-forest">{title}</h3>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                {visiblePoints.length} {visiblePoints.length === 1 ? "pin" : "pins"}
              </span>
            </div>
            {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {activeKinds.length > 1 && (
              <div className="mr-1 flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                    typeFilter === "all"
                      ? "bg-forest text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  All ({resolvedPoints.length})
                </button>
                {activeKinds.map((k) => {
                  const meta = KIND_STYLES[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTypeFilter(typeFilter === k ? "all" : k)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        typeFilter === k
                          ? "bg-forest text-white"
                          : `border ${meta.pillBg} hover:opacity-85`
                      }`}
                    >
                      <span>{meta.emoji}</span>
                      <span>{meta.label} ({typeCounts[k]})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {!singleItem && (
              <>
                <button
                  type="button"
                  onClick={handleLocateMe}
                  disabled={locating}
                  className="btn btn-xs rounded-full border border-slate-200 bg-white text-forest hover:bg-emerald-50"
                  title="Center & measure distance from my GPS"
                >
                  <LocateFixed size={12} className="text-blue-600" />
                  <span>{locating ? "Locating..." : "Near Me"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFitTrigger((n) => n + 1)}
                  className="btn btn-xs rounded-full border border-slate-200 bg-white text-forest hover:bg-slate-50"
                  title="Fit all map markers in view"
                >
                  <Maximize2 size={11} />
                  <span>Fit All</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setTileMode((prev) => (prev === "street" ? "satellite" : "street"))}
              className="btn btn-xs rounded-full border border-slate-200 bg-white text-forest hover:bg-slate-50"
              title="Toggle Street / Satellite View"
            >
              <Layers size={12} />
              <span>{tileMode === "street" ? "Satellite" : "Street Map"}</span>
            </button>
          </div>
        </div>
      )}

      <div className="relative z-0">
        <MapContainer
          center={initialCenter}
          zoom={singleItem ? 15 : 12}
          scrollWheelZoom={!compact}
          attributionControl={false}
          className={`${heightClass} w-full`}
        >
          {tileMode === "street" ? (
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          ) : (
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            />
          )}

          <MapViewportController
            points={visiblePoints}
            userPoint={effectiveUserPoint}
            fitTrigger={fitTrigger}
            singleItem={singleItem}
          />

          {effectiveUserPoint && radiusKm && Number.isFinite(Number(radiusKm)) && Number(radiusKm) > 0 && (
            <Circle
              center={[effectiveUserPoint.lat, effectiveUserPoint.lng]}
              radius={Number(radiusKm) * 1000}
              pathOptions={{
                color: "#2563eb",
                fillColor: "#3b82f6",
                fillOpacity: 0.09,
                weight: 1.5,
                dashArray: "6 6",
              }}
            />
          )}

          {effectiveUserPoint && (
            <Marker position={[effectiveUserPoint.lat, effectiveUserPoint.lng]} icon={userLocationIcon}>
              <Popup>
                <div className="p-0.5 text-xs font-semibold text-forest">
                  📍 {effectiveUserPoint.label || "Your Location"}
                  {radiusKm ? ` (${radiusKm} km radius)` : ""}
                </div>
              </Popup>
            </Marker>
          )}

          {visiblePoints.map(({ id, item, kind, coords }) => {
            const meta = KIND_STYLES[kind] || KIND_STYLES.shop;
            const shop = item.shop && typeof item.shop === "object" ? item.shop : item;
            const detailUrl = getDetailPath(item, kind);
            const titleText = kind === "post" ? item.shop?.name || "Community Post" : item.name || shop.name;
            const thumb =
              kind === "shop"
                ? item.logo || item.coverImage
                : kind === "post"
                  ? item.images?.[0] || shop.logo || shop.coverImage
                  : item.images?.[0] || shop.logo;
            const distKm = effectiveUserPoint ? computeDistanceKm(effectiveUserPoint, coords) : null;
            const effPrice =
              Number(item.discountPrice) > 0 && Number(item.discountPrice) < Number(item.price || 0)
                ? Number(item.discountPrice)
                : Number(item.price || 0);
            const verified = isVerified(item) || isVerified(shop);

            return (
              <Marker
                key={id}
                position={[coords.lat, coords.lng]}
                icon={getKindMarkerIcon(kind, coords.isExact)}
              >
                <Popup minWidth={235} maxWidth={270}>
                  <div className="space-y-2 text-slate-800">
                    <div className="flex items-start gap-2.5">
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 grid place-items-center">
                        {thumb ? (
                          <img src={getImageUrl(thumb)} alt={titleText} className="h-full w-full object-cover" />
                        ) : kind === "shop" ? (
                          <Store size={18} className="text-emerald-700" />
                        ) : kind === "service" ? (
                          <Wrench size={18} className="text-sky-700" />
                        ) : kind === "post" ? (
                          <Sparkles size={18} className="text-violet-700" />
                        ) : (
                          <Package size={18} className="text-amber-700" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.badgeBg}`}>
                            {meta.label}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                              coords.isExact
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {coords.isExact ? "GPS Pin" : "Area Pin"}
                          </span>
                        </div>
                        <p className="mt-1 flex items-center gap-1 text-xs font-extrabold leading-snug text-slate-900">
                          <span className="truncate">{titleText}</span>
                          {verified && <VerifiedBadge size={12} />}
                        </p>
                        {kind !== "shop" && shop?.name && kind !== "post" && (
                          <p className="truncate text-[11px] font-medium text-emerald-700">{shop.name}</p>
                        )}
                      </div>
                    </div>

                    {kind === "post" && item.body && (
                      <p className="line-clamp-2 rounded-lg bg-slate-50 px-2 py-1 text-[11px] text-slate-600">
                        {item.body}
                      </p>
                    )}

                    {(kind === "product" || kind === "service") && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-emerald-800">
                          {item.isNegotiable && (!effPrice || effPrice === 0)
                            ? "Negotiable"
                            : formatCurrency(effPrice)}
                        </span>
                        {Number(item.discountPrice) > 0 && Number(item.discountPrice) < Number(item.price) && (
                          <span className="text-[11px] text-slate-400 line-through">
                            {formatCurrency(item.price)}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="space-y-1 border-t border-slate-100 pt-1.5 text-[11px] text-slate-600">
                      {coords.label && (
                        <p className="flex items-start gap-1">
                          <MapPin size={11} className="mt-0.5 shrink-0 text-emerald-700" />
                          <span>{coords.label}</span>
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <Star size={11} className="fill-amber-400 text-amber-400" />
                          {Number(item.rating ?? shop.rating ?? 0).toFixed(1)}
                        </span>
                        {distKm !== null && (
                          <span className="font-bold text-blue-700">
                            {distKm < 1 ? `${Math.round(distKm * 1000)} m away` : `${distKm.toFixed(1)} km away`}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-1">
                      <Link
                        to={detailUrl}
                        className="flex-1 rounded-lg bg-[#1b3d30] px-2.5 py-1.5 text-center text-[11px] font-bold !text-white hover:bg-[#142e24]"
                      >
                        {kind === "shop"
                          ? "Visit Shop"
                          : kind === "service"
                            ? "View Service"
                            : kind === "post"
                              ? "Open Feed"
                              : "View Product"}
                      </Link>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${coords.lat},${coords.lng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] font-bold !text-slate-700 hover:bg-slate-100"
                        title="Open Google Maps Directions"
                      >
                        <Navigation size={11} />
                        <ExternalLink size={10} />
                      </a>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}
