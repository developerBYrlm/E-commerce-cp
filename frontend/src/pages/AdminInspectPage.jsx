import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Package,
  Phone,
  Play,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  UserCheck,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../api/client";
import { Loader } from "../components/Loader";
import LocationFields from "../components/LocationFields";
import { formatCurrency } from "../utils/currency";
import { getImageUrl } from "../utils/imageUrl";
import { VerifiedBadge } from "../utils/verification";
import { printBookingVoucher, printOrderInvoice } from "../utils/printDocument";
import AdminResourceInspectorModal from "../components/admin/AdminResourceInspectorModal";
import BangladeshPhoneInput from "../components/BangladeshPhoneInput";

const STATUS_BADGE = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  banned: "bg-rose-100 text-rose-800 border-rose-200",
  suspended: "bg-orange-100 text-orange-800 border-orange-200",
  rejected: "bg-slate-200 text-slate-700 border-slate-300",
  deleted: "bg-rose-950/10 text-rose-900 border-rose-300",
};

function StatusBadge({ status, remainingBanDays = 0 }) {
  const normalized = String(status || "active").toLowerCase();
  const labelMap = {
    active: "Active",
    pending: "Under Review",
    banned: remainingBanDays > 0 ? `Banned · ${remainingBanDays}d left` : "Banned (14d)",
    suspended: "Suspended",
    rejected: "Rejected",
    deleted: "Drift List",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${
        STATUS_BADGE[normalized] || "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {labelMap[normalized] || normalized}
    </span>
  );
}

const PAYMENT_METHOD_STYLES = {
  bkash: { label: "bKash", cls: "bg-pink-50 text-pink-700 border-pink-200" },
  nagad: { label: "Nagad", cls: "bg-orange-50 text-orange-700 border-orange-200" },
  rocket: { label: "Rocket", cls: "bg-purple-50 text-purple-700 border-purple-200" },
  card: { label: "Card", cls: "bg-sky-50 text-sky-700 border-sky-200" },
  bank: { label: "Bank Transfer", cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  free: { label: "Free Tier", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  admin_assigned: { label: "Admin Assigned", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
};

const SUB_STATUS_BADGE = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  superseded: "bg-amber-50 text-amber-800 border-amber-200",
  cancelled: "bg-rose-100 text-rose-700 border-rose-200",
  expired: "bg-slate-100 text-slate-600 border-slate-200",
};

function formatDateTimeFull(value) {
  if (!value) return "—";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "—";
  const datePart = dt.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const timePart = dt.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  return `${datePart} · ${timePart}`;
}

function PaymentAuditGrid({
  paymentMethod,
  paymentNumber,
  paidAt,
  transactionId,
  windowLabel = "TrxID & Validity Window",
  windowValue = "—",
}) {
  const methodStyle = PAYMENT_METHOD_STYLES[paymentMethod] || PAYMENT_METHOD_STYLES.bkash;
  return (
    <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
        <span className="block text-[10px] font-bold uppercase text-slate-400">Payment Method</span>
        <span
          className={`mt-1 inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${methodStyle.cls}`}
        >
          {methodStyle.label}
        </span>
      </div>

      <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
        <span className="block text-[10px] font-bold uppercase text-slate-400">Paid From Number</span>
        <p className="mt-1 flex items-center gap-1.5 font-mono text-xs font-bold text-slate-800">
          <Phone size={12} className="text-emerald-700 shrink-0" />
          <span>{paymentNumber || "Not provided"}</span>
        </p>
      </div>

      <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
        <span className="block text-[10px] font-bold uppercase text-slate-400">Payment Date &amp; Time</span>
        <p className="mt-1 flex items-center gap-1.5 font-semibold text-slate-800">
          <Clock size={12} className="text-amber-600 shrink-0" />
          <span>{formatDateTimeFull(paidAt)}</span>
        </p>
      </div>

      <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
        <span className="block text-[10px] font-bold uppercase text-slate-400">{windowLabel}</span>
        <p className="mt-1 font-mono text-[11px] font-bold text-slate-700 truncate">
          {transactionId || "—"}
        </p>
        <p className="text-[10px] text-slate-500">{windowValue}</p>
      </div>
    </div>
  );
}

export default function AdminInspectPage() {
  const { role = "owner", id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const normalizedRole = role === "customer" ? "customer" : "owner";
  const backUrl = normalizedRole === "customer" ? "/dashboard?tab=customers" : "/dashboard?tab=owners";

  const [loading, setLoading] = useState(true);
  const [dossier, setDossier] = useState(null);
  const [activeTab, setActiveTab] = useState("bio");
  const [saving, setSaving] = useState(false);

  // User bio / password editing
  const [editingBio, setEditingBio] = useState(false);
  const [bioForm, setBioForm] = useState({});
  const [bioLocation, setBioLocation] = useState({});
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Inline resource editor & inspector preview (shop | product | service | campaign)
  const [editingResource, setEditingResource] = useState(null); // { kind, id, values }
  const [inspectingItem, setInspectingItem] = useState(null); // { kind, item }
  const [orderSearch, setOrderSearch] = useState("");

  const loadDossier = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint =
        normalizedRole === "customer"
          ? `/admin/customers/${id}`
          : `/admin/owners/${id}`;
      const { data } = await api.get(endpoint);
      setDossier(data);
      const u = data.owner || data.customer;
      setBioForm({
        name: u.name || "",
        email: u.email || "",
        phone: u.phone || "",
        subscriptionPlan: u.subscriptionPlan || "starter",
        isVerified: Boolean(u.isVerified),
        billingCycle: "monthly",
        paymentMethod: "admin_assigned",
        paymentNumber: u.phone || "",
        transactionId: "",
        recordSubscriptionPayment: false,
      });
      setBioLocation({
        district: u.district || "",
        subDistrict: u.subDistrict || "",
        area: u.area || "",
        address: u.address || "",
        extendedAddress: u.extendedAddress || "",
      });
    } catch (err) {
      toast.error(err.message || "Could not load account details");
    } finally {
      setLoading(false);
    }
  }, [id, normalizedRole]);

  useEffect(() => {
    loadDossier();
  }, [loadDossier]);

  const targetUser = dossier?.owner || dossier?.customer;

  const filteredOrders = useMemo(() => {
    const list = dossier?.orders || [];
    const q = orderSearch.trim().toLowerCase().replace(/^#/, "");
    if (!q) return list;
    return list.filter((o) => {
      const fullId = String(o._id || "").toLowerCase();
      const shortId = fullId.slice(-6);
      const custName = String(o.customer?.name || "").toLowerCase();
      const custUid = String(o.customer?.uid || "").toLowerCase();
      const shopName = String(o.shop?.name || "").toLowerCase();
      const trx = String(o.bkashTransactionId || "").toLowerCase();
      return (
        fullId.includes(q) ||
        shortId.includes(q) ||
        custName.includes(q) ||
        custUid.includes(q) ||
        shopName.includes(q) ||
        trx.includes(q)
      );
    });
  }, [dossier?.orders, orderSearch]);

  const filteredBookings = useMemo(() => {
    const list = dossier?.bookings || [];
    const q = orderSearch.trim().toLowerCase().replace(/^#/, "");
    if (!q) return list;
    return list.filter((b) => {
      const fullId = String(b._id || "").toLowerCase();
      const shortId = fullId.slice(-6);
      const custName = String(b.customer?.name || "").toLowerCase();
      const shopName = String(b.shop?.name || "").toLowerCase();
      const serviceName = String(b.service?.name || "").toLowerCase();
      return (
        fullId.includes(q) ||
        shortId.includes(q) ||
        custName.includes(q) ||
        shopName.includes(q) ||
        serviceName.includes(q)
      );
    });
  }, [dossier?.bookings, orderSearch]);

  async function handleSaveBio(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch(`/admin/users/${id}`, { ...bioForm, ...bioLocation });
      toast.success("Profile updated successfully");
      setEditingBio(false);
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadDossier();
    } catch (err) {
      toast.error(err.message || "Failed to update account");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdatePassword(e) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.patch(`/admin/users/${id}/password`, { newPassword });
      toast.success(data.message || "Password updated");
      setNewPassword("");
    } catch (err) {
      toast.error(err.message || "Could not update password");
    } finally {
      setSaving(false);
    }
  }

  async function handleUserStatus(action, askReason = false) {
    let reason = "";
    if (askReason) {
      reason = window.prompt("Optional reason for banning this account:", "") || "";
    }
    if (
      action === "drift" &&
      !window.confirm("Move this account to the 14-day Drift List? It will auto-delete permanently in 14 days unless restored.")
    ) {
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.patch(`/admin/users/${id}/status`, { action, reason });
      toast.success(data.message || "Status updated");
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadDossier();
    } catch (err) {
      toast.error(err.message || "Action failed");
    } finally {
      setSaving(false);
    }
  }

  async function handlePermanentDeleteUser() {
    if (!window.confirm(`PERMANENTLY delete ${targetUser?.name} and all their shops, products, services & ads?`)) {
      return;
    }
    setSaving(true);
    try {
      await api.delete(`/admin/users/${id}?permanent=true`);
      toast.success("Account permanently deleted");
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      navigate(backUrl, { replace: true });
    } catch (err) {
      toast.error(err.message || "Delete failed");
      setSaving(false);
    }
  }

  async function handleModerate(kind, itemId, nextStatus) {
    let moderationNote;
    if (nextStatus === "banned") {
      moderationNote = window.prompt(
        "Optional reason for ban (item stays pending 14 days before permanent auto-delete):",
        ""
      );
      if (moderationNote === null) return;
    }
    setSaving(true);
    try {
      await api.patch(`/admin/moderation/${kind}/${itemId}`, {
        status: nextStatus,
        ...(moderationNote !== undefined ? { moderationNote } : {}),
      });
      toast.success(
        nextStatus === "banned"
          ? `${kind} banned (14-day pending retention before auto-delete)`
          : `${kind} status updated to ${nextStatus}`
      );
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadDossier();
    } catch (err) {
      toast.error(err.message || "Moderation failed");
    } finally {
      setSaving(false);
    }
  }

  function startEditResource(kind, item) {
    if (kind === "shop") {
      setEditingResource({
        kind,
        id: item._id,
        values: {
          name: item.name || "",
          description: item.description || "",
          phone: item.phone || "",
          email: item.email || "",
          district: item.district || "",
          subDistrict: item.subDistrict || "",
          area: item.area || "",
          address: typeof item.address === "string" ? item.address : item.address?.street || "",
          status: item.status || "active",
        },
      });
    } else if (kind === "product") {
      setEditingResource({
        kind,
        id: item._id,
        values: {
          name: item.name || "",
          description: item.description || "",
          price: item.price ?? 0,
          discountPrice: item.discountPrice ?? "",
          stock: item.stock ?? 0,
          condition: item.condition || "new",
          isNegotiable: Boolean(item.isNegotiable),
          deliveryAvailable: item.deliveryAvailable !== false,
          status: item.status || "active",
        },
      });
    } else if (kind === "service") {
      setEditingResource({
        kind,
        id: item._id,
        values: {
          name: item.name || "",
          description: item.description || "",
          price: item.price ?? 0,
          durationMinutes: item.durationMinutes ?? 0,
          isNegotiable: Boolean(item.isNegotiable),
          status: item.status || "active",
        },
      });
    } else if (kind === "campaign") {
      setEditingResource({
        kind,
        id: item._id,
        values: {
          title: item.title || "",
          target: item.target || "",
          targetArea: item.targetArea || "",
          dailyBudget: item.dailyBudget ?? 25,
          days: item.days ?? 7,
          caption: item.caption || "",
          status: item.status || "active",
        },
      });
    }
  }

  async function handleSaveResourceEdit(e) {
    e.preventDefault();
    if (!editingResource) return;
    setSaving(true);
    try {
      await api.patch(
        `/admin/resources/${editingResource.kind}/${editingResource.id}`,
        editingResource.values
      );
      toast.success(`${editingResource.kind} updated`);
      setEditingResource(null);
      await loadDossier();
    } catch (err) {
      toast.error(err.message || "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteResource(kind, itemId, label) {
    if (!window.confirm(`Remove "${label}" permanently?${kind === "shop" ? " All products/services under this shop will also be removed." : ""}`)) {
      return;
    }
    setSaving(true);
    try {
      await api.delete(`/admin/resources/${kind}/${itemId}`);
      toast.success(`${kind} removed`);
      if (editingResource?.id === itemId) setEditingResource(null);
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadDossier();
    } catch (err) {
      toast.error(err.message || "Remove failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-12"><Loader /></div>;
  if (!targetUser) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center space-y-4">
        <p className="text-lg font-bold text-rose-600">Account not found.</p>
        <Link to={backUrl} className="btn rounded-full bg-forest text-white border-0">
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
      </div>
    );
  }

  const tabs = normalizedRole === "owner"
    ? [
        ["bio", "Bio & Controls"],
        ["subscriptions", `Subscriptions (${dossier?.subscriptionHistory?.length || 0})`],
        ["shops", `Shops (${dossier.shops?.length || 0})`],
        ["products", `Products (${dossier.products?.length || 0})`],
        ["services", `Services (${dossier.services?.length || 0})`],
        ["ads", `Ads (${dossier.campaigns?.length || 0})`],
        ["orders", `Orders & Bookings (${(dossier.orders?.length || 0) + (dossier.bookings?.length || 0)})`],
      ]
    : [
        ["bio", "Bio & Controls"],
        ["orders", `Orders & Bookings (${(dossier.orders?.length || 0) + (dossier.bookings?.length || 0)})`],
      ];

  const subscriptionHistory = dossier?.subscriptionHistory || targetUser?.subscriptionHistory || [];
  const subscriptionSummary = dossier?.subscriptionSummary || targetUser?.subscriptionSummary || {};
  const totalPackagesCount = subscriptionSummary.paidPackagesCount ?? subscriptionHistory.length;
  const totalSubscriptionPaid =
    subscriptionSummary.totalPaidAmount ??
    subscriptionHistory.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const latestSubscription = subscriptionSummary.latestPayment || subscriptionHistory[0] || null;

  const adPaymentHistory = dossier?.adPaymentHistory || [];
  const adPaymentSummary = dossier?.adPaymentSummary || {};
  const totalAdsPaidCount = adPaymentSummary.paidAdsCount ?? adPaymentHistory.length;
  const totalAdSpend =
    adPaymentSummary.totalAdSpend ??
    adPaymentHistory.reduce((sum, item) => sum + Number(item.paymentAmount || 0), 0);
  const latestAdPayment = adPaymentSummary.latestAdPayment || adPaymentHistory[0] || null;
  const campaignPaymentById = new Map(adPaymentHistory.map((item) => [String(item._id), item]));

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 lg:px-8 lg:py-8 space-y-5">
      {/* Top Breadcrumb + Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backUrl}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-forest shadow-2xs hover:bg-slate-50"
        >
          <ArrowLeft size={15} />
          Back to {normalizedRole === "customer" ? "Customers" : "Shop Owners"}
        </Link>
      </div>

      <section className="rounded-3xl bg-forest p-5 sm:p-7 text-white shadow-lg">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4 min-w-0">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-xl font-black text-lime">
              {(targetUser.name || "U").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black truncate">{targetUser.name}</h1>
                {normalizedRole === "owner" && targetUser.isVerified && <VerifiedBadge size={18} />}
                {targetUser.uid && (
                  <span className="rounded-full bg-white/15 px-3 py-0.5 font-mono text-xs font-bold text-lime">
                    {targetUser.uid}
                  </span>
                )}
                <StatusBadge status={targetUser.status} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/80">
                <span className="flex items-center gap-1"><Mail size={13} /> {targetUser.email}</span>
                {targetUser.phone && <span className="flex items-center gap-1"><Phone size={13} /> {targetUser.phone}</span>}
                {(targetUser.area || targetUser.district) && (
                  <span className="flex items-center gap-1">
                    <MapPin size={13} /> {[targetUser.area, targetUser.subDistrict, targetUser.district].filter(Boolean).join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {targetUser.status === "active" && (
              <Link
                to={`/dashboard?tab=inbox&with=${targetUser._id}`}
                className="btn btn-sm rounded-full border-0 bg-lime text-forest hover:bg-emerald-200"
              >
                <MessageSquare size={14} /> Message in Inbox
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTab("bio");
                setEditingBio((v) => !v);
              }}
              className="btn btn-sm rounded-full border-0 bg-white text-forest hover:bg-lime"
            >
              <Edit3 size={14} /> {editingBio ? "Close Bio Edit" : "Edit Account"}
            </button>
            {targetUser.status === "deleted" ? (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleUserStatus("restore")}
                  className="btn btn-sm rounded-full border-0 bg-emerald-500 text-white"
                >
                  <RotateCcw size={14} /> Restore Account
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handlePermanentDeleteUser}
                  className="btn btn-sm rounded-full border-0 bg-rose-600 text-white"
                >
                  <Trash2 size={14} /> Delete Permanently
                </button>
              </>
            ) : (
              <>
                {targetUser.status === "banned" || targetUser.status === "suspended" ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleUserStatus("unban")}
                    className="btn btn-sm rounded-full border-0 bg-emerald-500 text-white"
                  >
                    <CheckCircle2 size={14} /> Unban
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleUserStatus("ban", true)}
                    className="btn btn-sm rounded-full border-0 bg-rose-500 text-white"
                  >
                    <Ban size={14} /> Ban
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleUserStatus("drift")}
                  className="btn btn-sm rounded-full border border-white/25 bg-white/10 text-white hover:bg-rose-600"
                >
                  <Trash2 size={14} /> Move to Drift (14d)
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Summary Metric Cards */}
      {normalizedRole === "owner" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase text-emerald-700">Total Sales</p>
            <p className="mt-1 text-2xl font-black text-forest">
              {formatCurrency(dossier.salesSummary?.totalRevenue || 0)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {dossier.salesSummary?.totalOrders || 0} orders · {dossier.salesSummary?.totalBookings || 0} bookings
            </p>
          </div>
          <div
            onClick={() => setActiveTab("subscriptions")}
            className="cursor-pointer rounded-2xl border border-amber-200 bg-white p-4 shadow-xs transition hover:border-amber-400 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase text-amber-800 flex items-center gap-1">
                <Crown size={13} /> Subscription Plan
              </p>
              <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900">
                {totalPackagesCount}× Taken
              </span>
            </div>
            <p className="mt-1 text-xl font-black uppercase text-amber-950">
              {targetUser.subscriptionPlan || "starter"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {targetUser.planStartedAt
                ? `${new Date(targetUser.planStartedAt).toLocaleDateString()} → ${new Date(targetUser.planExpiresAt).toLocaleDateString()} (${targetUser.planDaysRemaining}d left)`
                : "Free Tier"}
            </p>
            {latestSubscription ? (
              <p className="mt-1.5 truncate text-[11px] font-semibold text-amber-900/90">
                Last: {PAYMENT_METHOD_STYLES[latestSubscription.paymentMethod]?.label || latestSubscription.paymentMethod}
                {latestSubscription.paymentNumber ? ` · ${latestSubscription.paymentNumber}` : ""} · View History →
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] font-bold text-amber-800 hover:underline">
                View Subscription History →
              </p>
            )}
          </div>
          <Link
            to={`/admin/inspect/owner/${id}/catalog`}
            className="group rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs transition hover:border-forest hover:shadow-md block"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase text-emerald-700">Shops, Services &amp; Products</p>
              <span className="text-[11px] font-extrabold text-forest group-hover:underline">Open Catalog →</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-black text-slate-900">
              <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-forest">
                {dossier.shops?.length || 0} Shops
              </span>
              <span className="rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-slate-800">
                {dossier.products?.length || 0} Products
              </span>
              <span className="rounded-lg bg-sky-50 border border-sky-200 px-2 py-0.5 text-sky-900">
                {dossier.services?.length || 0} Services
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Click to view &amp; manage catalog · Ads ({dossier.campaigns?.length || 0} · {formatCurrency(totalAdSpend)} paid)
            </p>
          </Link>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase text-slate-500">Account Activity</p>
            <p className="mt-1 text-sm font-black uppercase text-slate-900">{targetUser.status}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {targetUser.status === "deleted"
                ? `Auto-deletes in ${targetUser.remainingDriftDays} day(s)`
                : targetUser.lastLoginAt
                  ? `Last login: ${new Date(targetUser.lastLoginAt).toLocaleString()}`
                  : `Joined: ${new Date(targetUser.createdAt).toLocaleDateString()}`}
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase text-emerald-700">Total Spent</p>
            <p className="mt-1 text-2xl font-black text-forest">
              {formatCurrency(dossier.summary?.totalSpent || 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase text-slate-500">Product Orders</p>
            <p className="mt-1 text-xl font-black text-slate-900">
              {dossier.summary?.totalOrders || 0} total ({dossier.summary?.completedOrders || 0} completed)
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase text-slate-500">Service Bookings</p>
            <p className="mt-1 text-xl font-black text-slate-900">
              {dossier.summary?.totalBookings || 0} total ({dossier.summary?.completedBookings || 0} completed)
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-2 shadow-xs border border-slate-100">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setActiveTab(key);
              setEditingResource(null);
            }}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === key
                ? "bg-forest text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB CONTENT */}
      {activeTab === "bio" && (
        <div className="space-y-5">
          {editingBio && (
            <form onSubmit={handleSaveBio} className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-extrabold text-forest">Edit Account Information</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="form-control gap-1">
                  <span className="text-xs font-bold text-slate-600">Name</span>
                  <input
                    type="text"
                    required
                    value={bioForm.name || ""}
                    onChange={(e) => setBioForm((v) => ({ ...v, name: e.target.value }))}
                    className="input input-sm input-bordered rounded-xl"
                  />
                </label>
                <label className="form-control gap-1">
                  <span className="text-xs font-bold text-slate-600">Email</span>
                  <input
                    type="email"
                    required
                    value={bioForm.email || ""}
                    onChange={(e) => setBioForm((v) => ({ ...v, email: e.target.value }))}
                    className="input input-sm input-bordered rounded-xl"
                  />
                </label>
                <label className="form-control gap-1">
                  <span className="text-xs font-bold text-slate-600">Phone (Unique)</span>
                  <BangladeshPhoneInput
                    size="sm"
                    value={bioForm.phone || ""}
                    onChange={(val) => setBioForm((v) => ({ ...v, phone: val }))}
                    placeholder=""
                  />
                </label>
                {normalizedRole === "owner" && (
                  <>
                    <label className="form-control gap-1">
                      <span className="text-xs font-bold text-slate-600">Subscription Plan</span>
                      <select
                        value={bioForm.subscriptionPlan || "starter"}
                        onChange={(e) => setBioForm((v) => ({ ...v, subscriptionPlan: e.target.value }))}
                        className="select select-sm select-bordered rounded-xl"
                      >
                        <option value="starter">Starter (Free)</option>
                        <option value="growth">Growth Pro (Verified)</option>
                        <option value="elite">Business Elite (Verified)</option>
                      </select>
                    </label>
                    <label className="form-control gap-1">
                      <span className="text-xs font-bold text-slate-600">Billing Cycle</span>
                      <select
                        value={bioForm.billingCycle || "monthly"}
                        onChange={(e) => setBioForm((v) => ({ ...v, billingCycle: e.target.value }))}
                        className="select select-sm select-bordered rounded-xl"
                      >
                        <option value="monthly">Monthly (30 days)</option>
                        <option value="yearly">Yearly (365 days)</option>
                      </select>
                    </label>
                    <label className="form-control gap-1">
                      <span className="text-xs font-bold text-slate-600">Payment Method (Log)</span>
                      <select
                        value={bioForm.paymentMethod || "admin_assigned"}
                        onChange={(e) => setBioForm((v) => ({ ...v, paymentMethod: e.target.value }))}
                        className="select select-sm select-bordered rounded-xl"
                      >
                        <option value="admin_assigned">Admin Assigned</option>
                        <option value="bkash">bKash</option>
                        <option value="nagad">Nagad</option>
                        <option value="rocket">Rocket</option>
                        <option value="bank">Bank / Card</option>
                      </select>
                    </label>
                    <label className="form-control gap-1">
                      <span className="text-xs font-bold text-slate-600">Payment Mobile / Account No.</span>
                      <input
                        type="text"
                        value={bioForm.paymentNumber || ""}
                        onChange={(e) => setBioForm((v) => ({ ...v, paymentNumber: e.target.value }))}
                        placeholder=""
                        className="input input-sm input-bordered rounded-xl"
                      />
                    </label>
                    <label className="flex items-center gap-2 pt-5 text-xs font-bold text-forest">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-sm checkbox-success"
                        checked={Boolean(bioForm.isVerified)}
                        onChange={(e) => setBioForm((v) => ({ ...v, isVerified: e.target.checked }))}
                      />
                      Verified Owner Badge
                    </label>
                    <label className="flex items-center gap-2 pt-5 text-xs font-bold text-amber-800">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-sm checkbox-warning"
                        checked={Boolean(bioForm.recordSubscriptionPayment)}
                        onChange={(e) => setBioForm((v) => ({ ...v, recordSubscriptionPayment: e.target.checked }))}
                      />
                      Record Renewal Entry
                    </label>
                  </>
                )}
              </div>
              <LocationFields value={bioLocation} onChange={setBioLocation} />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingBio(false)} className="btn btn-sm btn-ghost rounded-xl">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn btn-sm rounded-xl bg-forest text-white border-0">
                  Save Changes
                </button>
              </div>
            </form>
          )}

          {/* Complete Bio Grid */}
          <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
              <UserCheck size={18} /> Complete Bio Data
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
              <div className="rounded-2xl bg-slate-50 p-3"><span className="text-slate-400 block font-bold uppercase text-[10px]">UID</span><span className="font-mono font-bold text-slate-800">{targetUser.uid || "—"}</span></div>
              <div className="rounded-2xl bg-slate-50 p-3"><span className="text-slate-400 block font-bold uppercase text-[10px]">Email</span><span className="font-semibold text-slate-800">{targetUser.email}</span></div>
              <div className="rounded-2xl bg-slate-50 p-3"><span className="text-slate-400 block font-bold uppercase text-[10px]">Phone</span><span className="font-semibold text-slate-800">{targetUser.phone || "Not set"}</span></div>
              <div className="rounded-2xl bg-slate-50 p-3"><span className="text-slate-400 block font-bold uppercase text-[10px]">District &amp; Upazila</span><span className="font-semibold text-slate-800">{[targetUser.district, targetUser.subDistrict].filter(Boolean).join(" → ") || "Not set"}</span></div>
              <div className="rounded-2xl bg-slate-50 p-3 sm:col-span-2"><span className="text-slate-400 block font-bold uppercase text-[10px]">Full Address / Area</span><span className="font-semibold text-slate-800">{[targetUser.area, targetUser.address, targetUser.extendedAddress].filter(Boolean).join(", ") || "Not set"}</span></div>
            </div>
            {targetUser.banReason && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <strong>Ban / Restriction Reason:</strong> {targetUser.banReason}
              </div>
            )}
          </section>

          {/* Owner Subscription Summary & Recent Payments Preview inside Bio */}
          {normalizedRole === "owner" && (
            <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
                    <Crown size={18} className="text-amber-600" /> Subscription Packages &amp; Payment Summary
                  </h2>
                  <p className="text-xs text-slate-500">
                    Total packages taken: <strong>{totalPackagesCount}×</strong> · Total paid:{" "}
                    <strong>{formatCurrency(totalSubscriptionPaid)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("subscriptions")}
                  className="btn btn-xs rounded-full bg-amber-100 text-amber-950 border border-amber-200 hover:bg-amber-200"
                >
                  Open Full Subscriptions Ledger ({subscriptionHistory.length}) →
                </button>
              </div>

              {subscriptionSummary.packageBreakdown?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {subscriptionSummary.packageBreakdown.map((pkg) => (
                    <span
                      key={pkg.plan}
                      className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-xs font-extrabold text-amber-950"
                    >
                      {pkg.planName}: {pkg.count}× ({formatCurrency(pkg.totalAmount)})
                    </span>
                  ))}
                </div>
              )}

              {subscriptionHistory.length > 0 ? (
                <div className="space-y-2">
                  {subscriptionHistory.slice(0, 3).map((sub, idx) => {
                    const methodStyle = PAYMENT_METHOD_STYLES[sub.paymentMethod] || PAYMENT_METHOD_STYLES.bkash;
                    return (
                      <div
                        key={sub._id || idx}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-forest">{sub.planName || sub.plan}</span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                              SUB_STATUS_BADGE[sub.status] || SUB_STATUS_BADGE.active
                            }`}
                          >
                            {sub.status}
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${methodStyle.cls}`}>
                            {methodStyle.label}
                          </span>
                          <span className="font-mono font-bold text-slate-700">
                            {sub.paymentNumber || "No number"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-slate-600">
                          <span className="font-extrabold text-forest">{formatCurrency(sub.amount || 0)}</span>
                          <span className="flex items-center gap-1 font-medium text-[11px]">
                            <Clock size={12} className="text-slate-400" />
                            {formatDateTimeFull(sub.paidAt || sub.startedAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No paid subscription packages purchased yet (Starter Free Tier).
                </p>
              )}
            </section>
          )}

          {/* Owner Ad Campaigns & Payment Summary Preview inside Bio */}
          {normalizedRole === "owner" && (
            <section className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
                    <Megaphone size={18} className="text-emerald-600" /> Ad Campaigns &amp; Payment Summary
                  </h2>
                  <p className="text-xs text-slate-500">
                    Total paid ads run: <strong>{totalAdsPaidCount}×</strong> · Total ad spend:{" "}
                    <strong>{formatCurrency(totalAdSpend)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("ads")}
                  className="btn btn-xs rounded-full bg-emerald-100 text-emerald-950 border border-emerald-200 hover:bg-emerald-200"
                >
                  Open Full Ads &amp; Payments Ledger ({dossier.campaigns?.length || 0}) →
                </button>
              </div>

              {adPaymentSummary.methodBreakdown?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {adPaymentSummary.methodBreakdown.map((m) => (
                    <span
                      key={m.method}
                      className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-extrabold text-emerald-950"
                    >
                      {PAYMENT_METHOD_STYLES[m.method]?.label || m.method}: {m.count}× ({formatCurrency(m.totalAmount)})
                    </span>
                  ))}
                </div>
              )}

              {adPaymentHistory.length > 0 ? (
                <div className="space-y-2">
                  {adPaymentHistory.slice(0, 3).map((adPay, idx) => {
                    const methodStyle = PAYMENT_METHOD_STYLES[adPay.paymentMethod] || PAYMENT_METHOD_STYLES.bkash;
                    return (
                      <div
                        key={adPay._id || idx}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span data-ad-content="true" data-no-i18n="true" className="font-extrabold text-forest">{adPay.title}</span>
                          <StatusBadge status={adPay.status} />
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${methodStyle.cls}`}>
                            {methodStyle.label}
                          </span>
                          <span className="font-mono font-bold text-slate-700">
                            {adPay.paymentNumber || "No number"}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-slate-600">
                          <span className="font-extrabold text-forest">{formatCurrency(adPay.paymentAmount || 0)}</span>
                          <span className="flex items-center gap-1 font-medium text-[11px]">
                            <Clock size={12} className="text-slate-400" />
                            {formatDateTimeFull(adPay.paidAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No ad campaigns launched by this owner yet.
                </p>
              )}
            </section>
          )}

          {/* Direct Password Reset (No OTP required for Customer & Shop Owner) */}
          <form onSubmit={handleUpdatePassword} className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-sm sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="text-xs font-extrabold text-forest flex flex-wrap items-center gap-1.5">
                <KeyRound size={15} />
                <span>Change Password for {targetUser.name}</span>
                {targetUser.role !== "admin" && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    No OTP required
                  </span>
                )}
              </label>
              <div className="relative mt-1.5">
                <input
                  type={showNewPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password (min 8 characters)..."
                  className="input input-sm input-bordered w-full rounded-xl bg-slate-50 pr-10"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-forest transition"
                >
                  {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={saving || newPassword.length < 8}
              className="btn btn-sm rounded-xl bg-forest text-white border-0"
            >
              Update Password
            </button>
          </form>
        </div>
      )}

      {/* SUBSCRIPTIONS HISTORY TAB (FULL PACKAGE & PAYMENT LEDGER) */}
      {activeTab === "subscriptions" && normalizedRole === "owner" && (
        <section
          data-testid="owner-subscription-history"
          className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
                <CreditCard size={18} className="text-amber-600" /> Subscription Packages &amp; Payment History
              </h2>
              <p className="text-xs text-slate-500">
                Complete audit trail of every package taken, payment method, sender mobile/account number, and exact date &amp; time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveTab("bio");
                setEditingBio(true);
              }}
              className="btn btn-xs rounded-full bg-forest text-white border-0"
            >
              <Crown size={12} /> Assign / Record Package
            </button>
          </div>

          {/* 4 Metric Summary Cards */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-amber-800">Total Packages Taken</p>
              <p className="mt-1 text-2xl font-black text-amber-950">{totalPackagesCount}×</p>
              <p className="text-[11px] text-amber-900/75">
                {subscriptionSummary.growthCount || 0} Growth · {subscriptionSummary.eliteCount || 0} Elite
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-emerald-800">Total Subscription Paid</p>
              <p className="mt-1 text-2xl font-black text-forest">{formatCurrency(totalSubscriptionPaid)}</p>
              <p className="text-[11px] text-emerald-800/80">Cumulative verified billing</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Latest Payment Method &amp; No.</p>
              <p className="mt-1 text-sm font-black text-slate-900">
                {latestSubscription
                  ? `${PAYMENT_METHOD_STYLES[latestSubscription.paymentMethod]?.label || latestSubscription.paymentMethod} · ${latestSubscription.paymentNumber || "—"}`
                  : "None yet"}
              </p>
              <p className="text-[11px] text-slate-500">
                {latestSubscription ? formatDateTimeFull(latestSubscription.paidAt || latestSubscription.startedAt) : "Starter Free"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Current Plan Window</p>
              <p className="mt-1 text-sm font-black uppercase text-forest">
                {targetUser.subscriptionPlan || "starter"}
              </p>
              <p className="text-[11px] text-slate-500">
                {targetUser.planStartedAt
                  ? `${new Date(targetUser.planStartedAt).toLocaleDateString()} → ${new Date(targetUser.planExpiresAt).toLocaleDateString()} (${targetUser.planDaysRemaining}d left)`
                  : "No paid active cycle"}
              </p>
            </div>
          </div>

          {/* Complete Chronological Package & Payment Cards */}
          {subscriptionHistory.length > 0 ? (
            <div className="space-y-3">
              {subscriptionHistory.map((sub, idx) => {
                const methodStyle = PAYMENT_METHOD_STYLES[sub.paymentMethod] || PAYMENT_METHOD_STYLES.bkash;
                const serialNo = subscriptionHistory.length - idx;
                return (
                  <div
                    key={sub._id || `${sub.plan}-${idx}`}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 text-xs transition hover:border-amber-300 hover:bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-forest px-2 py-0.5 font-mono text-[10px] font-black text-lime">
                          #{serialNo}{idx === 0 ? " Latest" : ""}
                        </span>
                        <span className="text-sm font-extrabold text-forest">
                          {sub.planName || sub.plan}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            SUB_STATUS_BADGE[sub.status] || SUB_STATUS_BADGE.active
                          }`}
                        >
                          {sub.status}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                          {sub.billingCycle === "yearly" ? "Yearly (365d)" : sub.billingCycle === "free" ? "Free" : "Monthly (30d)"}
                        </span>
                        {sub.isLegacyFallback && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            Legacy Record
                          </span>
                        )}
                      </div>
                      <strong className="text-base font-black text-forest">
                        {formatCurrency(sub.amount || 0)}
                      </strong>
                    </div>

                    <PaymentAuditGrid
                      paymentMethod={sub.paymentMethod}
                      paymentNumber={sub.paymentNumber}
                      paidAt={sub.paidAt || sub.startedAt}
                      transactionId={sub.transactionId}
                      windowLabel="TrxID & Validity Window"
                      windowValue={`${sub.startedAt ? new Date(sub.startedAt).toLocaleDateString() : "—"}${sub.expiresAt ? ` → ${new Date(sub.expiresAt).toLocaleDateString()}` : ""}`}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              This shop owner has not purchased any paid subscription packages yet (currently on Starter Free Tier).
            </div>
          )}
        </section>
      )}

      {/* SHOPS TAB */}
      {activeTab === "shops" && normalizedRole === "owner" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
            <Store size={18} /> Shops ({dossier.shops?.length || 0})
          </h2>
          {editingResource?.kind === "shop" && (
            <form onSubmit={handleSaveResourceEdit} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-forest">Edit Shop</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Shop Name" value={editingResource.values.name} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, name: e.target.value } }))} required />
                <BangladeshPhoneInput
                  size="sm"
                  value={editingResource.values.phone || ""}
                  onChange={(val) => setEditingResource((r) => ({ ...r, values: { ...r.values, phone: val } }))}
                  placeholder=""
                />
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Email" value={editingResource.values.email} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, email: e.target.value } }))} />
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="District" value={editingResource.values.district} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, district: e.target.value } }))} />
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Upazila" value={editingResource.values.subDistrict} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, subDistrict: e.target.value } }))} />
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Area" value={editingResource.values.area} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, area: e.target.value } }))} />
                <select className="select select-sm select-bordered rounded-xl bg-white" value={editingResource.values.status} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, status: e.target.value } }))}>
                  <option value="active">Active</option>
                  <option value="pending">Under Review</option>
                  <option value="banned">Banned</option>
                  <option value="rejected">Rejected</option>
                </select>
                <input className="input input-sm input-bordered rounded-xl bg-white sm:col-span-2" placeholder="Street Address" value={editingResource.values.address} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, address: e.target.value } }))} />
                <textarea className="textarea textarea-bordered rounded-xl bg-white sm:col-span-3" rows={2} placeholder="Description" value={editingResource.values.description} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, description: e.target.value } }))} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingResource(null)} className="btn btn-xs btn-ghost">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-xs rounded-xl bg-forest text-white border-0">Save Shop</button>
              </div>
            </form>
          )}
          <div className="space-y-2.5">
            {(dossier.shops || []).map((s) => (
              <div
                key={s._id}
                onClick={() => setInspectingItem({ kind: "shop", item: { ...s, owner: targetUser } })}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {s.logo ? <img src={getImageUrl(s.logo)} alt="" className="h-12 w-12 rounded-xl object-cover border" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-forest"><Store size={18} /></span>}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-forest">{s.name}</span>
                      <StatusBadge status={s.status} />
                      {s.verified && <VerifiedBadge size={14} />}
                    </div>
                    <p className="text-slate-500 mt-0.5 truncate">
                      {s.shopType} · {[s.area, s.subDistrict, s.district].filter(Boolean).join(", ")} · 📞 {s.phone || "—"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setInspectingItem({ kind: "shop", item: { ...s, owner: targetUser } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> Inspect</button>
                  <button type="button" onClick={() => startEditResource("shop", s)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Edit</button>
                  {s.status !== "active" && <button type="button" onClick={() => handleModerate("shop", s._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0">Approve / Unban</button>}
                  {s.status !== "banned" && <button type="button" onClick={() => handleModerate("shop", s._id, "banned")} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0">Ban</button>}
                  <button type="button" onClick={() => handleDeleteResource("shop", s._id, s.name)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={13} /> Remove</button>
                </div>
              </div>
            ))}
            {!dossier.shops?.length && <p className="text-xs text-slate-400">No shops created.</p>}
          </div>
        </section>
      )}

      {/* PRODUCTS TAB */}
      {activeTab === "products" && normalizedRole === "owner" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
            <Package size={18} /> Products ({dossier.products?.length || 0})
          </h2>
          {editingResource?.kind === "product" && (
            <form onSubmit={handleSaveResourceEdit} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-forest">Edit Product</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Product Name" value={editingResource.values.name} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, name: e.target.value } }))} required />
                <input type="number" className="input input-sm input-bordered rounded-xl bg-white" placeholder="Price" value={editingResource.values.price} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, price: e.target.value } }))} required />
                <input type="number" className="input input-sm input-bordered rounded-xl bg-white" placeholder="Discount Price (optional)" value={editingResource.values.discountPrice} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, discountPrice: e.target.value } }))} />
                <input type="number" className="input input-sm input-bordered rounded-xl bg-white" placeholder="Stock" value={editingResource.values.stock} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, stock: e.target.value } }))} />
                <select className="select select-sm select-bordered rounded-xl bg-white" value={editingResource.values.condition} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, condition: e.target.value } }))}>
                  <option value="new">New</option>
                  <option value="used">Used</option>
                  <option value="refurbished">Refurbished</option>
                </select>
                <select className="select select-sm select-bordered rounded-xl bg-white" value={editingResource.values.status} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, status: e.target.value } }))}>
                  <option value="active">Active</option>
                  <option value="pending">Under Review</option>
                  <option value="banned">Banned</option>
                  <option value="rejected">Rejected</option>
                </select>
                <textarea className="textarea textarea-bordered rounded-xl bg-white sm:col-span-3" rows={2} placeholder="Description" value={editingResource.values.description} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, description: e.target.value } }))} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingResource(null)} className="btn btn-xs btn-ghost">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-xs rounded-xl bg-forest text-white border-0">Save Product</button>
              </div>
            </form>
          )}
          <div className="space-y-2.5">
            {(dossier.products || []).map((p) => (
              <div
                key={p._id}
                onClick={() => setInspectingItem({ kind: "product", item: { ...p, owner: targetUser } })}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {p.images?.[0] ? <img src={getImageUrl(p.images[0])} alt="" className="h-12 w-12 rounded-xl object-cover border" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-slate-100 text-forest"><Package size={18} /></span>}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-forest">{p.name}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <p className="text-slate-500 mt-0.5 truncate">
                      Shop: {p.shop?.name || "—"} · {formatCurrency(p.discountPrice || p.price)} · Stock: {p.stock} · Sold: {p.soldCount || 0}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setInspectingItem({ kind: "product", item: { ...p, owner: targetUser } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> Inspect</button>
                  <button type="button" onClick={() => startEditResource("product", p)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Edit</button>
                  {p.status !== "active" && <button type="button" onClick={() => handleModerate("product", p._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0">Approve / Unban</button>}
                  {p.status !== "banned" && <button type="button" onClick={() => handleModerate("product", p._id, "banned")} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0">Ban</button>}
                  <button type="button" onClick={() => handleDeleteResource("product", p._id, p.name)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={13} /> Remove</button>
                </div>
              </div>
            ))}
            {!dossier.products?.length && <p className="text-xs text-slate-400">No products created.</p>}
          </div>
        </section>
      )}

      {/* SERVICES TAB */}
      {activeTab === "services" && normalizedRole === "owner" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
            <Wrench size={18} /> Services ({dossier.services?.length || 0})
          </h2>
          {editingResource?.kind === "service" && (
            <form onSubmit={handleSaveResourceEdit} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-forest">Edit Service</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Service Name" value={editingResource.values.name} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, name: e.target.value } }))} required />
                <input type="number" className="input input-sm input-bordered rounded-xl bg-white" placeholder="Price" value={editingResource.values.price} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, price: e.target.value } }))} />
                <select className="select select-sm select-bordered rounded-xl bg-white" value={editingResource.values.status} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, status: e.target.value } }))}>
                  <option value="active">Active</option>
                  <option value="pending">Under Review</option>
                  <option value="banned">Banned</option>
                  <option value="rejected">Rejected</option>
                </select>
                <textarea className="textarea textarea-bordered rounded-xl bg-white sm:col-span-3" rows={2} placeholder="Description" value={editingResource.values.description} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, description: e.target.value } }))} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingResource(null)} className="btn btn-xs btn-ghost">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-xs rounded-xl bg-forest text-white border-0">Save Service</button>
              </div>
            </form>
          )}
          <div className="space-y-2.5">
            {(dossier.services || []).map((sv) => (
              <div
                key={sv._id}
                onClick={() => setInspectingItem({ kind: "service", item: { ...sv, owner: targetUser } })}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {sv.images?.[0] ? <img src={getImageUrl(sv.images[0])} alt="" className="h-12 w-12 rounded-xl object-cover border" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-sky-50 text-sky-700"><Wrench size={18} /></span>}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-forest">{sv.name}</span>
                      <StatusBadge status={sv.status} />
                    </div>
                    <p className="text-slate-500 mt-0.5 truncate">
                      Shop: {sv.shop?.name || "—"} · {sv.isNegotiable ? "Negotiable" : formatCurrency(sv.price)} · Bookings: {sv.bookingCount || 0}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setInspectingItem({ kind: "service", item: { ...sv, owner: targetUser } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> Inspect</button>
                  <button type="button" onClick={() => startEditResource("service", sv)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Edit</button>
                  {sv.status !== "active" && <button type="button" onClick={() => handleModerate("service", sv._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0">Approve / Unban</button>}
                  {sv.status !== "banned" && <button type="button" onClick={() => handleModerate("service", sv._id, "banned")} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0">Ban</button>}
                  <button type="button" onClick={() => handleDeleteResource("service", sv._id, sv.name)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={13} /> Remove</button>
                </div>
              </div>
            ))}
            {!dossier.services?.length && <p className="text-xs text-slate-400">No services created.</p>}
          </div>
        </section>
      )}

      {/* ADS & AD PAYMENT LEDGER TAB */}
      {activeTab === "ads" && normalizedRole === "owner" && (
        <section
          data-testid="owner-ad-payment-history"
          className="rounded-3xl bg-white p-5 sm:p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
                <Megaphone size={18} className="text-emerald-600" /> Ad Campaigns &amp; Payment History ({dossier.campaigns?.length || 0})
              </h2>
              <p className="text-xs text-slate-500">
                Complete record of every ad campaign run, payment method, sender mobile/account number, TrxID, and exact date &amp; time.
              </p>
            </div>
          </div>

          {/* 4 Metric Summary Cards matching Subscriptions Ledger */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-amber-800">Total Ads Launched</p>
              <p className="mt-1 text-2xl font-black text-amber-950">{totalAdsPaidCount}×</p>
              <p className="text-[11px] text-amber-900/75">
                {(dossier.campaigns || []).filter((c) => c.status === "active").length} active ·{" "}
                {(dossier.campaigns || []).filter((c) => c.status === "pending").length} under review
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-emerald-800">Total Ad Payments</p>
              <p className="mt-1 text-2xl font-black text-forest">{formatCurrency(totalAdSpend)}</p>
              <p className="text-[11px] text-emerald-800/80">Cumulative campaign billing</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Latest Ad Payment &amp; No.</p>
              <p className="mt-1 text-sm font-black text-slate-900">
                {latestAdPayment
                  ? `${PAYMENT_METHOD_STYLES[latestAdPayment.paymentMethod]?.label || latestAdPayment.paymentMethod} · ${latestAdPayment.paymentNumber || "—"}`
                  : "None yet"}
              </p>
              <p className="text-[11px] text-slate-500">
                {latestAdPayment ? formatDateTimeFull(latestAdPayment.paidAt) : "No ads paid yet"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[10px] font-bold uppercase text-slate-500">Methods Used</p>
              <p className="mt-1 text-sm font-black text-forest">
                {adPaymentSummary.methodBreakdown?.length
                  ? adPaymentSummary.methodBreakdown
                      .map((m) => `${PAYMENT_METHOD_STYLES[m.method]?.label || m.method} (${m.count}×)`)
                      .join(" · ")
                  : "—"}
              </p>
              <p className="text-[11px] text-slate-500">Across {dossier.campaigns?.length || 0} campaigns</p>
            </div>
          </div>

          {editingResource?.kind === "campaign" && (
            <form onSubmit={handleSaveResourceEdit} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-forest">Edit Ad Campaign</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Title" value={editingResource.values.title} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, title: e.target.value } }))} required />
                <input className="input input-sm input-bordered rounded-xl bg-white" placeholder="Target" value={editingResource.values.target} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, target: e.target.value } }))} />
                <input type="number" className="input input-sm input-bordered rounded-xl bg-white" placeholder="Days" value={editingResource.values.days} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, days: e.target.value } }))} />
                <input type="number" className="input input-sm input-bordered rounded-xl bg-white" placeholder="Daily Budget" value={editingResource.values.dailyBudget} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, dailyBudget: e.target.value } }))} />
                <select className="select select-sm select-bordered rounded-xl bg-white" value={editingResource.values.status} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, status: e.target.value } }))}>
                  <option value="active">Active</option>
                  <option value="pending">Under Review</option>
                  <option value="banned">Banned</option>
                  <option value="paused">Paused</option>
                  <option value="rejected">Rejected</option>
                </select>
                <input className="input input-sm input-bordered rounded-xl bg-white sm:col-span-3" placeholder="Caption" value={editingResource.values.caption} onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, caption: e.target.value } }))} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingResource(null)} className="btn btn-xs btn-ghost">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-xs rounded-xl bg-forest text-white border-0">Save Ad</button>
              </div>
            </form>
          )}
          <div className="space-y-3">
            {(dossier.campaigns || []).map((c, idx) => {
              const payRow = campaignPaymentById.get(String(c._id)) || {};
              const paidAmt = payRow.paymentAmount ?? c.paymentAmount ?? Number(c.dailyBudget || 25) * Number(c.paidDays || c.days || 7);
              const serialNo = (dossier.campaigns || []).length - idx;
              return (
                <div
                  key={c._id}
                  onClick={() => setInspectingItem({ kind: "campaign", item: { ...c, owner: targetUser } })}
                  className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-white"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {c.videoUrl ? (
                        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-black">
                          <video src={getImageUrl(c.videoUrl, "owners")} muted playsInline className="h-full w-full object-cover" />
                          <span className="absolute inset-0 grid place-items-center bg-black/40 text-white">
                            <Play size={14} className="fill-white" />
                          </span>
                        </div>
                      ) : (
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
                          <Megaphone size={18} />
                        </span>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-forest px-2 py-0.5 font-mono text-[10px] font-black text-lime">
                            #{serialNo}{idx === 0 ? " Latest" : ""}
                          </span>
                          <span data-ad-content="true" data-no-i18n="true" className="text-sm font-extrabold text-forest">{c.title}</span>
                          <StatusBadge status={c.status} />
                          <strong className="ml-auto text-sm font-black text-forest sm:hidden">
                            {formatCurrency(paidAmt)}
                          </strong>
                        </div>
                        <p className="text-slate-600 truncate">
                          Target: <strong>{c.target}</strong> · Budget: ৳{c.dailyBudget}/day · {c.days}d total (Running {c.daysRunning}d · Remaining {c.daysRemaining}d) · Views: {c.impressions || 0}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <strong className="hidden sm:inline-block mr-2 text-base font-black text-forest">
                        {formatCurrency(paidAmt)}
                      </strong>
                      <button type="button" onClick={() => setInspectingItem({ kind: "campaign", item: { ...c, owner: targetUser } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> View Ad</button>
                      <button type="button" onClick={() => startEditResource("campaign", c)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Edit</button>
                      {c.status !== "active" && <button type="button" onClick={() => handleModerate("campaign", c._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0">Approve / Unban</button>}
                      {c.status !== "banned" && <button type="button" onClick={() => handleModerate("campaign", c._id, "banned")} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0">Ban</button>}
                      <button type="button" onClick={() => handleDeleteResource("campaign", c._id, c.title)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={13} /> Remove</button>
                    </div>
                  </div>

                  <PaymentAuditGrid
                    paymentMethod={payRow.paymentMethod || c.paymentMethod || "bkash"}
                    paymentNumber={payRow.paymentNumber || c.paymentNumber || targetUser?.phone || "On file"}
                    paidAt={payRow.paidAt || c.paidAt || c.createdAt}
                    transactionId={payRow.transactionId || c.transactionId || "LEGACY-AD"}
                    windowLabel="TrxID & Duration Window"
                    windowValue={`৳${c.dailyBudget}/day × ${c.paidDays || c.days || 7}d${Number(c.bonusDays || 0) > 0 ? ` + ${c.bonusDays}d bonus` : ""}`}
                  />
                </div>
              );
            })}
            {!dossier.campaigns?.length && <p className="text-xs text-slate-400">No ad campaigns found.</p>}
          </div>
        </section>
      )}

      {/* ORDERS & BOOKINGS TAB */}
      {activeTab === "orders" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-forest">Orders &amp; Service Bookings</h2>
            <div className="relative w-full sm:w-80">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by Order/Booking ID, Name, UID..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:border-forest focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ShoppingBag size={14} /> Orders ({filteredOrders.length})
            </h3>
            {filteredOrders.map((o) => (
              <div key={o._id} className="rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-extrabold text-forest">
                      #{String(o._id).slice(-6).toUpperCase()}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">({o._id})</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold uppercase text-slate-700">
                      {o.status} · {o.paymentMethod} ({o.paymentStatus})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-forest">{formatCurrency(o.total ?? o.subtotal)}</strong>
                    <button type="button" onClick={() => printOrderInvoice(o)} className="btn btn-xs rounded-lg border border-slate-200 bg-white">
                      <Printer size={12} /> Invoice
                    </button>
                  </div>
                </div>
                <p className="text-slate-600">
                  {normalizedRole === "owner"
                    ? `Customer: ${o.customer?.name || "—"} (${o.customer?.uid || ""}) · ${o.customer?.phone || ""}`
                    : `Shop: ${o.shop?.name || "—"} (${o.shop?.phone || ""})`}
                  {" · "}
                  {new Date(o.createdAt).toLocaleString()}
                </p>
                <p className="text-slate-500">
                  Items: {(o.items || []).map((it) => `${it.name} × ${it.quantity}`).join(", ")} · Subtotal: {formatCurrency(o.subtotal)} · Delivery Fee: {formatCurrency(o.deliveryCharge || 0)}
                  {o.deliveryChargeRemark ? ` (${o.deliveryChargeRemark})` : ""}
                </p>
              </div>
            ))}
            {!filteredOrders.length && <p className="text-xs text-slate-400">No matching orders.</p>}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <CalendarDays size={14} /> Service Bookings ({filteredBookings.length})
            </h3>
            {filteredBookings.map((b) => (
              <div key={b._id} className="rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-extrabold text-forest">
                      #{String(b._id).slice(-6).toUpperCase()}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">({b._id})</span>
                    <span className="font-bold text-slate-800">{b.service?.name || "Service"}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold uppercase text-slate-700">{b.status}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <strong className="text-sm text-forest">{formatCurrency(b.price)}</strong>
                    <button type="button" onClick={() => printBookingVoucher(b)} className="btn btn-xs rounded-lg border border-slate-200 bg-white">
                      <Printer size={12} /> Voucher
                    </button>
                  </div>
                </div>
                <p className="text-slate-600">
                  {normalizedRole === "owner"
                    ? `Customer: ${b.customer?.name || "—"} (${b.customer?.uid || ""})`
                    : `Shop: ${b.shop?.name || "—"}`}
                  {" · Scheduled: "}
                  {new Date(b.scheduledAt).toLocaleString()}
                </p>
              </div>
            ))}
            {!filteredBookings.length && <p className="text-xs text-slate-400">No matching bookings.</p>}
          </div>
        </section>
      )}

      {/* Direct Resource / Ad Preview Inspector Modal */}
      <AdminResourceInspectorModal
        open={Boolean(inspectingItem)}
        kind={inspectingItem?.kind}
        item={inspectingItem?.item}
        busy={saving}
        onClose={() => setInspectingItem(null)}
        onApprove={async () => {
          const { kind, item } = inspectingItem;
          await handleModerate(kind, item._id, "active");
          setInspectingItem(null);
        }}
        onReject={async () => {
          const { kind, item } = inspectingItem;
          await handleModerate(kind, item._id, "rejected");
          setInspectingItem(null);
        }}
        onBan={async () => {
          const { kind, item } = inspectingItem;
          await handleModerate(kind, item._id, "banned");
          setInspectingItem(null);
        }}
        onEdit={() => {
          const { kind, item } = inspectingItem;
          setInspectingItem(null);
          startEditResource(kind, item);
        }}
        onRemove={async () => {
          const { kind, item } = inspectingItem;
          await handleDeleteResource(kind, item._id, item.name || item.title || kind);
          setInspectingItem(null);
        }}
      />
    </div>
  );
}
