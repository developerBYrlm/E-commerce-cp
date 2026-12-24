import { Router } from "express";
import { body } from "express-validator";
import { forgotPassword, googleLogin, login, logout, me, register, resetPassword, session, verifyEmail } from "../controllers/authController.js";
import { optionalAuth, protect } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";

const router = Router();
router.post(
  "/register",
  body("name").trim().isLength({ min: 2, max: 80 }),
  body("email").isEmail().normalizeEmail({ gmail_remove_dots: false, all_lowercase: true }),
  body("password").isLength({ min: 10, max: 128 }),
  body("phone").trim().isLength({ min: 7, max: 30 }).withMessage("Phone number must be between 7 and 30 characters"),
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
  body("password").isString().isLength({ min: 6, max: 128 }),
  validate,
  resetPassword
);
export default router;
