import { Router } from "express";
import { authorize, protect } from "../middlewares/authMiddleware.js";
import {
  adminOverviewStats,
  createAdmin,
  deleteResourceByAdmin,
  deleteUserByAdmin,
  getAdminCustomerDetail,
  getAdminOwnerDetail,
  listAdminCustomers,
  listAdminOwners,
  listAdmins,
  listModerationQueue,
  moderateResource,
  sendAdminPasswordOtp,
  setUserPasswordByAdmin,
  updateAdmin,
  updateResourceByAdmin,
  updateUserAccountStatus,
  updateUserByAdmin,
} from "../controllers/adminController.js";

const router = Router();
router.use(protect, authorize("admin"));

router.get("/stats", adminOverviewStats);

router.get("/owners", listAdminOwners);
router.get("/owners/:id", getAdminOwnerDetail);

router.get("/customers", listAdminCustomers);
router.get("/customers/:id", getAdminCustomerDetail);

router.patch("/users/:id", updateUserByAdmin);
router.patch("/users/:id/password", setUserPasswordByAdmin);
router.patch("/users/:id/status", updateUserAccountStatus);
router.delete("/users/:id", deleteUserByAdmin);

router.get("/moderation", listModerationQueue);
router.patch("/moderation/:kind/:id", moderateResource);
router.patch("/resources/:kind/:id", updateResourceByAdmin);
router.delete("/resources/:kind/:id", deleteResourceByAdmin);

router.get("/admins", listAdmins);
router.post("/admins", createAdmin);
router.post("/admins/:id/password/send-otp", sendAdminPasswordOtp);
router.patch("/admins/:id", updateAdmin);

export default router;
