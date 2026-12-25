import { useEffect, useState } from "react";
import { Edit3, Eye, EyeOff, KeyRound, Mail, Phone, Plus, Search, Shield, X } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { formatCountdown, useCountdown } from "../../utils/countdown";

export default function AdminTeamSection() {
  const { user: currentUser } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQ, setSearchQ] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [createForm, setCreateForm] = useState({ name: "", email: "", phone: "", password: "" });
  const [editForm, setEditForm] = useState({ name: "", email: "", phone: "", password: "", otp: "" });
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [otpSendingFor, setOtpSendingFor] = useState(null);
  const [otpInfo, setOtpInfo] = useState(null);
  const [resendSeconds, setResendSeconds] = useCountdown(0);
  const [otpValidSeconds, setOtpValidSeconds] = useCountdown(0);
  const [otpPenaltyLocked, setOtpPenaltyLocked] = useState(false);

  const loadAdmins = async (q = searchQ) => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/admins", {
        params: { q: q?.trim() || undefined },
      });
      setAdmins(data?.items || []);
    } catch (err) {
      toast.error(err.message || "Failed to load admin team");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => loadAdmins(searchQ), 200);
    return () => clearTimeout(t);
  }, [searchQ]);

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post("/admin/admins", createForm);
      toast.success(`Admin created: ${data.admin?.uid || data.admin?.email}`);
      setCreateForm({ name: "", email: "", phone: "", password: "" });
      setShowCreate(false);
      await loadAdmins();
    } catch (err) {
      toast.error(err.message || "Failed to create admin");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (admin) => {
    setEditingId(admin._id);
    setEditForm({
      name: admin.name || "",
      email: admin.email || "",
      phone: admin.phone || "",
      password: "",
      otp: "",
    });
    setShowEditPassword(false);
    setOtpInfo(null);
    setResendSeconds(0);
    setOtpValidSeconds(0);
    setOtpPenaltyLocked(false);
  };

  const handleSendAdminOtp = async (admin) => {
    if (!admin?._id || otpSendingFor || resendSeconds > 0) return;
    setOtpSendingFor(admin._id);
    try {
      const { data } = await api.post(`/admin/admins/${admin._id}/password/send-otp`);
      setOtpInfo({ ...data, adminId: admin._id });
      setOtpValidSeconds(data.otpValidSeconds || 60);
      setResendSeconds(data.retryAfterSeconds || 60);
      setOtpPenaltyLocked(false);
      toast.success(data.message || `OTP sent to ${admin.email} (valid 1 min)`);
    } catch (err) {
      const retry = err?.data?.retryAfterSeconds || 0;
      if (retry > 0) {
        setResendSeconds(retry);
        if (err?.data?.resendLocked) setOtpPenaltyLocked(true);
      }
      toast.error(err.message || "Failed to send OTP");
    } finally {
      setOtpSendingFor(null);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (editForm.password.trim() && editForm.password.trim().length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (editForm.password.trim() && !editForm.otp.trim()) {
      toast.error("Please request and enter the OTP sent to this admin's email.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: editForm.name,
        email: editForm.email,
        phone: editForm.phone,
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password.trim();
        payload.otp = editForm.otp.trim();
      }
      await api.patch(`/admin/admins/${editingId}`, payload);
      toast.success("Admin information updated");
      setEditingId(null);
      setOtpInfo(null);
      setResendSeconds(0);
      setOtpValidSeconds(0);
      setOtpPenaltyLocked(false);
      await loadAdmins();
    } catch (err) {
      const retry = err?.data?.retryAfterSeconds || 0;
      if (err?.data?.resendLocked && retry > 0) {
        setOtpPenaltyLocked(true);
        setOtpValidSeconds(0);
        setResendSeconds(retry);
      }
      toast.error(err.message || "Failed to update admin");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl sm:rounded-3xl bg-white p-3.5 sm:p-6 shadow-sm dark:bg-slate-900 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-forest dark:text-white flex items-center gap-2">
            <Shield size={19} className="text-emerald-600" /> Admin Team Management ({admins.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            View all Admins, update admin profiles or passwords, and create new Admin panel accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="btn btn-sm rounded-full bg-forest text-white border-0"
        >
          {showCreate ? <X size={15} /> : <Plus size={15} />}
          {showCreate ? "Close Form" : "Create New Admin"}
        </button>
      </div>

      {/* Admin Search Bar */}
      <div className="relative max-w-md">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={searchQ}
          onChange={(e) => setSearchQ(e.target.value)}
          placeholder="Search admin by UID, Name, Email, or Phone..."
          className="w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-8 py-2 text-xs sm:text-sm focus:border-forest focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        {searchQ && (
          <button
            type="button"
            onClick={() => setSearchQ("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreateAdmin}
          className="grid gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <h3 className="text-sm font-extrabold text-forest">Add New Admin Account</h3>
          </div>
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-slate-600">Full Name *</span>
            <input
              type="text"
              required
              value={createForm.name}
              onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Admin Name"
              className="input input-sm input-bordered rounded-xl bg-white"
            />
          </label>
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-slate-600">Email (Unique) *</span>
            <input
              type="email"
              required
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="admin@domain.com"
              className="input input-sm input-bordered rounded-xl bg-white"
            />
          </label>
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-slate-600">Phone (Optional, Unique if provided)</span>
            <input
              type="text"
              value={createForm.phone}
              onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="+8801..."
              className="input input-sm input-bordered rounded-xl bg-white"
            />
          </label>
          <label className="form-control gap-1">
            <span className="text-xs font-bold text-slate-600">Password (min 8 chars) *</span>
            <span className="relative block">
              <input
                type={showCreatePassword ? "text" : "password"}
                required
                minLength={8}
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Password"
                className="input input-sm input-bordered w-full rounded-xl bg-white pr-9"
              />
              <button
                type="button"
                aria-label="Toggle password visibility"
                onClick={() => setShowCreatePassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-forest transition"
              >
                {showCreatePassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </span>
          </label>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="submit" disabled={saving} className="btn btn-sm rounded-xl bg-forest text-white border-0">
              Create Admin
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading admin list…</div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {admins.map((admin) => (
            <div key={admin._id} className="py-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-forest text-lime font-black">
                    {(admin.name || "A").slice(0, 1).toUpperCase()}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-forest dark:text-white text-sm">{admin.name}</span>
                      {admin.uid && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                          {admin.uid}
                        </span>
                      )}
                      {String(admin._id) === String(currentUser?._id || currentUser?.id) && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          You
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1"><Mail size={11} /> {admin.email}</span>
                      {admin.phone && <span className="flex items-center gap-1"><Phone size={11} /> {admin.phone}</span>}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => (editingId === admin._id ? setEditingId(null) : startEdit(admin))}
                  className="btn btn-xs rounded-xl border border-slate-200 bg-white text-forest"
                >
                  <Edit3 size={12} /> {editingId === admin._id ? "Close" : "Update Info"}
                </button>
              </div>

              {editingId === admin._id && (
                <form onSubmit={handleSaveEdit} className="grid gap-3 rounded-2xl bg-slate-50 p-3.5 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Admin Name"
                    className="input input-sm input-bordered rounded-xl bg-white"
                  />
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="Admin Email"
                    className="input input-sm input-bordered rounded-xl bg-white"
                  />
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="Phone number"
                    className="input input-sm input-bordered rounded-xl bg-white"
                  />
                  <div className="relative">
                    <KeyRound size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showEditPassword ? "text" : "password"}
                      minLength={8}
                      value={editForm.password}
                      onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder="New password (min 8 chars, OTP if set)"
                      className="input input-sm input-bordered w-full pl-8 pr-9 rounded-xl bg-white"
                    />
                    <button
                      type="button"
                      aria-label="Toggle password visibility"
                      onClick={() => setShowEditPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-forest transition"
                    >
                      {showEditPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {editForm.password.trim() && (
                    <div className="sm:col-span-2 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <p className="text-[11px] font-bold text-amber-900">
                          OTP required — sent to <strong>{admin.email}</strong>{" "}
                          {otpInfo?.adminId === admin._id && otpPenaltyLocked && resendSeconds > 0
                            ? `(Resend locked: ${formatCountdown(resendSeconds)})`
                            : otpInfo?.adminId === admin._id && otpValidSeconds > 0
                              ? `(Valid for ${formatCountdown(otpValidSeconds)})`
                              : "(Valid 1 min each)"}
                        </p>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          required
                          value={editForm.otp}
                          onChange={(e) =>
                            setEditForm((f) => ({ ...f, otp: e.target.value.replace(/\D/g, "") }))
                          }
                          placeholder="Enter 6-digit OTP from admin email"
                          className="mt-1.5 input input-sm input-bordered w-full rounded-xl bg-white font-mono tracking-[0.2em]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSendAdminOtp(admin)}
                        disabled={otpSendingFor === admin._id || resendSeconds > 0}
                        className="btn btn-sm rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                      >
                        {otpSendingFor === admin._id
                          ? "Sending..."
                          : resendSeconds > 0
                            ? `Resend in ${formatCountdown(resendSeconds)}`
                            : otpInfo?.adminId === admin._id
                              ? "Resend OTP (1m)"
                              : "Send OTP"}
                      </button>
                    </div>
                  )}
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <button type="submit" disabled={saving} className="btn btn-xs rounded-xl bg-forest text-white border-0">
                      Save Updates
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
