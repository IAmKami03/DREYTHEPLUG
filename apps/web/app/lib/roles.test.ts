import { describe, expect, it } from "vitest";
import { canUseDashboard } from "./roles";

describe("canUseDashboard", () => {
  it("lets staff and admins open the dashboard", () => {
    expect(canUseDashboard("admin")).toBe(true);
    expect(canUseDashboard("staff")).toBe(true);
  });

  it("hides it from customers and signed-out visitors", () => {
    expect(canUseDashboard("customer")).toBe(false);
    expect(canUseDashboard(undefined)).toBe(false);
    expect(canUseDashboard(null)).toBe(false);
  });
});
