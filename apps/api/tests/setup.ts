import mongoose from "mongoose";
import { afterAll, afterEach, beforeAll, inject } from "vitest";
import { testOutbox } from "../src/modules/email/mailer.js";

beforeAll(async () => {
  const dbName = `test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  await mongoose.connect(inject("mongoUri"), { dbName });
  await mongoose.connection.syncIndexes();
});

afterEach(async () => {
  testOutbox.length = 0;
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
