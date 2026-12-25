import { Component, lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
const Home = lazy(() => import("./pages/Home"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const CollectionPage = lazy(() => import("./pages/CollectionPage"));
const DetailPage = lazy(() => import("./pages/DetailPage"));
const FeedPage = lazy(() => import("./pages/FeedPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const AdminInspectPage = lazy(() => import("./pages/AdminInspectPage"));
const AdminOwnerCatalogPage = lazy(() => import("./pages/AdminOwnerCatalogPage"));
import NotFound from "./pages/NotFound";
const SearchPage = lazy(() => import("./pages/SearchPage"));
const CartPage = lazy(() => import("./pages/CartPage"));
const MessagesPage = lazy(() => import("./pages/MessagesPage"));
const NotificationsPage = lazy(() => import("./pages/NotificationsPage"));
const PaymentResultPage = lazy(() => import("./pages/PaymentResultPage"));
const FindMePage = lazy(() => import("./pages/FindMePage"));
const ClipsPage = lazy(() => import("./pages/ClipsPage"));
const City3DPage = lazy(() => import("./pages/City3DPage"));
const PrivacyPolicyPage = lazy(() => import("./pages/PrivacyPolicyPage"));
import { Loader } from "./components/Loader";
import { useAuth } from "./contexts/AuthContext";
import api from "./api/client";
import toast from "react-hot-toast";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

function SessionGate({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loader />;
  if (!user) {
    const redirectUrl = location.pathname + location.search;
    return <Navigate to={`/login?redirect=${encodeURIComponent(redirectUrl)}`} replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

function GuestOnlyGate({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function VerifyEmailPage() {
  const token = new URLSearchParams(window.location.search).get("token");
  async function verify() {
    try { const { data } = await api.post("/auth/verify-email", { token }); toast.success(data.message); }
    catch (error) { toast.error(error.message); }
  }
  return <div className="mx-auto max-w-xl px-5 py-24 text-center"><h1 className="text-3xl font-bold text-forest">Verify your email</h1><p className="mt-3 text-slate-500">Confirm your email address to complete your LocalSphere profile.</p><button disabled={!token} onClick={verify} className="btn mt-6 rounded-full border-0 bg-forest text-white">Verify email</button></div>;
}

function RoleDashboard({ tab }) {
  return <SessionGate><DashboardPage initialTab={tab} /></SessionGate>;
}

class AppErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error("AppErrorBoundary caught:", error);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-lg px-5 py-24 text-center">
          <div className="rounded-3xl border border-rose-200 bg-white p-8 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h1 className="text-xl font-extrabold text-forest dark:text-white">Something went wrong</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              {this.state.error?.message || "A rendering error occurred. Please reload the page."}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="btn rounded-full border-0 bg-forest px-6 text-white hover:bg-forest/90"
              >
                Reload page
              </button>
              <a
                href="/"
                className="btn rounded-full border border-forest/20 bg-white px-5 text-forest hover:bg-cream"
              >
                Back to Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <Suspense fallback={<Loader />}>
        <ScrollToTop />
        <Routes>
        <Route path="clips" element={<ClipsPage />} />
        <Route path="city-3d" element={<City3DPage />} />
        <Route element={<MainLayout />}>
    <Route index element={<Home />} />
    <Route path="login" element={<GuestOnlyGate><AuthPage /></GuestOnlyGate>} />
    <Route path="auth" element={<GuestOnlyGate><AuthPage /></GuestOnlyGate>} />
    <Route path="register" element={<GuestOnlyGate><AuthPage mode="register" /></GuestOnlyGate>} />
    <Route path="forgot-password" element={<AuthPage mode="forgot" />} />
    <Route path="reset-password" element={<AuthPage mode="reset" />} />
    <Route path="verify-email" element={<VerifyEmailPage />} />
    <Route path="search" element={<SearchPage />} />
    <Route path="shops" element={<CollectionPage kind="shops" />} />
    <Route path="shops/:id" element={<DetailPage kind="shops" />} />
    <Route path="products" element={<CollectionPage kind="products" />} />
    <Route path="products/:id" element={<DetailPage kind="products" />} />
    <Route path="services" element={<CollectionPage kind="services" />} />
    <Route path="services/:id" element={<DetailPage kind="services" />} />
    <Route path="feed" element={<FeedPage />} />
    <Route path="feed/:id" element={<FeedPage />} />
    <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
    <Route path="find-me" element={<SessionGate roles={["customer"]}><FindMePage /></SessionGate>} />
    <Route path="dashboard" element={<RoleDashboard />} />
    <Route path="orders" element={<RoleDashboard tab="orders" />} />
    <Route path="bookings" element={<RoleDashboard tab="bookings" />} />
    <Route path="cart" element={<CartPage />} />
    <Route path="payment-result" element={<PaymentResultPage />} />
    <Route path="messages" element={<SessionGate><MessagesPage /></SessionGate>} />
    <Route path="notifications" element={<SessionGate><NotificationsPage /></SessionGate>} />
    <Route path="admin/inspect/owner/:id/catalog" element={<SessionGate roles={["admin"]}><AdminOwnerCatalogPage /></SessionGate>} />
    <Route path="admin/inspect/:role/:id" element={<SessionGate roles={["admin"]}><AdminInspectPage /></SessionGate>} />
    <Route path="admin/*" element={<SessionGate roles={["admin"]}><DashboardPage initialTab="overview" /></SessionGate>} />
    <Route path="owner/*" element={<SessionGate roles={["owner"]}><DashboardPage initialTab="shop" /></SessionGate>} />
          <Route path="*" element={<NotFound />} />
        </Route>
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  );
}
