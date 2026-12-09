import express from "express";
import {
  adminLogin,
  adminSignup,
  getMe,
  logout,
  refreshSession,
  userLogin,
  userSignup,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";
import {
  adminLoginLimiter,
  userLoginLimiter,
} from "../middleware/rateLimiter.js";

const router = express.Router();

router.post("/user/signup", userSignup);
router.post("/user/login", userLoginLimiter, userLogin);

router.post("/admin/signup", adminSignup);
router.post("/admin/login", adminLoginLimiter, adminLogin);

router.post("/refresh", refreshSession);
router.get("/me", protect, getMe);
router.post("/logout", logout);

export default router;
