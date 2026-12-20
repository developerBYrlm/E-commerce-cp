import { Router } from "express";
import { authorize, optionalAuth, protect } from "../middlewares/authMiddleware.js";
import {
  createDeliveryPartner,
  deleteDeliveryPartner,
  listDeliveryPartners,
  restoreDefaultDeliveryPartners,
  trackDeliveryPartnerUse,
  updateDeliveryPartner,
} from "../controllers/deliveryPartnerController.js";

const router = Router();

router.get("/", optionalAuth, listDeliveryPartners);
router.post("/", protect, authorize("admin"), createDeliveryPartner);
router.post("/restore-defaults", protect, authorize("admin"), restoreDefaultDeliveryPartners);
router.post("/:id/track", protect, trackDeliveryPartnerUse);
router.patch("/:id", protect, authorize("admin"), updateDeliveryPartner);
router.delete("/:id", protect, authorize("admin"), deleteDeliveryPartner);

export default router;
