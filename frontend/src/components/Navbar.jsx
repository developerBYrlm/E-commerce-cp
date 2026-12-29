import { useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import {
  Bell,
  ChevronDown,
  LayoutDashboard,
  LocateFixed,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  ShoppingBag,
  Store,
  Sun,
  X,
} from "lucide-react";
import api from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { useCart } from "../contexts/CartContext";
import { useLiveLocation } from "../contexts/LiveLocationContext";
import { useLanguage } from "../contexts/LanguageContext";
import BrandLogo from "./BrandLogo";
import { getImageUrl } from "../utils/imageUrl";
import toast from "react-hot-toast";

const links = [
  ["Home", "/"],
  ["Discover", "/shops"],
  ["Products", "/products"],
  ["Services", "/services"],
  ["Community", "/feed"],
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const { liveCoords } = useLiveLocation();
  const { lang, setLang } = useLanguage();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("localsphere-theme") === "dark");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const canUseCart = !user || user.role === "customer";

  const notifQuery = useQuery({
    queryKey: ["/notifications", { navbar: true }],
    queryFn: async () => (await api.get("/notifications")).data,
    enabled: Boolean(user),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!user) return undefined;
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("notification:new", (incoming) => {
      if (user?.role === "admin" && ["order", "booking"].includes(incoming?.type)) {
        return;
      }
      if (incoming?._id) {
        queryClient.setQueryData(["/notifications", { navbar: true }], (old) => {
          const prev = old?.items || [];
          if (prev.some((n) => String(n._id) === String(incoming._id))) return old;
          return { ...(old || {}), items: [incoming, ...prev] };
        });
      }
      queryClient.invalidateQueries({ queryKey: ["/notifications"] });
    });
    socket.on("notification:read", () => {
      queryClient.invalidateQueries({ queryKey: ["/notifications"] });
    });
    return () => socket.disconnect();
  }, [user, user?._id, user?.id, queryClient]);

  const unreadNotifications = (notifQuery.data?.items || []).filter(
    (n) => !n.readAt && !(user?.role === "admin" && ["order", "booking"].includes(n.type))
  ).length;
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("localsphere-theme", dark ? "dark" : "light");
  }, [dark]);
  async function handleLogout() {
    try { await logout(); toast.success("You’re signed out"); navigate("/"); }
    catch (error) { toast.error(error.message); }
  }
  return <header className="sticky top-0 z-40 border-b border-forest/10 bg-cream/90 backdrop-blur-xl">
    <div className="mx-auto flex h-16 sm:h-[76px] max-w-7xl items-center justify-between gap-2 sm:gap-5 px-3.5 sm:px-5 lg:px-8">
      <Link to="/" className="flex shrink-0 items-center">
        <BrandLogo size="md" variant={dark ? "dark" : "light"} />
      </Link>
      <nav className="hidden items-center gap-1.5 lg:gap-2 md:flex">
        {links.map(([label, path]) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              `relative inline-flex items-center justify-center rounded-full select-none transition-all duration-200 ease-out ${
                isActive
                  ? "bg-gradient-to-r from-[#1b3d30] via-[#244d3d] to-[#2e6e55] text-white font-bold text-sm sm:text-[14.5px] px-5 py-2 shadow-md shadow-forest/20 tracking-tight dark:from-emerald-700 dark:via-emerald-600 dark:to-teal-700 dark:text-white dark:shadow-emerald-950/40"
                  : "text-slate-600 dark:text-slate-400 font-medium text-xs sm:text-[13px] px-3.5 py-1.5 hover:text-forest hover:bg-forest/[0.06] dark:hover:text-white dark:hover:bg-white/[0.08]"
              }`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="hidden items-center gap-2 sm:flex">
        <div
          data-no-i18n="true"
          role="group"
          aria-label="Language switcher"
          className="inline-flex items-center rounded-full border border-forest/15 bg-white/90 p-0.5 text-[11px] font-extrabold shadow-2xs dark:border-white/15 dark:bg-slate-800/90"
        >
          <button
            type="button"
            data-testid="lang-en-btn"
            onClick={() => setLang("en")}
            className={`rounded-full px-2.5 py-1 leading-none transition ${
              lang === "en"
                ? "bg-forest text-lime shadow-2xs"
                : "text-slate-600 hover:text-forest dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            data-testid="lang-bn-btn"
            onClick={() => setLang("bn")}
            className={`rounded-full px-2.5 py-1 leading-none transition ${
              lang === "bn"
                ? "bg-forest text-lime shadow-2xs"
                : "text-slate-600 hover:text-forest dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            বাং
          </button>
        </div>
        <button className="btn btn-ghost btn-circle btn-sm" onClick={() => setDark(!dark)} aria-label={`Switch to ${dark ? "light" : "dark"} mode`}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
        <button className="btn btn-ghost btn-sm gap-2 rounded-full text-slate-600" onClick={() => navigate("/shops?view=map")} title="Explore Nearby Shops on Map"><MapPin size={16} /> Nearby Map</button>
        {user?.role === "customer" && (
          <Link
            to="/find-me"
            className={`btn btn-sm gap-1.5 rounded-full border transition ${
              liveCoords
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                : "border-forest/15 bg-white text-forest hover:bg-forest hover:text-white"
            }`}
            title="Use live GPS to see nearby shops, products & services around your home"
          >
            <LocateFixed size={15} className={liveCoords ? "text-emerald-600" : ""} />
            <span>Find Me</span>
            {liveCoords && <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />}
          </Link>
        )}
        {user && (
          <Link
            to="/notifications"
            className="btn btn-ghost btn-circle btn-sm relative"
            aria-label={`Notifications, ${unreadNotifications} unread`}
            title={unreadNotifications > 0 ? `${unreadNotifications} unread notifications` : "Notifications"}
          >
            <Bell size={18} />
            {unreadNotifications > 0 && (
              <span
                data-testid="unread-notification-dot"
                className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black leading-none text-white ring-2 ring-cream dark:ring-slate-900"
              >
                <span className="absolute inset-0 animate-ping rounded-full bg-rose-500 opacity-55" />
                <span className="relative">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>
              </span>
            )}
          </Link>
        )}
        {canUseCart && (
          <Link to="/cart" className="btn btn-ghost btn-circle btn-sm relative" aria-label={`Shopping cart, ${itemCount} items`}><ShoppingBag size={18} />{itemCount > 0 && <span className="badge badge-sm absolute -right-1 -top-1 border-0 bg-lime text-forest">{itemCount}</span>}</Link>
        )}
        {user ? (
          <div className="dropdown dropdown-end group/user">
            <button
              type="button"
              tabIndex={0}
              className="inline-flex h-10 items-center gap-2.5 rounded-full border border-forest/15 bg-white/95 pl-1.5 pr-3.5 text-forest shadow-sm transition-all duration-200 hover:border-forest/35 hover:shadow-md dark:border-white/15 dark:bg-slate-800/95 dark:text-white"
            >
              <span className="relative grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-forest via-emerald-700 to-lime text-xs font-extrabold text-white shadow-xs">
                {user.avatar ? (
                  <img src={getImageUrl(user.avatar)} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  <span>{user.name?.slice(0, 1).toUpperCase() || "U"}</span>
                )}
              </span>
              <span className="max-w-28 truncate text-[13px] font-bold tracking-tight leading-none">
                {user.name}
              </span>
              <span className={`h-2 w-2 shrink-0 rounded-full ${unreadNotifications > 0 ? "bg-rose-500 ring-2 ring-rose-300/80 animate-pulse" : "bg-emerald-500 ring-2 ring-emerald-200/60"}`} />
              <ChevronDown
                size={14}
                className="shrink-0 text-slate-400 transition-transform duration-200 group-focus-within/user:rotate-180"
              />
            </button>

            <div
              tabIndex={0}
              className="dropdown-content z-50 mt-3 w-64 rounded-2xl border border-forest/10 bg-white p-2.5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            >
              {/* Crisp profile summary header */}
              <div className="mb-2 flex items-center gap-3 rounded-xl bg-cream/80 px-3 py-2.5 dark:bg-slate-800/80">
                <span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-forest via-emerald-700 to-lime text-sm font-black text-white shadow-sm">
                  {user.avatar ? (
                    <img src={getImageUrl(user.avatar)} alt={user.name} className="h-full w-full object-cover" />
                  ) : (
                    <span>{user.name?.slice(0, 1).toUpperCase() || "U"}</span>
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-forest dark:text-white">{user.name}</p>
                  <p className="truncate text-[11px] font-semibold capitalize text-emerald-700 dark:text-emerald-400">
                    {user.role || "customer"} account
                  </p>
                </div>
              </div>

              <ul className="space-y-0.5 text-sm font-medium text-slate-700 dark:text-slate-200">
                <li>
                  <Link
                    to="/dashboard"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 transition hover:bg-forest/[0.06] hover:text-forest dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <LayoutDashboard size={15} className="text-emerald-700 dark:text-emerald-400" />
                    <span>Dashboard</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/messages"
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 transition hover:bg-forest/[0.06] hover:text-forest dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <MessageSquare size={15} className="text-sky-600 dark:text-sky-400" />
                    <span>Messages</span>
                  </Link>
                </li>
                <li>
                  <Link
                    to="/notifications"
                    className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 transition hover:bg-forest/[0.06] hover:text-forest dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <span className="flex items-center gap-2.5">
                      <Bell size={15} className={unreadNotifications > 0 ? "text-rose-600 dark:text-rose-400" : "text-amber-600 dark:text-amber-400"} />
                      <span>Notifications</span>
                    </span>
                    {unreadNotifications > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        {unreadNotifications > 99 ? "99+" : unreadNotifications}
                      </span>
                    )}
                  </Link>
                </li>
                {user.role === "owner" && (
                  <li>
                    <Link
                      to="/dashboard?tab=shop"
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 transition hover:bg-forest/[0.06] hover:text-forest dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <Store size={15} className="text-emerald-700 dark:text-lime" />
                      <span>Manage my shop</span>
                    </Link>
                  </li>
                )}
              </ul>

              <div className="mt-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="group/signout flex w-full items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/85 px-3.5 py-2.5 text-xs font-extrabold text-rose-600 transition-all duration-200 hover:border-rose-600 hover:bg-rose-600 hover:text-white hover:shadow-md hover:shadow-rose-500/25 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-600 dark:hover:text-white"
                >
                  <span className="flex items-center gap-2">
                    <span className="grid h-6 w-6 place-items-center rounded-lg bg-rose-100 text-rose-600 transition-colors group-hover/signout:bg-white/20 group-hover/signout:text-white dark:bg-rose-500/20 dark:text-rose-300">
                      <LogOut
                        size={14}
                        className="transition-transform duration-300 ease-out group-hover/signout:translate-x-0.5 group-hover/signout:scale-110"
                      />
                    </span>
                    <span>Sign out</span>
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse group-hover/signout:bg-white" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            <Link to="/login" className="btn btn-ghost btn-sm rounded-full px-4 normal-case">
              Log in
            </Link>
            <Link to="/register" className="btn btn-sm rounded-full border-0 bg-forest px-5 text-white hover:bg-forest/90">
              Join LocalSphere
            </Link>
          </>
        )}
      </div>
      <div className="flex items-center gap-1.5 md:hidden">
        <button
          className="btn btn-ghost btn-circle btn-sm"
          onClick={() => setDark(!dark)}
          aria-label={`Switch to ${dark ? "light" : "dark"} mode`}
        >
          {dark ? <Sun size={17} /> : <Moon size={17} />}
        </button>
        {user && (
          <Link
            to="/notifications"
            className="btn btn-ghost btn-circle btn-sm relative"
            aria-label={`Notifications, ${unreadNotifications} unread`}
          >
            <Bell size={18} />
            {unreadNotifications > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-black leading-none text-white ring-2 ring-cream dark:ring-slate-900">
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </span>
            )}
          </Link>
        )}
        {canUseCart && (
          <Link to="/cart" className="btn btn-ghost btn-circle btn-sm relative" aria-label={`Shopping cart, ${itemCount} items`}>
            <ShoppingBag size={18} />
            {itemCount > 0 && <span className="badge badge-sm absolute -right-1 -top-1 border-0 bg-lime text-forest">{itemCount}</span>}
          </Link>
        )}
        <button onClick={() => setOpen(!open)} className="btn btn-ghost btn-square btn-sm" aria-label="Toggle navigation">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </div>
    {open && <div className="border-t border-forest/10 bg-cream px-4 py-3.5 sm:px-5 sm:py-4 md:hidden">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-forest/10">
          <div data-no-i18n="true" className="inline-flex items-center rounded-full border border-forest/15 bg-white p-0.5 text-[11px] font-extrabold dark:border-white/15 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded-full px-2.5 py-1 leading-none transition ${lang === "en" ? "bg-forest text-lime" : "text-slate-600 dark:text-slate-300"}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("bn")}
              className={`rounded-full px-2.5 py-1 leading-none transition ${lang === "bn" ? "bg-forest text-lime" : "text-slate-600 dark:text-slate-300"}`}
            >
              বাং
            </button>
          </div>
          <button
            onClick={() => setDark(!dark)}
            className="btn btn-xs rounded-full border border-forest/20 bg-white gap-1.5 text-forest"
          >
            {dark ? <><Sun size={13} /> Light mode</> : <><Moon size={13} /> Dark mode</>}
          </button>
        </div>
        {links.map(([label, path]) => (
          <NavLink
            key={path}
            onClick={() => setOpen(false)}
            to={path}
            end={path === "/"}
            className={({ isActive }) =>
              `flex items-center justify-between rounded-xl select-none transition-all duration-200 ${
                isActive
                  ? "bg-gradient-to-r from-[#1b3d30] via-[#244d3d] to-[#2e6e55] text-white font-bold text-sm px-4 py-2.5 shadow-sm dark:from-emerald-700 dark:to-teal-700"
                  : "text-slate-600 dark:text-slate-300 font-medium text-xs px-3.5 py-2 hover:text-forest hover:bg-forest/[0.04]"
              }`
            }
          >
            <span>{label}</span>
          </NavLink>
        ))}
        {user ? (
          <>
            <div className="mt-2 flex items-center gap-3 rounded-2xl bg-white p-3 shadow-2xs dark:bg-slate-800">
              <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-forest via-emerald-700 to-lime text-xs font-extrabold text-white">
                {user.avatar ? (
                  <img src={getImageUrl(user.avatar)} alt={user.name} className="h-full w-full object-cover" />
                ) : (
                  <span>{user.name?.slice(0, 1).toUpperCase() || "U"}</span>
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-forest dark:text-white">{user.name}</p>
                <p className="text-[11px] capitalize text-emerald-700 dark:text-emerald-400">{user.role || "customer"} account</p>
              </div>
            </div>
            {user.role === "customer" && (
              <Link onClick={() => setOpen(false)} to="/find-me" className="mt-1 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 font-bold text-emerald-800">
                <LocateFixed size={16} /> Find Me (Live Nearby GPS)
              </Link>
            )}
            <Link onClick={() => setOpen(false)} to="/dashboard" className="px-3 py-2.5 font-medium">Dashboard</Link>
            <Link onClick={() => setOpen(false)} to="/messages" className="px-3 py-2.5 font-medium">Messages</Link>
            <Link onClick={() => setOpen(false)} to="/notifications" className="flex items-center justify-between px-3 py-2.5 font-medium">
              <span>Notifications</span>
              {unreadNotifications > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </Link>
            {canUseCart && <Link onClick={() => setOpen(false)} to="/cart" className="px-3 py-2.5 font-medium">Cart ({itemCount})</Link>}
            <button
              type="button"
              onClick={handleLogout}
              className="group/signout mt-1 flex w-full items-center justify-between rounded-xl border border-rose-200/80 bg-rose-50/85 px-3.5 py-2.5 text-left text-xs font-extrabold text-rose-600 transition-all hover:bg-rose-600 hover:text-white dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400"
            >
              <span className="flex items-center gap-2">
                <LogOut size={15} className="transition-transform duration-300 group-hover/signout:translate-x-1" />
                <span>Sign out</span>
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse group-hover/signout:bg-white" />
            </button>
          </>
        ) : (
          <Link onClick={() => setOpen(false)} to="/login" className="px-3 py-3 font-medium">Log in / Sign up</Link>
        )}</div>
    </div>}
  </header>;
}
