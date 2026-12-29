import { useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Image as ImageIcon,
  PenLine,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useQueryClient } from "@tanstack/react-query";
import api from "../../api/client";
import { useCollection } from "../../hooks/useApi";
import { getImageUrl } from "../../utils/imageUrl";
import { Loader } from "../Loader";

const NO_FAVICON_HOSTS = new Set([
  "deliverytiger.com.bd",
  "www.deliverytiger.com.bd",
  "bangladeshpost.gov.bd",
  "www.bangladeshpost.gov.bd",
]);

function getDomainFavicon(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (NO_FAVICON_HOSTS.has(host)) return "";
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
  } catch {
    return "";
  }
}

export default function AdminDeliveryPartnersSection() {
  const queryClient = useQueryClient();
  const query = useCollection("/delivery-partners", { includeInactive: "true" });
  const partners = query.data?.items || [];

  const [name, setName] = useState("");
  const [portalUrl, setPortalUrl] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("Nationwide COD");
  const [hotline, setHotline] = useState("");
  const [tagline, setTagline] = useState("");
  const [featuresText, setFeaturesText] = useState("");
  const [logo, setLogo] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [editForm, setEditForm] = useState({
    name: "",
    portalUrl: "",
    url: "",
    category: "",
    hotline: "",
    shortCode: "",
    tagline: "",
    featuresText: "",
    logo: "",
    isActive: true,
  });
  const [uploadingEditLogo, setUploadingEditLogo] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const fileRef = useRef(null);
  const editFileRef = useRef(null);

  async function refreshPartners() {
    await queryClient.invalidateQueries({ queryKey: ["/delivery-partners"] });
  }

  async function uploadLogoFile(file) {
    const formData = new FormData();
    formData.append("image", file);
    const { data } = await api.post("/uploads/image?folder=shops", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data?.url || data?.filename || "";
  }

  async function handleLogoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const uploaded = await uploadLogoFile(file);
      if (uploaded) {
        setLogo(uploaded);
        toast.success("Logo uploaded");
      }
    } catch (err) {
      toast.error(err.message || "Could not upload logo");
    } finally {
      setUploadingLogo(false);
      if (e.target) e.target.value = "";
    }
  }

  async function handleEditLogoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingEditLogo(true);
    try {
      const uploaded = await uploadLogoFile(file);
      if (uploaded) {
        setEditForm((prev) => ({ ...prev, logo: uploaded }));
        toast.success("Logo uploaded");
      }
    } catch (err) {
      toast.error(err.message || "Could not upload logo");
    } finally {
      setUploadingEditLogo(false);
      if (e.target) e.target.value = "";
    }
  }

  function startEditPartner(partner) {
    setEditingId(partner._id);
    setEditForm({
      name: partner.name || "",
      portalUrl: partner.portalUrl || partner.url || "",
      url: partner.url || "",
      category: partner.category || "Nationwide COD",
      hotline: partner.hotline || "",
      shortCode: partner.shortCode || "",
      tagline: partner.tagline || "",
      featuresText: Array.isArray(partner.features) ? partner.features.join(", ") : "",
      logo: partner.logo || "",
      isActive: partner.isActive !== false,
    });
  }

  function cancelEditPartner() {
    setEditingId("");
  }

  async function handleSaveEditPartner(e) {
    e.preventDefault();
    if (!editingId) return;
    if (!editForm.name.trim() || (!editForm.portalUrl.trim() && !editForm.url.trim())) {
      toast.error("Provide delivery website name and URL");
      return;
    }
    setSavingEdit(true);
    try {
      const { data } = await api.patch(`/delivery-partners/${editingId}`, {
        name: editForm.name.trim(),
        portalUrl: editForm.portalUrl.trim() || editForm.url.trim(),
        url: editForm.url.trim() || editForm.portalUrl.trim(),
        category: editForm.category.trim() || "Nationwide COD",
        hotline: editForm.hotline.trim(),
        shortCode: editForm.shortCode.trim(),
        tagline: editForm.tagline.trim(),
        features: editForm.featuresText.trim(),
        logo: editForm.logo.trim(),
        isActive: Boolean(editForm.isActive),
      });
      await refreshPartners();
      toast.success(data?.message || "Delivery website updated");
      setEditingId("");
    } catch (err) {
      toast.error(err.message || "Failed to update delivery website");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleAddPartner(e) {
    e.preventDefault();
    if (!name.trim() || (!portalUrl.trim() && !url.trim())) {
      toast.error("Provide delivery website name and URL");
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post("/delivery-partners", {
        name: name.trim(),
        portalUrl: (portalUrl.trim() || url.trim()),
        url: (url.trim() || portalUrl.trim()),
        category: category.trim() || "Nationwide COD",
        hotline: hotline.trim(),
        tagline: tagline.trim(),
        features: featuresText.trim(),
        logo: logo.trim(),
      });
      await refreshPartners();
      toast.success(data?.message || "Delivery website added for shop owners");
      setName("");
      setPortalUrl("");
      setUrl("");
      setCategory("Nationwide COD");
      setHotline("");
      setTagline("");
      setFeaturesText("");
      setLogo("");
    } catch (err) {
      toast.error(err.message || "Failed to add delivery website");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(partner) {
    setBusyId(partner._id);
    try {
      await api.patch(`/delivery-partners/${partner._id}`, {
        isActive: !partner.isActive,
      });
      await refreshPartners();
      toast.success(partner.isActive ? `${partner.name} hidden from owners` : `${partner.name} enabled for owners`);
    } catch (err) {
      toast.error(err.message || "Failed to update status");
    } finally {
      setBusyId("");
    }
  }

  async function handleDeletePartner(partner) {
    if (!window.confirm(`Remove "${partner.name}" from delivery websites? Shop owners will no longer see it.`)) {
      return;
    }
    setBusyId(partner._id);
    try {
      await api.delete(`/delivery-partners/${partner._id}`);
      await refreshPartners();
      toast.success(`${partner.name} removed`);
    } catch (err) {
      toast.error(err.message || "Failed to remove delivery website");
    } finally {
      setBusyId("");
    }
  }

  async function handleRestoreDefaults() {
    setRestoring(true);
    try {
      const { data } = await api.post("/delivery-partners/restore-defaults");
      await refreshPartners();
      toast.success(data?.message || "Default delivery websites checked");
    } catch (err) {
      toast.error(err.message || "Could not restore default couriers");
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header + Add Delivery Website Form */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
              <Truck size={14} /> Admin Delivery Directory Control
            </p>
            <h2 className="mt-1 text-lg sm:text-xl font-black text-forest dark:text-white">
              Manage Shop Owner Delivery Websites
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Websites added here automatically appear in every Shop Owner&apos;s Delivery sidebar so they can dispatch product orders.
            </p>
          </div>

          <button
            type="button"
            disabled={restoring}
            onClick={handleRestoreDefaults}
            className="btn btn-xs sm:btn-sm rounded-full border border-forest/20 bg-emerald-50 text-forest hover:bg-forest hover:text-white"
          >
            <RotateCcw size={13} />
            <span>{restoring ? "Checking…" : "Add Popular BD Couriers"}</span>
          </button>
        </div>

        <form onSubmit={handleAddPartner} className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Delivery Website Name *</span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Steadfast Courier"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <label className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Send Parcel / Merchant Portal URL *</span>
            <input
              required
              type="url"
              value={portalUrl}
              onChange={(e) => setPortalUrl(e.target.value)}
              placeholder="https://steadfast.com.bd/user/login"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <label className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Main Website URL (Optional)</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://www.steadfast.com.bd/"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <label className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Category / Service Type</span>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Nationwide COD / Same-Day"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <label className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Hotline / Contact (Optional)</span>
            <input
              type="text"
              value={hotline}
              onChange={(e) => setHotline(e.target.value)}
              placeholder="e.g. 09678-045045"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <div className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Logo URL or Upload (Optional)</span>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={logo}
                onChange={(e) => setLogo(e.target.value)}
                placeholder="https://... or upload"
                className="input input-bordered input-sm min-w-0 flex-1 rounded-xl bg-slate-50 text-xs"
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => fileRef.current?.click()}
                className="btn btn-sm rounded-xl border border-slate-200 bg-white px-2.5 text-forest"
                title="Upload logo image"
              >
                {uploadingLogo ? <span className="loading loading-spinner loading-xs" /> : <ImageIcon size={14} />}
              </button>
            </div>
          </div>

          <label className="form-control gap-1 sm:col-span-2">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Short Info / Description</span>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fast doorstep COD & parcel pickup across 64 districts"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <label className="form-control gap-1">
            <span className="text-xs font-bold text-forest dark:text-slate-200">Highlights (Comma separated)</span>
            <input
              type="text"
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              placeholder="64 Districts, 24h COD, Live Tracking"
              className="input input-bordered input-sm rounded-xl bg-slate-50 text-xs"
            />
          </label>

          <div className="sm:col-span-2 lg:col-span-3 flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving || uploadingLogo}
              className="btn btn-sm rounded-xl border-0 bg-forest px-6 text-white hover:bg-forest/90"
            >
              <Plus size={15} />
              <span>{saving ? "Adding…" : "Add Delivery Website"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Configured Delivery Websites List */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base sm:text-lg font-extrabold text-forest dark:text-white">
            Active &amp; Saved Delivery Websites ({partners.length})
          </h3>
          <span className="text-xs text-slate-500">
            Shop Owners see all <strong>Active</strong> delivery websites immediately.
          </span>
        </div>

        {query.isLoading ? (
          <Loader />
        ) : partners.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">
            <Truck size={28} className="mx-auto text-slate-400" />
            <p className="mt-2 text-sm font-bold text-forest">No delivery websites configured</p>
            <p className="mt-1 text-xs text-slate-500">
              Add a delivery platform above or click &ldquo;Add Popular BD Couriers&rdquo; so Shop Owners can send product deliveries.
            </p>
          </div>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2">
            {partners.map((p) => {
              const isEditing = editingId === p._id;
              const favicon = p.logo ? getImageUrl(p.logo) : getDomainFavicon(p.url || p.portalUrl);

              if (isEditing) {
                return (
                  <form
                    key={p._id}
                    onSubmit={handleSaveEditPartner}
                    className="sm:col-span-2 rounded-2xl border-2 border-forest/25 bg-emerald-50/40 p-4 shadow-sm space-y-3 dark:border-emerald-700/40 dark:bg-slate-800/70"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-emerald-200/70 pb-2 dark:border-slate-700">
                      <h4 className="flex items-center gap-1.5 text-sm font-extrabold text-forest dark:text-lime">
                        <PenLine size={14} /> Edit Delivery Website: {p.name}
                      </h4>
                      <button
                        type="button"
                        onClick={cancelEditPartner}
                        className="btn btn-xs btn-ghost rounded-full text-slate-500"
                        aria-label="Cancel edit"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Delivery Website Name *</span>
                        <input
                          required
                          type="text"
                          value={editForm.name}
                          onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <label className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Send Parcel / Merchant Portal URL *</span>
                        <input
                          required
                          type="url"
                          value={editForm.portalUrl}
                          onChange={(e) => setEditForm((f) => ({ ...f, portalUrl: e.target.value }))}
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <label className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Main Website URL</span>
                        <input
                          type="url"
                          value={editForm.url}
                          onChange={(e) => setEditForm((f) => ({ ...f, url: e.target.value }))}
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <label className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Category / Service Type</span>
                        <input
                          type="text"
                          value={editForm.category}
                          onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <label className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Hotline / Contact</span>
                        <input
                          type="text"
                          value={editForm.hotline}
                          onChange={(e) => setEditForm((f) => ({ ...f, hotline: e.target.value }))}
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <div className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Logo URL or Upload</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editForm.logo}
                            onChange={(e) => setEditForm((f) => ({ ...f, logo: e.target.value }))}
                            placeholder="https://... or upload"
                            className="input input-bordered input-sm min-w-0 flex-1 rounded-xl bg-white text-xs"
                          />
                          <input
                            ref={editFileRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif"
                            onChange={handleEditLogoUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingEditLogo}
                            onClick={() => editFileRef.current?.click()}
                            className="btn btn-sm rounded-xl border border-slate-200 bg-white px-2.5 text-forest"
                            title="Upload logo image"
                          >
                            {uploadingEditLogo ? (
                              <span className="loading loading-spinner loading-xs" />
                            ) : (
                              <ImageIcon size={14} />
                            )}
                          </button>
                        </div>
                      </div>

                      <label className="form-control gap-1 sm:col-span-2">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Short Info / Description</span>
                        <input
                          type="text"
                          value={editForm.tagline}
                          onChange={(e) => setEditForm((f) => ({ ...f, tagline: e.target.value }))}
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <label className="form-control gap-1">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Short Code (Badge)</span>
                        <input
                          type="text"
                          maxLength={6}
                          value={editForm.shortCode}
                          onChange={(e) => setEditForm((f) => ({ ...f, shortCode: e.target.value.toUpperCase() }))}
                          placeholder="e.g. SF"
                          className="input input-bordered input-sm rounded-xl bg-white text-xs uppercase"
                        />
                      </label>

                      <label className="form-control gap-1 sm:col-span-2">
                        <span className="text-[11px] font-bold text-forest dark:text-slate-200">Highlights (Comma separated)</span>
                        <input
                          type="text"
                          value={editForm.featuresText}
                          onChange={(e) => setEditForm((f) => ({ ...f, featuresText: e.target.value }))}
                          placeholder="64 Districts, 24h COD, Live Tracking"
                          className="input input-bordered input-sm rounded-xl bg-white text-xs"
                        />
                      </label>

                      <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-white px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editForm.isActive}
                          onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
                          className="checkbox checkbox-xs checkbox-success"
                        />
                        <span className="text-xs font-bold text-forest">Visible to Shop Owners</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-emerald-200/60 pt-2.5 dark:border-slate-700">
                      <button
                        type="button"
                        onClick={cancelEditPartner}
                        className="btn btn-xs sm:btn-sm rounded-xl border border-slate-200 bg-white text-slate-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit || uploadingEditLogo}
                        className="btn btn-xs sm:btn-sm rounded-xl border-0 bg-forest px-5 text-white hover:bg-forest/90"
                      >
                        <Check size={14} />
                        <span>{savingEdit ? "Saving…" : "Update Website"}</span>
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <article
                  key={p._id}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    p.isActive
                      ? "border-emerald-200/80 bg-white shadow-2xs"
                      : "border-slate-200 bg-slate-50/70 opacity-75"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl text-sm font-black shadow-2xs ${
                            p.accent || "bg-forest text-white"
                          }`}
                        >
                          {favicon ? (
                            <img
                              src={favicon}
                              alt={p.name}
                              className="h-full w-full bg-white object-contain p-1"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <span>{p.shortCode || p.name?.slice(0, 2).toUpperCase()}</span>
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="truncate text-sm font-extrabold text-forest">{p.name}</h4>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                p.isActive
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {p.isActive ? "Visible to Owners" : "Hidden"}
                            </span>
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <ShieldCheck size={11} className="text-emerald-600" /> {p.category || "Courier"}
                            </span>
                            {p.hotline && (
                              <span className="inline-flex items-center gap-1">
                                <Phone size={10} /> {p.hotline}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </div>

                    {p.tagline && (
                      <p className="mt-2.5 text-xs text-slate-600 line-clamp-2">{p.tagline}</p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                      <a
                        href={p.portalUrl || p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline truncate max-w-full"
                      >
                        <Globe size={11} />
                        <span className="truncate">{p.portalUrl || p.url}</span>
                        <ExternalLink size={10} />
                      </a>
                    </div>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={busyId === p._id}
                      onClick={() => startEditPartner(p)}
                      className="btn btn-xs rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-forest hover:text-white"
                    >
                      <PenLine size={12} />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p._id}
                      onClick={() => handleToggleActive(p)}
                      className="btn btn-xs rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    >
                      {p.isActive ? <EyeOff size={12} /> : <Eye size={12} />}
                      <span>{p.isActive ? "Hide" : "Show"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === p._id}
                      onClick={() => handleDeletePartner(p)}
                      className="btn btn-xs rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white"
                    >
                      <Trash2 size={12} />
                      <span>Remove</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
