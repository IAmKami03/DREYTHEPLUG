// @vitest-environment node
import { describe, expect, it } from "vitest";
import { bucketLabel, change } from "./sales";

describe("sales helpers", () => {
  it("labels days, weeks and months", () => {
    expect(bucketLabel("2026-10-07", "day")).toBe("7 Oct");
    expect(bucketLabel("2026-10-05", "week")).toBe("Week of 5 Oct");
    expect(bucketLabel("2026-10", "month")).toBe("Oct 2026");
  });

  it("works out the change against the previous period", () => {
    expect(change(150, 100)).toBe(50);
    expect(change(50, 100)).toBe(-50);
    expect(change(10, 0)).toBeUndefined();
  });
});
