import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { Server } from "socket.io";
import { connectDatabase } from "./config/db.js";
import { protect } from "./middlewares/authMiddleware.js";
import { sanitizeInput } from "./middlewares/sanitizeInput.js";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { uploadImage, uploadImages, uploadVideo } from "./middlewares/upload.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import {
  bookingRoutes, categoryRoutes, messageRoutes, notificationRoutes, orderRoutes, reportRoutes,
  postRoutes, productRoutes, reviewRoutes, serviceRoutes, shopRoutes,
} from "./routes/resourceRoutes.js";
import User from "./models/User.js";
import searchRoutes from "./routes/searchRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import campaignRoutes from "./routes/campaignRoutes.js";
import clipRoutes from "./routes/clipRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import supportRoutes from "./routes/supportRoutes.js";
import deliveryPartnerRoutes from "./routes/deliveryPartnerRoutes.js";
import aiAssistantRoutes from "./routes/aiAssistantRoutes.js";
import privacyPolicyRoutes from "./routes/privacyPolicyRoutes.js";
import { registerChatSocketHandlers, registerSupportGuestSocketHandlers } from "./sockets/chatSocket.js";
import { bkashCallback } from "./controllers/bkashPaymentController.js";
import { startBkashPaymentReconciliation } from "./utils/reconcileBkashPayments.js";
import { seedShopCategories } from "./utils/seedCategories.js";
import { seedDeliveryPartners } from "./utils/seedDeliveryPartners.js";
import { ensureInitialAdmin } from "./userseed.js";
import { startDriftPurgeScheduler } from "./utils/driftCleanup.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET must be configured with at least 32 characters before starting LocalSphere");
}

const app = express();
const server = http.createServer(app);
const clientUrlEnv = process.env.CLIENT_URL || process.env.CLIENT_APP_URL || "";
const renderExternalUrl = process.env.RENDER_EXTERNAL_URL || "";
const rawOrigins = [
  clientUrlEnv,
  renderExternalUrl,
  "http://localhost:5173",
  "http://localhost:3320",
  "http://localhost:3000",
].filter(Boolean);

const allowedOrigins = [...new Set(rawOrigins.flatMap((o) => o.split(",").map((s) => s.trim().replace(/\/$/, ""))))];

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = String(origin).trim().replace(/\/$/, "");
  if (allowedOrigins.includes(normalized)) return true;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return true;
    if (host.endsWith(".onrender.com")) return true;
    return false;
  } catch {
    return false;
  }
}

const io = new Server(server, {
  cors: {
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) return callback(null, true);
      callback(null, false);
    },
    credentials: true,
  },
});

app.set("trust proxy", 1);
app.set("io", io);
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:"],
      mediaSrc: ["'self'", "blob:", "https:"],
      connectSrc: ["'self'", "ws:", "wss:", "https:"],
      workerSrc: ["'self'", "blob:"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'", "https:"],
      upgradeInsecureRequests: null,
    },
  },
  crossOriginResourcePolicy: { policy: "cross-origin" },
  frameguard: { action: "deny" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  hsts: { maxAge: 15552000, includeSubDomains: true },
  xContentTypeOptions: true,
}));
app.use((_req, res, next) => {
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)");
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) return callback(null, true);
    callback(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(cookieParser());
app.use(sanitizeInput);
app.use("/api", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 50000,
  skip: () => process.env.NODE_ENV !== "production",
  standardHeaders: "draft-7",
  legacyHeaders: false,
}));
app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10000,
  skip: (req) => process.env.NODE_ENV !== "production" || req.method === "GET" || req.path === "/me" || req.path.endsWith("/me"),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many login attempts, please try again in a few minutes." },
}));
const createProdLimiter = (limit, message) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  skip: () => process.env.NODE_ENV !== "production",
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message },
});
app.use("/api/auth/forgot-password", createProdLimiter(20, "Too many password reset requests. Please try again later."));
app.use("/api/users/me/password", createProdLimiter(20, "Too many password update attempts. Please try again later."));
app.use("/api/uploads", createProdLimiter(120, "Too many file uploads. Please wait a moment."));
app.use("/api/ai-assistant", createProdLimiter(180, "Too many AI assistant requests. Please pause briefly."));
app.use("/api/support/upload", createProdLimiter(25, "Too many support image uploads. Please wait a few minutes."));
app.use("/api/support", createProdLimiter(180, "Too many support chat requests. Please wait a moment."));

const uploadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../uploads");
app.use("/uploads", express.static(uploadsDir, {
  setHeaders(res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", "inline");
  },
}));

app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "localsphere-api" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/shops", shopRoutes);
app.use("/api/products", productRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/campaigns", campaignRoutes);
app.use("/api/clips", clipRoutes);
app.use("/api/reports", reportRoutes);
app.get("/api/payments/bkash/callback", bkashCallback);
app.post("/api/uploads/image", protect, uploadImage);
app.post("/api/uploads/images", protect, uploadImages);
app.post("/api/uploads/video", protect, uploadVideo);
app.use("/api/admin", adminRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/delivery-partners", deliveryPartnerRoutes);
app.use("/api/ai-assistant", aiAssistantRoutes);
app.use("/api/privacy-policy", privacyPolicyRoutes);
app.use("/api", notFound);
const frontendDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../frontend/dist");
const clientBuild = existsSync(path.join(frontendDist, "index.html"))
  ? frontendDist
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
if (existsSync(path.join(clientBuild, "index.html"))) {
  app.use(express.static(clientBuild, { index: false }));
  app.get("*", (_req, res) => res.sendFile(path.join(clientBuild, "index.html")));
}
app.use(notFound);
app.use(errorHandler);

io.use(async (socket, next) => {
  try {
    const authToken = socket.handshake.auth?.token;
    const cookieToken = socket.handshake.headers.cookie
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("token="))
      ?.slice(6);
    const token = authToken || cookieToken;
    if (token) {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
        const user = await User.findById(payload.sub).select("_id role status");
        if (user && user.status === "active") {
          socket.userId = String(user._id);
          socket.userRole = user.role;
          return next();
        }
        if (authToken) return next(new Error("Account unavailable"));
      } catch {
        if (authToken) return next(new Error("Session is invalid or expired"));
      }
    }
    const supportGuestToken = String(socket.handshake.auth?.supportGuestToken || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (supportGuestToken && supportGuestToken.length >= 6) {
      socket.supportGuestToken = supportGuestToken.slice(0, 80);
      return next();
    }
    // Allow unauthenticated guests on public broadcast channels (clips, delivery partners, privacy policy)
    // without joining private user/admin rooms or receiving presence updates.
    socket.isPublic = true;
    return next();
  } catch (error) {
    return next(error);
  }
});
io.on("connection", (socket) => {
  socket.join("public:updates");
  if (socket.supportGuestToken) {
    socket.join(`support_guest:${socket.supportGuestToken}`);
    registerSupportGuestSocketHandlers(io, socket);
  }
  if (!socket.userId) return;
  socket.join("auth:users");
  socket.join(`user:${socket.userId}`);
  if (socket.userRole === "admin") {
    socket.join("admin:support");
  }
  registerChatSocketHandlers(io, socket);
  socket.on("join:conversation", (participants) => {
    if (
      !Array.isArray(participants)
      || participants.length !== 2
      || !participants.every((id) => typeof id === "string" && mongoose.isValidObjectId(id))
      || !participants.includes(socket.userId)
    ) {
      return;
    }
    socket.join([...participants].sort().join(":"));
  });
});

const port = Number(process.env.PORT || 3320);
connectDatabase().then(async () => {
  await seedShopCategories();
  await ensureInitialAdmin();
  await seedDeliveryPartners();
  startDriftPurgeScheduler();
}).then(() => {
  startBkashPaymentReconciliation(io);
  server.listen(port, () => console.info(`LocalSphere API listening on port ${port}`));
}).catch((error) => {
  console.error("Unable to start LocalSphere:", error);
  process.exitCode = 1;
});

export { app, server, io, isAllowedOrigin };
