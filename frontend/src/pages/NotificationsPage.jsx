import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { Bell, CalendarDays, CheckCheck, Headphones, MessageCircle, PackageCheck, Star } from "lucide-react";
import toast from "react-hot-toast";
import api from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { useSupportChat } from "../components/support/SupportChatContext";
import { Loader } from "../components/Loader";

const icons = { order: PackageCheck, booking: CalendarDays, message: MessageCircle, support: Headphones, review: Star, system: Bell };

export default function NotificationsPage() {
  const { user } = useAuth();
  const { openSupport } = useSupportChat();
  const queryClient = useQueryClient();
  const queryKey = ["/notifications", {}];
  const query = useQuery({
    queryKey,
    queryFn: async () => (await api.get("/notifications")).data,
  });

  useEffect(() => {
    if (!user) return undefined;
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { withCredentials: true });
    socket.on("notification:new", () => queryClient.invalidateQueries({ queryKey: ["/notifications"] }));
    socket.on("notification:read", () => queryClient.invalidateQueries({ queryKey: ["/notifications"] }));
    socket.on("connect_error", () => {});
    return () => socket.disconnect();
  }, [user, queryClient, user?._id, user?.id]);

  async function markRead(item) {
    if (item.readAt) return;
    try {
      await api.patch(`/notifications/${item._id}/read`);
      await queryClient.invalidateQueries({ queryKey: ["/notifications"] });
    } catch (error) {
      toast.error(error.message);
    }
  }

  async function markAllRead() {
    try {
      await api.patch("/notifications/read-all");
      await queryClient.invalidateQueries({ queryKey: ["/notifications"] });
      toast.success("All notifications marked as read");
    } catch (error) {
      toast.error(error.message);
    }
  }

  const items = (query.data?.items || []).filter(
    (item) => !(user?.role === "admin" && ["order", "booking"].includes(item.type))
  );
  const unread = items.filter((item) => !item.readAt).length;
  return <main className="mx-auto max-w-4xl px-4 py-6 sm:px-5 sm:py-10 lg:px-8">
    <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[.18em] text-emerald-700">Your LocalSphere</p>
    <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-forest">Notifications</h1>
        <p className="mt-1 sm:mt-2 text-xs sm:text-sm text-slate-500">Updates about orders, bookings, inbox messages, live support, and reviews.</p>
      </div>
      <div className="flex items-center gap-2">
        {unread > 0 && (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold text-white shadow-xs">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              {unread} unread
            </span>
            <button
              type="button"
              onClick={markAllRead}
              className="btn btn-xs sm:btn-sm rounded-full border border-forest/20 bg-white text-forest hover:bg-forest hover:text-white"
            >
              <CheckCheck size={14} /> Mark all read
            </button>
          </>
        )}
      </div>
    </div>
    {query.isLoading ? <div className="mt-7"><Loader /></div> : query.isError ? <p role="alert" className="mt-7 rounded-2xl bg-red-50 p-5 text-sm text-red-700">{query.error.message}</p> : items.length ? <div className="mt-6 sm:mt-7 divide-y divide-slate-100 overflow-hidden rounded-2xl sm:rounded-3xl bg-white shadow-sm">{items.map((item) => {
      const Icon = icons[item.type] || Bell;
      const isSupportNonAdmin = item.type === "support" && user?.role !== "admin";
      const href = item.link
        || (item.type === "order" ? "/orders" : item.type === "booking" ? "/bookings" : item.type === "message" ? "/messages" : item.type === "support" && user?.role === "admin" ? "/dashboard?tab=support-inbox" : "/dashboard");

      const inner = (
        <>
          <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${item.readAt ? "bg-slate-100 text-slate-600" : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"}`}>
            <Icon size={19} />
            {!item.readAt && (
              <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-rose-600 ring-2 ring-white" />
            )}
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="flex flex-wrap items-center gap-2 font-semibold text-forest">
              <span>{item.title}</span>
              {!item.readAt && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-600" />
                  Unread
                </span>
              )}
            </span>
            <span className="mt-1 block text-sm text-slate-600">{item.body || "You have a new LocalSphere update."}</span>
            <time className="mt-2 block text-xs text-slate-400" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
          </span>
        </>
      );

      if (isSupportNonAdmin) {
        return (
          <button
            key={item._id}
            type="button"
            onClick={() => {
              markRead(item);
              openSupport(user?.role === "owner" ? "owner" : "customer");
            }}
            className={`flex w-full gap-3 sm:gap-4 p-3.5 sm:p-5 transition hover:bg-cream ${item.readAt ? "" : "bg-rose-50/40"}`}
          >
            {inner}
          </button>
        );
      }

      return <Link key={item._id} to={href} onClick={() => markRead(item)} className={`flex gap-3 sm:gap-4 p-3.5 sm:p-5 transition hover:bg-cream ${item.readAt ? "" : "bg-rose-50/40"}`}>
        {inner}
      </Link>;
    })}</div> : <div className="mt-7 rounded-3xl bg-white p-12 text-center shadow-sm"><Bell className="mx-auto text-emerald-700" /><h2 className="mt-3 font-bold text-forest">You’re all caught up</h2><p className="mt-2 text-sm text-slate-500">New updates will appear here.</p></div>}
  </main>;
}
