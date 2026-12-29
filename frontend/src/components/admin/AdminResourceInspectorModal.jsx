import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Ban,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  Heart,
  Mail,
  MapPin,
  Megaphone,
  Package,
  Phone,
  Play,
  Share2,
  Sparkles,
  Store,
  Trash2,
  Truck,
  UserCheck,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { formatCurrency } from "../../utils/currency";
import { getImageUrl } from "../../utils/imageUrl";
import { VerifiedBadge } from "../../utils/verification";

const STATUS_STYLES = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  banned: "bg-rose-100 text-rose-800 border-rose-200",
  suspended: "bg-orange-100 text-orange-800 border-orange-200",
  rejected: "bg-slate-200 text-slate-700 border-slate-300",
};

const STATUS_LABELS = {
  active: "Active (Live)",
  pending: "Under Review",
  banned: "Banned",
  suspended: "Suspended",
  rejected: "Rejected",
};

export default function AdminResourceInspectorModal({
  open,
  kind, // "shop" | "product" | "service" | "campaign"
  item,
  busy = false,
  onClose,
  onApprove,
  onReject,
  onBan,
  onEdit,
  onRemove,
}) {
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  useEffect(() => {
    setActiveImageIdx(0);
  }, [item?._id, kind]);

  if (!open || !item) return null;

  const status = String(item.status || "active").toLowerCase();
  const isShop = kind === "shop";
  const isProduct = kind === "product";
  const isService = kind === "service";
  const isAd = kind === "campaign";

  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];
  const mainImage = images[activeImageIdx] || images[0] || "";
  const ownerId = item.owner?._id || item.owner;
  const publicUrl = isShop
    ? `/shops/${item._id}`
    : isProduct
      ? `/products/${item._id}`
      : isService
        ? `/services/${item._id}`
        : isAd && item.videoUrl && status === "active"
          ? `/clips?clip=${item._id}`
          : null;

  const kindLabel = isShop ? "Shop" : isProduct ? "Product" : isService ? "Service" : "Ad Campaign";
  const HeaderIcon = isShop ? Store : isProduct ? Package : isService ? Wrench : Megaphone;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`Inspect ${kindLabel}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-900"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 bg-forest px-4 py-3.5 text-white sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/15 text-lime">
              <HeaderIcon size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-sm sm:text-base font-black">
                  {item.name || item.title || kindLabel}
                </h3>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                    STATUS_STYLES[status] || "bg-slate-100 text-slate-700"
                  }`}
                >
                  {STATUS_LABELS[status] || status}
                </span>
              </div>
              <p className="text-[11px] text-white/75">
                {kindLabel} Inspection · ID: <span className="font-mono">{item._id}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
            aria-label="Close inspector"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Inspection Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* AD VIDEO / POSTER STAGE */}
          {isAd && (
            <div className="space-y-3">
              {item.videoUrl ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-sm">
                  <video
                    src={getImageUrl(item.videoUrl, "owners")}
                    poster={item.posterUrl ? getImageUrl(item.posterUrl, "owners") : undefined}
                    controls
                    playsInline
                    className="max-h-[360px] w-full object-contain"
                  />
                </div>
              ) : item.posterUrl ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <img
                    src={getImageUrl(item.posterUrl, "owners")}
                    alt={item.title}
                    className="max-h-[320px] w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-xs text-slate-500">
                  <Sparkles size={18} className="shrink-0 text-amber-500" />
                  <span>This campaign uses spotlight/search/feed placement without a video upload.</span>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-1.5">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Campaign Details
                  </span>
                  <p data-ad-content="true" data-no-i18n="true"><strong>Title:</strong> {item.title}</p>
                  <p><strong>Target:</strong> {item.target}</p>
                  <p>
                    <strong>Target Area:</strong> {item.targetArea || "সকল এলাকা"} ({item.radius || "1 km"})
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(item.placements || [item.placement]).filter(Boolean).map((p) => (
                      <span
                        key={p}
                        className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-1.5">
                  <span className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    Schedule, Budget &amp; Engagement
                  </span>
                  <p>
                    <strong>Daily Budget:</strong> ৳{item.dailyBudget || 0}/day ·{" "}
                    <strong>Total Duration:</strong> {item.days || 7} days
                    {item.bonusDays > 0 ? ` (${item.paidDays || 0}d + ${item.bonusDays}d bonus)` : ""}
                  </p>
                  {item.startedAt && (
                    <p>
                      <strong>Running:</strong> {item.daysRunning || 0}d ·{" "}
                      <strong>Remaining:</strong> {item.daysRemaining ?? item.days}d
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-1 font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1"><Eye size={12} /> {item.impressions || 0} views</span>
                    <span className="inline-flex items-center gap-1"><Play size={12} /> {item.clicks || 0} clicks</span>
                    <span className="inline-flex items-center gap-1 text-rose-600"><Heart size={12} /> {item.likes || 0}</span>
                    <span className="inline-flex items-center gap-1 text-blue-600"><Share2 size={12} /> {item.shares || 0}</span>
                  </div>
                </div>
              </div>

              {(item.caption || item.captionsText) && (
                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 text-xs space-y-1">
                  <strong className="text-slate-700 block">Ad Caption / Offer Text</strong>
                  <p data-ad-content="true" data-no-i18n="true" className="text-slate-600 whitespace-pre-wrap">{item.caption || item.captionsText}</p>
                  {item.hashtags?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.hashtags.map((h) => (
                        <span key={h} className="rounded bg-lime/40 px-1.5 py-0.5 text-[10px] font-bold text-forest">
                          #{h}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* SHOP DETAILS */}
          {isShop && (
            <div className="space-y-4">
              {item.coverImage && (
                <div className="h-44 sm:h-52 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                  <img
                    src={getImageUrl(item.coverImage, "owners")}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {item.logo ? (
                  <img src={getImageUrl(item.logo, "owners")} alt="" className="h-14 w-14 rounded-2xl object-cover border" />
                ) : (
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100 text-forest font-black">
                    <Store size={22} />
                  </span>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-lg font-extrabold text-forest dark:text-white">{item.name}</h4>
                    {item.verified && <VerifiedBadge size={16} />}
                  </div>
                  <p className="text-xs text-slate-500 capitalize">
                    {item.shopType || "product"} shop ·{" "}
                    {Array.isArray(item.categories) && item.categories.length
                      ? item.categories.map((c) => c?.name || c).filter(Boolean).join(", ")
                      : item.category?.name || "General"}
                  </p>
                </div>
              </div>
              {item.description && (
                <p className="rounded-2xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 border border-slate-200/70">
                  {item.description}
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-1">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">Shop Contact</span>
                  <p className="flex items-center gap-1.5"><Phone size={12} /> {item.phone || "—"} {item.phoneSecondary ? `· ${item.phoneSecondary}` : ""}</p>
                  <p className="flex items-center gap-1.5"><Mail size={12} /> {item.email || "—"}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-1">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">Location &amp; Inventory</span>
                  <p className="flex items-start gap-1.5">
                    <MapPin size={12} className="mt-0.5 shrink-0" />
                    <span>{[item.address?.street, item.area, item.subDistrict, item.district].filter(Boolean).join(", ") || "Not set"}</span>
                  </p>
                  <p>{item.products?.length || 0} Products · {item.services?.length || 0} Services · {item.followers?.length || 0} Followers</p>
                </div>
              </div>
            </div>
          )}

          {/* PRODUCT / SERVICE GALLERY & DETAILS */}
          {(isProduct || isService) && (
            <div className="space-y-4">
              {images.length > 0 && (
                <div className="space-y-2">
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                    <img
                      src={getImageUrl(mainImage, "owners")}
                      alt={item.name}
                      className="max-h-72 w-full object-contain bg-white"
                    />
                  </div>
                  {images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {images.map((img, i) => (
                        <button
                          key={img + i}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                            activeImageIdx === i ? "border-forest shadow-xs" : "border-slate-200 opacity-70 hover:opacity-100"
                          }`}
                        >
                          <img src={getImageUrl(img, "owners")} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 text-xs">
                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-1.5">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    {isProduct ? "Pricing & Stock" : "Service Pricing"}
                  </span>
                  <p className="text-base font-black text-forest">
                    {item.isNegotiable ? (
                      <>
                        {item.price > 0 ? `${formatCurrency(item.price)} · ` : ""}Negotiable
                      </>
                    ) : (
                      formatCurrency(item.discountPrice || item.price || 0)
                    )}
                    {item.discountPrice > 0 && (
                      <span className="ml-2 text-xs font-normal text-slate-400 line-through">
                        {formatCurrency(item.price)}
                      </span>
                    )}
                  </p>
                  {isProduct ? (
                    <>
                      <p><strong>Condition:</strong> {item.condition || "new"} · <strong>Stock:</strong> {item.stock ?? 0}</p>
                      <p className="flex items-center gap-2">
                        <Truck size={12} />
                        {item.deliveryAvailable ? "Home Delivery Available" : "Pickup Only"}
                        {item.offlinePurchase ? " · In-Store Purchase" : ""}
                      </p>
                    </>
                  ) : (
                    <>
                      <p><strong>Duration:</strong> {item.durationMinutes ? `${item.durationMinutes} mins` : "Flexible"}</p>
                      <p><strong>Bookings:</strong> {item.bookingCount || 0} · <strong>Followers:</strong> {item.followers?.length || 0}</p>
                    </>
                  )}
                </div>

                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 space-y-1.5">
                  <span className="block text-[10px] font-extrabold uppercase text-slate-400">
                    Shop &amp; Category
                  </span>
                  <p><strong>Shop:</strong> {item.shop?.name || "—"}</p>
                  <p><strong>Category:</strong> {item.category?.name || "—"}</p>
                  {item.keywords?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {item.keywords.map((kw) => (
                        <span key={kw} className="rounded bg-lime/40 px-1.5 py-0.5 text-[10px] font-bold text-forest">
                          #{kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {item.description && (
                <div className="rounded-2xl bg-slate-50 p-3.5 border border-slate-200/70 text-xs">
                  <strong className="block text-slate-700 mb-1">Description</strong>
                  <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">{item.description}</p>
                </div>
              )}
            </div>
          )}

          {/* OWNER BIO SUMMARY */}
          {item.owner && typeof item.owner === "object" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCheck size={16} className="shrink-0 text-emerald-700" />
                <div className="min-w-0">
                  <p className="font-extrabold text-forest truncate">
                    Owner: {item.owner.name} {item.owner.uid ? `(${item.owner.uid})` : ""}
                  </p>
                  <p className="text-slate-600 truncate">
                    {item.owner.email} {item.owner.phone ? `· ${item.owner.phone}` : ""}
                  </p>
                </div>
              </div>
              {ownerId && (
                <Link
                  to={`/admin/inspect/owner/${ownerId}`}
                  onClick={onClose}
                  className="btn btn-xs rounded-xl bg-white border border-emerald-300 text-forest"
                >
                  Inspect Owner →
                </Link>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions: Approve, Reject, Ban, Edit, Remove, Open Page */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-1.5">
            {publicUrl && (
              <Link
                to={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-xs rounded-xl border border-slate-300 bg-white text-slate-700"
              >
                <ExternalLink size={12} /> Open Full View
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onEdit && (
              <button
                type="button"
                disabled={busy}
                onClick={onEdit}
                className="btn btn-xs rounded-xl bg-slate-200 text-slate-800 border-0"
              >
                <Edit3 size={12} /> Edit
              </button>
            )}
            {onApprove && status !== "active" && (
              <button
                type="button"
                disabled={busy}
                onClick={onApprove}
                className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"
              >
                <CheckCircle2 size={12} /> Approve
              </button>
            )}
            {onReject && status === "pending" && (
              <button
                type="button"
                disabled={busy}
                onClick={onReject}
                className="btn btn-xs rounded-xl bg-slate-300 text-slate-800 border-0"
              >
                <XCircle size={12} /> Reject
              </button>
            )}
            {onBan && status !== "banned" && (
              <button
                type="button"
                disabled={busy}
                onClick={onBan}
                className="btn btn-xs rounded-xl bg-rose-600 text-white border-0"
              >
                <Ban size={12} /> Ban
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                disabled={busy}
                onClick={onRemove}
                className="btn btn-xs btn-ghost text-rose-600"
              >
                <Trash2 size={12} /> Remove
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
