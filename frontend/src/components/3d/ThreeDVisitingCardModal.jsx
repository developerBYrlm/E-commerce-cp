import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Clock,
  MapPin,
  Phone,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { BrandMark } from "../BrandLogo";
import ProductImageSlider from "../ProductImageSlider";
import { formatCurrency } from "../../utils/currency";
import { VerifiedBadge, isVerified } from "../../utils/verification";

/**
 * Shared interactive 3D Visiting Card Modal for Shops, Products, and Services.
 * Rendered via a portal into document.body so it works reliably from any card
 * (including cards with transforms, overflow-hidden, or Link wrappers).
 */
export default function ThreeDVisitingCardModal({
  item,
  shop = null,
  kind = null,
  isOpen = false,
  onClose,
  onEdit = null,
  viewHref = null,
}) {
  const [rotate, setRotate] = useState({ x: 0, y: 0 });
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setRotate({ x: 0, y: 0 });
      setGlare({ x: 50, y: 50, opacity: 0 });
    }
  }, [isOpen]);

  if (!isOpen || !item) return null;

  const isShop =
    kind === "shop" ||
    (!kind &&
      item.shopType !== undefined &&
      item.stock === undefined &&
      item.durationMinutes === undefined);
  const isProduct =
    !isShop &&
    (kind === "product" || item.stock !== undefined || item.condition !== undefined);
  const isService = !isShop && !isProduct;

  const shopObj = isShop ? item : item.shop && typeof item.shop === "object" ? item.shop : shop;
  const shopName = isShop
    ? item.name || "LocalSphere Partner Shop"
    : shopObj?.name || "LocalSphere Partner Shop";

  const locationParts = isShop
    ? [
        item.area || item.address?.city,
        item.subDistrict || item.address?.region,
        item.district,
      ]
    : [
        shopObj?.area || shop?.area,
        shopObj?.subDistrict || shop?.subDistrict,
        shopObj?.district || shop?.district,
      ];
  const shopArea = locationParts.filter(Boolean).join(", ");
  const shopPhone = isShop ? item.phone : shopObj?.phone || shop?.phone;
  const verifiedStatus = isShop
    ? isVerified(item)
    : isVerified(item) || isVerified(shopObj);

  const sliderImages = isShop
    ? [item.coverImage, item.logo].filter(Boolean)
    : Array.isArray(item.images)
      ? item.images.filter(Boolean)
      : [];

  const resolvedViewHref =
    viewHref !== null
      ? viewHref
      : isShop
        ? `/shops/${item.slug || item._id}`
        : isProduct
          ? `/products/${item._id}`
          : `/services/${item._id}`;

  const handleMouseMove = (e) => {
    const card = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - card.left;
    const y = e.clientY - card.top;
    const centerX = card.width / 2;
    const centerY = card.height / 2;
    const rotX = -((y - centerY) / centerY) * 12;
    const rotY = ((x - centerX) / centerX) * 12;
    setRotate({ x: rotX, y: rotY });
    setGlare({
      x: (x / card.width) * 100,
      y: (y / card.height) * 100,
      opacity: 0.35,
    });
  };

  const handleMouseLeave = () => {
    setRotate({ x: 0, y: 0 });
    setGlare((prev) => ({ ...prev, opacity: 0 }));
  };

  const hasDiscount =
    !isShop &&
    !item.isNegotiable &&
    item.discountPrice > 0 &&
    item.discountPrice < item.price;

  const modalContent = (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 sm:p-8 backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${item.name} 3D Visiting Card`}
      data-testid="three-d-visiting-card-modal"
    >
      <div
        className="relative my-auto w-full max-w-3xl overflow-visible"
        style={{ perspective: "1500px" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar above card */}
        <div className="mb-2.5 flex items-center justify-between px-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-lime backdrop-blur-md">
            <Sparkles size={14} />
            <span>Interactive 3D Card · Move cursor to tilt</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 3D card"
            className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white shadow-md backdrop-blur-md transition hover:bg-white/30"
          >
            <X size={14} /> Close
          </button>
        </div>

        {/* 3D Transform Visiting Card */}
        <div
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{
            transform: `rotateX(${rotate.x}deg) rotateY(${rotate.y}deg)`,
            transition: "transform 0.12s ease-out",
            transformStyle: "preserve-3d",
          }}
          className="relative cursor-grab overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-white via-cream/30 to-emerald-50/70 p-1 shadow-2xl ring-1 ring-slate-900/10 active:cursor-grabbing dark:border-slate-700 dark:from-slate-800 dark:via-slate-900 dark:to-emerald-950/60"
        >
          {/* Holographic Sheen / Glare Layer */}
          <div
            className="pointer-events-none absolute inset-0 z-30 rounded-3xl transition-opacity duration-300"
            style={{
              background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255, 255, 255, ${glare.opacity}) 0%, transparent 60%)`,
            }}
          />

          {/* Visiting Card Inner Container */}
          <div className="relative flex flex-col justify-between space-y-5 rounded-[22px] bg-white/95 p-5 sm:p-7 backdrop-blur-lg dark:bg-slate-900/95">
            {/* Top Bar: Card Brand / Seal */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-white shadow-md ${
                    isService
                      ? "bg-gradient-to-br from-sky-600 to-cyan-700"
                      : "bg-gradient-to-br from-emerald-700 to-forest"
                  }`}
                >
                  {isShop ? (
                    <Store size={20} />
                  ) : isProduct ? (
                    <ShoppingBag size={20} />
                  ) : (
                    <Wrench size={20} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-base font-extrabold tracking-tight text-forest dark:text-white">
                      {shopName}
                    </p>
                    {verifiedStatus && <VerifiedBadge size={16} title="Verified" />}
                  </div>
                  <p className="text-[11px] font-medium text-slate-400">
                    {isShop
                      ? item.shopType === "service"
                        ? "Official Service Shop Card"
                        : "Official Local Shop Card"
                      : isProduct
                        ? "Official Product Catalog Card"
                        : "Official Service Partner Card"}
                  </p>
                </div>
              </div>

              {/* Security Seal / Serial Tag */}
              <div className="flex shrink-0 items-center gap-2">
                {verifiedStatus && (
                  <span className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-800 sm:inline-flex dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-lime">
                    <Sparkles size={11} className="text-emerald-600 dark:text-lime" />
                    3D VERIFIED
                  </span>
                )}
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                  #{item._id?.slice(-6).toUpperCase()}
                </span>
              </div>
            </div>

            {/* Main Visiting Card Body */}
            <div className="grid items-start gap-5 md:grid-cols-[260px_1fr] md:gap-6">
              {/* Left Column: Image Slider */}
              <div className="space-y-2">
                <ProductImageSlider
                  images={sliderImages}
                  alt={item.name}
                  className="h-52 w-full rounded-2xl shadow-sm sm:h-60"
                  interval={2500}
                  fallbackIcon={isShop ? Store : isService ? Wrench : ShoppingBag}
                />
                <p className="text-center text-[11px] font-medium text-slate-400">
                  📷 {sliderImages.length} {sliderImages.length === 1 ? "Photo" : "Photos"}
                  {sliderImages.length > 1 ? " · Auto-sliding" : ""}
                </p>
              </div>

              {/* Right Column: Specifications & Info */}
              <div className="min-w-0 space-y-3.5">
                <div>
                  <div className="mb-1.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <span
                      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        isShop
                          ? item.shopType === "service"
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                            : "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                          : isProduct
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                            : "bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200"
                      }`}
                    >
                      {isShop
                        ? item.shopType === "service"
                          ? "🛠️ Service Shop"
                          : "🏬 Product Shop"
                        : isProduct
                          ? "🛍️ Product"
                          : "🛠️ Service"}
                    </span>
                    {!isShop && item.condition && (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {item.condition}
                      </span>
                    )}
                    {isProduct && item.stock !== undefined && (
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          item.stock > 0
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300"
                        }`}
                      >
                        {item.stock > 0 ? `Stock: ${item.stock}` : "Out of stock"}
                      </span>
                    )}
                    {isProduct && (
                      <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                        🔥 {item.soldCount ?? 0} sold
                      </span>
                    )}
                    {isService && (
                      <span className="shrink-0 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                        ⭐ {item.bookingCount ?? 0} booked
                      </span>
                    )}
                    {isService && item.durationMinutes > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <Clock size={11} /> ~{item.durationMinutes} mins
                      </span>
                    )}
                    {isShop && (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10.5px] font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                        <Star size={11} className="fill-amber-400 text-amber-400" />
                        {Number(item.rating || 0).toFixed(1)} ({item.reviewCount || 0})
                      </span>
                    )}
                    {isShop && item.followers?.length > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-800 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-200">
                        <Users size={11} /> {item.followers.length} followers
                      </span>
                    )}
                  </div>
                  <h3 className="break-words text-xl font-black leading-snug text-forest sm:text-2xl dark:text-white">
                    {item.name}
                  </h3>
                  {isShop && item.category?.name && (
                    <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-lime">
                      {item.category.name}
                    </p>
                  )}
                </div>

                {/* Price Display (Products & Services) */}
                {!isShop && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-2xl font-black text-forest sm:text-3xl dark:text-lime">
                      {item.isNegotiable && (!item.price || item.price === 0)
                        ? "Negotiable"
                        : formatCurrency(
                            hasDiscount ? item.discountPrice : item.price
                          )}
                      {isService && !item.isNegotiable && (
                        <small className="ml-1 text-xs font-medium text-slate-400">
                          / session
                        </small>
                      )}
                    </span>
                    {item.isNegotiable && (
                      <span className="rounded-full border border-emerald-200 bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                        Negotiable
                      </span>
                    )}
                    {hasDiscount && (
                      <>
                        <span className="text-sm text-slate-400 line-through">
                          {formatCurrency(item.price)}
                        </span>
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-bold text-red-600 dark:bg-red-950/60 dark:text-red-300">
                          SAVE {formatCurrency(item.price - item.discountPrice)}
                        </span>
                      </>
                    )}
                  </div>
                )}

                {/* Shop Stats Summary */}
                {isShop && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-slate-200/80 bg-cream/60 p-2.5 dark:border-slate-700 dark:bg-slate-800/70">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Products Listed
                      </p>
                      <p className="mt-0.5 text-lg font-black text-forest dark:text-lime">
                        {Array.isArray(item.products) ? item.products.length : 0}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-cream/60 p-2.5 dark:border-slate-700 dark:bg-slate-800/70">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Services Listed
                      </p>
                      <p className="mt-0.5 text-lg font-black text-forest dark:text-lime">
                        {Array.isArray(item.services) ? item.services.length : 0}
                      </p>
                    </div>
                  </div>
                )}

                {/* Description */}
                {item.description && (
                  <p className="max-h-24 overflow-y-auto pr-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>
                )}

                {/* Keywords Chips */}
                {item.keywords?.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-forest dark:text-lime">
                      Keywords &amp; Tags
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {item.keywords.map((kw, i) => (
                        <span
                          key={i}
                          className="rounded-md bg-lime/40 px-2 py-0.5 text-[11px] font-semibold text-forest dark:bg-emerald-900/50 dark:text-lime"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Contact & Location Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="flex items-center gap-1 font-medium">
                    <MapPin size={13} className="shrink-0 text-forest/60 dark:text-lime" />
                    <span>{shopArea || "Local neighborhood"}</span>
                  </span>
                  {shopPhone && (
                    <span className="inline-flex items-center gap-1 font-semibold text-forest dark:text-white">
                      <Phone size={12} className="text-emerald-700 dark:text-lime" />
                      {shopPhone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Footer Bar */}
            <div className="-mx-5 -mb-5 flex flex-wrap items-center justify-between gap-3 rounded-b-[22px] border-t border-slate-100 bg-slate-50/70 p-4 sm:-mx-7 sm:-mb-7 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-2">
                <BrandMark className="h-5 w-5" />
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  LocalSphere Smart Neighborhood Commerce
                </span>
              </div>
              <div className="flex items-center gap-2">
                {resolvedViewHref && (
                  <Link
                    to={resolvedViewHref}
                    onClick={() => onClose?.()}
                    className="btn btn-xs inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-lime"
                  >
                    <span>
                      {isShop ? "Visit Shop" : isService ? "View / Book" : "View Details"}
                    </span>
                    <ArrowUpRight size={13} />
                  </Link>
                )}
                {onEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose?.();
                      onEdit(item);
                    }}
                    className="btn btn-xs rounded-xl border border-slate-200 bg-white font-semibold text-forest hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    Edit Item
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="btn btn-xs rounded-xl border-0 bg-forest font-semibold text-white hover:bg-forest/90"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
