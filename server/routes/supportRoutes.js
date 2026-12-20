import { Router } from "express";
import { authorize, optionalAuth, protect } from "../middlewares/authMiddleware.js";
import { uploadImage } from "../middlewares/upload.js";
import {
  adminDeleteSupportThread,
  adminGetSupportThread,
  adminListSupportThreads,
  adminReplySupportThread,
  getCurrentSupportThread,
  sendUserSupportMessage,
} from "../controllers/supportController.js";

const router = Router();

// Customer & Shop Owner Support routes (available to any visitor or signed-in user)
router.get("/current", optionalAuth, getCurrentSupportThread);
router.post("/message", optionalAuth, sendUserSupportMessage);
router.post("/upload", optionalAuth, uploadImage);

// Admin Support Inbox routes
router.get("/admin/threads", protect, authorize("admin"), adminListSupportThreads);
router.get("/admin/threads/:id", protect, authorize("admin"), adminGetSupportThread);
router.post("/admin/threads/:id/reply", protect, authorize("admin"), adminReplySupportThread);
router.delete("/admin/threads/:id", protect, authorize("admin"), adminDeleteSupportThread);

export default router;
