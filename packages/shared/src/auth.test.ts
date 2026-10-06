import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./auth.js";

const messages = (r: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.join("."), i.message]));

describe("auth schemas", () => {
  it("trims and lowercases email before validating it", () => {
    const r = loginSchema.parse({ email: "  Ada@Example.COM ", password: "x" });
    expect(r.email).toBe("ada@example.com");
  });

  it("gives friendly messages for missing fields", () => {
    expect(messages(loginSchema.safeParse({}))).toEqual({
      email: "Enter your email address",
      password: "Enter your password",
    });
  });

  it("enforces password strength on sign-up", () => {
    const r = registerSchema.safeParse({ name: "Ada", email: "a@b.co", password: "letters-only" });
    expect(messages(r).password).toBe("Password must contain a number");
  });

  it("strips unknown keys such as role", () => {
    const r = registerSchema.parse({
      name: "Ada",
      email: "a@b.co",
      password: "Passw0rdOK",
      role: "admin",
    });
    expect(r).not.toHaveProperty("role");
  });
});
