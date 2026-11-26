import { describe, expect, it } from "vitest";
import { calculateDeterministicRisk } from "../../src/modules/fraud/fraud.service.js";

describe("Deterministic COD Fraud Risk Engine", () => {
  it("scores trusted repeat buyer as LOW risk", () => {
    const result = calculateDeterministicRisk({
      isBlocklisted: false,
      totalParcels: 10,
      successRatePct: 95,
      tenantReturnedCount: 0,
      orderValueBdt: 1200,
      addressScore: 100,
    });

    expect(result.riskScore).toBe(0);
    expect(result.riskLevel).toBe("LOW");
    expect(result.recommendation).toBe("COD_OK");
  });

  it("scores serial returner with incomplete address as HIGH risk", () => {
    const result = calculateDeterministicRisk({
      isBlocklisted: false,
      totalParcels: 11,
      successRatePct: 18,
      tenantReturnedCount: 2,
      orderValueBdt: 6500,
      addressScore: 40,
    });

    expect(result.riskScore).toBe(100);
    expect(result.riskLevel).toBe("HIGH");
    expect(result.recommendation).toBe("ADVANCE_FEE_REQUIRED");
    expect(result.signals.some((s) => s.code === "SERIAL_RETURNER")).toBe(true);
    expect(result.signals.some((s) => s.code === "INCOMPLETE_BD_ADDRESS")).toBe(true);
  });

  it("scores blocklisted phone as HIGH risk regardless of courier history", () => {
    const result = calculateDeterministicRisk({
      isBlocklisted: true,
      totalParcels: 5,
      successRatePct: 100,
      tenantReturnedCount: 0,
      orderValueBdt: 800,
      addressScore: 100,
    });

    expect(result.riskScore).toBeGreaterThanOrEqual(85);
    expect(result.riskLevel).toBe("HIGH");
    expect(result.signals.some((s) => s.code === "TENANT_BLOCKLIST_HIT")).toBe(true);
  });

  it("scores moderate returner as MEDIUM risk", () => {
    const result = calculateDeterministicRisk({
      isBlocklisted: false,
      totalParcels: 4,
      successRatePct: 60,
      tenantReturnedCount: 0,
      orderValueBdt: 1200,
      addressScore: 80,
    });

    expect(result.riskScore).toBe(35);
    expect(result.riskLevel).toBe("MEDIUM");
    expect(result.recommendation).toBe("MANUAL_CALL");
  });
});
