import { motion, useReducedMotion } from "framer-motion";

const RISE_EASE = [0.22, 1, 0.36, 1];
const RELAX_EASE = [0.16, 1, 0.3, 1];

export function RiseCard({
  index = 0,
  immediateCount = 8,
  distance = 44,
  direction = "up",
  className = "h-full",
  children,
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const isDown = direction === "down";
  const offsetY = isDown ? -Math.min(distance, 28) : distance;
  const startScale = isDown ? 0.985 : 0.965;
  const duration = isDown ? 0.58 : 0.52;
  const ease = isDown ? RELAX_EASE : RISE_EASE;

  const isImmediate = index < immediateCount;
  const delay = isImmediate
    ? Math.min(index, 14) * (isDown ? 0.026 : immediateCount > 10 ? 0.032 : 0.05)
    : (index % 5) * (isDown ? 0.03 : 0.04);

  if (isImmediate) {
    return (
      <motion.div
        initial={{ opacity: 0, y: offsetY, scale: startScale }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration, delay, ease }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: offsetY, scale: startScale }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: isDown ? 0.55 : 0.5, delay, ease }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function RiseSection({
  delay = 0,
  distance = 36,
  direction = "up",
  immediate = false,
  className = "",
  children,
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  const isDown = direction === "down";
  const offsetY = isDown ? -Math.min(distance, 26) : distance;
  const duration = isDown ? 0.56 : immediate ? 0.48 : 0.54;
  const ease = isDown ? RELAX_EASE : RISE_EASE;

  if (immediate) {
    return (
      <motion.div
        initial={{ opacity: 0, y: offsetY }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration, delay, ease }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: offsetY }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration, delay, ease }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
