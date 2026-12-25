const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !key.startsWith("$") && !key.includes(".") && !BLOCKED_KEYS.has(key))
        .map(([key, child]) => [key, sanitize(child)])
    );
  }
  return value;
}

export function sanitizeInput(req, _res, next) {
  if (req.body && typeof req.body === "object") req.body = sanitize(req.body);
  if (req.query && typeof req.query === "object") req.query = sanitize(req.query);
  if (req.params && typeof req.params === "object") req.params = sanitize(req.params);
  next();
}
