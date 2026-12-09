import express from "express";
import {
  createFood,
  deleteFood,
  listFoods,
  updateFood,
} from "../controllers/foodController.js";
import { authorize, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", listFoods);
router.post("/", protect, authorize("admin"), createFood);
router.patch("/:id", protect, authorize("admin"), updateFood);
router.delete("/:id", protect, authorize("admin"), deleteFood);

export default router;
