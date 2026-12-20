import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Ban,
  Clock,
  Eye,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  RotateCcw,
  Search,
  Store,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../../api/client";
import { formatCurrency } from "../../utils/currency";
import { VerifiedBadge } from "../../utils/verification";

const STATUS_BADGE = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  banned: "bg-rose-100 text-rose-800 border-rose-200",
  suspended: "bg-orange-100 text-orange-800 border-orange-200",
  rejected: "bg-slate-200 text-slate-700 border-slate-300",
  deleted: "bg-rose-950/10 text-rose-900 border-rose-300",
};

function StatusBadge({ status }) {
  const normalized = String(status || "active").toLowerCase();
  const labelMap = {
    active: "Active",
    pending: "Under Review",
    banned: "Banned",
    suspended: "Suspended",
    rejected: "Rejected",
    deleted: "Drift List",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
        STATUS_BADGE[normalized] || "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {labelMap[normalized] || normalized}
    </span>
  );
}

export default function AdminUsersSection({ mode = "owners" }) {
  // mode: "owners" | "customers" | "drift"
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isDriftTab = mode === "drift";
  const isCustomersMode = mode === "customers";

  const [roleScope, setRoleScope] = useState(isCustomersMode ? "customers" : "owners");
  useEffect(() => {
    setRoleScope(mode === "customers" ? "customers" : "owners");
  }, [mode]);

  const [filter, setFilter] = useState(() => (isDriftTab ? "drift" : "all"));
  useEffect(() => {
    setFilter(isDriftTab ? "drift" : "all");
  }, [isDriftTab, mode]);

  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchTerm.trim()), 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");

  const loadList = async () => {
    setLoading(true);
    try {
      const endpoint = roleScope === "customers" ? "/admin/customers" : "/admin/owners";
      const { data } = await api.get(endpoint, {
        params: { filter, q: debouncedQ || undefined, limit: 60 },
      });
      setItems(data?.items || []);
    } catch (err) {
      toast.error(err.message || "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, [roleScope, filter, debouncedQ]);

  const openInspectPage = (row) => {
    const role = row.role === "customer" ? "customer" : "owner";
    navigate(`/admin/inspect/${role}/${row._id}`);
  };

  const handleAccountAction = async (userId, action, promptReason = false) => {
    let reason = "";
    if (promptReason) {
      reason = window.prompt("Optional reason for banning this account:", "") || "";
    }
    if (
      action === "drift" &&
      !window.confirm(
        "Move this account to the 14-day Drift List? It will auto-delete permanently after 14 days unless restored."
      )
    ) {
      return;
    }
    setBusyId(userId);
    try {
      const { data } = await api.patch(`/admin/users/${userId}/status`, { action, reason });
      toast.success(data.message || "Status updated");
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadList();
    } catch (err) {
      toast.error(err.message || "Action failed");
    } finally {
      setBusyId("");
    }
  };

  const handlePermanentDelete = async (userId, label) => {
    if (
      !window.confirm(
        `PERMANENTLY delete ${label} and all of their shops, products, services & ads? This cannot be undone.`
      )
    ) {
      return;
    }
    setBusyId(userId);
    try {
      await api.delete(`/admin/users/${userId}?permanent=true`);
      toast.success("Permanently removed from system");
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadList();
    } catch (err) {
      toast.error(err.message || "Delete failed");
    } finally {
      setBusyId("");
    }
  };

  const ownerFilters = [
    ["all", "All Owners"],
    ["verified", "Verified Owners"],
    ["active", "Active"],
    ["pending", "Has Pending Items"],
    ["banned", "Banned"],
    ["drift", "Drift List (14d)"],
  ];
  const customerFilters = [
    ["all", "All Customers"],
    ["active", "Active"],
    ["banned", "Banned"],
    ["drift", "Drift List (14d)"],
  ];
  const filterTabs = isDriftTab
    ? []
    : roleScope === "customers"
      ? customerFilters
      : ownerFilters;

  return (
    <section className="rounded-2xl sm:rounded-3xl bg-white p-3.5 sm:p-6 shadow-sm dark:bg-slate-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-forest dark:text-white flex items-center gap-2">
            {isDriftTab ? (
              <>
                <Clock size={19} className="text-rose-600" />
                14-Day Drift List (Auto-Purge Queue)
              </>
            ) : roleScope === "customers" ? (
              <>
                <UserCheck size={19} className="text-emerald-700" /> Customers Management
              </>
            ) : (
              <>
                <Store size={19} className="text-emerald-700" /> Shop Owners Management
              </>
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isDriftTab
              ? "Removed accounts wait in the Drift List for 14 days, then auto-delete permanently."
              : "Search by UID, Email (Gmail), Phone number, or Name and click Inspect to view or edit full details."}
          </p>
        </div>

        {isDriftTab && (
          <div className="flex items-center gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setRoleScope("owners")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                roleScope === "owners" ? "bg-forest text-white shadow-xs" : "text-slate-600"
              }`}
            >
              Shop Owners
            </button>
            <button
              type="button"
              onClick={() => setRoleScope("customers")}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                roleScope === "customers" ? "bg-forest text-white shadow-xs" : "text-slate-600"
              }`}
            >
              Customers
            </button>
          </div>
        )}
      </div>

      {/* Search & Filter Controls */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-xl">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by UID (LS-OWN-...), Email/Gmail, Phone, or Name..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-9 py-2.5 text-xs sm:text-sm font-medium focus:border-forest focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {filterTabs.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {filterTabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                  filter === id
                    ? "bg-forest text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Organized Account Cards List */}
      <div className="mt-5 space-y-3">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading accounts…</div>
        ) : !items.length ? (
          <div className="rounded-2xl bg-cream/60 p-8 text-center text-sm text-slate-500 dark:bg-slate-800/40">
            No matching accounts found.
          </div>
        ) : (
          items.map((row) => {
            const isOwner = row.role === "owner";
            const isBusy = busyId === row._id;
            return (
              <article
                key={row._id}
                onClick={() => openInspectPage(row)}
                className="cursor-pointer rounded-2xl border border-slate-200/90 bg-slate-50/40 p-3.5 sm:p-4 transition hover:border-forest/40 hover:bg-white hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/30 dark:hover:bg-slate-800/60"
              >
                {/* Row Top Header: Identity + Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 pb-3 dark:border-slate-700/60">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-forest to-emerald-700 text-sm font-black text-white shadow-2xs">
                      {(row.name || row.email || "U").slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-extrabold text-forest dark:text-white truncate">
                          {row.name}
                        </h3>
                        {isOwner && row.isVerified && <VerifiedBadge size={14} />}
                        {row.uid && (
                          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                            {row.uid}
                          </span>
                        )}
                        <StatusBadge status={row.status} />
                        {row.status === "deleted" && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            ⏳ {row.remainingDriftDays}d left
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Clean Right Actions (never clipped) */}
                  <div
                    className="flex flex-wrap items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openInspectPage(row)}
                      className="btn btn-xs rounded-xl bg-forest text-white border-0 px-3"
                    >
                      <Eye size={12} /> Inspect
                    </button>
                    {row.status === "active" && (
                      <button
                        type="button"
                        onClick={() => navigate(`/dashboard?tab=inbox&with=${row._id}`)}
                        className="btn btn-xs rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        title={`Send direct Inbox message to ${row.name}`}
                      >
                        <MessageSquare size={12} /> Inbox
                      </button>
                    )}
                    {row.status === "deleted" ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAccountAction(row._id, "restore")}
                          className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"
                        >
                          <RotateCcw size={12} /> Restore
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handlePermanentDelete(row._id, row.name)}
                          className="btn btn-xs rounded-xl bg-rose-600 text-white border-0"
                        >
                          <Trash2 size={12} /> Delete Now
                        </button>
                      </>
                    ) : (
                      <>
                        {row.status === "banned" || row.status === "suspended" ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAccountAction(row._id, "unban")}
                            className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"
                          >
                            Unban
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleAccountAction(row._id, "ban", true)}
                            className="btn btn-xs rounded-xl border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          >
                            <Ban size={12} /> Ban
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAccountAction(row._id, "drift")}
                          className="btn btn-xs rounded-xl border border-slate-200 bg-white text-rose-600 hover:bg-rose-50"
                          title="Move to 14-day Drift List"
                        >
                          <Trash2 size={12} /> Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Organized 3-Column Details Grid */}
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3 text-xs">
                  {/* Column 1: Contact */}
                  <div className="rounded-xl bg-white p-2.5 border border-slate-200/70 space-y-1 dark:border-slate-700 dark:bg-slate-900/70">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Contact Info
                    </span>
                    <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 truncate">
                      <Mail size={12} className="shrink-0 text-emerald-700" />
                      <span className="truncate">{row.email}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                      <Phone size={12} className="shrink-0 text-emerald-700" />
                      <span>{row.phone || "No phone"}</span>
                    </p>
                  </div>

                  {/* Column 2: Location & Plan / Role */}
                  <div className="rounded-xl bg-white p-2.5 border border-slate-200/70 space-y-1 dark:border-slate-700 dark:bg-slate-900/70">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isOwner ? "Location & Plan" : "Location & Account"}
                    </span>
                    <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 truncate">
                      <MapPin size={12} className="shrink-0 text-emerald-700" />
                      <span className="truncate">
                        {[row.area, row.subDistrict, row.district].filter(Boolean).join(", ") || "Location not set"}
                      </span>
                    </p>
                    {isOwner ? (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800 border border-emerald-200">
                          Plan: {row.subscriptionPlan || "starter"}
                        </span>
                        {(row.subscriptionCount || 0) > 0 && (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 border border-amber-200">
                            {row.subscriptionCount}× Subscribed
                          </span>
                        )}
                        {row.pendingItemsCount > 0 && (
                          <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                            {row.pendingItemsCount} Under Review
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] font-semibold text-slate-500">
                        Joined {new Date(row.createdAt).toLocaleDateString()}
                      </p>
                    )}
                  </div>

                  {/* Column 3: Inventory / Sales / Activity */}
                  <div className="rounded-xl bg-white p-2.5 border border-slate-200/70 space-y-1 dark:border-slate-700 dark:bg-slate-900/70">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {isOwner ? "Storefront & Sales" : "Activity & Spend"}
                    </span>
                    {isOwner ? (
                      <>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {row.shopCount || 0} Shops · {row.productCount || 0} Products · {row.serviceCount || 0} Services · {row.adsCount || 0} Ads
                        </p>
                        <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                          Sales: {formatCurrency(row.totalRevenue || 0)}{" "}
                          <span className="font-medium text-slate-500">
                            ({row.orderCount || 0} orders · {row.bookingCount || 0} bookings)
                          </span>
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {row.orderCount || 0} Orders · {row.bookingCount || 0} Service Bookings
                        </p>
                        <p className="font-extrabold text-emerald-700 dark:text-emerald-400">
                          Total Spent: {formatCurrency(row.totalSpent || 0)}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
