import mongoose from "mongoose";
import Food from "../models/Food.js";
import Order from "../models/Order.js";

const VALID_STATUSES = [
  "Placed",
  "Preparing",
  "Ready for Pickup",
  "Completed",
];

export const listOrders = async (req, res) => {
  const filter = req.user.role === "admin" ? {} : { userId: req.user.id };
  const orders = await Order.find(filter).sort({ createdAt: 1 });
  return res.json({ orders: orders.map((o) => o.toJSON()) });
};

export const createOrder = async (req, res) => {
  const { name, rollNumber, phone, items } = req.body || {};

  if (
    !name ||
    !rollNumber ||
    !phone ||
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Student details and at least one food item are required.",
    });
  }

  if (!/^[0-9]{10}$/.test(String(phone).trim())) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Phone number must be 10 digits.",
    });
  }

  const requestedIds = items
    .map((entry) => String(entry.id || ""))
    .filter((id) => mongoose.Types.ObjectId.isValid(id));

  if (requestedIds.length !== items.length) {
    return res.status(400).json({
      code: "INVALID_ITEM_ID",
      message:
        "One or more cart items have invalid IDs. Please refresh the menu and add items again.",
    });
  }

  const foods = await Food.find({ _id: { $in: requestedIds } });
  const foodById = new Map(foods.map((f) => [String(f._id), f]));
  const verifiedItems = [];

  for (const entry of items) {
    const food = foodById.get(String(entry.id));
    const qty = Number(entry.quantity);
    if (!food || !food.available) {
      return res.status(400).json({
        code: "ITEM_UNAVAILABLE",
        message: `Item "${entry.name || entry.id}" is unavailable.`,
      });
    }
    if (!Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({
        code: "VALIDATION_ERROR",
        message: "Item quantity must be a positive integer.",
      });
    }
    verifiedItems.push({
      foodId: food._id,
      name: food.name,
      category: food.category,
      price: food.price,
      image: food.image,
      quantity: qty,
    });
  }

  const total = verifiedItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const created = await Order.create({
    userId: req.user.id,
    userEmail: req.user.email,
    name: String(name).trim(),
    rollNumber: String(rollNumber).trim().toUpperCase(),
    phone: String(phone).trim(),
    items: verifiedItems,
    total,
    status: "Placed",
    date: new Date().toLocaleString(),
  });

  return res.status(201).json({ order: created.toJSON() });
};

export const updateOrderStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ message: "Invalid order ID." });
  }

  if (!VALID_STATUSES.includes(status)) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: `Status must be one of: ${VALID_STATUSES.join(", ")}.`,
    });
  }

  const updated = await Order.findByIdAndUpdate(
    id,
    { status },
    { new: true, runValidators: true }
  );

  if (!updated) {
    return res.status(404).json({ message: "Order not found." });
  }

  return res.json({ order: updated.toJSON() });
};
