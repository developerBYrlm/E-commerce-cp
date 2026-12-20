import { useEffect, useMemo, useState } from "react";
import { Check, Copy, ExternalLink, MapPin, PackageCheck, Phone, Search, ShieldCheck, Truck } from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import api from "../api/client";
import { useCollection } from "../hooks/useApi";
import { getImageUrl } from "../utils/imageUrl";
import { Loader } from "./Loader";
import { formatCurrency } from "../utils/currency";

function getDomainFavicon(url) {
  try {
    const parsed = new URL(url);
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;
  } catch {
    return "";
  }
}

export default function DeliveryPartnersPanel({ user, shops = [], orders = [] }) {
  const queryClient = useQueryClient();
  const partnersQuery = useCollection("/delivery-partners");
  const partners = partnersQuery.data?.items || [];

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [copiedId, setCopiedId] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [copiedOrderInfo, setCopiedOrderInfo] = useState(false);

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("delivery-partners:updated", () => {
      queryClient.invalidateQueries({ queryKey: ["/delivery-partners"] });
    });
    function trackCourierPortalClick(partner) {
    if (!partner?._id) return;
    api.post(`/delivery-partners/${partner._id}/track`).catch(() => {});
  }

  return () => socket.disconnect();
  }, [queryClient]);

  const activeDeliveryOrders = useMemo(
    () =>
      (orders || []).filter(
        (o) => o.fulfillment === "delivery" && !["completed", "cancelled"].includes(o.status)
      ),
    [orders]
  );

  const selectedOrder = useMemo(
    () =>
      activeDeliveryOrders.find((o) => String(o._id) === String(selectedOrderId)) ||
      activeDeliveryOrders[0] ||
      null,
    [activeDeliveryOrders, selectedOrderId]
  );

  const primaryAddress = useMemo(() => {
    const firstShop = shops[0];
    return [
      user?.address || firstShop?.address?.street,
      user?.area || firstShop?.area,
      user?.subDistrict || firstShop?.subDistrict,
      user?.district || firstShop?.district,
    ]
      .filter(Boolean)
      .join(", ");
  }, [user, shops]);

  const categories = useMemo(
    () => ["all", ...new Set(partners.map((p) => p.category || "Courier"))],
    [partners]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      const cat = p.category || "Courier";
      if (categoryFilter !== "all" && cat !== categoryFilter) return false;
      if (!q) return true;
      function trackCourierPortalClick(partner) {
    if (!partner?._id) return;
    api.post(`/delivery-partners/${partner._id}/track`).catch(() => {});
  }

  return (
        String(p.name || "").toLowerCase().includes(q) ||
        String(p.tagline || "").toLowerCase().includes(q) ||
        (p.features || []).some((f) => String(f).toLowerCase().includes(q))
      );
    });
  }, [partners, search, categoryFilter]);

  function copyPickupAddress() {
    if (!primaryAddress) return;
    navigator.clipboard?.writeText(primaryAddress);
    setCopiedId(true);
    toast.success("Pickup address copied for courier booking!");
    setTimeout(() => setCopiedId(false), 2000);
  }

  function copySelectedOrderDispatchDetails() {
    if (!selectedOrder) return;
    const addr = selectedOrder.deliveryAddress || {};
    const dest = [addr.street, addr.area, addr.subDistrict, addr.district || addr.city]
      .filter(Boolean)
      .join(", ");
    const phone = addr.phone || selectedOrder.customer?.phone || "";
    const itemsText = (selectedOrder.items || [])
      .map((line) => `${line.name} x${line.quantity}`)
      .join(", ");
    const codAmount =
      selectedOrder.paymentMethod === "cod" && selectedOrder.paymentStatus !== "paid"
        ? `COD: BDT ${Number(selectedOrder.total || selectedOrder.subtotal || 0).toFixed(0)}`
        : "Prepaid (Paid)";
    const text = [
      `Order: #${String(selectedOrder._id).slice(-6).toUpperCase()}`,
      `Recipient: ${selectedOrder.customer?.name || "Customer"}`,
      phone ? `Phone: ${phone}` : null,
      dest ? `Address: ${dest}` : null,
      itemsText ? `Items: ${itemsText}` : null,
      codAmount,
      primaryAddress ? `Pickup: ${primaryAddress}` : null,
    ]
      .filter(Boolean)
      .join(" | ");
    navigator.clipboard?.writeText(text);
    setCopiedOrderInfo(true);
    toast.success("Order & delivery address copied! Paste into any courier portal below.");
    setTimeout(() => setCopiedOrderInfo(false), 2200);
  }

  function trackCourierPortalClick(partner) {
    if (!partner?._id) return;
    api.post(`/delivery-partners/${partner._id}/track`).catch(() => {});
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Card */}
      <section className="rounded-2xl sm:rounded-3xl bg-gradient-to-br from-forest via-emerald-900 to-slate-900 p-4 sm:p-6 text-white shadow-md">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-lime">
              <Truck size={13} /> Admin-Verified Delivery Platforms
            </div>
            <h2 className="mt-2 text-lg sm:text-2xl font-black tracking-tight">
              Send Product Deliveries via Courier Portals
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-white/75">
              Choose an Admin-approved delivery website below to open their merchant booking portal and dispatch customer orders.
            </p>
          </div>
          {primaryAddress && (
            <button
              type="button"
              onClick={copyPickupAddress}
              className="flex items-center gap-2 self-start rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-left text-xs hover:bg-white/20 transition"
            >
              <MapPin size={14} className="shrink-0 text-lime" />
              <div className="max-w-[210px] truncate">
                <span className="block text-[10px] font-bold uppercase text-white/65">Pickup Address</span>
                <span className="font-semibold truncate block">{primaryAddress}</span>
              </div>
              {copiedId ? <Check size={14} className="text-lime shrink-0" /> : <Copy size={14} className="shrink-0" />}
            </button>
          )}
        </div>
      </section>

      {/* Quick Order Dispatch Helper */}
      {activeDeliveryOrders.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-forest text-lime">
              <PackageCheck size={17} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-forest">Quick Dispatch Order Details</p>
              <p className="truncate text-[11px] text-slate-600">
                Select an active delivery order to copy recipient info before opening a courier portal.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedOrder?._id || ""}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              className="select select-bordered select-sm max-w-xs rounded-xl bg-white text-xs font-semibold text-forest"
            >
              {activeDeliveryOrders.map((ord) => (
                <option key={ord._id} value={ord._id}>
                  #{String(ord._id).slice(-6).toUpperCase()} · {ord.customer?.name || "Buyer"} ·{" "}
                  {ord.deliveryAddress?.district || ord.deliveryAddress?.city || "Delivery"} ·{" "}
                  {formatCurrency(ord.total || ord.subtotal || 0)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={copySelectedOrderDispatchDetails}
              className="btn btn-sm rounded-xl border-0 bg-forest text-white hover:bg-forest/90"
            >
              {copiedOrderInfo ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedOrderInfo ? "Copied!" : "Copy Order Info"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-2xl sm:rounded-3xl bg-white p-3.5 sm:p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search delivery services..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-xs sm:text-sm focus:border-forest focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold capitalize transition ${
                categoryFilter === cat
                  ? "bg-forest text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cat === "all" ? "All Services" : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Partner Grid */}
      {partnersQuery.isLoading ? (
        <Loader />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Truck size={30} className="mx-auto text-slate-400" />
          <h3 className="mt-3 text-base font-extrabold text-forest">
            {partners.length === 0
              ? "No delivery websites configured yet"
              : "No delivery website matches your search"}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {partners.length === 0
              ? "Delivery service websites added by Admin from the Admin Panel will appear here automatically."
              : "Try clearing the search box or choosing All Services."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((partner) => {
            const favicon = partner.logo
              ? getImageUrl(partner.logo)
              : getDomainFavicon(partner.url || partner.portalUrl);
            const targetPortal = partner.portalUrl || partner.url;
            function trackCourierPortalClick(partner) {
    if (!partner?._id) return;
    api.post(`/delivery-partners/${partner._id}/track`).catch(() => {});
  }

  return (
              <div
                key={partner._id || partner.id}
                className={`group flex flex-col justify-between rounded-2xl sm:rounded-3xl border bg-white p-4 sm:p-5 shadow-2xs transition hover:shadow-md ${
                  partner.border || "border-emerald-200 hover:border-emerald-400"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <a
                      href={partner.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 min-w-0"
                    >
                      <span
                        className={`relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl text-base font-black shadow-xs ${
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
                          <span>
                            {partner.shortCode || partner.name?.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-forest group-hover:text-emerald-700 truncate">
                          {partner.name}
                        </h3>
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          <ShieldCheck size={10} className="text-emerald-600" /> {partner.category || "Delivery"}
                        </span>
                      </div>
                    </a>
                  </div>

                  {partner.tagline && (
                    <p className="mt-3 text-xs leading-5 text-slate-600">
                      {partner.tagline}
                    </p>
                  )}

                  {partner.hotline && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <Phone size={11} className="text-emerald-700" /> Hotline: {partner.hotline}
                    </p>
                  )}

                  {partner.features?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {partner.features.map((feat) => (
                        <span
                          key={feat}
                          className="rounded-lg bg-slate-50 border border-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <a
                    href={targetPortal}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackCourierPortalClick(partner)}
                    className="btn btn-xs sm:btn-sm flex-1 rounded-xl border-0 bg-forest text-white hover:bg-forest/90"
                  >
                    <span>Send Delivery</span>
                    <ExternalLink size={12} />
                  </a>
                  {partner.url && partner.url !== targetPortal && (
                    <a
                      href={partner.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackCourierPortalClick(partner)}
                      className="btn btn-xs sm:btn-sm rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      Website
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
