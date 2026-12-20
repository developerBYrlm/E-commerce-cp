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
import { registerChatSocketHandlers } from "./sockets/chatSocket.js";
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
  const normalized = origin.replace(/\/$/, "");
  if (allowedOrigins.includes(normalized)) return true;
  if (normalized.endsWith(".onrender.com")) return true;
  if (normalized.includes("localhost") || normalized.includes("127.0.0.1")) return true;
  return false;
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
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));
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

const uploadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../uploads");
app.use("/uploads", express.static(uploadsDir));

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
    const token = socket.handshake.auth?.token || socket.handshake.headers.cookie?.split("; ").find((part) => part.startsWith("token="))?.slice(6);
    if (token) {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(payload.sub).select("_id role status");
      if (!user || user.status !== "active") return next(new Error("Account unavailable"));
      socket.userId = String(user._id);
      socket.userRole = user.role;
      return next();
    }
    const supportGuestToken = String(socket.handshake.auth?.supportGuestToken || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
    if (supportGuestToken && supportGuestToken.length >= 6) {
      socket.supportGuestToken = supportGuestToken.slice(0, 80);
      return next();
    }
    return next(new Error("Authentication required"));
  } catch (error) {
    next(error);
  }
});
io.on("connection", (socket) => {
  if (socket.supportGuestToken) {
    socket.join(`support_guest:${socket.supportGuestToken}`);
  }
  if (!socket.userId) return;
  socket.join(`user:${socket.userId}`);
  if (socket.userRole === "admin") {
    socket.join("admin:support");
  }
  registerChatSocketHandlers(io, socket);
  socket.on("join:conversation", (participants) => {
    if (!Array.isArray(participants) || participants.length !== 2 || !participants.includes(socket.userId)) return;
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

export { app, server, io };
