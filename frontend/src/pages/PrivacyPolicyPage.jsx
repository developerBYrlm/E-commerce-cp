import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  ArrowLeft,
  CalendarDays,
  Edit3,
  Headphones,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { useCollection } from "../hooks/useApi";
import { useAuth } from "../contexts/AuthContext";
import { useSupportChat } from "../components/support/SupportChatContext";
import { Loader } from "../components/Loader";
import { DEFAULT_PRIVACY_POLICY } from "../../../shared/privacyPolicyDefaults.js";

export default function PrivacyPolicyPage() {
  const { user } = useAuth();
  const { openSupport } = useSupportChat();
  const queryClient = useQueryClient();

  const query = useCollection("/privacy-policy");

  useEffect(() => {
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("privacy-policy:updated", (updated) => {
      if (updated) {
        queryClient.setQueryData(["/privacy-policy", {}], { policy: updated });
      }
      queryClient.invalidateQueries({ queryKey: ["/privacy-policy"] });
    });
    return () => socket.disconnect();
  }, [queryClient]);

  const policy = query.data?.policy || DEFAULT_PRIVACY_POLICY;
  const sections = [...(policy.sections || [])].sort(
    (a, b) => Number(a.order || 0) - Number(b.order || 0)
  );
  const formattedUpdated = policy.updatedAt
    ? new Date(policy.updatedAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : policy.effectiveDate || "25 December 2026";

  if (query.isLoading && !query.data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-20">
        <Loader />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      {/* Top navigation & admin shortcut */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-forest shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <ArrowLeft size={14} /> Back to Home
        </Link>
        {user?.role === "admin" && (
          <Link
            to="/admin?tab=privacy"
            className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-1.5 text-xs font-bold text-lime shadow-sm transition hover:bg-forest/90"
          >
            <Edit3 size={13} /> Edit in Admin Panel
          </Link>
        )}
      </div>

      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#132c22] via-forest to-emerald-800 p-6 sm:p-10 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-lime/15 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-lime/40 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-lime">
            <ShieldCheck size={13} /> LocalSphere Legal &amp; Trust
          </span>
          <h1 className="mt-3 text-3xl sm:text-5xl font-black tracking-tight">
            {policy.title || "Privacy Policy"}
          </h1>
          {policy.subtitle && (
            <p className="mt-3 max-w-3xl text-sm sm:text-base leading-relaxed text-emerald-50/85">
              {policy.subtitle}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-emerald-100/90">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1">
              <CalendarDays size={13} className="text-lime" />
              Effective: <strong>{policy.effectiveDate || formattedUpdated}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1">
              Last Updated: <strong>{formattedUpdated}</strong>
            </span>
            {policy.contactEmail && (
              <a
                href={`mailto:${policy.contactEmail}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 hover:bg-white/15 transition"
              >
                <Mail size={13} className="text-lime" />
                <span>{policy.contactEmail}</span>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Content Layout */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[260px_1fr]">
        {/* Table of Contents */}
        <aside className="lg:sticky lg:top-24 h-fit rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-extrabold uppercase tracking-wider text-forest dark:text-lime">
            Contents ({sections.length})
          </p>
          <nav className="mt-3 flex flex-col gap-1">
            {sections.map((sec, idx) => (
              <a
                key={sec._id || idx}
                href={`#policy-section-${idx + 1}`}
                className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-emerald-50 hover:text-forest dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-lime"
              >
                <span className="mr-1.5 font-bold text-emerald-700 dark:text-lime">
                  {idx + 1}.
                </span>
                {sec.title}
              </a>
            ))}
          </nav>
        </aside>

        {/* Policy Sections */}
        <div className="space-y-4">
          {sections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              No privacy policy sections have been published yet.
            </div>
          ) : (
            sections.map((sec, idx) => (
              <article
                key={sec._id || idx}
                id={`policy-section-${idx + 1}`}
                className="scroll-mt-24 rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-50 text-xs font-extrabold text-forest ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-lime dark:ring-emerald-800">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-forest dark:text-white">
                      {sec.title}
                    </h2>
                    <div className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600 dark:text-slate-300">
                      {sec.content}
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}

          {/* Contact & Support Box */}
          <div className="flex flex-col gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-900/50 dark:bg-emerald-950/25">
            <div>
              <h3 className="text-sm font-extrabold text-forest dark:text-white">
                Questions about your privacy or account data?
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Contact us at{" "}
                <a
                  href={`mailto:${policy.contactEmail || "projectdatabasenub@gmail.com"}`}
                  className="font-bold text-emerald-800 underline dark:text-lime"
                >
                  {policy.contactEmail || "projectdatabasenub@gmail.com"}
                </a>{" "}
                {user?.role !== "admin" && "or reach our Admin team via Live Support."}
              </p>
            </div>
            {user?.role !== "admin" && (
              <button
                type="button"
                onClick={() => openSupport(user?.role === "owner" ? "owner" : "customer")}
                className="btn btn-sm shrink-0 rounded-full border-0 bg-forest text-white hover:bg-forest/90"
              >
                <Headphones size={14} /> Open Live Support
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
