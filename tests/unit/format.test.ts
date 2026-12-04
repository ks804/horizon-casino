import { describe, expect, it } from "vitest";
import { formatChips, formatSigned } from "@/lib/format";

describe("formatChips", () => {
  it("adds thousands separators", () => {
    expect(formatChips(12400)).toBe("12,400");
    expect(formatChips(0)).toBe("0");
  });
});

describe("formatSigned", () => {
  it("prefixes + for positives", () =>
    expect(formatSigned(1500)).toBe("+1,500"));
  it("keeps - for negatives", () => expect(formatSigned(-300)).toBe("-300"));
  it("shows zero bare", () => expect(formatSigned(0)).toBe("0"));
});
