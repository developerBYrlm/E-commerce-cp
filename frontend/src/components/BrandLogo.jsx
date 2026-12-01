import { useId } from "react";

const SIZE_MAP = {
  xs: { icon: "h-6 w-6", text: "text-sm", gap: "gap-1.5" },
  sm: { icon: "h-8 w-8", text: "text-lg", gap: "gap-2" },
  md: { icon: "h-10 w-10", text: "text-xl", gap: "gap-2.5" },
  lg: { icon: "h-14 w-14", text: "text-2xl", gap: "gap-3" },
};

export function BrandMark({ className = "h-10 w-10", variant = "light" }) {
  const uid = useId().replace(/:/g, "");
  const pinId = `ls-pin-${uid}`;
  const faceId = `ls-face-${uid}`;
  const isDarkSurface = variant === "dark";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="-170 -174 340 356"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={pinId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={isDarkSurface ? "#10B981" : "#1B3D30"} />
          <stop offset="100%" stopColor={isDarkSurface ? "#059669" : "#0E241C"} />
        </linearGradient>
        <linearGradient id={faceId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      <path
        d="M 0 -164 C -94 -164, -158 -98, -158 -6 C -158 76, -34 152, 0 166 C 34 152, 158 76, 158 -6 C 158 -98, 94 -164, 0 -164 Z"
        fill={`url(#${pinId})`}
        stroke={isDarkSurface ? "#D2F36B" : "none"}
        strokeWidth={isDarkSurface ? "8" : "0"}
      />
      <circle cx="0" cy="-14" r="118" fill="#F5F7F2" />
      <polygon
        points="0,-106 86,-56 0,-6 -86,-56"
        fill="#D2F36B"
        stroke="#1B3D30"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <polygon
        points="-86,-56 0,-6 0,92 -86,42"
        fill="#1B3D30"
        stroke="#1B3D30"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <polygon
        points="0,-6 86,-56 86,42 0,92"
        fill={`url(#${faceId})`}
        stroke="#1B3D30"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M -56 -15 L -56 33 L -26 50"
        fill="none"
        stroke="#F5F7F2"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 56 -15 L 26 2 L 26 24 L 56 7 L 56 30 L 26 47"
        fill="none"
        stroke="#F5F7F2"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="0" cy="-56" r="11" fill="#1B3D30" />
    </svg>
  );
}

export default function BrandLogo({
  size = "md",
  variant = "light",
  showText = true,
  className = "",
}) {
  const s = SIZE_MAP[size] || SIZE_MAP.md;
  const isDark = variant === "dark";

  return (
    <span className={`inline-flex shrink-0 items-center ${s.gap} ${className}`}>
      <BrandMark className={s.icon} variant={variant} />
      {showText && (
        <span
          className={`${s.text} font-extrabold tracking-tight ${
            isDark ? "text-white" : "text-forest dark:text-white"
          }`}
        >
          Local<span className={isDark ? "text-lime" : "text-emerald-600 dark:text-emerald-400"}>Sphere</span>
        </span>
      )}
    </span>
  );
}
