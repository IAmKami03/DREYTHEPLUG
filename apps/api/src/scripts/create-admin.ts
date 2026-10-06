/**
 * Creates an admin user, or promotes an existing user to admin.
 *
 *   npm run create-admin -w @dtp/api -- --email you@example.com --name "Your Name"
 *
 * The password is read from the ADMIN_PASSWORD environment variable so it never
 * appears in shell history.
 */
import { parseArgs } from "node:util";
import { emailSchema, passwordSchema } from "@dtp/shared";
import { env } from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { hashPassword } from "../modules/auth/auth.service.js";
import { UserModel } from "../modules/users/user.model.js";

const { values } = parseArgs({
  options: { email: { type: "string" }, name: { type: "string", default: "Store Admin" } },
});

const email = emailSchema.parse(values.email);
if (!env.MONGO_URI) throw new Error("MONGO_URI is not set");
await connectDB(env.MONGO_URI);

const existing = await UserModel.findOne({ email });
if (existing) {
  existing.role = "admin";
  await existing.save();
  console.warn(`Promoted ${email} to admin.`);
} else {
  const password = passwordSchema.parse(process.env.ADMIN_PASSWORD);
  await UserModel.create({
    name: values.name,
    email,
    role: "admin",
    passwordHash: await hashPassword(password),
  });
  console.warn(`Created admin ${email}.`);
}

await disconnectDB();
