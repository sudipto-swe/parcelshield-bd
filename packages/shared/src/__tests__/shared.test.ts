import { describe, expect, it } from "vitest";
import {
  evaluateBdAddressCompleteness,
  getBdOperator,
  isValidBdPhone,
  maskBdPhone,
  normalizeBdPhone,
  parseMessengerOrderText,
} from "../index.js";

describe("bdPhone utilities", () => {
  it("normalizes valid BD mobile formats", () => {
    expect(normalizeBdPhone("01712345678")).toBe("01712345678");
    expect(normalizeBdPhone("+8801712345678")).toBe("01712345678");
    expect(normalizeBdPhone("8801812-345678")).toBe("01812345678");
    expect(normalizeBdPhone("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
  });

  it("rejects invalid BD mobile numbers", () => {
    expect(normalizeBdPhone("01212345678")).toBeNull();
    expect(normalizeBdPhone("0171234567")).toBeNull();
    expect(isValidBdPhone("not-a-phone")).toBe(false);
  });

  it("masks and identifies operator", () => {
    expect(maskBdPhone("01712345678")).toBe("017****5678");
    expect(getBdOperator("01712345678")).toBe("Grameenphone");
    expect(getBdOperator("01812345678")).toBe("Robi");
  });
});

describe("bdAddress utilities", () => {
  it("evaluates address completeness", () => {
    const complete = evaluateBdAddressCompleteness({
      addressRaw: "House 12, Road 4, Block B, Mirpur 10",
      division: "Dhaka",
      district: "Dhaka",
      thana: "Mirpur",
    });
    expect(complete.score).toBe(100);
    expect(complete.missingFields).toEqual([]);

    const incomplete = evaluateBdAddressCompleteness({
      addressRaw: "Dhaka",
      division: "Dhaka",
    });
    expect(incomplete.score).toBe(20);
    expect(incomplete.missingFields).toContain("thana");
  });

  it("parses messy Messenger order text", () => {
    const parsed = parseMessengerOrderText(
      "Vaiya amar nam Rahim, Mirpur 10, Dhaka, 01712345678, 2ta polo shirt 1200 tk",
    );
    expect(parsed.customerName).toBe("Rahim");
    expect(parsed.phoneNormalized).toBe("01712345678");
    expect(parsed.district).toBe("Dhaka");
    expect(parsed.thana).toBe("Mirpur");
    expect(parsed.codAmountBdt).toBe(1200);
  });
});
