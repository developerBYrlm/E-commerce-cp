import { Router } from "express";
import { optionalAuth, protect } from "../middlewares/authMiddleware.js";
import {
  createCreatorClip,
  getClipPreferences,
  getClipsByAudio,
  getRankedClipsFeed,
  ingestClipTelemetry,
  submitClipFeedback,
  updateClipPreferences,
} from "../controllers/clipController.js";

const router = Router();

// Strictly excludes comments and save/bookmark endpoints per product spec.
router.get("/feed", optionalAuth, getRankedClipsFeed);
router.post("/telemetry", optionalAuth, ingestClipTelemetry);
router.get("/preferences", optionalAuth, getClipPreferences);
router.put("/preferences", optionalAuth, updateClipPreferences);
router.get("/audio/:audioId", optionalAuth, getClipsByAudio);
router.post("/:id/feedback", optionalAuth, submitClipFeedback);
router.post("/", protect, createCreatorClip);

export default router;
