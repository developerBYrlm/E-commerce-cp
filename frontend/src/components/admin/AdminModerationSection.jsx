import { useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Eye,
  Megaphone,
  Package,
  Play,
  Search,
  ShieldCheck,
  Store,
  Wrench,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../../api/client";
import { formatCurrency } from "../../utils/currency";
import { getImageUrl } from "../../utils/imageUrl";
import AdminResourceInspectorModal from "./AdminResourceInspectorModal";

export default function AdminModerationSection() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [kindTab, setKindTab] = useState("all"); // "all" | "shops" | "products" | "services" | "campaigns"
  const [searchQ, setSearchQ] = useState("");
  const [data, setData] = useState({ shops: [], products: [], services: [], campaigns: [] });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [inspectTarget, setInspectTarget] = useState(null); // { kind, item }

  const loadQueue = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/moderation", {
        params: { status: statusFilter, q: searchQ.trim() || undefined },
      });
      setData(res.data || { shops: [], products: [], services: [], campaigns: [] });
    } catch (err) {
      toast.error(err.message || "Failed to load moderation queue");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadQueue, 200);
    return () => clearTimeout(t);
  }, [statusFilter, searchQ]);

  const handleDecision = async (kind, id, status) => {
    setBusyId(id);
    try {
      await api.patch(`/admin/moderation/${kind}/${id}`, { status });
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      toast.success(
        status === "active"
          ? `Approved & live on marketplace!`
          : `Status updated to ${status}`
      );
      if (inspectTarget?.item?._id === id) {
        setInspectTarget(null);
      }
      await loadQueue();
    } catch (err) {
      toast.error(err.message || "Action failed");
    } finally {
      setBusyId("");
    }
  };

  const handleRemove = async (kind, id, label) => {
    if (!window.confirm(`Remove "${label}" permanently?`)) return;
    setBusyId(id);
    try {
      await api.delete(`/admin/resources/${kind}/${id}`);
      await queryClient.invalidateQueries({ queryKey: ["/admin/stats"] });
      toast.success(`${kind} removed`);
      if (inspectTarget?.item?._id === id) {
        setInspectTarget(null);
      }
      await loadQueue();
    } catch (err) {
      toast.error(err.message || "Remove failed");
    } finally {
      setBusyId("");
    }
  };

  const totalCount =
    (data.shops?.length || 0) +
    (data.products?.length || 0) +
    (data.services?.length || 0) +
    (data.campaigns?.length || 0);

  return (
    <section className="rounded-2xl sm:rounded-3xl bg-white p-3.5 sm:p-6 shadow-sm dark:bg-slate-900 space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-extrabold text-forest dark:text-white flex items-center gap-2">
            <ShieldCheck size={20} className="text-emerald-600" />
            Marketplace Approval &amp; Moderation ({totalCount})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Click any Shop, Product, Service, or Ad to inspect its full details or watch its video before approving or banning.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            ["pending", "Under Review"],
            ["banned", "Banned"],
            ["rejected", "Rejected"],
            ["active", "Approved Live"],
            ["all", "All"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-bold transition ${
                statusFilter === key
                  ? "bg-forest text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter by Resource Type + Search */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            ["all", `All (${totalCount})`],
            ["shops", `Shops (${data.shops?.length || 0})`],
            ["products", `Products (${data.products?.length || 0})`],
            ["services", `Services (${data.services?.length || 0})`],
            ["campaigns", `Ads (${data.campaigns?.length || 0})`],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindTab(k)}
              className={`rounded-xl px-2.5 py-1 text-xs font-bold ${
                kindTab === k ? "bg-emerald-100 text-forest" : "bg-slate-50 text-slate-500"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Filter by item or owner UID..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs focus:border-forest focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-slate-400">Loading moderation queue…</div>
      ) : totalCount === 0 ? (
        <div className="rounded-2xl bg-cream/60 p-8 text-center text-sm text-slate-500">
          No {statusFilter === "all" ? "" : statusFilter} items in this queue.
        </div>
      ) : (
        <div className="space-y-5">
          {/* SHOPS */}
          {(kindTab === "all" || kindTab === "shops") && data.shops?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Store size={14} /> Shops ({data.shops.length})
              </h3>
              <div className="space-y-2">
                {data.shops.map((s) => (
                  <div
                    key={s._id}
                    onClick={() => setInspectTarget({ kind: "shop", item: s })}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {s.logo ? (
                        <img src={getImageUrl(s.logo)} alt="" className="h-11 w-11 rounded-xl object-cover border" />
                      ) : (
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 font-bold text-forest">
                          <Store size={18} />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-extrabold text-forest text-sm truncate">{s.name}</p>
                        <p className="text-slate-500 truncate">
                          Owner: {s.owner?.name} ({s.owner?.uid || s.owner?.email}) · {[s.area, s.district].filter(Boolean).join(", ")} · Status: <strong>{s.status}</strong>
                        </p>
                      </div>
                    </div>
                    <ActionButtons
                      status={s.status}
                      busy={busyId === s._id}
                      onInspect={() => setInspectTarget({ kind: "shop", item: s })}
                      onApprove={() => handleDecision("shop", s._id, "active")}
                      onReject={() => handleDecision("shop", s._id, "rejected")}
                      onBan={() => handleDecision("shop", s._id, "banned")}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PRODUCTS */}
          {(kindTab === "all" || kindTab === "products") && data.products?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Package size={14} /> Products ({data.products.length})
              </h3>
              <div className="space-y-2">
                {data.products.map((p) => (
                  <div
                    key={p._id}
                    onClick={() => setInspectTarget({ kind: "product", item: p })}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {p.images?.[0] ? (
                        <img src={getImageUrl(p.images[0])} alt="" className="h-11 w-11 rounded-xl object-cover border" />
                      ) : (
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-forest">
                          <Package size={18} />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-extrabold text-forest text-sm truncate">
                          {p.name} · {formatCurrency(p.discountPrice || p.price)}
                        </p>
                        <p className="text-slate-500 truncate">
                          Shop: {p.shop?.name || "—"} · Owner UID: {p.owner?.uid || p.owner?.email || "—"} · Status: <strong>{p.status}</strong>
                        </p>
                      </div>
                    </div>
                    <ActionButtons
                      status={p.status}
                      busy={busyId === p._id}
                      onInspect={() => setInspectTarget({ kind: "product", item: p })}
                      onApprove={() => handleDecision("product", p._id, "active")}
                      onReject={() => handleDecision("product", p._id, "rejected")}
                      onBan={() => handleDecision("product", p._id, "banned")}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SERVICES */}
          {(kindTab === "all" || kindTab === "services") && data.services?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Wrench size={14} /> Services ({data.services.length})
              </h3>
              <div className="space-y-2">
                {data.services.map((sv) => (
                  <div
                    key={sv._id}
                    onClick={() => setInspectTarget({ kind: "service", item: sv })}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {sv.images?.[0] ? (
                        <img src={getImageUrl(sv.images[0])} alt="" className="h-11 w-11 rounded-xl object-cover border" />
                      ) : (
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700">
                          <Wrench size={18} />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-extrabold text-forest text-sm truncate">
                          {sv.name} · {sv.isNegotiable ? "Negotiable" : formatCurrency(sv.price)}
                        </p>
                        <p className="text-slate-500 truncate">
                          Shop: {sv.shop?.name || "—"} · Owner UID: {sv.owner?.uid || sv.owner?.email || "—"} · Status: <strong>{sv.status}</strong>
                        </p>
                      </div>
                    </div>
                    <ActionButtons
                      status={sv.status}
                      busy={busyId === sv._id}
                      onInspect={() => setInspectTarget({ kind: "service", item: sv })}
                      onApprove={() => handleDecision("service", sv._id, "active")}
                      onReject={() => handleDecision("service", sv._id, "rejected")}
                      onBan={() => handleDecision("service", sv._id, "banned")}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CAMPAIGNS / ADS */}
          {(kindTab === "all" || kindTab === "campaigns") && data.campaigns?.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Megaphone size={14} /> Ad Campaigns ({data.campaigns.length})
              </h3>
              <div className="space-y-2">
                {data.campaigns.map((c) => (
                  <div
                    key={c._id}
                    onClick={() => setInspectTarget({ kind: "campaign", item: c })}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-3 text-xs cursor-pointer transition hover:border-forest/40 hover:bg-emerald-50/30"
                  >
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
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold text-forest text-sm truncate">
                          <span data-ad-content="true" data-no-i18n="true">{c.title}</span> · {c.target}
                        </p>
                        <p className="text-slate-500 truncate">
                          Owner: {c.owner?.name || c.shopName} ({c.owner?.uid || "—"}) · {c.days} days (৳{c.dailyBudget}/day) · {c.placementLabel || c.placement} · Status: <strong>{c.status}</strong>
                        </p>
                      </div>
                    </div>
                    <ActionButtons
                      status={c.status}
                      busy={busyId === c._id}
                      isAd
                      onInspect={() => setInspectTarget({ kind: "campaign", item: c })}
                      onApprove={() => handleDecision("campaign", c._id, "active")}
                      onReject={() => handleDecision("campaign", c._id, "rejected")}
                      onBan={() => handleDecision("campaign", c._id, "banned")}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Direct Inspect / Ad Video Preview Modal */}
      <AdminResourceInspectorModal
        open={Boolean(inspectTarget)}
        kind={inspectTarget?.kind}
        item={inspectTarget?.item}
        busy={busyId === inspectTarget?.item?._id}
        onClose={() => setInspectTarget(null)}
        onApprove={() => handleDecision(inspectTarget.kind, inspectTarget.item._id, "active")}
        onReject={() => handleDecision(inspectTarget.kind, inspectTarget.item._id, "rejected")}
        onBan={() => handleDecision(inspectTarget.kind, inspectTarget.item._id, "banned")}
        onRemove={() =>
          handleRemove(
            inspectTarget.kind,
            inspectTarget.item._id,
            inspectTarget.item.name || inspectTarget.item.title || inspectTarget.kind
          )
        }
      />
    </section>
  );
}

function ActionButtons({ status, busy, isAd = false, onInspect, onApprove, onReject, onBan }) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5 shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={onInspect}
        className="btn btn-xs rounded-xl bg-forest text-white border-0"
      >
        <Eye size={12} /> {isAd ? "View Ad" : "Inspect"}
      </button>
      {status !== "active" && (
        <button
          type="button"
          disabled={busy}
          onClick={onApprove}
          className="btn btn-xs rounded-xl bg-emerald-600 text-white border-0"
        >
          <CheckCircle2 size={12} /> Approve
        </button>
      )}
      {status === "pending" && (
        <button
          type="button"
          disabled={busy}
          onClick={onReject}
          className="btn btn-xs rounded-xl bg-slate-200 text-slate-700 border-0"
        >
          <XCircle size={12} /> Reject
        </button>
      )}
      {status !== "banned" && (
        <button
          type="button"
          disabled={busy}
          onClick={onBan}
          className="btn btn-xs rounded-xl bg-rose-600 text-white border-0"
        >
          <Ban size={12} /> Ban
        </button>
      )}
    </div>
  );
}
