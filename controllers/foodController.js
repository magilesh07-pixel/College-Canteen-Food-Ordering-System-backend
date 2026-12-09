import mongoose from "mongoose";
import Food from "../models/Food.js";

export const listFoods = async (_req, res) => {
  const foods = await Food.find().sort({ createdAt: 1 });
  res.json({ foods: foods.map((f) => f.toJSON()) });
};

export const createFood = async (req, res) => {
  const { name, price, category, image, description } = req.body || {};

  if (!name || !price || !category || !description) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Name, price, category, and description are required.",
    });
  }

  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Price must be a positive number.",
    });
  }

  const created = await Food.create({
    name: String(name).trim(),
    price: numericPrice,
    category: String(category).trim(),
    image:
      String(image || "").trim() || "https://placehold.co/400x250?text=Food",
    description: String(description).trim(),
    available: true,
  });

  return res.status(201).json({ food: created.toJSON() });
};

export const updateFood = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid food item ID." });
  }

  const allowedFields = [
    "name",
    "price",
    "category",
    "image",
    "description",
    "available",
  ];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body && field in req.body) {
      updates[field] = req.body[field];
    }
  }

  const updated = await Food.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  });

  if (!updated) {
    return res.status(404).json({ message: "Food item not found." });
  }

  return res.json({ food: updated.toJSON() });
};

export const deleteFood = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid food item ID." });
  }

  const deleted = await Food.findByIdAndDelete(id);
  if (!deleted) {
    return res.status(404).json({ message: "Food item not found." });
  }

  return res.json({ message: "Food item deleted." });
};
