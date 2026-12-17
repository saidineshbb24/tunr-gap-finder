import { describe, expect, it } from "vitest";
import { formatWork } from "./scoring";

describe("formatWork", () => {
  it("shows hours under one working day and days from there", () => {
    expect(formatWork(0.5, 9)).toBe("4.5 h");
    expect(formatWork(1, 9)).toBe("1.0 d");
    expect(formatWork(4.79, 9)).toBe("4.8 d");
  });
  it("never crashes on a missing value", () => {
    expect(formatWork(null, 9)).toBe("-");
    expect(formatWork(undefined, 9)).toBe("-");
  });
});
