import { useState } from "react";
import { ArrowUpRight, CreditCard, MapPin, Star, ShoppingBag, Wrench, MessageSquare } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { getImageUrl } from "../utils/imageUrl";
import { useAuth } from "../contexts/AuthContext";
import { VerifiedBadge, isVerified } from "../utils/verification";
import ThreeDVisitingCardModal from "./3d/ThreeDVisitingCardModal";

export default function ShopCard({ shop, isNearby = false, compact = false }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [show3DCard, setShow3DCard] = useState(false);
  const isProduct = shop.shopType !== "service";

  const ownerId = shop.owner?._id || shop.owner;
  const isOwnShop = Boolean(user && ownerId && String(user.id || user._id) === String(ownerId));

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
    if (isOwnShop) {
      toast.error("You own this shop");
      return;
    }
    navigate(`/messages?with=${ownerId}`);
  }

  function handleOpen3DCard(e) {
    e.preventDefault();
    e.stopPropagation();
    setShow3DCard(true);
  }

  const locationText =
    [shop.area || shop.address?.city, shop.subDistrict || shop.address?.region, shop.district]
      .filter(Boolean)
      .join(", ") || "Around your neighborhood";

  return (
    <>
      <Link
        to={`/shops/${shop.slug || shop._id}`}
        className={`group flex h-full flex-col overflow-hidden border border-forest/5 bg-white shadow-[0_8px_30px_rgba(22,42,32,.04)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(22,42,32,.12)] ${
          compact ? "rounded-[18px]" : "rounded-[24px]"
        }`}
      >
        <div
          className={`relative shrink-0 overflow-hidden bg-gradient-to-br from-lime/50 to-emerald-100 ${
            compact ? "h-[126px]" : "h-44"
          }`}
        >
          {shop.coverImage && (
            <img
              src={getImageUrl(shop.coverImage)}
              alt=""
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          )}
          <div
            className={`absolute flex gap-1 ${
              compact ? "left-2 right-2 top-2 flex-nowrap overflow-hidden" : "left-4 right-14 top-4 flex-wrap gap-1.5"
            }`}
          >
            <span
              className={`max-w-full truncate rounded-full bg-white/90 font-semibold text-forest backdrop-blur ${
                compact ? "px-2 py-0.5 text-[9.5px]" : "px-3 py-1 text-xs"
              }`}
            >
              {shop.category?.name || "Local favorite"}
            </span>
            <span
              className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full font-bold backdrop-blur ${
                compact ? "px-1.5 py-0.5 text-[9.5px]" : "gap-1 px-2.5 py-1 text-[11px]"
              } ${isProduct ? "bg-emerald-600/90 text-white" : "bg-sky-600/90 text-white"}`}
            >
              {isProduct ? <ShoppingBag size={compact ? 9 : 11} /> : <Wrench size={compact ? 9 : 11} />}
              {isProduct ? "Products" : "Services"}
            </span>
          </div>
          <span
            className={`absolute grid place-items-center overflow-hidden bg-white text-forest shadow-md ${
              compact
                ? "bottom-1.5 right-1.5 h-7 w-7 rounded-lg text-[11px]"
                : "bottom-3 right-3 h-10 w-10 rounded-2xl"
            }`}
          >
            {shop.logo ? (
              <img src={getImageUrl(shop.logo)} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="font-bold">{shop.name?.slice(0, 1)}</span>
            )}
          </span>
        </div>

        <div className={`flex flex-1 flex-col ${compact ? "p-2.5" : "p-4 sm:p-5"}`}>
          <div className="flex items-center gap-1 min-w-0">
            <h3 className={`truncate font-bold text-forest ${compact ? "text-[13px] leading-tight" : ""}`}>
              {shop.name}
            </h3>
            {isVerified(shop) && (
              <VerifiedBadge size={compact ? 13 : 16} title="Verified Shop" />
            )}
          </div>

          <div
            className={`flex items-center gap-1 min-w-0 ${
              compact ? "mt-1 flex-nowrap overflow-hidden" : "mt-2 flex-wrap gap-1.5"
            }`}
          >
            {isNearby && (
              <span
                className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-100 font-bold text-emerald-800 ${
                  compact ? "px-1.5 py-0 text-[9px]" : "gap-1 px-2.5 py-0.5 text-[10px]"
                }`}
              >
                📍{compact ? " Nearby" : " In your area"}
              </span>
            )}
            <p
              className={`flex min-w-0 items-center gap-1 truncate text-slate-500 ${
                compact ? "text-[10.5px] leading-tight" : "text-xs"
              }`}
              title={locationText}
            >
              <MapPin size={compact ? 10 : 12} className="shrink-0 text-emerald-700" />
              <span className="truncate">{locationText}</span>
            </p>
          </div>

          <div className={`mt-auto ${compact ? "pt-2" : "pt-3.5"}`}>
            <div
              className={`flex items-center justify-between gap-1 border-t border-slate-100 ${
                compact ? "flex-nowrap pt-2 text-[11px]" : "flex-wrap gap-1.5 pt-3.5 text-xs sm:text-sm"
              }`}
            >
              <div className="flex min-w-0 items-center gap-1">
                <span className="flex shrink-0 items-center gap-0.5 font-semibold text-forest">
                  <Star size={compact ? 11 : 14} className="fill-amber-400 text-amber-400" />
                  {Number(shop.rating || 0).toFixed(1)}
                  <span className="font-normal text-slate-400">({shop.reviewCount || 0})</span>
                </span>
                {shop.followers?.length > 0 && !compact && (
                  <span className="rounded-full border border-sky-100 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                    👥 {shop.followers.length}
                  </span>
                )}
              </div>
              <div className={`ml-auto flex shrink-0 items-center ${compact ? "gap-1" : "gap-1.5"}`}>
                <button
                  type="button"
                  onClick={handleOpen3DCard}
                  title="View 3D Visiting Card"
                  aria-label="View 3D Visiting Card"
                  data-testid="open-3d-card-btn"
                  className={`grid place-items-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 shadow-2xs transition hover:bg-forest hover:text-lime ${
                    compact ? "h-[26px] w-[26px]" : "h-8 w-8"
                  }`}
                >
                  <CreditCard size={compact ? 12 : 14} />
                </button>
                {!isOwnShop && (
                  <button
                    type="button"
                    onClick={handleMessageClick}
                    title="Message shop owner"
                    aria-label="Message shop owner"
                    className={`grid place-items-center rounded-full border border-forest/15 bg-cream/80 text-forest shadow-2xs transition hover:bg-forest hover:text-white ${
                      compact ? "h-[26px] w-[26px]" : "h-8 w-8"
                    }`}
                  >
                    <MessageSquare size={compact ? 12 : 14} />
                  </button>
                )}
                <span
                  title="View shop"
                  aria-label="View shop"
                  className={`grid place-items-center rounded-full bg-emerald-50 text-emerald-700 transition group-hover:bg-forest group-hover:text-white ${
                    compact ? "h-[26px] w-[26px]" : "h-8 w-8"
                  }`}
                >
                  <ArrowUpRight size={compact ? 12 : 15} />
                </span>
              </div>
            </div>
          </div>
        </div>
      </Link>

      <ThreeDVisitingCardModal
        item={shop}
        kind="shop"
        isOpen={show3DCard}
        onClose={() => setShow3DCard(false)}
      />
    </>
  );
}
