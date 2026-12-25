import { Router } from "express";
import { authorize, protect } from "../middlewares/authMiddleware.js";
import {
  addPrivacyPolicySection,
  deletePrivacyPolicySection,
  getPrivacyPolicy,
  updatePrivacyPolicyMeta,
  updatePrivacyPolicySection,
} from "../controllers/privacyPolicyController.js";

const router = Router();

router.get("/", getPrivacyPolicy);
router.patch("/", protect, authorize("admin"), updatePrivacyPolicyMeta);
router.post("/sections", protect, authorize("admin"), addPrivacyPolicySection);
router.patch("/sections/:sectionId", protect, authorize("admin"), updatePrivacyPolicySection);
router.delete("/sections/:sectionId", protect, authorize("admin"), deletePrivacyPolicySection);

export default router;
