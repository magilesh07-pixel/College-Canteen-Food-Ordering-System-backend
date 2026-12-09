import mongoose from "mongoose";
import { ServerApiVersion } from "mongodb";

const connectDB = async (uri = process.env.MONGO_URI) => {
  if (!uri || uri.includes("<username>") || uri.includes("<password>")) {
    throw new Error(
      "MONGO_URI is not configured. Set your MongoDB Atlas connection string in backend/.env."
    );
  }

  const conn = await mongoose.connect(uri, {
    dbName: process.env.MONGO_DB_NAME || "campusbites",
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
    serverSelectionTimeoutMS: 10000,
  });

  console.log(
    `MongoDB Atlas Connected: ${conn.connection.host} (db: ${conn.connection.name})`
  );
  return conn;
};

export default connectDB;
