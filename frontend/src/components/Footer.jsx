import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, Clock, Headphones, LogOut, Store } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import BrandLogo from "./BrandLogo";
import toast from "react-hot-toast";
import { useSupportChat } from "./support/SupportChatContext";

const APP_VERSION = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "2.4.35";

export default function Footer() {
  const { user, logout } = useAuth();
  const { openSupport } = useSupportChat();
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await logout();
      toast.success("সফলভাবে সাইন আউট হয়েছেন");
      navigate("/");
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <footer className="bg-forest text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:gap-10 sm:px-5 sm:py-14 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:px-8">
        <div>
          <Link to="/" className="inline-flex items-center">
            <BrandLogo size="md" variant="dark" />
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-6 text-white/65">
            Good things are closer than you think. Meet the independent businesses that make your neighborhood.
          </p>
        </div>
        <div>
          <h3 className="font-bold">Explore</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-white/65">
            <Link to="/shops">Local shops</Link>
            <Link to="/products">Products</Link>
            <Link to="/services">Services</Link>
            <Link to="/feed">Community feed</Link>
            <Link to="/privacy-policy" className="hover:text-lime transition">Privacy Policy</Link>
          </div>
        </div>
        <div>
          <h3 className="font-bold">Your account</h3>
          <div className="mt-4 flex flex-col gap-3 text-sm text-white/65">
            {user ? (
              <>
                <Link to="/dashboard">Your dashboard</Link>
                <Link to="/messages">Messages</Link>
                <Link to="/notifications">Notifications</Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1.5 text-left text-rose-300 hover:text-white transition"
                >
                  <LogOut size={14} /> Sign out ({user.name})
                </button>
              </>
            ) : (
              <>
                <Link to="/register">Join LocalSphere</Link>
                <Link to="/login">Sign in</Link>
                <Link to="/dashboard">Your dashboard</Link>
              </>
            )}
          </div>
        </div>
        {user ? (
          <Link
            to={user.role === "owner" ? "/dashboard?tab=pro" : "/dashboard"}
            className="group flex h-fit items-center justify-between rounded-2xl bg-white/10 p-5 text-sm hover:bg-white/15"
          >
            <span>{user.role === "owner" ? "Manage your business" : user.role === "admin" ? "Open Admin Panel" : "Go to your dashboard"}</span>
            <ArrowUpRight className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        ) : (
          <Link
            to="/register"
            className="group flex h-fit items-center justify-between rounded-2xl bg-white/10 p-5 text-sm hover:bg-white/15"
          >
            Have a local business? <ArrowUpRight className="transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>

      {/* Dual Direct Live Admin Support Strip — visible to Guests, Customers & Shop Owners, hidden when signed in as Admin */}
      {user?.role !== "admin" && (
        <div className="border-t border-white/10 bg-black/15">
          <div className="mx-auto max-w-7xl px-4 py-5 sm:px-5 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-lime flex items-center gap-1.5">
                  <Headphones size={14} /> Direct Live Admin Help Desk
                </p>
                <p className="mt-0.5 text-xs text-white/70 flex items-center gap-1.5">
                  <Clock size={12} className="shrink-0 text-amber-300" />
                  <span>
                    Anyone can live-chat directly with Admin (Images &amp; Text only). Chats auto-delete 12h after starting.
                  </span>
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => openSupport("customer")}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-600/90 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <Headphones size={15} />
                  <span>Customer Support Live Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => openSupport("owner")}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-400"
                >
                  <Store size={15} />
                  <span>Shop Owner Support Live Chat</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-2 px-5 py-5 text-xs text-white/50 sm:flex-row lg:px-8">
          <span>© {new Date().getFullYear()} LocalSphere. Made for the neighborhood. · v{APP_VERSION}</span>
          <span>Discover nearby. Support local.</span>
        </div>
      </div>
    </footer>
  );
}
