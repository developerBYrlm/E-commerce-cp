import { useState, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowUpRight,
  BadgeCheck,
  CreditCard,
  Filter,
  MapPin,
  MessageSquare,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Shuffle,
  User,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useAuth } from "../contexts/AuthContext";
import { useCollection } from "../hooks/useApi";
import ShopCard from "../components/ShopCard";
import ThreeDVisitingCardModal from "../components/3d/ThreeDVisitingCardModal";
import MapView from "../components/MapView";
import SearchBar from "../components/SearchBar";
import { CardSkeleton } from "../components/Loader";
import ProductImageSlider from "../components/ProductImageSlider";
import { formatCurrency } from "../utils/currency";
import { calculateLocationScore, sortItemsByProximity } from "../utils/proximity";
import { VerifiedBadge, isVerified } from "../utils/verification";
import {
  BANGLADESH_DIVISIONS,
  getDistrictsByDivision,
  getSubDistrictsByDistrict,
} from "../../../shared/bangladeshAdministrativeData.js";

const config = {
  shops: { path: "/shops", title: "Meet your local favorites", desc: "Independent shops with big neighborhood energy.", empty: "No shops match the current filters. Try adjusting or resetting your filters." },
  products: { path: "/products", title: "Made, found, and loved nearby", desc: "Discover the good things local makers and shops have on their shelves.", empty: "No products match the current filters. Try clearing a filter or searching something else." },
  services: { path: "/services", title: "A helping hand, just around the corner", desc: "Find trusted local experts and book a time that works.", empty: "No services match the current filters. Try clearing a filter or broadening your location." },
};

export default function CollectionPage({ kind }) {
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const [shuffleTick, setShuffleTick] = useState(0);
  const [selected3DItem, setSelected3DItem] = useState(null);
  const { user } = useAuth();
  const current = config[kind] || config.shops;

  const viewMode = ["map", "split"].includes(params.get("view")) ? params.get("view") : "grid";
  const showMap = viewMode === "map" || viewMode === "split";

  // Read all filter params from URL
  const q = params.get("q") || "";
  const activeShop = params.get("shop") || "";
  const activeCategory = params.get("category") || "";
  const activeShopType = params.get("shopType") || "";
  const activeDistrict = params.get("district") || "";
  const activeSubDistrict = params.get("subDistrict") || "";
  const activeVerified = params.get("verified") === "true";
  const activeOnSale = params.get("onSale") === "true";
  const activeMinRating = params.get("minRating") || "";
  const activeMinPrice = params.get("minPrice") || "";
  const activeMaxPrice = params.get("maxPrice") || "";
  const activeSort = params.get("sort") || "";

  const categoriesQuery = useCollection("/categories", {
    type: kind === "shops" ? "shop" : kind === "products" ? "product" : "service",
    limit: 100,
  });
  const categories = categoriesQuery.data?.items || [];

  const query = useCollection(current.path, {
    q: q || undefined,
    shop: activeShop || undefined,
    category: activeCategory || undefined,
    shopType: kind === "shops" && activeShopType ? activeShopType : undefined,
    district: activeDistrict || undefined,
    subDistrict: activeSubDistrict || undefined,
    verified: activeVerified ? "true" : undefined,
    onSale: kind === "products" && activeOnSale ? "true" : undefined,
    minRating: activeMinRating || undefined,
    minPrice: kind !== "shops" && activeMinPrice !== "" ? activeMinPrice : undefined,
    maxPrice: kind !== "shops" && activeMaxPrice !== "" ? activeMaxPrice : undefined,
    sort: activeSort || undefined,
    limit: 100,
  });

  const rawItems = query.data?.items || [];

  // Keep backend explicit sort order when selected; otherwise apply proximity / guest discovery shuffle
  const displayItems = useMemo(() => {
    if (!rawItems.length) return [];
    if (activeSort) return rawItems;
    return sortItemsByProximity(rawItems, user);
  }, [rawItems, user, shuffleTick, activeSort]);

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

  const resetAllFilters = () => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (activeShop) next.set("shop", activeShop);
    setParams(next);
  };

  const activeFilterCount = [
    activeCategory,
    activeShopType,
    activeDistrict,
    activeSubDistrict,
    activeVerified,
    activeOnSale,
    activeMinRating,
    activeMinPrice,
    activeMaxPrice,
    activeSort,
  ].filter(Boolean).length;

  const subDistricts = activeDistrict ? getSubDistrictsByDistrict(activeDistrict) : [];

  const setSearch = (value) => updateParam({ q: value });

  const handleShuffle = () => {
    if (activeSort) updateParam({ sort: "" });
    setShuffleTick((t) => t + 1);
    query.refetch();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-5 sm:py-14 lg:px-8">
      <div className="rounded-[24px] sm:rounded-[30px] bg-[#eaf0e4] dark:bg-[#12231b] px-4 py-6 sm:px-10 sm:py-12">
        <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[.2em] text-emerald-700">Out there, nearby</p>
        <h1 className="mt-2 sm:mt-3 max-w-3xl text-2xl sm:text-5xl font-black tracking-tight text-forest">{current.title}</h1>
        <p className="mt-2 sm:mt-3 text-sm sm:text-base text-slate-600">{current.desc}</p>
        <div className="mt-5 sm:mt-7 max-w-2xl">
          <SearchBar
            large
            initialQuery={q}
            onSearch={(val) => setSearch(val)}
            placeholder="Search shops, services, products…"
            currentKind={kind}
          />
        </div>
      </div>

      {/* Controls & Action Bar */}
      <div className="mb-4 sm:mb-5 mt-5 sm:mt-8 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div>
          <p className="font-bold text-forest">
            {query.isLoading ? "Finding the good stuff…" : `${query.data?.pagination?.total ?? displayItems.length} ${kind} found`}
          </p>
          <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
            {activeDistrict ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                <MapPin size={11} className="text-emerald-700" /> Filtering in {[activeSubDistrict, activeDistrict].filter(Boolean).join(", ")}
              </span>
            ) : user?.area || user?.subDistrict ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                <MapPin size={11} className="text-emerald-700" /> Prioritizing {user.area ? `${user.area}, ` : ""}{user.subDistrict || user.district} {!activeSort && "· Freshly randomized"}
              </span>
            ) : (
              <span>Showing what&apos;s available on LocalSphere {!activeSort && "(Subscribed featured · Randomized on refresh)"}</span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            title="Shuffle & refresh listing order"
            className="btn btn-sm rounded-full border-slate-200 bg-white text-forest shadow-xs hover:bg-forest hover:text-white transition"
          >
            <Shuffle size={14} /> Refresh
          </button>
          <div className="join rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs">
            {[
              { id: "grid", label: "Grid" },
              { id: "split", label: "Split" },
              { id: "map", label: "Map View" },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => updateParam({ view: mode.id === "grid" ? "" : mode.id })}
                className={`btn btn-xs sm:btn-sm join-item rounded-full border-0 px-3 text-xs font-bold transition ${
                  viewMode === mode.id
                    ? "bg-forest text-white shadow-2xs"
                    : "bg-transparent text-forest hover:bg-slate-100"
                }`}
              >
                {mode.id !== "grid" && <MapPin size={13} />}
                <span>{mode.label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`btn btn-sm rounded-full transition ${
              showFilters || activeFilterCount > 0
                ? "border-0 bg-forest text-lime shadow-sm"
                : "border-slate-200 bg-white text-forest hover:bg-emerald-50"
            }`}
          >
            <SlidersHorizontal size={15} />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
          </button>
        </div>
      </div>

      {/* Expandable Multi-Criteria Filter Panel */}
      {(showFilters || activeFilterCount > 0) && (
        <div className="mb-6 sm:mb-7 rounded-2xl sm:rounded-3xl border border-forest/15 bg-white p-3.5 sm:p-5 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-forest">
              <Filter size={14} className="text-emerald-700" />
              Filter &amp; Sort {kind}
            </span>
            <div className="flex items-center gap-2">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 transition"
                >
                  <X size={12} /> Reset Filters
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                className="btn btn-xs btn-ghost rounded-full text-slate-500"
              >
                Hide
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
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

            {/* District Filter */}
            <label className="form-control gap-1">
              <span className="text-xs font-semibold text-forest">District / জেলা</span>
              <select
                value={activeDistrict}
                onChange={(e) => updateParam({ district: e.target.value, subDistrict: "" })}
                className="select select-bordered select-sm rounded-xl bg-cream text-xs"
              >
                <option value="">All 64 Districts</option>
                {BANGLADESH_DIVISIONS.map((div) => (
                  <optgroup key={div} label={`${div} Division`}>
                    {getDistrictsByDivision(div).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            {/* Sub-District Filter */}
            <label className="form-control gap-1">
              <span className="text-xs font-semibold text-forest">Upazila / Thana</span>
              <select
                disabled={!activeDistrict}
                value={activeSubDistrict}
                onChange={(e) => updateParam({ subDistrict: e.target.value })}
                className="select select-bordered select-sm rounded-xl bg-cream text-xs disabled:opacity-60"
              >
                <option value="">{activeDistrict ? `All in ${activeDistrict}` : "Select district first"}</option>
                {subDistricts.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </label>

            {/* Sort By Filter */}
            <label className="form-control gap-1">
              <span className="text-xs font-semibold text-forest">Sort By</span>
              <select
                value={activeSort}
                onChange={(e) => updateParam({ sort: e.target.value })}
                className="select select-bordered select-sm rounded-xl bg-cream text-xs"
              >
                <option value="">Recommended (Nearby)</option>
                <option value="rating">Top Rated</option>
                <option value="newest">Newest First</option>
                {kind !== "shops" && (
                  <>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </>
                )}
              </select>
            </label>

            {/* Shop Type (only on /shops) */}
            {kind === "shops" && (
              <label className="form-control gap-1">
                <span className="text-xs font-semibold text-forest">Business Type</span>
                <select
                  value={activeShopType}
                  onChange={(e) => updateParam({ shopType: e.target.value })}
                  className="select select-bordered select-sm rounded-xl bg-cream text-xs"
                >
                  <option value="">All Shop Types</option>
                  <option value="product">Product Selling</option>
                  <option value="service">Service Providing</option>
                </select>
              </label>
            )}

            {/* Price Range (on /products & /services) */}
            {kind !== "shops" && (
              <>
                <label className="form-control gap-1">
                  <span className="text-xs font-semibold text-forest">Min Price (৳)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 100"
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
                    placeholder="e.g. 50000"
                    value={activeMaxPrice}
                    onChange={(e) => updateParam({ maxPrice: e.target.value })}
                    className="input input-bordered input-sm rounded-xl bg-cream text-xs"
                  />
                </label>
              </>
            )}

            {/* Minimum Rating */}
            <label className="form-control gap-1">
              <span className="text-xs font-semibold text-forest">Minimum Rating</span>
              <select
                value={activeMinRating}
                onChange={(e) => updateParam({ minRating: e.target.value })}
                className="select select-bordered select-sm rounded-xl bg-cream text-xs"
              >
                <option value="">Any Rating</option>
                <option value="4">4.0 ★ &amp; up</option>
                <option value="4.5">4.5 ★ &amp; up</option>
              </select>
            </label>
          </div>

          {/* Toggle Pills Row */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => updateParam({ verified: !activeVerified })}
              className={`btn btn-xs rounded-full font-bold transition ${
                activeVerified
                  ? "border-0 bg-blue-600 text-white"
                  : "border border-slate-200 bg-cream text-forest hover:bg-blue-50"
              }`}
            >
              <BadgeCheck size={13} /> Verified Sellers Only
            </button>

            {kind === "products" && (
              <button
                type="button"
                onClick={() => updateParam({ onSale: !activeOnSale })}
                className={`btn btn-xs rounded-full font-bold transition ${
                  activeOnSale
                    ? "border-0 bg-emerald-700 text-white"
                    : "border border-slate-200 bg-cream text-forest hover:bg-emerald-50"
                }`}
              >
                🔥 On Sale / Discounted Only
              </button>
            )}

            {activeShop && (
              <button
                type="button"
                onClick={() => updateParam({ shop: "" })}
                className="btn btn-xs rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 font-bold"
              >
                Showing Single Shop <X size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      {showMap && (
        <div className="mb-7">
          <MapView
            items={displayItems}
            defaultKind={kind}
            title={`${kind.charAt(0).toUpperCase() + kind.slice(1)} Location Map`}
            subtitle={
              activeDistrict
                ? `Pinned ${kind} in ${[activeSubDistrict, activeDistrict].filter(Boolean).join(", ")}`
                : `Showing live map pins for all matching ${kind}`
            }
            heightClass={viewMode === "map" ? "h-[540px]" : "h-[400px]"}
            emptyMessage={`No ${kind} with location data match the current filters.`}
          />
        </div>
      )}

      {viewMode !== "map" && (query.isError ? (
        <div className="rounded-2xl bg-red-50 p-6 text-sm text-red-700">{query.error.message}</div>
      ) : query.isLoading ? (
        <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <CardSkeleton key={n} />
          ))}
        </div>
      ) : displayItems.length ? (
        <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {displayItems.map((item) => {
            const isNearby = Boolean(user && calculateLocationScore(item, user) >= 500);
            return kind === "shops" ? (
              <ShopCard key={item._id} shop={item} isNearby={isNearby} />
            ) : (
              <ItemCard
                key={item._id}
                item={item}
                kind={kind}
                isNearby={isNearby}
                onOpen3D={() => setSelected3DItem(item)}
              />
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-forest/20 bg-white p-12 text-center">
          <Sparkles className="mx-auto text-emerald-700" />
          <h2 className="mt-4 font-bold text-forest">No matching {kind} found</h2>
          <p className="mt-2 text-sm text-slate-500">{current.empty}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="btn rounded-full border border-forest/20 bg-white text-forest"
              >
                Reset all filters
              </button>
            )}
            <Link
              to={user ? "/dashboard" : "/register"}
              className="btn rounded-full border-0 bg-forest text-white"
            >
              Help it grow
            </Link>
          </div>
        </div>
      ))}

      <ThreeDVisitingCardModal
        item={selected3DItem}
        kind={kind === "services" ? "service" : "product"}
        isOpen={Boolean(selected3DItem)}
        onClose={() => setSelected3DItem(null)}
      />
    </div>
  );
}

function ItemCard({ item, kind, isNearby = false, onOpen3D }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const route = kind === "products" ? "products" : "services";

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
      to={`/${route}/${item._id}`}
      className="group flex flex-col overflow-hidden rounded-[24px] border border-forest/5 bg-white shadow-[0_8px_30px_rgba(22,42,32,.04)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(22,42,32,.12)]"
    >
      <ProductImageSlider
        images={item.images}
        alt={item.name}
        className="h-52 w-full shrink-0"
        rounded="rounded-none"
        imageClassName="object-cover transition duration-500 group-hover:scale-105"
        fallbackIcon={Sparkles}
      />
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-emerald-700 flex items-center gap-1.5">
            <span className="truncate">{item.shop?.name || (kind === "products" ? "Local shop" : "Local expert")}</span>
            {isVerified(item.shop || item) && <VerifiedBadge size={13} title="Verified Shop" />}
          </p>
          <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-forest">
            <Star size={13} className="fill-amber-400 text-amber-400" />
            {Number(item.rating || 0).toFixed(1)}
          </span>
        </div>

        <h2 className="mt-2 truncate text-lg font-bold text-forest flex items-center gap-1.5">
          <span className="truncate">{item.name}</span>
          {isVerified(item) && <VerifiedBadge size={16} title="Verified Listing" />}
        </h2>

        {user?.role === "admin" && (kind === "products" || kind === "services") && ownerName && (
          <p className="mt-1.5 inline-flex max-w-full items-center gap-1 self-start rounded-full border border-emerald-200 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-bold text-forest">
            <User size={11} className="shrink-0 text-emerald-700" />
            <span className="truncate">Owner: {ownerName}</span>
          </p>
        )}

        {(isNearby || item.shop?.area || item.shop?.subDistrict || (kind === "products" && item.soldCount > 0) || (kind === "services" && item.bookingCount > 0)) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {isNearby && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                📍 In your area
              </span>
            )}
            {(item.shop?.area || item.shop?.subDistrict) && (
              <span className="inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-slate-500">
                <MapPin size={11} className="shrink-0 text-emerald-700" />
                <span className="truncate">{[item.shop?.area, item.shop?.subDistrict].filter(Boolean).join(", ")}</span>
              </span>
            )}
            {kind === "products" && item.soldCount > 0 && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-200">
                🔥 {item.soldCount} sold
              </span>
            )}
            {kind === "services" && item.bookingCount > 0 && (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900 border border-amber-200">
                ⭐ {item.bookingCount} booked
              </span>
            )}
          </div>
        )}

        {item.description?.trim() && (
          <p className="mt-2 line-clamp-2 text-sm text-slate-500">{item.description}</p>
        )}

        <div className="mt-auto pt-4 flex items-baseline">
          <span className="text-lg font-extrabold text-forest">
            {item.isNegotiable ? (
              <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700">
                Negotiable
                <span className="text-xs font-semibold text-emerald-600/80">(আলোচনা সাপেক্ষ)</span>
              </span>
            ) : (
              <>
                {formatCurrency(item.price)}
                {kind === "services" && <small className="ml-1 text-xs font-normal text-slate-500">/ session</small>}
              </>
            )}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-slate-100 pt-3.5">
          {onOpen3D && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpen3D();
              }}
              title="View 3D Visiting Card"
              aria-label="View 3D Visiting Card"
              data-testid="open-3d-card-btn"
              className="grid h-8 w-8 place-items-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 shadow-2xs transition hover:bg-forest hover:text-lime"
            >
              <CreditCard size={14} />
            </button>
          )}
          {!isOwnListing && (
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
          <span
            title="View details"
            aria-label="View details"
            className="grid h-8 w-8 place-items-center rounded-full bg-emerald-50 text-emerald-700 transition group-hover:bg-forest group-hover:text-white"
          >
            <ArrowUpRight size={15} />
          </span>
        </div>
      </div>
    </Link >
  );
}
