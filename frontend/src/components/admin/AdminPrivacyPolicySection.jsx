import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  ExternalLink,
  FileText,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";

export default function AdminPrivacyPolicySection() {
  const queryClient = useQueryClient();
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [metaForm, setMetaForm] = useState({
    title: "Privacy Policy",
    subtitle: "",
    effectiveDate: "",
    contactEmail: "",
  });

  const [showAdd, setShowAdd] = useState(false);
  const [newSection, setNewSection] = useState({ title: "", content: "", order: "" });

  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ title: "", content: "", order: 1 });

  async function loadPolicy() {
    setLoading(true);
    try {
      const { data } = await api.get("/privacy-policy");
      const p = data?.policy;
      setPolicy(p);
      setMetaForm({
        title: p?.title || "Privacy Policy",
        subtitle: p?.subtitle || "",
        effectiveDate: p?.effectiveDate || "",
        contactEmail: p?.contactEmail || "",
      });
    } catch (err) {
      toast.error(err.message || "Failed to load privacy policy");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPolicy();
  }, []);

  function syncCache(updatedPolicy) {
    setPolicy(updatedPolicy);
    queryClient.setQueryData(["/privacy-policy", {}], { policy: updatedPolicy });
    queryClient.invalidateQueries({ queryKey: ["/privacy-policy"] });
  }

  async function handleSaveMeta(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch("/privacy-policy", metaForm);
      syncCache(data.policy);
      toast.success("Privacy policy header saved");
    } catch (err) {
      toast.error(err.message || "Failed to update policy details");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddSection(e) {
    e.preventDefault();
    if (!newSection.title.trim() || !newSection.content.trim()) {
      toast.error("Both section title and content are required");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: newSection.title.trim(),
        content: newSection.content.trim(),
        ...(newSection.order ? { order: Number(newSection.order) } : {}),
      };
      const { data } = await api.post("/privacy-policy/sections", payload);
      syncCache(data.policy);
      setNewSection({ title: "", content: "", order: "" });
      setShowAdd(false);
      toast.success("Privacy policy section added");
    } catch (err) {
      toast.error(err.message || "Failed to add section");
    } finally {
      setSaving(false);
    }
  }

  function startEdit(sec) {
    setEditingId(sec._id);
    setEditForm({
      title: sec.title || "",
      content: sec.content || "",
      order: Number(sec.order || 1),
    });
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingId) return;
    setSaving(true);
    try {
      const { data } = await api.patch(`/privacy-policy/sections/${editingId}`, {
        title: editForm.title.trim(),
        content: editForm.content.trim(),
        order: Number(editForm.order || 1),
      });
      syncCache(data.policy);
      setEditingId(null);
      toast.success("Privacy policy section updated");
    } catch (err) {
      toast.error(err.message || "Failed to update section");
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(sec, direction) {
    const sections = [...(policy?.sections || [])].sort(
      (a, b) => Number(a.order || 0) - Number(b.order || 0)
    );
    const idx = sections.findIndex((s) => String(s._id) === String(sec._id));
    const swapIdx = idx + direction;
    if (idx === -1 || swapIdx < 0 || swapIdx >= sections.length) return;
    const neighbor = sections[swapIdx];

    const newOrderA = swapIdx + 1;
    const newOrderB = idx + 1;
    setSaving(true);
    try {
      await api.patch(`/privacy-policy/sections/${sec._id}`, { order: newOrderA });
      const { data } = await api.patch(`/privacy-policy/sections/${neighbor._id}`, { order: newOrderB });
      syncCache(data.policy);
      toast.success("Section order updated");
    } catch (err) {
      toast.error(err.message || "Failed to reorder section");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(sec) {
    if (!window.confirm(`Remove "${sec.title}" from the Privacy Policy?`)) return;
    setSaving(true);
    try {
      const { data } = await api.delete(`/privacy-policy/sections/${sec._id}`);
      syncCache(data.policy);
      if (editingId === sec._id) setEditingId(null);
      toast.success("Privacy policy section removed");
    } catch (err) {
      toast.error(err.message || "Failed to remove section");
    } finally {
      setSaving(false);
    }
  }

  const sections = [...(policy?.sections || [])].sort(
    (a, b) => Number(a.order || 0) - Number(b.order || 0)
  );

  return (
    <section className="space-y-5 rounded-2xl sm:rounded-3xl bg-white p-3.5 sm:p-6 shadow-sm dark:bg-slate-900">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-forest dark:text-white">
            <FileText size={19} className="text-emerald-600" />
            Privacy Policy Manager ({sections.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Add, edit, reorder, or remove Privacy Policy sections shown publicly at /privacy-policy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm rounded-full border border-slate-200 bg-white text-forest hover:bg-emerald-50"
          >
            <ExternalLink size={14} /> Preview Page
          </Link>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="btn btn-sm rounded-full border-0 bg-forest text-white"
          >
            {showAdd ? <X size={15} /> : <Plus size={15} />}
            {showAdd ? "Close Form" : "Add Section"}
          </button>
        </div>
      </div>

      {/* Policy Header Metadata Form */}
      <form
        onSubmit={handleSaveMeta}
        className="grid gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-800/50"
      >
        <div className="sm:col-span-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-forest dark:text-lime">
            Policy Header Details
          </h3>
          <button
            type="submit"
            disabled={saving}
            className="btn btn-xs rounded-xl border-0 bg-forest text-white"
          >
            <Save size={12} /> Save Header
          </button>
        </div>
        <label className="form-control gap-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Page Title</span>
          <input
            type="text"
            required
            value={metaForm.title}
            onChange={(e) => setMetaForm((f) => ({ ...f, title: e.target.value }))}
            className="input input-sm input-bordered rounded-xl bg-white dark:bg-slate-900"
          />
        </label>
        <label className="form-control gap-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Effective Date</span>
          <input
            type="text"
            value={metaForm.effectiveDate}
            onChange={(e) => setMetaForm((f) => ({ ...f, effectiveDate: e.target.value }))}
            placeholder="e.g. 25 December 2026"
            className="input input-sm input-bordered rounded-xl bg-white dark:bg-slate-900"
          />
        </label>
        <label className="form-control gap-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Contact Email</span>
          <input
            type="email"
            value={metaForm.contactEmail}
            onChange={(e) => setMetaForm((f) => ({ ...f, contactEmail: e.target.value }))}
            placeholder="support@domain.com"
            className="input input-sm input-bordered rounded-xl bg-white dark:bg-slate-900"
          />
        </label>
        <label className="form-control gap-1">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Subtitle</span>
          <input
            type="text"
            value={metaForm.subtitle}
            onChange={(e) => setMetaForm((f) => ({ ...f, subtitle: e.target.value }))}
            className="input input-sm input-bordered rounded-xl bg-white dark:bg-slate-900"
          />
        </label>
      </form>

      {/* Add New Section Form */}
      {showAdd && (
        <form
          onSubmit={handleAddSection}
          className="grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:grid-cols-[1fr_110px]"
        >
          <div className="sm:col-span-2">
            <h3 className="text-sm font-extrabold text-forest">Add New Privacy Policy Section</h3>
          </div>
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-slate-600">Section Title *</span>
            <input
              type="text"
              required
              value={newSection.title}
              onChange={(e) => setNewSection((s) => ({ ...s, title: e.target.value }))}
              placeholder="e.g. Third-Party Services"
              className="input input-sm input-bordered rounded-xl bg-white"
            />
          </label>
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-slate-600">Order</span>
            <input
              type="number"
              min={1}
              value={newSection.order}
              onChange={(e) => setNewSection((s) => ({ ...s, order: e.target.value }))}
              placeholder={String(sections.length + 1)}
              className="input input-sm input-bordered rounded-xl bg-white"
            />
          </label>
          <label className="form-control gap-1 sm:col-span-2">
            <span className="text-xs font-bold text-slate-600">Section Content *</span>
            <textarea
              rows={4}
              required
              value={newSection.content}
              onChange={(e) => setNewSection((s) => ({ ...s, content: e.target.value }))}
              placeholder="Write the full privacy policy clause here..."
              className="textarea textarea-bordered rounded-xl bg-white text-sm"
            />
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="btn btn-sm btn-ghost rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-sm rounded-xl border-0 bg-forest text-white"
            >
              <Plus size={14} /> Add Section
            </button>
          </div>
        </form>
      )}

      {/* Sections List */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading privacy policy…</div>
      ) : sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
          No sections yet. Click <strong>Add Section</strong> to create your first clause.
        </div>
      ) : (
        <div className="space-y-3">
          {sections.map((sec, idx) => (
            <div
              key={sec._id}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs dark:border-slate-700 dark:bg-slate-800/40"
            >
              {editingId === sec._id ? (
                <form onSubmit={handleSaveEdit} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-[1fr_100px]">
                    <input
                      type="text"
                      required
                      value={editForm.title}
                      onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                      className="input input-sm input-bordered rounded-xl bg-cream font-bold dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      value={editForm.order}
                      onChange={(e) => setEditForm((f) => ({ ...f, order: e.target.value }))}
                      className="input input-sm input-bordered rounded-xl bg-cream dark:bg-slate-900"
                    />
                  </div>
                  <textarea
                    rows={4}
                    required
                    value={editForm.content}
                    onChange={(e) => setEditForm((f) => ({ ...f, content: e.target.value }))}
                    className="textarea textarea-bordered w-full rounded-xl bg-cream text-sm dark:bg-slate-900"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="btn btn-xs btn-ghost rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="btn btn-xs rounded-xl border-0 bg-forest text-white"
                    >
                      <Save size={12} /> Save Changes
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-50 text-xs font-extrabold text-forest ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-lime dark:ring-emerald-800">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <h4 className="font-bold text-sm text-forest dark:text-white">
                        {sec.title}
                      </h4>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {sec.content}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0 || saving}
                      onClick={() => handleMove(sec, -1)}
                      title="Move up"
                      className="btn btn-xs btn-ghost rounded-lg disabled:opacity-30"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sections.length - 1 || saving}
                      onClick={() => handleMove(sec, 1)}
                      title="Move down"
                      className="btn btn-xs btn-ghost rounded-lg disabled:opacity-30"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(sec)}
                      className="btn btn-xs rounded-xl border border-slate-200 bg-white text-forest hover:bg-emerald-50"
                    >
                      <Edit3 size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDelete(sec)}
                      className="btn btn-xs btn-ghost rounded-xl text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
