import express from "express";
import {
  createOrder,
  listOrders,
  updateOrderStatus,
} from "../controllers/orderController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, listOrders);
router.post("/", protect, authorize("user"), createOrder);
router.patch("/:id/status", protect, authorize("admin"), updateOrderStatus);

export default router;
