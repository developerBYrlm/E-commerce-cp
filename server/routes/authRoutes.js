import { Router } from "express";
import { body } from "express-validator";
import { forgotPassword, googleLogin, login, logout, me, register, resetPassword, session, verifyEmail } from "../controllers/authController.js";
import { optionalAuth, protect } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";
import { isValidBdPhone } from "../../shared/phoneUtils.js";

const router = Router();
router.post(
  "/register",
  body("name").trim().isLength({ min: 2, max: 80 }),
  body("email").isEmail().normalizeEmail({ gmail_remove_dots: false, all_lowercase: true }),
  body("password").isLength({ min: 8, max: 128 }),
  body("phone").trim().custom((val) => isValidBdPhone(val)).withMessage("Enter a valid phone number (+88 followed by 11 digits)"),
  body("role").optional().isIn(["customer", "owner"]),
  validate,
  register
);
router.post("/login", body("email").isEmail().normalizeEmail({ gmail_remove_dots: false, all_lowercase: true }), body("password").isString().notEmpty(), validate, login);
router.post("/google", body("credential").isString().notEmpty(), validate, googleLogin);
router.post("/logout", logout);
router.get("/session", optionalAuth, session);
router.get("/me", protect, me);
router.post("/verify-email", body("token").isString().notEmpty(), validate, verifyEmail);
router.post("/forgot-password", body("email").isEmail().normalizeEmail({ gmail_remove_dots: false, all_lowercase: true }), validate, forgotPassword);
router.post(
  "/reset-password",
  body("email").optional().isEmail().normalizeEmail({ gmail_remove_dots: false, all_lowercase: true }),
  body("otp").optional().isString().trim().isLength({ min: 4, max: 10 }),
  body("token").optional().isString().notEmpty(),
  body("password").isString().isLength({ min: 8, max: 128 }),
  validate,
  resetPassword
);
export default router;
