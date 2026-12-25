import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { sanitize, sanitizeInput } from "../server/middlewares/sanitizeInput.js";
import { errorHandler } from "../server/middlewares/errorHandler.js";
import {
  IMAGE_MIME_TO_EXT,
  VIDEO_MIME_TO_EXT,
  hasValidMagicBytesFromBuffer,
  resolveUploadSubfolder,
} from "../server/middlewares/upload.js";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("sanitizeInput strips NoSQL operators, dotted keys, and prototype keys across body, query, and params", () => {
  const dirty = {
    email: "user@example.com",
    $ne: "bypass",
    "profile.role": "admin",
    nested: {
      ok: true,
      $gt: 0,
      constructor: { polluted: true },
      prototype: { polluted: true },
      ["__proto__"]: { polluted: true },
    },
  };
  const cleaned = sanitize(dirty);
  assert.equal(cleaned.email, "user@example.com");
  assert.equal("$ne" in cleaned, false);
  assert.equal("profile.role" in cleaned, false);
  assert.equal(cleaned.nested.ok, true);
  assert.equal("$gt" in cleaned.nested, false);
  assert.equal(Object.prototype.hasOwnProperty.call(cleaned.nested, "constructor"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(cleaned.nested, "prototype"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(cleaned.nested, "__proto__"), false);

  const req = {
    body: { $where: "1==1", name: "ok" },
    query: { email: { $ne: "" }, search: "rice" },
    params: { id: "abc", "a.b": "bad" },
  };
  let nextCalled = false;
  sanitizeInput(req, {}, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.deepEqual(req.body, { name: "ok" });
  assert.deepEqual(req.query, { email: {}, search: "rice" });
  assert.deepEqual(req.params, { id: "abc" });
});

test("upload security checks MIME allowlist, magic-byte signatures, and folder role guard", () => {
  assert.equal(IMAGE_MIME_TO_EXT["image/svg+xml"], undefined);
  assert.equal(IMAGE_MIME_TO_EXT["text/html"], undefined);
  assert.equal(IMAGE_MIME_TO_EXT["image/jpeg"], ".jpg");
  assert.equal(VIDEO_MIME_TO_EXT["video/mp4"], ".mp4");

  // Valid magic bytes
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"), true);
  assert.equal(
    hasValidMagicBytesFromBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"),
    true
  );
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from("GIF89a......"), "image/gif"), true);
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from("RIFF1234WEBP"), "image/webp"), true);
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]), "video/mp4"), true);
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01]), "video/webm"), true);
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from("OggS\x00\x02"), "video/ogg"), true);

  // Spoofed HTML disguised as JPEG/PNG/MP4 must fail
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from("<script>alert(1)</script>"), "image/jpeg"), false);
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from("<svg onload=alert(1)>"), "image/png"), false);
  assert.equal(hasValidMagicBytesFromBuffer(Buffer.from("not-a-video"), "video/mp4"), false);

  // Customers cannot force upload into owners folder
  assert.equal(resolveUploadSubfolder({ user: { role: "customer" }, query: { folder: "owners" } }), "customers");
  assert.equal(resolveUploadSubfolder({ user: { role: "customer" }, body: { folder: "owners" } }), "customers");
  assert.equal(resolveUploadSubfolder({ user: { role: "owner" }, query: {} }), "owners");
  assert.equal(resolveUploadSubfolder({ user: { role: "admin" }, query: {} }), "owners");
});

test("errorHandler masks uncaught 500 error details in production", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevConsoleError = console.error;
  process.env.NODE_ENV = "production";
  console.error = () => {};
  let capturedStatus = null;
  let capturedJson = null;
  const res = {
    status(code) { capturedStatus = code; return this; },
    json(body) { capturedJson = body; return this; },
  };
  try {
    errorHandler(new Error("SENSITIVE_DB_HOST_STRING"), {}, res, () => {});
    assert.equal(capturedStatus, 500);
    assert.equal(capturedJson.message, "An unexpected server error occurred");
  } finally {
    process.env.NODE_ENV = prevEnv;
    console.error = prevConsoleError;
  }
});

test("server CORS uses strict URL parsing, public sockets avoid presence leaks, and JWT enforces HS256", () => {
  const serverSrc = fs.readFileSync(path.join(rootDir, "server/server.js"), "utf8");
  assert.equal(serverSrc.includes('normalized.includes("localhost")'), false);
  assert.ok(serverSrc.includes("new URL(normalized)"));
  assert.ok(serverSrc.includes('host === "localhost"'));
  assert.ok(serverSrc.includes('algorithms: ["HS256"]'));
  assert.ok(serverSrc.includes('socket.join("public:updates")'));
  assert.ok(serverSrc.includes('socket.join("auth:users")'));
  assert.ok(serverSrc.includes("Permissions-Policy"));
  assert.ok(serverSrc.includes("X-Content-Type-Options"));
  assert.ok(serverSrc.includes("mongoose.isValidObjectId(id)"));

  const chatSocketSrc = fs.readFileSync(path.join(rootDir, "server/sockets/chatSocket.js"), "utf8");
  assert.equal(chatSocketSrc.includes('io.emit("presence:update"'), false);
  assert.ok(chatSocketSrc.includes('io.to("auth:users").emit("presence:update"'));

  const tokenSrc = fs.readFileSync(path.join(rootDir, "server/utils/token.js"), "utf8");
  assert.ok(tokenSrc.includes('algorithm: "HS256"'));

  const authMwSrc = fs.readFileSync(path.join(rootDir, "server/middlewares/authMiddleware.js"), "utf8");
  assert.equal((authMwSrc.match(/algorithms:\s*\["HS256"\]/g) || []).length, 2);

  const authCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/authController.js"), "utf8");
  assert.equal(authCtrlSrc.includes("admin ? 6 : 10"), false);
  assert.ok(authCtrlSrc.includes("getSessionCookieOptions(req)"));
  assert.equal((authCtrlSrc.match(/algorithms:\s*\["HS256"\]/g) || []).length, 3);

  const resourceCtrlSrc = fs.readFileSync(path.join(rootDir, "server/controllers/resourceController.js"), "utf8");
  assert.ok(resourceCtrlSrc.includes('requestedMine && req.user && ["owner", "admin"].includes(req.user.role)'));
});

test("HostingNoticeModal removes under-processing banner and Footer displays version beside copyright", () => {
  const hostingSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/HostingNoticeModal.jsx"), "utf8");
  assert.equal(hostingSrc.includes("Project Under Processing"), false);
  assert.equal(hostingSrc.includes("97%"), false);
  assert.equal(hostingSrc.includes("3% left"), false);
  assert.ok(hostingSrc.includes("Render Free Hosting Server"));
  assert.ok(hostingSrc.includes("Images"));
  assert.ok(hostingSrc.includes("Videos"));
  assert.ok(hostingSrc.includes("Clips"));
  assert.ok(hostingSrc.includes("Maps"));

  const footerSrc = fs.readFileSync(path.join(rootDir, "frontend/src/components/Footer.jsx"), "utf8");
  assert.ok(footerSrc.includes("LocalSphere. Made for the neighborhood. · v{APP_VERSION}"));

  const viteSrc = fs.readFileSync(path.join(rootDir, "frontend/vite.config.js"), "utf8");
  assert.ok(viteSrc.includes("__APP_VERSION__"));
});

test("AuthPage rejects backslash open redirects and AuthContext clears user id on logout", () => {
  const authPageSrc = fs.readFileSync(path.join(rootDir, "frontend/src/pages/AuthPage.jsx"), "utf8");
  assert.ok(authPageSrc.includes('!redirectParam.startsWith("/\\\\")'));

  const authCtxSrc = fs.readFileSync(path.join(rootDir, "frontend/src/contexts/AuthContext.jsx"), "utf8");
  assert.ok(authCtxSrc.includes('localStorage.removeItem("ls_current_user_id")'));
});
