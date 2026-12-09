import bcrypt from "bcryptjs";
import User from "../models/User.js";
import Food from "../models/Food.js";
import seedFoods from "./seedFoods.js";

const seedDatabase = async () => {
  const userCount = await User.countDocuments();
  if (userCount === 0) {
    const saltRounds = 10;
    await User.insertMany([
      {
        name: "Aarav Sharma",
        email: "student@campus.edu",
        rollNumber: "22CS101",
        phone: "9876543210",
        role: "user",
        passwordHash: await bcrypt.hash("Student@123", saltRounds),
      },
      {
        name: "Priya Nair",
        email: "admin@campus.edu",
        department: "Canteen Operations",
        role: "admin",
        passwordHash: await bcrypt.hash("Admin@123", saltRounds),
      },
    ]);
    console.log("Seeded demo student and admin accounts into MongoDB.");
  }

  const foodCount = await Food.countDocuments();
  if (foodCount === 0) {
    await Food.insertMany(seedFoods);
    console.log(`Seeded ${seedFoods.length} canteen food items into MongoDB.`);
  }
};

export default seedDatabase;
