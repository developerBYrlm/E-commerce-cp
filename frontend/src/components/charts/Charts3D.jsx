import { useId, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { formatCurrency } from "../../utils/currency";

function formatCompactMoney(val) {
  const num = Number(val || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(num >= 10_000 ? 0 : 1)}k`;
  return `${Math.round(num)}`;
}

function polarToCartesian(cx, cy, radius, angleRad) {
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

function describePieSlice(cx, cy, r, startAngle, endAngle) {
  const span = Math.min(endAngle - startAngle, Math.PI * 1.999);
  const adjustedEnd = startAngle + span;
  const p1 = polarToCartesian(cx, cy, r, startAngle);
  const p2 = polarToCartesian(cx, cy, r, adjustedEnd);
  const largeArc = span > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${p1.x} ${p1.y} A ${r} ${r} 0 ${largeArc} 1 ${p2.x} ${p2.y} Z`;
}

function buildSmoothSplinePath(points = []) {
  if (!points.length) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Clean Circular Ring Gauges Row (Sample Image 3 style: crisp circular progress rings)
 */
export function ChartRadialRingsCard({ items = [] }) {
  if (!items.length) return null;

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item, idx) => {
        const pct = Math.min(100, Math.max(0, Number(item.percent ?? 0)));
        const r = 23;
        const circumference = 2 * Math.PI * r;
        const color = item.color || "#10b981";

        return (
          <motion.div
            key={item.key || item.label || idx}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
            className="group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-[0_6px_20px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="relative grid h-14 w-14 shrink-0 place-items-center">
              <svg viewBox="0 0 60 60" className="h-14 w-14 -rotate-90">
                <circle
                  cx="30"
                  cy="30"
                  r={r}
                  fill="none"
                  stroke="rgba(226, 232, 240, 0.85)"
                  strokeWidth="6"
                />
                <motion.circle
                  cx="30"
                  cy="30"
                  r={r}
                  fill="none"
                  stroke={color}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: circumference * (1 - pct / 100) }}
                  transition={{ duration: 0.85, delay: 0.1 + idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <span className="absolute text-[11px] font-black text-forest dark:text-white">
                {pct}%
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {item.label}
              </p>
              <p className="mt-0.5 truncate text-sm font-black text-forest dark:text-white">
                {item.valueText ?? item.value}
              </p>
              {item.subText && (
                <p className="truncate text-[10px] font-semibold" style={{ color }}>
                  {item.subText}
                </p>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

/**
 * Modern Rounded Segmented Donut Ring (Sample Image 2) & Clean Flat Circular Pie (Sample Image 3)
 */
export function Chart3DPieDonut({
  title,
  subtitle,
  data = [],
  donut = true,
  totalLabel = "Total",
  valueFormatter = (v) => v,
  badgeText = "",
  icon: Icon = null,
}) {
  const uid = useId().replace(/:/g, "");
  const [hoveredKey, setHoveredKey] = useState(null);

  const normalized = useMemo(() => {
    const clean = (data || []).map((d, i) => ({
      ...d,
      key: d.key || d.label || `slice-${i}`,
      value: Math.max(0, Number(d.value || 0)),
      color: d.color || ["#10b981", "#0ea5e9", "#8b5cf6", "#f59e0b", "#ec4899"][i % 5],
    }));
    const sum = clean.reduce((acc, s) => acc + s.value, 0);
    return { items: clean, sum };
  }, [data]);

  const segments = useMemo(() => {
    const { items, sum } = normalized;
    if (sum <= 0) return [];
    const activeItems = items.filter((it) => it.value > 0);
    const radius = 58;
    const circumference = 2 * Math.PI * radius;
    const gapPx = activeItems.length > 1 ? 14 : 0;

    let cumFraction = 0;
    let angleCursor = -Math.PI / 2;

    return activeItems.map((it) => {
      const fraction = it.value / sum;
      const segLen = Math.max(6, fraction * circumference - gapPx);
      const startOffset = -(cumFraction * circumference);
      cumFraction += fraction;

      const startAngle = angleCursor;
      const endAngle = angleCursor + fraction * Math.PI * 2;
      const midAngle = (startAngle + endAngle) / 2;
      angleCursor = endAngle;

      return {
        ...it,
        fraction,
        percent: Math.round(fraction * 1000) / 10,
        segLen,
        circumference,
        startOffset,
        startAngle,
        endAngle,
        midAngle,
      };
    });
  }, [normalized]);

  const activeSeg = segments.find((s) => s.key === hoveredKey) || null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col justify-between rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_8px_28px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm sm:text-base font-extrabold text-forest dark:text-white">
                {title}
              </h3>
              {badgeText && (
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-lime">
                  {badgeText}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {Icon && (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-slate-50 border border-slate-200/70 text-forest dark:border-slate-700 dark:bg-slate-800 dark:text-lime">
              <Icon size={15} />
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          {/* Perfect Circular Modern Ring or Flat Circular Pie */}
          <div className="relative grid h-40 w-40 shrink-0 place-items-center">
            {normalized.sum === 0 ? (
              <div className="grid h-36 w-36 place-items-center rounded-full border-4 border-dashed border-slate-200 bg-slate-50/70 text-center text-xs font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800/40">
                No data yet
              </div>
            ) : donut ? (
              <>
                <svg viewBox="0 0 160 160" className="h-40 w-40 -rotate-90 overflow-visible select-none">
                  <defs>
                    <filter id={`ringGlow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.14" />
                    </filter>
                  </defs>
                  {/* Soft base track */}
                  <circle
                    cx="80"
                    cy="80"
                    r="58"
                    fill="none"
                    stroke="rgba(226, 232, 240, 0.45)"
                    strokeWidth="20"
                  />
                  {segments.map((seg, idx) => {
                    const isActive = activeSeg?.key === seg.key;
                    return (
                      <motion.circle
                        key={seg.key}
                        cx="80"
                        cy="80"
                        r="58"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={isActive ? 24 : 20}
                        strokeLinecap="round"
                        strokeDasharray={`${seg.segLen} ${seg.circumference}`}
                        initial={{ strokeDashoffset: seg.startOffset + seg.segLen }}
                        animate={{ strokeDashoffset: seg.startOffset }}
                        transition={{ duration: 0.75, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                        onMouseEnter={() => setHoveredKey(seg.key)}
                        onMouseLeave={() => setHoveredKey(null)}
                        onClick={() => setHoveredKey(isActive ? null : seg.key)}
                        className="cursor-pointer transition-all duration-200"
                        style={{
                          opacity: hoveredKey && !isActive ? 0.55 : 1,
                          filter: isActive ? `url(#ringGlow-${uid})` : undefined,
                        }}
                      />
                    );
                  })}
                </svg>

                {/* Crisp Center Total / Active Readout */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {activeSeg ? activeSeg.label : totalLabel}
                  </span>
                  <span className="mt-0.5 text-xl font-black tracking-tight text-forest dark:text-white leading-none">
                    {activeSeg ? `${activeSeg.percent}%` : valueFormatter(normalized.sum)}
                  </span>
                  {activeSeg && (
                    <span className="mt-0.5 text-[10px] font-bold text-emerald-700 dark:text-lime">
                      {valueFormatter(activeSeg.value)}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <svg viewBox="0 0 160 160" className="h-40 w-40 overflow-visible select-none">
                {segments.map((seg, idx) => {
                  const isActive = activeSeg?.key === seg.key;
                  const shift = isActive ? 6 : 0;
                  const dx = Math.cos(seg.midAngle) * shift;
                  const dy = Math.sin(seg.midAngle) * shift;
                  const labelPos = polarToCartesian(80 + dx, 80 + dy, 40, seg.midAngle);

                  return (
                    <motion.g
                      key={seg.key}
                      initial={{ scale: 0.85, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1, x: dx, y: dy }}
                      transition={{ duration: 0.45, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                      onMouseEnter={() => setHoveredKey(seg.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => setHoveredKey(isActive ? null : seg.key)}
                      className="cursor-pointer"
                      style={{ transformOrigin: "80px 80px" }}
                    >
                      <path
                        d={describePieSlice(80, 80, 68, seg.startAngle, seg.endAngle)}
                        fill={seg.color}
                        stroke="#ffffff"
                        strokeWidth="3"
                        opacity={hoveredKey && !isActive ? 0.65 : 1}
                      />
                      {seg.percent >= 12 && (
                        <text
                          x={labelPos.x}
                          y={labelPos.y}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="12"
                          fontWeight="800"
                          fill="#ffffff"
                          className="pointer-events-none"
                        >
                          {Math.round(seg.percent)}%
                        </text>
                      )}
                    </motion.g>
                  );
                })}
              </svg>
            )}
          </div>

          {/* Crisp Convertico-Style Clean Aligned Legend */}
          <div className="w-full min-w-0 flex-1 space-y-2">
            {normalized.items.map((item) => {
              const pct = normalized.sum > 0 ? Math.round((item.value / normalized.sum) * 1000) / 10 : 0;
              const isActive = activeSeg?.key === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => setHoveredKey(isActive ? null : item.key)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition ${
                    isActive
                      ? "bg-emerald-50/90 ring-1 ring-emerald-300/80 dark:bg-emerald-950/50 dark:ring-emerald-700"
                      : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                      {item.label}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-extrabold text-forest dark:text-white">
                    <span className="text-[11px] font-semibold text-slate-400">
                      {valueFormatter(item.value)}
                    </span>
                    <span className="min-w-[42px] text-right font-black text-forest dark:text-white">
                      {pct}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </motion.section>
  );
}

/**
 * Dual-Color Analytics Graph (Sample Image 2 "Balance analytics" Wave + "Total sales" Capsule Bars)
 * Shows Product Sales vs Service Bookings Revenue side-by-side in different colors.
 */
export function Chart3DDualSalesBar({
  title = "Product vs Service Sales Overview",
  subtitle = "Compare product sales and service booking revenue on the same animated graph",
  dailyData = [],
  monthlyData = [],
  totals = { productRevenue: 0, serviceRevenue: 0 },
  icon: Icon = null,
}) {
  const uid = useId().replace(/:/g, "");
  const [period, setPeriod] = useState("monthly"); // 'daily' | 'monthly'
  const [chartMode, setChartMode] = useState("wave"); // 'wave' | 'bars'
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const series = period === "daily" ? dailyData : monthlyData;
  const maxVal = useMemo(() => {
    const peak = Math.max(
      100,
      ...series.flatMap((d) => [Number(d.productRevenue || 0), Number(d.serviceRevenue || 0)])
    );
    return peak * 1.18;
  }, [series]);

  const prodColor = "#10b981"; // Emerald for Products
  const srvColor = "#2563eb"; // Cobalt Blue for Services (matching crisp contrast in Sample 2)
  const chartW = 640;
  const chartH = 225;
  const padL = 52;
  const padR = 20;
  const padT = 30;
  const padB = 32;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const baseLineY = padT + plotH;

  const groupWidth = series.length ? plotW / series.length : plotW;
  const barW = Math.min(14, Math.max(8, groupWidth * 0.16));

  const waveGeometry = useMemo(() => {
    if (!series.length) {
      return { prodPts: [], srvPts: [], prodPath: "", srvPath: "", prodArea: "", srvArea: "", calloutIdx: 0 };
    }
    const prodPts = series.map((pt, idx) => {
      const x = padL + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
      const val = Number(pt.productRevenue || 0);
      const y = baseLineY - (val / maxVal) * plotH;
      return { x, y, val };
    });
    const srvPts = series.map((pt, idx) => {
      const x = padL + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
      const val = Number(pt.serviceRevenue || 0);
      const y = baseLineY - (val / maxVal) * plotH;
      return { x, y, val };
    });

    // Find peak combined point for floating Convertico pill callout when not hovered
    let peakIdx = series.length - 1;
    let peakSum = -1;
    series.forEach((pt, idx) => {
      const s = Number(pt.productRevenue || 0) + Number(pt.serviceRevenue || 0);
      if (s >= peakSum) {
        peakSum = s;
        peakIdx = idx;
      }
    });

    const prodPath = buildSmoothSplinePath(prodPts);
    const srvPath = buildSmoothSplinePath(srvPts);
    const firstX = prodPts[0].x.toFixed(2);
    const lastX = prodPts[prodPts.length - 1].x.toFixed(2);
    const prodArea = `${prodPath} L ${lastX} ${baseLineY} L ${firstX} ${baseLineY} Z`;
    const srvArea = `${srvPath} L ${lastX} ${baseLineY} L ${firstX} ${baseLineY} Z`;

    return { prodPts, srvPts, prodPath, srvPath, prodArea, srvArea, calloutIdx: peakIdx };
  }, [series, maxVal, baseLineY, plotH, plotW, padL]);

  const focusIdx = hoveredIdx !== null ? hoveredIdx : waveGeometry.calloutIdx;
  const focusPoint = series[focusIdx];
  const leaderLabel =
    totals.productRevenue > totals.serviceRevenue
      ? "Products Lead Revenue"
      : totals.serviceRevenue > totals.productRevenue
        ? "Services Lead Revenue"
        : "Balanced Revenue";

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="col-span-full rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_8px_28px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {Icon && (
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-slate-50 border border-slate-200/70 text-forest dark:border-slate-700 dark:bg-slate-800 dark:text-lime">
                <Icon size={15} />
              </span>
            )}
            <h3 className="text-sm sm:text-base font-black tracking-tight text-forest dark:text-white">
              {title}
            </h3>
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:border-emerald-800 dark:text-lime">
              {leaderLabel}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-3 rounded-full border border-slate-200/80 bg-slate-50/70 px-3 py-1 text-[11px] font-bold dark:border-slate-700 dark:bg-slate-800">
            <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Products ({formatCurrency(totals.productRevenue || 0)})
            </span>
            <span className="flex items-center gap-1.5 text-blue-700 dark:text-sky-400">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
              Services ({formatCurrency(totals.serviceRevenue || 0)})
            </span>
          </div>

          <div className="join rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
            {[
              { id: "wave", label: "Smooth Curve" },
              { id: "bars", label: "Capsule Bars" },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setChartMode(m.id);
                  setHoveredIdx(null);
                }}
                className={`btn btn-xs join-item rounded-full border-0 px-2.5 font-bold ${
                  chartMode === m.id
                    ? "bg-forest text-lime"
                    : "bg-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="join rounded-full border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
            {[
              { id: "daily", label: "7 Days" },
              { id: "monthly", label: "6 Months" },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPeriod(opt.id);
                  setHoveredIdx(null);
                }}
                className={`btn btn-xs join-item rounded-full border-0 px-2.5 font-bold ${
                  period === opt.id
                    ? "bg-blue-600 text-white"
                    : "bg-transparent text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive SVG Stage */}
      <div className="mt-3 w-full overflow-x-auto">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full min-w-[440px] select-none">
          <defs>
            <linearGradient id={`waveProdFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={prodColor} stopOpacity="0.18" />
              <stop offset="100%" stopColor={prodColor} stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id={`waveSrvFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={srvColor} stopOpacity="0.16" />
              <stop offset="100%" stopColor={srvColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Y-Axis Scale & Dashed Gridlines */}
          {[0, 0.33, 0.66, 1].map((step) => {
            const gy = baseLineY - step * plotH;
            const yVal = Math.round(step * maxVal);
            return (
              <g key={step}>
                <text
                  x={padL - 8}
                  y={gy + 3}
                  textAnchor="end"
                  fontSize="10"
                  fontWeight="700"
                  fill="#94a3b8"
                >
                  {formatCompactMoney(yVal)}
                </text>
                <line
                  x1={padL}
                  x2={chartW - padR}
                  y1={gy}
                  y2={gy}
                  stroke={step === 0 ? "#e2e8f0" : "rgba(226, 232, 240, 0.7)"}
                  strokeDasharray={step === 0 ? undefined : "4 4"}
                />
              </g>
            );
          })}

          {chartMode === "wave" ? (
            <g key={`wave-${period}`}>
              <motion.path
                d={waveGeometry.prodArea}
                fill={`url(#waveProdFill-${uid})`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6 }}
              />
              <motion.path
                d={waveGeometry.srvArea}
                fill={`url(#waveSrvFill-${uid})`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.08 }}
              />
              <motion.path
                d={waveGeometry.prodPath}
                fill="none"
                stroke={prodColor}
                strokeWidth="3"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.path
                d={waveGeometry.srvPath}
                fill="none"
                stroke={srvColor}
                strokeWidth="3"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.95, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              />

              {/* Hover targets + active floating callout pill (Convertico style!) */}
              {series.map((pt, idx) => {
                const pp = waveGeometry.prodPts[idx];
                const sp = waveGeometry.srvPts[idx];
                if (!pp || !sp) return null;
                const isFocus = focusIdx === idx;
                const sliceW = series.length > 1 ? plotW / (series.length - 1) : plotW;
                const pillY = Math.max(24, Math.min(pp.y, sp.y) - 16);
                const pillX = Math.min(chartW - 76, Math.max(padL + 66, pp.x));
                const combinedAmt = Number(pt.productRevenue || 0) + Number(pt.serviceRevenue || 0);

                return (
                  <g
                    key={pt.key || idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pp.x - sliceW / 2}
                      y={padT - 10}
                      width={sliceW}
                      height={plotH + 34}
                      fill="transparent"
                    />
                    {isFocus && (
                      <line
                        x1={pp.x}
                        x2={pp.x}
                        y1={padT}
                        y2={baseLineY}
                        stroke="#cbd5e1"
                        strokeDasharray="3 3"
                        strokeWidth="1.2"
                      />
                    )}
                    <circle
                      cx={pp.x}
                      cy={pp.y}
                      r={isFocus ? 5 : 2.8}
                      fill="#ffffff"
                      stroke={prodColor}
                      strokeWidth={isFocus ? 3 : 2}
                    />
                    <circle
                      cx={sp.x}
                      cy={sp.y}
                      r={isFocus ? 5 : 2.8}
                      fill="#ffffff"
                      stroke={srvColor}
                      strokeWidth={isFocus ? 3 : 2}
                    />
                    {isFocus && combinedAmt >= 0 && (
                      <g className="pointer-events-none">
                        <rect
                          x={pillX - 58}
                          y={pillY - 22}
                          width="116"
                          height="22"
                          rx="11"
                          fill="#143a2c"
                        />
                        <text
                          x={pillX}
                          y={pillY - 10.5}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="10"
                          fontWeight="800"
                          fill="#ffffff"
                        >
                          {pt.label}: BDT {formatCompactMoney(combinedAmt)}
                        </text>
                      </g>
                    )}
                    <text
                      x={pp.x}
                      y={chartH - 10}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isFocus ? "800" : "600"}
                      fill={isFocus ? "#143a2c" : "#64748b"}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </g>
          ) : (
            <g key={`bars-${period}`}>
              {series.map((pt, idx) => {
                const centerX = padL + idx * groupWidth + groupWidth / 2;
                const pVal = Number(pt.productRevenue || 0);
                const sVal = Number(pt.serviceRevenue || 0);
                const pH = pVal > 0 ? Math.max(10, (pVal / maxVal) * plotH) : 4;
                const sH = sVal > 0 ? Math.max(10, (sVal / maxVal) * plotH) : 4;

                const pX = centerX - barW - 2.5;
                const sX = centerX + 2.5;
                const isFocus = focusIdx === idx;

                return (
                  <g
                    key={pt.key || idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={pX}
                      y={padT}
                      width={barW}
                      height={plotH}
                      rx={barW / 2}
                      fill="rgba(241, 245, 249, 0.85)"
                    />
                    <rect
                      x={sX}
                      y={padT}
                      width={barW}
                      height={plotH}
                      rx={barW / 2}
                      fill="rgba(241, 245, 249, 0.85)"
                    />
                    <motion.rect
                      initial={{ height: 0, y: baseLineY }}
                      animate={{ height: pH, y: baseLineY - pH }}
                      transition={{ duration: 0.5, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                      x={pX}
                      width={barW}
                      rx={barW / 2}
                      fill={prodColor}
                      opacity={hoveredIdx !== null && !isFocus ? 0.55 : 1}
                    />
                    <motion.rect
                      initial={{ height: 0, y: baseLineY }}
                      animate={{ height: sH, y: baseLineY - sH }}
                      transition={{ duration: 0.5, delay: idx * 0.05 + 0.04, ease: [0.16, 1, 0.3, 1] }}
                      x={sX}
                      width={barW}
                      rx={barW / 2}
                      fill={srvColor}
                      opacity={hoveredIdx !== null && !isFocus ? 0.55 : 1}
                    />
                    <text
                      x={centerX}
                      y={chartH - 10}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight={isFocus ? "800" : "600"}
                      fill={isFocus ? "#143a2c" : "#64748b"}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>

      {/* Clean Details Footer */}
      {focusPoint && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-3 py-1.5 text-[11px] dark:bg-slate-800/60">
          <span className="font-bold text-slate-600 dark:text-slate-300">
            Selected: <strong className="text-forest dark:text-white">{focusPoint.label} ({focusPoint.key})</strong>
          </span>
          <div className="flex flex-wrap items-center gap-4 font-bold">
            <span className="text-emerald-700 dark:text-emerald-400">
              Products: {formatCurrency(focusPoint.productRevenue || 0)} ({focusPoint.productOrders || 0} orders)
            </span>
            <span className="text-blue-700 dark:text-sky-400">
              Services: {formatCurrency(focusPoint.serviceRevenue || 0)} ({focusPoint.serviceBookings || 0} bookings)
            </span>
          </div>
        </div>
      )}
    </motion.section>
  );
}

/**
 * Clean Horizontal Ranking & Capsule Progress List (Sample Image 2 "Top products" + Sample Image 3 bars)
 */
export function Chart3DHorizontalBars({
  title,
  subtitle,
  items = [],
  unitLabel = "",
  badgeText = "",
  emptyMessage = "No activity recorded yet.",
  accentColor = "#10b981",
  icon: Icon = null,
}) {
  const maxValue = useMemo(
    () => Math.max(1, ...items.map((it) => Number(it.value || 0))),
    [items]
  );
  const totalValue = useMemo(
    () => items.reduce((acc, it) => acc + Number(it.value || 0), 0),
    [items]
  );

  const palette = ["#10b981", "#2563eb", "#8b5cf6", "#f59e0b", "#ec4899", "#14b8a6"];

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col justify-between rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_8px_28px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm sm:text-base font-extrabold text-forest dark:text-white">
                {title}
              </h3>
              {badgeText && (
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  {badgeText}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {Icon && (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-slate-50 border border-slate-200/70 text-forest dark:border-slate-700 dark:bg-slate-800 dark:text-lime">
              <Icon size={15} />
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-5 text-center text-xs font-medium text-slate-400 dark:border-slate-700">
            {emptyMessage}
          </div>
        ) : (
          <div className="mt-3.5 divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((it, idx) => {
              const val = Number(it.value || 0);
              const pctOfTotal = totalValue > 0 ? Math.round((val / totalValue) * 100) : 0;
              const widthPct = val > 0 ? Math.max(8, Math.round((val / maxValue) * 100)) : 0;
              const barColor = it.color || palette[idx % palette.length] || accentColor;

              return (
                <div key={it.id || it.key || it.name || idx} className="py-2.5 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white dark:ring-slate-900"
                        style={{ backgroundColor: barColor }}
                      />
                      <span className="truncate font-bold text-slate-800 dark:text-slate-100">
                        {it.name || it.label}
                      </span>
                      {it.subLabel && (
                        <span className="hidden sm:inline truncate text-[10px] text-slate-400">
                          · {it.subLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-extrabold text-forest dark:text-white">
                      <span>
                        {val}
                        {unitLabel ? ` ${unitLabel}` : ""}
                      </span>
                      {totalValue > 0 && (
                        <span className="min-w-[34px] text-right text-[11px] font-bold text-emerald-700 dark:text-lime">
                          {pctOfTotal}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${widthPct}%` }}
                      transition={{ duration: 0.65, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  );
}
