import { useMemo } from "react";
import {
  BarChart3,
  Crown,
  Layers,
  Package,
  PieChart,
  ShoppingBag,
  Store,
  TrendingUp,
  Truck,
} from "lucide-react";
import { useCollection } from "../hooks/useApi";
import {
  Chart3DDualSalesBar,
  Chart3DHorizontalBars,
  Chart3DPieDonut,
  ChartRadialRingsCard,
} from "./charts/Charts3D";

function buildTimelineBucketsFromLists(ordersList = [], bookingsList = []) {
  const now = new Date();
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const monthly = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthly.push({
      key,
      label: monthNames[d.getMonth()],
      productRevenue: 0,
      serviceRevenue: 0,
      productOrders: 0,
      serviceBookings: 0,
    });
  }
  const monthMap = new Map(monthly.map((b) => [b.key, b]));

  const daily = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    daily.push({
      key,
      label: dayNames[d.getDay()],
      productRevenue: 0,
      serviceRevenue: 0,
      productOrders: 0,
      serviceBookings: 0,
    });
  }
  const dayMap = new Map(daily.map((b) => [b.key, b]));

  let productRevenue = 0;
  let serviceRevenue = 0;

  for (const ord of ordersList) {
    if (ord.status === "cancelled" || !ord.createdAt) continue;
    const amt = Number(ord.total ?? ord.subtotal ?? 0);
    productRevenue += amt;
    const dt = new Date(ord.createdAt);
    const mKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const dKey = `${mKey}-${String(dt.getDate()).padStart(2, "0")}`;
    if (monthMap.has(mKey)) {
      const m = monthMap.get(mKey);
      m.productRevenue += amt;
      m.productOrders += 1;
    }
    if (dayMap.has(dKey)) {
      const db = dayMap.get(dKey);
      db.productRevenue += amt;
      db.productOrders += 1;
    }
  }

  for (const bkg of bookingsList) {
    if (!["accepted", "completed"].includes(bkg.status) || !bkg.createdAt) continue;
    const amt = Number(bkg.price ?? 0);
    serviceRevenue += amt;
    const dt = new Date(bkg.createdAt);
    const mKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const dKey = `${mKey}-${String(dt.getDate()).padStart(2, "0")}`;
    if (monthMap.has(mKey)) {
      const m = monthMap.get(mKey);
      m.serviceRevenue += amt;
      m.serviceBookings += 1;
    }
    if (dayMap.has(dKey)) {
      const db = dayMap.get(dKey);
      db.serviceRevenue += amt;
      db.serviceBookings += 1;
    }
  }

  return {
    daily,
    monthly,
    totals: { productRevenue, serviceRevenue },
  };
}

export default function DashboardAnalyticsSection({
  user,
  statsData = null,
  shops = [],
  products = [],
  services = [],
  orders = [],
  bookings = [],
  setTab,
}) {
  const isAdmin = user?.role === "admin";
  const isOwner = user?.role === "owner";

  // Owner fetches platform courier partners directly so both Admin & Owner dashboards show live courier rankings
  const deliveryPartnersQuery = useCollection(
    "/delivery-partners",
    {},
    { enabled: Boolean(isOwner) }
  );

  // Build Owner analytics cleanly from owner's own live catalog, orders & bookings
  const ownerAnalytics = useMemo(() => {
    if (!isOwner) return null;

    const timeline = buildTimelineBucketsFromLists(orders, bookings);

    const productShopsCount = shops.filter((s) => s.shopType !== "service").length;
    const serviceShopsCount = shops.filter((s) => s.shopType === "service").length;

    const deliveryOrders = orders.filter((o) => o.fulfillment !== "pickup").length;
    const pickupOrders = orders.filter((o) => o.fulfillment === "pickup").length;

    const demandWinner =
      orders.length > bookings.length
        ? "Products Ordered More"
        : bookings.length > orders.length
          ? "Services Booked More"
          : orders.length > 0
            ? "Equal Demand"
            : "";

    const topItems = [
      ...products.map((p) => ({
        id: `p-${p._id}`,
        name: p.name,
        subLabel: "Product",
        value: Number(p.soldCount || 0),
        color: "#10b981",
      })),
      ...services.map((s) => ({
        id: `s-${s._id}`,
        name: s.name,
        subLabel: "Service",
        value: Number(s.bookingCount || 0),
        color: "#0ea5e9",
      })),
    ]
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    const couriers = (deliveryPartnersQuery.data?.items || [])
      .slice()
      .sort((a, b) => Number(b.usageCount || 0) - Number(a.usageCount || 0))
      .slice(0, 6)
      .map((cp) => ({
        id: cp._id,
        name: cp.name,
        subLabel: cp.category || "Courier",
        value: Number(cp.usageCount || 0),
      }));

    const deliveryOrdersCount = orders.filter((o) => o.fulfillment !== "pickup").length;
    const completedOrdersCount = orders.filter((o) => o.status === "completed").length;
    const totalRequests = orders.length + bookings.length;
    const toPct = (num, den) => (den > 0 ? Math.round((num / den) * 100) : 0);

    const radialRings = [
      {
        key: "ring-orders",
        label: "Product Orders",
        percent: toPct(orders.length, totalRequests),
        valueText: `${orders.length} Orders`,
        subText: "of total requests",
        color: "#10b981",
      },
      {
        key: "ring-bookings",
        label: "Service Bookings",
        percent: toPct(bookings.length, totalRequests),
        valueText: `${bookings.length} Bookings`,
        subText: "of total requests",
        color: "#0ea5e9",
      },
      {
        key: "ring-prod-rev",
        label: "Product Revenue",
        percent: toPct(timeline.totals.productRevenue, timeline.totals.productRevenue + timeline.totals.serviceRevenue),
        valueText: `${products.length} Products`,
        subText: "catalog share",
        color: "#8b5cf6",
      },
      {
        key: "ring-delivery",
        label: "Home Delivery",
        percent: toPct(deliveryOrdersCount, orders.length),
        valueText: `${deliveryOrdersCount} Parcels`,
        subText: "delivery orders",
        color: "#14b8a6",
      },
      {
        key: "ring-done",
        label: "Order Completion",
        percent: toPct(completedOrdersCount, orders.length),
        valueText: `${completedOrdersCount}/${orders.length}`,
        subText: "completed orders",
        color: "#f59e0b",
      },
    ];

    return {
      timeline,
      radialRings,
      demandMix: [
        { key: "orders", label: "Product Orders", value: orders.length, color: "#10b981" },
        { key: "bookings", label: "Service Bookings", value: bookings.length, color: "#0ea5e9" },
      ],
      demandWinner,
      catalogMix: [
        { key: "products", label: "Products Listed", value: products.length, color: "#10b981" },
        { key: "services", label: "Services Listed", value: services.length, color: "#6366f1" },
      ],
      shopMix: [
        { key: "prodShops", label: "Product Shops", value: productShopsCount, color: "#16a34a" },
        { key: "srvShops", label: "Service Shops", value: serviceShopsCount, color: "#0284c7" },
      ],
      fulfillmentMix: [
        { key: "delivery", label: "Home Delivery", value: deliveryOrders, color: "#0d9488" },
        { key: "pickup", label: "Shop Pickup", value: pickupOrders, color: "#f59e0b" },
      ],
      topItems,
      couriers,
    };
  }, [isOwner, shops, products, services, orders, bookings, deliveryPartnersQuery.data]);

  if (isAdmin) {
    const charts = statsData?.charts;
    if (!charts) return null;

    const ordersCount = Number(statsData?.totalOrders || 0);
    const bookingsCount = Number(statsData?.totalBookings || 0);
    const demandBadge =
      ordersCount > bookingsCount
        ? "Products Ordered More"
        : bookingsCount > ordersCount
          ? "Services Booked More"
          : ordersCount > 0
            ? "Equal Demand"
            : "";

    const topCourier = charts.courierUsage?.[0];
    const courierBadge =
      topCourier && topCourier.value > 0 ? `#1 ${topCourier.name}` : "Live Tracking";

    const ownersTotal = Math.max(1, Number(statsData?.owners || 0));
    const totalShops = Math.max(
      1,
      (charts.shopTypeMix || []).reduce((acc, row) => acc + Number(row.value || 0), 0)
    );
    const getMixVal = (arr, key) => Number((arr || []).find((r) => r.key === key)?.value || 0);
    const prodOnlyOwners = getMixVal(charts.ownerMix, "productOnly");
    const srvOnlyOwners = getMixVal(charts.ownerMix, "serviceOnly");
    const bothOwnersCount = getMixVal(charts.ownerMix, "both");
    const prodShopsCount = getMixVal(charts.shopTypeMix, "product");
    const srvShopsCount = getMixVal(charts.shopTypeMix, "service");

    const adminRings = [
      {
        key: "ring-prod-only",
        label: "Product-Only Owners",
        percent: Math.round((prodOnlyOwners / ownersTotal) * 100),
        valueText: `${prodOnlyOwners} Owners`,
        subText: "Products only",
        color: "#10b981",
      },
      {
        key: "ring-srv-only",
        label: "Service-Only Owners",
        percent: Math.round((srvOnlyOwners / ownersTotal) * 100),
        valueText: `${srvOnlyOwners} Owners`,
        subText: "Services only",
        color: "#0ea5e9",
      },
      {
        key: "ring-both",
        label: "Hybrid Owners (Both)",
        percent: Math.round((bothOwnersCount / ownersTotal) * 100),
        valueText: `${bothOwnersCount} Owners`,
        subText: "Both product & service",
        color: "#8b5cf6",
      },
      {
        key: "ring-prod-shops",
        label: "Product Shops",
        percent: Math.round((prodShopsCount / totalShops) * 100),
        valueText: `${prodShopsCount} Shops`,
        subText: "Retail share",
        color: "#16a34a",
      },
      {
        key: "ring-srv-shops",
        label: "Service Shops",
        percent: Math.round((srvShopsCount / totalShops) * 100),
        valueText: `${srvShopsCount} Shops`,
        subText: "Service share",
        color: "#f59e0b",
      },
    ];

    return (
      <div data-testid="admin-analytics-3d" className="mt-4 sm:mt-5 space-y-3.5 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-700 flex items-center gap-1.5">
              <BarChart3 size={14} /> Platform Intelligence &amp; Animated Analytics
            </p>
            <h2 className="mt-0.5 text-base sm:text-lg font-black text-forest dark:text-white">
              Live Sales, Shop Owners &amp; Courier Breakdown
            </h2>
          </div>
        </div>

        <ChartRadialRingsCard items={adminRings} />

        <div className="grid gap-3.5 lg:grid-cols-2">
          {/* 1. Dual-Color 3D Sales Graph (Products vs Services) */}
          <Chart3DDualSalesBar
            title="Product vs Service Sales Overview"
            subtitle="Live product orders (Emerald) vs service bookings revenue (Blue) on the same animated graph"
            dailyData={charts.salesTimeline?.daily || []}
            monthlyData={charts.salesTimeline?.monthly || []}
            totals={charts.salesTimeline?.totals || { productRevenue: 0, serviceRevenue: 0 }}
            icon={TrendingUp}
          />

          {/* 2. Shop Owner Selling Mix (Products Only vs Services Only vs Both) */}
          <Chart3DPieDonut
            title="Shop Owner Business Model Split"
            subtitle="Owners selling Products only, Services only, or Both"
            data={charts.ownerMix || []}
            totalLabel="Owners"
            badgeText={`${statsData?.owners || 0} Total`}
            icon={Store}
          />

          {/* 3. Demand Comparison (Orders vs Bookings) */}
          <Chart3DPieDonut
            title="Orders vs Service Bookings Demand"
            subtitle="Are customers ordering products or booking services more?"
            data={charts.demandMix || []}
            totalLabel="Requests"
            badgeText={demandBadge}
            icon={ShoppingBag}
          />

          {/* 4. Shop Type % Share */}
          <Chart3DPieDonut
            title="Shop Type Share (%)"
            subtitle="Percentage split between Product Shops and Service Shops"
            data={charts.shopTypeMix || []}
            totalLabel="Shops"
            donut={false}
            icon={PieChart}
          />

          {/* 5. Top Shop Categories (%) */}
          <Chart3DHorizontalBars
            title="Shop Categories Share"
            subtitle="Which neighborhood categories have the most registered shops"
            items={charts.topShopCategories || []}
            unitLabel="shops"
            icon={Layers}
          />

          {/* 6. Most Used Courier Platforms */}
          <Chart3DHorizontalBars
            title="Most Used Delivery Couriers"
            subtitle="Ranked by shop owner parcel dispatches across active BD courier portals"
            items={charts.courierUsage || []}
            unitLabel="uses"
            badgeText={courierBadge}
            emptyMessage="Courier usage appears automatically when shop owners click Send Delivery on courier portals."
            icon={Truck}
          />

          {/* 7. Order Fulfillment Mode */}
          <Chart3DPieDonut
            title="Order Fulfillment Split"
            subtitle="Home Delivery vs Shop Pickup orders"
            data={charts.fulfillmentMix || []}
            totalLabel="Orders"
            icon={Package}
          />

          {/* 8. Owner Subscription Plans */}
          <Chart3DPieDonut
            title="Owner Subscription Plans"
            subtitle="Starter (Free) vs Growth Pro vs Elite Pro adoption"
            data={charts.planMix || []}
            totalLabel="Owners"
            icon={Crown}
          />
        </div>
      </div>
    );
  }

  if (isOwner && ownerAnalytics) {
    const topCourier = ownerAnalytics.couriers?.[0];
    const courierBadge =
      topCourier && topCourier.value > 0 ? `#1 ${topCourier.name}` : "Directory Ready";

    return (
      <div data-testid="owner-analytics-3d" className="mt-4 sm:mt-5 space-y-3.5 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-700 flex items-center gap-1.5">
              <BarChart3 size={14} /> Your Storefront Animated Analytics
            </p>
            <h2 className="mt-0.5 text-base sm:text-lg font-black text-forest dark:text-white">
              Sales, Demand, Catalog &amp; Courier Performance
            </h2>
          </div>
          {setTab && (
            <button
              type="button"
              onClick={() => setTab("delivery")}
              className="btn btn-xs sm:btn-sm rounded-full border border-emerald-300 bg-emerald-50 text-forest hover:bg-forest hover:text-white"
            >
              <Truck size={14} /> Send Parcel via Courier
            </button>
          )}
        </div>

        <ChartRadialRingsCard items={ownerAnalytics.radialRings} />

        <div className="grid gap-3.5 lg:grid-cols-2">
          {/* 1. Dual-Color 3D Sales Graph (Owner's Product Revenue vs Service Revenue) */}
          <Chart3DDualSalesBar
            title="Your Product vs Service Sales"
            subtitle="Track your product orders (Emerald) and service bookings revenue (Blue) together"
            dailyData={ownerAnalytics.timeline.daily}
            monthlyData={ownerAnalytics.timeline.monthly}
            totals={ownerAnalytics.timeline.totals}
            icon={TrendingUp}
          />

          {/* 2. Customer Orders vs Bookings */}
          <Chart3DPieDonut
            title="Customer Demand: Orders vs Bookings"
            subtitle="Which side of your business receives more customer requests"
            data={ownerAnalytics.demandMix}
            totalLabel="Total"
            badgeText={ownerAnalytics.demandWinner}
            icon={ShoppingBag}
          />

          {/* 3. Catalog Mix (Products vs Services) & Shop Split */}
          <Chart3DPieDonut
            title="Your Catalog & Shop Share"
            subtitle="Balance between listed Products and Bookable Services"
            data={
              products.length + services.length > 0
                ? ownerAnalytics.catalogMix
                : ownerAnalytics.shopMix
            }
            totalLabel="Listings"
            donut={false}
            icon={PieChart}
          />

          {/* 4. Top Performing Products / Services */}
          <Chart3DHorizontalBars
            title="Top Performing Listings"
            subtitle="Ranked by total units sold and service bookings received"
            items={ownerAnalytics.topItems}
            unitLabel="orders/bkg"
            emptyMessage="Add products or services to see your top performers."
            icon={Package}
          />

          {/* 5. Fulfillment Split (Delivery vs Pickup) */}
          <Chart3DPieDonut
            title="Your Delivery vs Pickup Orders"
            subtitle="Share of home delivery parcels vs in-shop customer pickups"
            data={ownerAnalytics.fulfillmentMix}
            totalLabel="Orders"
            icon={Store}
          />

          {/* 6. Most Used Courier Services */}
          <Chart3DHorizontalBars
            title="Most Used Courier Platforms"
            subtitle="Popular Admin-verified Bangladesh delivery portals used to ship parcels"
            items={ownerAnalytics.couriers}
            unitLabel="uses"
            badgeText={courierBadge}
            emptyMessage="Use the Delivery tab to dispatch orders via your preferred courier."
            icon={Truck}
          />
        </div>
      </div>
    );
  }

  return null;
}
