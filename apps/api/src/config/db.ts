import mongoose from "mongoose";
import { logger } from "../lib/logger.js";

mongoose.set("strictQuery", true);

export async function connectDB(uri: string): Promise<typeof mongoose> {
  const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  logger.info({ db: conn.connection.name }, "Database connected");
  return conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
