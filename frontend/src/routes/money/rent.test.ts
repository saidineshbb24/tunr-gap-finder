import { describe, expect, it } from "vitest";
import { perDay, perMonth, rentProblem } from "./rent";

describe("rentProblem", () => {
  it("accepts a positive amount up to the cap", () => {
    expect(rentProblem(1800, 100_000)).toBeNull();
    expect(rentProblem(100_000, 100_000)).toBeNull();
    expect(rentProblem(0.5, 100_000)).toBeNull();
  });
  it("rejects empty, zero, negative, not a number and over the cap", () => {
    expect(rentProblem(null, 100_000)).toBe("Enter an amount");
    expect(rentProblem(undefined, 100_000)).toBe("Enter an amount");
    expect(rentProblem(Number.NaN, 100_000)).toBe("Enter an amount");
    expect(rentProblem(Number.POSITIVE_INFINITY, 100_000)).toBe("Enter an amount");
    expect(rentProblem(0, 100_000)).toMatch(/more than/);
    expect(rentProblem(-5, 100_000)).toMatch(/more than/);
    expect(rentProblem(100_001, 100_000)).toMatch(/at most \$100,000/);
  });
});

describe("rent labels", () => {
  it("shows monthly and daily rent", () => {
    expect(perMonth(1800)).toBe("$1,800/mo");
    expect(perDay(1800, 30)).toBe("$60/day");
    expect(perDay(2000, 30)).toBe("$66.67/day");
    expect(perDay(6000, 30)).toBe("$200/day");
  });
});
