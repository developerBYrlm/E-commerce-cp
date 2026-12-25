import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpRight, BadgeCheck, Clock, MapPin, MessageSquare, Search, Star, Store, User, X, SlidersHorizontal } from "lucide-react";
import SearchBar from "../components/SearchBar";
import ShopCard from "../components/ShopCard";
import { RiseCard } from "../components/SectionMotion";
import MapView from "../components/MapView";
import { useCollection } from "../hooks/useApi";
import { CardSkeleton } from "../components/Loader";
import ProductImageSlider from "../components/ProductImageSlider";
import toast from "react-hot-toast";
import { formatCurrency } from "../utils/currency";
import { useAuth } from "../contexts/AuthContext";
import {
  BANGLADESH_DIVISIONS,
  getDistrictsByDivision,
  getSubDistrictsByDistrict,
} from "../../../shared/bangladeshAdministrativeData.js";
import { useMemo, useState } from "react";
import { VerifiedBadge, isVerified } from "../utils/verification";

export default function SearchPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);

  const activeDistrict = params.get("district") || "";
  const activeSubDistrict = params.get("subDistrict") || "";
  const activeArea = params.get("area") || "";
  const activeType = params.get("type") || ""; // "" means all (shop,product,service)
  const activeCategory = params.get("category") || "";
  const activeVerified = params.get("verified") === "true";
  const activeOpenNow = params.get("openNow") === "true";
  const activeOnSale = params.get("onSale") === "true";
  const activeMinRating = params.get("minRating") || "";
  const activeMinPrice = params.get("minPrice") || "";
  const activeMaxPrice = params.get("maxPrice") || "";
  const activeSort = params.get("sort") || "";

  const categoriesQuery = useCollection("/categories", { limit: 100 });
  const categories = categoriesQuery.data?.items || [];

  const query = useCollection("/search", {
    q: params.get("q") || "",
    location: params.get("location") || undefined,
    lat: params.get("lat") || undefined,
    lng: params.get("lng") || undefined,
    distance: params.get("distance") || undefined,
    type: activeType || undefined,
    category: activeCategory || undefined,
    verified: activeVerified ? "true" : undefined,
    openNow: activeOpenNow ? "true" : undefined,
    onSale: activeOnSale ? "true" : undefined,
    minRating: activeMinRating || undefined,
    minPrice: activeMinPrice !== "" ? activeMinPrice : undefined,
    maxPrice: activeMaxPrice !== "" ? activeMaxPrice : undefined,
    sort: activeSort || undefined,
    district: activeDistrict || undefined,
    subDistrict: activeSubDistrict || undefined,
    area: activeArea || undefined,
  });

  const results = query.data?.results || {};
  const total = Object.values(query.data?.counts || {}).reduce((sum, count) => sum + count, 0);

  const viewMode = ["map", "split"].includes(params.get("view")) ? params.get("view") : "cards";
  const paramLat = Number(params.get("lat"));
  const paramLng = Number(params.get("lng"));
  const userCoordinates =
    params.get("lat") && params.get("lng") && Number.isFinite(paramLat) && Number.isFinite(paramLng)
      ? { lat: paramLat, lng: paramLng }
      : null;

  const mapItems = useMemo(
    () => [
      ...(results.shops || []).map((item) => ({ ...item, _mapKind: "shop" })),
      ...(results.products || []).map((item) => ({ ...item, _mapKind: "product" })),
      ...(results.services || []).map((item) => ({ ...item, _mapKind: "service" })),
    ],
    [results.shops, results.products, results.services]
  );

  const updateParam = (updates) => {
    const next = new URLSearchParams(params);
    Object.entries(updates).forEach(([k, v]) => {
      if (v === undefined || v === null || v === "" || v === false) {
        next.delete(k);
      } else {
        next.set(k, String(v));
      }
    });
    setParams(next);
  };

  function nearMe() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        updateParam({ lat: coords.latitude, lng: coords.longitude });
      },
      () => toast.error("Location is unavailable. Check your browser's location permission."),
      { timeout: 8000, maximumAge: 60_000 }
    );
  }

  function nearby() {
    if (!user?.district || !user?.subDistrict || !user?.area) {
      toast.error("Add your district, sub-district, and area in profile settings first.");
      return;
    }
    updateParam({
      lat: "",
      lng: "",
      district: user.district,
      subDistrict: user.subDistrict,
      area: user.area,
    });
  }

  function handleDistrictChange(district) {
    updateParam({
      lat: "",
      lng: "",
      district,
      subDistrict: "",
      area: "",
    });
  }

  function handleSubDistrictChange(subDistrict) {
    updateParam({
      lat: "",
      lng: "",
      subDistrict,
      area: "",
    });
  }

  function clearAllFilters() {
    const q = params.get("q");
    setParams(q ? { q } : {});
  }

  const activeFilterCount = [
    activeDistrict,
    activeSubDistrict,
    activeArea,
    activeType,
    activeCategory,
    activeVerified,
    activeOpenNow,
    activeOnSale,
    activeMinRating,
    activeMinPrice,
    activeMaxPrice,
    activeSort,
  ].filter(Boolean).length;

  const subDistricts = activeDistrict ? getSubDistrictsByDistrict(activeDistrict) : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-5 sm:py-12 lg:px-8">
      {/* Search Header Banner */}
      <div className="rounded-[24px] sm:rounded-[30px] bg-[#eaf0e4] dark:bg-[#12231b] p-4 sm:p-10 shadow-xs">
        <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[.2em] text-emerald-700">
          Local discovery
        </p>
        <h1 className="mt-2 sm:mt-3 text-2xl sm:text-5xl font-extrabold tracking-tight text-forest">
          Good things, found nearby.
        </h1>
        <p className="mt-2 sm:mt-3 text-sm sm:text-base text-slate-600">
          Search local places, makers, products, and helpful services across Bangladesh.
        </p>

        <div className="mt-5 sm:mt-7 max-w-2xl">
          <SearchBar large initialQuery={params.get("q") || ""} />
        </div>

        {/* Quick Filter & Location Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button onClick={nearby} className="btn btn-sm rounded-full bg-white text-forest shadow-2xs hover:bg-slate-50 border-0">
            <MapPin size={15} /> My Neighborhood
          </button>
          <button onClick={nearMe} className="btn btn-sm rounded-full bg-white text-forest shadow-2xs hover:bg-slate-50 border-0">
            <MapPin size={15} /> Use GPS
          </button>
          <button
            onClick={() => updateParam({ verified: !activeVerified })}
            className={`btn btn-sm rounded-full border-0 transition ${
              activeVerified ? "bg-blue-600 text-white" : "bg-white text-forest shadow-2xs hover:bg-slate-50"
            }`}
          >
            <BadgeCheck size={14} /> Verified Only
          </button>
          <button
            onClick={() => updateParam({ openNow: !activeOpenNow })}
            className={`btn btn-sm rounded-full border-0 transition ${
              activeOpenNow ? "bg-emerald-700 text-white" : "bg-white text-forest shadow-2xs hover:bg-slate-50"
            }`}
          >
            <Clock size={14} /> Open Now
          </button>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`btn btn-sm rounded-full border-0 transition ${
              showFilters || activeFilterCount > 0
                ? "bg-forest text-lime"
                : "bg-white text-forest shadow-2xs hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal size={14} />
            <span>Filters &amp; Location{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>
        </div>

        {/* Type Quick Switcher Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          {[
            { id: "", label: "All Results" },
            { id: "shop", label: "Shops Only" },
            { id: "product", label: "Products Only" },
            { id: "service", label: "Services Only" },
          ].map((t) => (
            <button
              key={t.id || "all"}
              type="button"
              onClick={() => updateParam({ type: t.id })}
              className={`rounded-full px-3.5 py-1 text-xs font-bold transition ${
                activeType === t.id
                  ? "bg-forest text-white shadow-xs"
                  : "bg-white/75 text-forest hover:bg-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Expandable Comprehensive Search Filters Panel */}
        {(showFilters || activeFilterCount > 0) && (
          <div className="mt-4 sm:mt-5 rounded-2xl bg-white p-3.5 sm:p-5 shadow-sm border border-slate-200/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-forest uppercase tracking-wider flex items-center gap-1.5">
                <SlidersHorizontal size={13} className="text-emerald-700" />
                Refine Search Results
              </span>
              {activeFilterCount > 0 && (
                <button
                  onClick={clearAllFilters}
                  className="text-xs text-red-600 hover:underline font-semibold flex items-center gap-1"
                >
                  <X size={12} /> Clear All Filters
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {/* District Dropdown */}
              <label className="form-control gap-1">
                <span className="text-xs font-semibold text-forest">District / জেলা</span>
                <select
                  value={activeDistrict}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="select select-bordered select-sm rounded-xl bg-cream text-xs"
                >
                  <option value="">All 64 Districts</option>
                  {BANGLADESH_DIVISIONS.map((div) => {
                    const dists = getDistrictsByDivision(div);
                    return (
                      <optgroup key={div} label={`${div} Division`}>
                        {dists.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </label>

              {/* Sub-district / Upazila / Thana Dropdown */}
              <label className="form-control gap-1">
                <span className="text-xs font-semibold text-forest">Upazila / Thana</span>
                <select
                  disabled={!activeDistrict}
                  value={activeSubDistrict}
                  onChange={(e) => handleSubDistrictChange(e.target.value)}
                  className="select select-bordered select-sm rounded-xl bg-cream text-xs disabled:opacity-60"
                >
                  <option value="">
                    {activeDistrict ? `All Upazilas / Thanas in ${activeDistrict}` : "Select district first"}
                  </option>
                  {subDistricts.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </label>

              {/* Area Text Filter */}
              <label className="form-control gap-1">
                <span className="text-xs font-semibold text-forest">Area / মহল্লা</span>
                <input
                  type="text"
                  placeholder="e.g. Mirpur 10, Uttara..."
                  value={activeArea}
                  onChange={(e) => updateParam({ area: e.target.value })}
                  className="input input-bordered input-sm rounded-xl bg-cream text-xs"
                />
              </label>

              {/* Category Filter */}
              <label className="form-control gap-1">
                <span className="text-xs font-semibold text-forest">Category</span>
                <select
                  value={activeCategory}
                  onChange={(e) => updateParam({ category: e.target.value })}
                  className="select select-bordered select-sm rounded-xl bg-cream text-xs"
                >
                  <option value="">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </label>

              {/* Price Range */}
              <div className="grid grid-cols-2 gap-2">
                <label className="form-control gap-1">
                  <span className="text-xs font-semibold text-forest">Min Price (৳)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={activeMinPrice}
                    onChange={(e) => updateParam({ minPrice: e.target.value })}
                    className="input input-bordered input-sm rounded-xl bg-cream text-xs"
                  />
                </label>
                <label className="form-control gap-1">
                  <span className="text-xs font-semibold text-forest">Max Price (৳)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={activeMaxPrice}
                    onChange={(e) => updateParam({ maxPrice: e.target.value })}
                    className="input input-bordered input-sm rounded-xl bg-cream text-xs"
                  />
                </label>
              </div>

              {/* Rating & Sort */}
              <div className="grid grid-cols-2 gap-2">
                <label className="form-control gap-1">
                  <span className="text-xs font-semibold text-forest">Min Rating</span>
                  <select
                    value={activeMinRating}
                    onChange={(e) => updateParam({ minRating: e.target.value })}
                    className="select select-bordered select-sm rounded-xl bg-cream text-xs"
                  >
                    <option value="">Any</option>
                    <option value="4">4.0 ★+</option>
                    <option value="4.5">4.5 ★+</option>
                  </select>
                </label>
                <label className="form-control gap-1">
                  <span className="text-xs font-semibold text-forest">Sort By</span>
                  <select
                    value={activeSort}
                    onChange={(e) => updateParam({ sort: e.target.value })}
                    className="select select-bordered select-sm rounded-xl bg-cream text-xs"
                  >
                    <option value="">Best Match</option>
                    <option value="rating">Top Rated</option>
                    <option value="price_asc">Low Price</option>
                    <option value="price_desc">High Price</option>
                    <option value="newest">Newest</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => updateParam({ onSale: !activeOnSale })}
                className={`btn btn-xs rounded-full font-bold transition ${
                  activeOnSale ? "border-0 bg-emerald-700 text-white" : "border border-slate-200 bg-cream text-forest"
                }`}
              >
                🔥 On Sale Only
              </button>
              {activeDistrict && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
                  <MapPin size={11} className="text-emerald-700" />
                  {[activeArea, activeSubDistrict, activeDistrict].filter(Boolean).join(", ")}
                  <button onClick={() => updateParam({ district: "", subDistrict: "", area: "" })} className="hover:text-red-700 ml-0.5">
                    <X size={12} />
                  </button>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Result Count & View Mode Switcher */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-forest">
          {query.isLoading
            ? "Looking around…"
            : `${total} results ${params.get("q")
              ? `for “${params.get("q")}”`
              : activeDistrict
                ? `in ${[activeSubDistrict, activeDistrict].filter(Boolean).join(", ")}`
                : "nearby"
            }`}
        </p>

        <div className="join rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
          {[
            { id: "cards", label: "Cards" },
            { id: "split", label: "Split" },
            { id: "map", label: "Map View" },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => updateParam({ view: mode.id === "cards" ? "" : mode.id })}
              className={`btn btn-xs sm:btn-sm join-item rounded-full border-0 px-3 text-xs font-bold transition ${
                viewMode === mode.id
                  ? "bg-forest text-white shadow-2xs"
                  : "bg-transparent text-forest hover:bg-slate-100"
              }`}
            >
              {mode.id !== "cards" && <MapPin size={13} />}
              <span>{mode.label}</span>
            </button>
          ))}
        </div>
      </div>

      {!query.isLoading && !query.isError && (viewMode === "map" || viewMode === "split") && (
        <div className="mt-5">
          <MapView
            items={mapItems}
            title="Unified Search Map"
            subtitle="All matching shops, products, and services color-coded by category type"
            heightClass={viewMode === "map" ? "h-[540px]" : "h-[410px]"}
            userCoordinates={userCoordinates}
            emptyMessage="No matching shops, products, or services have resolvable map locations."
          />
        </div>
      )}

      {query.isLoading ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : query.isError ? (
        <div className="mt-5 rounded-2xl bg-red-50 p-5 text-sm text-red-700">
          {query.error.message}
        </div>
      ) : viewMode === "map" ? null : (
        <>
          {!!results.shops?.length && (
            <section className="mt-8">
              <h2 className="mb-4 text-xl font-bold text-forest">Local shops</h2>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {results.shops.map((shop, idx) => (
                  <RiseCard key={shop._id} index={idx}>
                    <ShopCard shop={shop} />
                  </RiseCard>
                ))}
              </div>
            </section>
          )}

          {!!results.products?.length && (
            <section className="mt-9">
              <h2 className="mb-4 text-xl font-bold text-forest">Products</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {results.products.map((product, idx) => (
                  <RiseCard key={product._id} index={idx}>
                    <ResultCard item={product} kind="products" />
                  </RiseCard>
                ))}
              </div>
            </section>
          )}

          {!!results.services?.length && (
            <section className="mt-9">
              <h2 className="mb-4 text-xl font-bold text-forest">Services</h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {results.services.map((service, idx) => (
                  <RiseCard key={service._id} index={idx}>
                    <ResultCard item={service} kind="services" />
                  </RiseCard>
                ))}
              </div>
            </section>
          )}

          {!total && (
            <div className="mt-8 rounded-3xl border border-dashed border-forest/20 bg-white p-12 text-center">
              <Search className="mx-auto text-emerald-700" />
              <h2 className="mt-3 font-bold text-forest">No matches yet</h2>
              <p className="mt-2 text-sm text-slate-500">
                Try selecting a different district, upazila, or searching for other items.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ResultCard({ item, kind }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const ownerId = item.owner?._id || item.owner || item.shop?.owner?._id || item.shop?.owner;
  const ownerName = item.owner?.name || item.shop?.ownerName || item.shop?.owner?.name;
  const isOwnListing = Boolean(user && ownerId && String(user.id || user._id) === String(ownerId));

  function handleMessageClick(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!ownerId) {
      toast.error("Owner information unavailable");
      return;
    }
    if (!user) {
      toast("Please log in to message the shop owner", { icon: "🔒" });
      navigate(`/login?redirect=${encodeURIComponent(`/messages?with=${ownerId}`)}`);
      return;
    }
    if (isOwnListing) {
      toast.error("You own this listing");
      return;
    }
    navigate(`/messages?with=${ownerId}`);
  }

  return (
    <Link
      to={`/${kind}/${item._id}`}
      className="flex h-full flex-col overflow-hidden rounded-3xl bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
    >
      <ProductImageSlider
        images={item.images}
        alt={item.name}
        className="h-40 w-full shrink-0"
        rounded="rounded-none"
        fallbackIcon={Store}
      />
      <div className="flex flex-1 flex-col p-4">
        <p className="truncate text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
          <span className="truncate">{item.shop?.name || "Independent local"}</span>
          {isVerified(item.shop) && <VerifiedBadge size={13} title="Verified Shop" />}
        </p>
        <h3 className="mt-1 truncate font-bold text-forest flex items-center gap-1.5">
          <span className="truncate">{item.name}</span>
          {isVerified(item) && <VerifiedBadge size={15} title="Verified Listing" />}
        </h3>
        {user?.role === "admin" && (kind === "products" || kind === "services") && ownerName && (
          <p className="mt-1 inline-flex max-w-full items-center gap-1 self-start rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-forest">
            <User size={11} className="shrink-0 text-emerald-700" />
            <span className="truncate">Owner: {ownerName}</span>
          </p>
        )}
        <p className="mt-2 truncate text-xs text-slate-500">
          {item.shop?.ownerName ? `${item.shop.ownerName} · ` : ""}
          {[item.shop?.area, item.shop?.subDistrict, item.shop?.district].filter(Boolean).join(", ") ||
            "Local business"}
          {item.category?.name ? ` · ${item.category.name}` : ""}
        </p>
        <p className="mt-2 flex items-center gap-1 text-xs text-slate-500">
          <MapPin size={12} /> Nearby{" "}
          <span className="ml-auto flex items-center gap-1">
            <Star size={12} className="fill-amber-400 text-amber-400" />
            {Number(item.rating || 0).toFixed(1)}
          </span>
        </p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <p className="font-extrabold text-forest">
            {formatCurrency(item.discountPrice || item.price)}
          </p>
          <div className="flex items-center gap-1.5">
            {ownerId && !isOwnListing && (
              <button
                type="button"
                onClick={handleMessageClick}
                title="Message shop owner"
                aria-label="Message shop owner"
                className="grid h-8 w-8 place-items-center rounded-full border border-forest/15 bg-cream/80 text-forest shadow-2xs transition hover:bg-forest hover:text-white"
              >
                <MessageSquare size={14} />
              </button>
            )}
            <span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-700">
              <ArrowUpRight size={14} />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
