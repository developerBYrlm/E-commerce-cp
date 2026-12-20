import { Router } from "express";
import { optionalAuth } from "../middlewares/authMiddleware.js";
import {
  clearAiSession,
  getAiSession,
  sendAiMessage,
} from "../controllers/aiAssistantController.js";

const router = Router();

router.get("/session", optionalAuth, getAiSession);
router.post("/message", optionalAuth, sendAiMessage);
router.delete("/session", optionalAuth, clearAiSession);

export default router;
