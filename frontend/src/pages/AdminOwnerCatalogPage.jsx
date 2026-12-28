import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Package,
  Search,
  Store,
  Trash2,
  Wrench,
} from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../api/client";
import { Loader } from "../components/Loader";
import { formatCurrency } from "../utils/currency";
import { getImageUrl } from "../utils/imageUrl";
import { VerifiedBadge } from "../utils/verification";
import AdminResourceInspectorModal from "../components/admin/AdminResourceInspectorModal";
import BangladeshPhoneInput from "../components/BangladeshPhoneInput";

const STATUS_BADGE = {
  active: "bg-emerald-100 text-emerald-800 border-emerald-200",
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  banned: "bg-rose-100 text-rose-800 border-rose-200",
  suspended: "bg-orange-100 text-orange-800 border-orange-200",
  rejected: "bg-slate-200 text-slate-700 border-slate-300",
};

function StatusBadge({ status, remainingBanDays }) {
  const s = String(status || "active").toLowerCase();
  const labels = {
    active: "Active",
    pending: "Under Review",
    banned: remainingBanDays > 0 ? `Banned · ${remainingBanDays}d left` : "Banned (14d)",
    suspended: "Suspended",
    rejected: "Rejected",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
        STATUS_BADGE[s] || "bg-slate-100 text-slate-700"
      }`}
    >
      {s === "banned" && <Clock size={10} />}
      {labels[s] || s}
    </span>
  );
}

export default function AdminOwnerCatalogPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const initialSection = searchParams.get("section") || "all";
  const [section, setSection] = useState(
    ["all", "shops", "products", "services", "banned"].includes(initialSection)
      ? initialSection
      : "all"
  );
  const [searchQ, setSearchQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [dossier, setDossier] = useState(null);
  const [busyId, setBusyId] = useState("");
  const [inspectTarget, setInspectTarget] = useState(null);
  const [editingResource, setEditingResource] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/admin/owners/${id}`);
      setDossier(data);
    } catch (err) {
      toast.error(err.message || "Could not load owner catalog");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const switchSection = (next) => {
    setSection(next);
    setSearchParams((prev) => {
      const n = new URLSearchParams(prev);
      if (next === "all") n.delete("section");
      else n.set("section", next);
      return n;
    });
  };

  async function handleModerate(kind, itemId, status, askReason = false) {
    let moderationNote;
    if (askReason) {
      moderationNote = window.prompt(
        "Optional ban reason (item will stay pending removal for 14 days before permanent delete):",
        ""
      );
      if (moderationNote === null) return;
    }
    setBusyId(itemId);
    try {
      await api.patch(`/admin/moderation/${kind}/${itemId}`, {
        status,
        ...(moderationNote !== undefined ? { moderationNote } : {}),
      });
      toast.success(
        status === "banned"
          ? `${kind} banned (14-day pending retention before auto-delete)`
          : `${kind} status updated to ${status}`
      );
      if (inspectTarget?.item?._id === itemId) setInspectTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadData();
    } catch (err) {
      toast.error(err.message || "Update failed");
    } finally {
      setBusyId("");
    }
  }

  function startEdit(kind, item) {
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
          status: item.status || "active",
        },
      });
    } else {
      setEditingResource({
        kind,
        id: item._id,
        values: {
          name: item.name || "",
          description: item.description || "",
          price: item.price ?? 0,
          status: item.status || "active",
        },
      });
    }
  }

  async function saveEdit(e) {
    e.preventDefault();
    if (!editingResource) return;
    setBusyId(editingResource.id);
    try {
      await api.patch(
        `/admin/resources/${editingResource.kind}/${editingResource.id}`,
        editingResource.values
      );
      toast.success(`${editingResource.kind} updated`);
      setEditingResource(null);
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadData();
    } catch (err) {
      toast.error(err.message || "Failed to update");
    } finally {
      setBusyId("");
    }
  }

  async function handleRemove(kind, itemId, label) {
    if (
      !window.confirm(
        `Remove "${label}" permanently now?${kind === "shop" ? " This also removes products and services in this shop." : ""}`
      )
    ) {
      return;
    }
    setBusyId(itemId);
    try {
      await api.delete(`/admin/resources/${kind}/${itemId}`);
      toast.success(`${kind} permanently removed`);
      if (inspectTarget?.item?._id === itemId) setInspectTarget(null);
      if (editingResource?.id === itemId) setEditingResource(null);
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      await loadData();
    } catch (err) {
      toast.error(err.message || "Remove failed");
    } finally {
      setBusyId("");
    }
  }

  const owner = dossier?.owner;
  const q = searchQ.trim().toLowerCase();

  const shops = useMemo(
    () =>
      (dossier?.shops || []).filter((s) => {
        if (section === "banned" && s.status !== "banned") return false;
        if (!q) return true;
        return (
          String(s.name || "").toLowerCase().includes(q) ||
          String(s.area || "").toLowerCase().includes(q)
        );
      }),
    [dossier?.shops, section, q]
  );

  const products = useMemo(
    () =>
      (dossier?.products || []).filter((p) => {
        if (section === "banned" && p.status !== "banned") return false;
        if (!q) return true;
        return (
          String(p.name || "").toLowerCase().includes(q) ||
          String(p.shop?.name || "").toLowerCase().includes(q)
        );
      }),
    [dossier?.products, section, q]
  );

  const services = useMemo(
    () =>
      (dossier?.services || []).filter((sv) => {
        if (section === "banned" && sv.status !== "banned") return false;
        if (!q) return true;
        return (
          String(sv.name || "").toLowerCase().includes(q) ||
          String(sv.shop?.name || "").toLowerCase().includes(q)
        );
      }),
    [dossier?.services, section, q]
  );

  const bannedCount =
    (dossier?.shops || []).filter((s) => s.status === "banned").length +
    (dossier?.products || []).filter((p) => p.status === "banned").length +
    (dossier?.services || []).filter((s) => s.status === "banned").length;

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <Loader />
      </div>
    );
  }

  if (!owner) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center space-y-4">
        <p className="text-lg font-bold text-rose-600">Owner catalog not found.</p>
        <Link to="/dashboard?tab=owners" className="btn rounded-full bg-forest text-white border-0">
          ← Back to Shop Owners
        </Link>
      </div>
    );
  }

  const showShops = section === "all" || section === "shops" || section === "banned";
  const showProducts = section === "all" || section === "products" || section === "banned";
  const showServices = section === "all" || section === "services" || section === "banned";

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-6 lg:px-8 lg:py-8 space-y-5">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/admin/inspect/owner/${id}`}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-forest shadow-2xs hover:bg-slate-50"
        >
          <ArrowLeft size={15} /> Back to {owner.name}&apos;s Inspect Profile
        </Link>
      </div>

      {/* Header */}
      <section className="rounded-3xl bg-forest p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black">{owner.name}&apos;s Shops, Products &amp; Services</h1>
              {owner.isVerified && <VerifiedBadge size={18} />}
              {owner.uid && (
                <span className="rounded-full bg-white/15 px-3 py-0.5 font-mono text-xs font-bold text-lime">
                  {owner.uid}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-white/75">
              Update, Ban (14-day pending retention before auto-delete), Unban, or Remove any Shop, Product, or Service.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-xl bg-white/15 px-3 py-1.5">{dossier.shops?.length || 0} Shops</span>
            <span className="rounded-xl bg-white/15 px-3 py-1.5">{dossier.products?.length || 0} Products</span>
            <span className="rounded-xl bg-white/15 px-3 py-1.5">{dossier.services?.length || 0} Services</span>
          </div>
        </div>
      </section>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 rounded-2xl bg-white p-3.5 sm:p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            ["all", "All Items"],
            ["shops", `Shops (${dossier.shops?.length || 0})`],
            ["products", `Products (${dossier.products?.length || 0})`],
            ["services", `Services (${dossier.services?.length || 0})`],
            ["banned", `Banned 14d Queue (${bannedCount})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => switchSection(key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                section === key
                  ? key === "banned"
                    ? "bg-rose-600 text-white"
                    : "bg-forest text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Filter shops, products, services..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs focus:border-forest focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Inline Edit Form */}
      {editingResource && (
        <form onSubmit={saveEdit} className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-sm font-extrabold text-forest capitalize">Edit {editingResource.kind}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <input
              className="input input-sm input-bordered rounded-xl"
              placeholder="Name"
              value={editingResource.values.name}
              onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, name: e.target.value } }))}
              required
            />
            {editingResource.kind !== "shop" && (
              <input
                type="number"
                className="input input-sm input-bordered rounded-xl"
                placeholder="Price"
                value={editingResource.values.price}
                onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, price: e.target.value } }))}
              />
            )}
            {editingResource.kind === "product" && (
              <>
                <input
                  type="number"
                  className="input input-sm input-bordered rounded-xl"
                  placeholder="Discount Price"
                  value={editingResource.values.discountPrice}
                  onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, discountPrice: e.target.value } }))}
                />
                <input
                  type="number"
                  className="input input-sm input-bordered rounded-xl"
                  placeholder="Stock"
                  value={editingResource.values.stock}
                  onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, stock: e.target.value } }))}
                />
              </>
            )}
            {editingResource.kind === "shop" && (
              <>
                <BangladeshPhoneInput
                  size="sm"
                  value={editingResource.values.phone || ""}
                  onChange={(val) => setEditingResource((r) => ({ ...r, values: { ...r.values, phone: val } }))}
                  placeholder=""
                />
                <input
                  className="input input-sm input-bordered rounded-xl"
                  placeholder="Area"
                  value={editingResource.values.area}
                  onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, area: e.target.value } }))}
                />
              </>
            )}
            <select
              className="select select-sm select-bordered rounded-xl"
              value={editingResource.values.status}
              onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, status: e.target.value } }))}
            >
              <option value="active">Active</option>
              <option value="pending">Under Review</option>
              <option value="banned">Banned (14d Pending)</option>
              <option value="rejected">Rejected</option>
            </select>
            <textarea
              className="textarea textarea-bordered rounded-xl sm:col-span-2 lg:col-span-3"
              rows={2}
              placeholder="Description"
              value={editingResource.values.description}
              onChange={(e) => setEditingResource((r) => ({ ...r, values: { ...r.values, description: e.target.value } }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingResource(null)} className="btn btn-xs btn-ghost">
              Cancel
            </button>
            <button type="submit" disabled={busyId === editingResource.id} className="btn btn-xs rounded-xl bg-forest text-white border-0">
              Save Updates
            </button>
          </div>
        </form>
      )}

      {/* SHOPS LIST */}
      {showShops && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
            <Store size={17} /> Shops ({shops.length})
          </h2>
          {shops.length ? (
            shops.map((s) => (
              <div
                key={s._id}
                onClick={() => setInspectTarget({ kind: "shop", item: { ...s, owner } })}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs cursor-pointer hover:border-forest/40 hover:bg-emerald-50/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {s.logo ? (
                    <img src={getImageUrl(s.logo)} alt="" className="h-12 w-12 rounded-xl object-cover border" />
                  ) : (
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-forest">
                      <Store size={18} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-forest">{s.name}</span>
                      <StatusBadge status={s.status} remainingBanDays={s.remainingBanDays} />
                    </div>
                    <p className="text-slate-500 mt-0.5 truncate">
                      {s.shopType} · {[s.area, s.subDistrict, s.district].filter(Boolean).join(", ")} · {s.products?.length || 0} products / {s.services?.length || 0} services
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setInspectTarget({ kind: "shop", item: { ...s, owner } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> Inspect</button>
                  <button type="button" onClick={() => startEdit("shop", s)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Update</button>
                  {s.status !== "active" ? (
                    <button type="button" disabled={busyId === s._id} onClick={() => handleModerate("shop", s._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"><CheckCircle2 size={12} /> Unban / Approve</button>
                  ) : (
                    <button type="button" disabled={busyId === s._id} onClick={() => handleModerate("shop", s._id, "banned", true)} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0"><Ban size={12} /> Ban (14d)</button>
                  )}
                  <button type="button" disabled={busyId === s._id} onClick={() => handleRemove("shop", s._id, s.name)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={12} /> Remove</button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-slate-400">No matching shops.</p>
          )}
        </section>
      )}

      {/* PRODUCTS LIST */}
      {showProducts && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
            <Package size={17} /> Products ({products.length})
          </h2>
          {products.length ? (
            products.map((p) => (
              <div
                key={p._id}
                onClick={() => setInspectTarget({ kind: "product", item: { ...p, owner } })}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs cursor-pointer hover:border-forest/40 hover:bg-emerald-50/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {p.images?.[0] ? (
                    <img src={getImageUrl(p.images[0])} alt="" className="h-12 w-12 rounded-xl object-cover border" />
                  ) : (
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-slate-100 text-forest">
                      <Package size={18} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-forest">{p.name}</span>
                      <StatusBadge status={p.status} remainingBanDays={p.remainingBanDays} />
                    </div>
                    <p className="text-slate-500 mt-0.5 truncate">
                      Shop: {p.shop?.name || "—"} · {formatCurrency(p.discountPrice || p.price)} · Stock: {p.stock}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setInspectTarget({ kind: "product", item: { ...p, owner } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> Inspect</button>
                  <button type="button" onClick={() => startEdit("product", p)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Update</button>
                  {p.status !== "active" ? (
                    <button type="button" disabled={busyId === p._id} onClick={() => handleModerate("product", p._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"><CheckCircle2 size={12} /> Unban / Approve</button>
                  ) : (
                    <button type="button" disabled={busyId === p._id} onClick={() => handleModerate("product", p._id, "banned", true)} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0"><Ban size={12} /> Ban (14d)</button>
                  )}
                  <button type="button" disabled={busyId === p._id} onClick={() => handleRemove("product", p._id, p.name)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={12} /> Remove</button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-slate-400">No matching products.</p>
          )}
        </section>
      )}

      {/* SERVICES LIST */}
      {showServices && (
        <section className="rounded-3xl bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-forest flex items-center gap-2">
            <Wrench size={17} /> Services ({services.length})
          </h2>
          {services.length ? (
            services.map((sv) => (
              <div
                key={sv._id}
                onClick={() => setInspectTarget({ kind: "service", item: { ...sv, owner } })}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3.5 text-xs cursor-pointer hover:border-forest/40 hover:bg-emerald-50/30"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {sv.images?.[0] ? (
                    <img src={getImageUrl(sv.images[0])} alt="" className="h-12 w-12 rounded-xl object-cover border" />
                  ) : (
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-sky-50 text-sky-700">
                      <Wrench size={18} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-forest">{sv.name}</span>
                      <StatusBadge status={sv.status} remainingBanDays={sv.remainingBanDays} />
                    </div>
                    <p className="text-slate-500 mt-0.5 truncate">
                      Shop: {sv.shop?.name || "—"} · {sv.isNegotiable ? "Negotiable" : formatCurrency(sv.price)} · Bookings: {sv.bookingCount || 0}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button type="button" onClick={() => setInspectTarget({ kind: "service", item: { ...sv, owner } })} className="btn btn-xs rounded-xl bg-forest text-white border-0"><Eye size={12} /> Inspect</button>
                  <button type="button" onClick={() => startEdit("service", sv)} className="btn btn-xs rounded-xl bg-slate-100 text-forest border-0"><Edit3 size={12} /> Update</button>
                  {sv.status !== "active" ? (
                    <button type="button" disabled={busyId === sv._id} onClick={() => handleModerate("service", sv._id, "active")} className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"><CheckCircle2 size={12} /> Unban / Approve</button>
                  ) : (
                    <button type="button" disabled={busyId === sv._id} onClick={() => handleModerate("service", sv._id, "banned", true)} className="btn btn-xs rounded-xl bg-rose-600 text-white border-0"><Ban size={12} /> Ban (14d)</button>
                  )}
                  <button type="button" disabled={busyId === sv._id} onClick={() => handleRemove("service", sv._id, sv.name)} className="btn btn-xs btn-ghost text-rose-600"><Trash2 size={12} /> Remove</button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-slate-400">No matching services.</p>
          )}
        </section>
      )}

      <AdminResourceInspectorModal
        open={Boolean(inspectTarget)}
        kind={inspectTarget?.kind}
        item={inspectTarget?.item}
        busy={busyId === inspectTarget?.item?._id}
        onClose={() => setInspectTarget(null)}
        onApprove={() => handleModerate(inspectTarget.kind, inspectTarget.item._id, "active")}
        onReject={() => handleModerate(inspectTarget.kind, inspectTarget.item._id, "rejected")}
        onBan={() => handleModerate(inspectTarget.kind, inspectTarget.item._id, "banned", true)}
        onEdit={() => {
          const { kind, item } = inspectTarget;
          setInspectTarget(null);
          startEdit(kind, item);
        }}
        onRemove={() =>
          handleRemove(
            inspectTarget.kind,
            inspectTarget.item._id,
            inspectTarget.item.name || inspectTarget.kind
          )
        }
      />
    </div>
  );
}
