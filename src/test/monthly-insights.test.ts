import { describe, expect, it } from "vitest";
import { comparisonPeriods } from "@/lib/monthly-insights";

describe("comparison periods", () => {
  it("compares equal elapsed days and rolls January back to December", () => {
    const result = comparisonPeriods("2026-01", "2026-01-15");
    expect(result?.current.to).toBe("2026-01-15");
    expect(result?.previous.to).toBe("2025-12-15");
  });

  it("clips both ranges when the previous month is shorter", () => {
    const result = comparisonPeriods("2024-03", "2024-03-31");
    expect(result?.current.to).toBe("2024-03-29");
    expect(result?.previous.to).toBe("2024-02-29");
  });

  it("uses complete past months and skips future months", () => {
    const result = comparisonPeriods("2026-03", "2026-04-01");
    expect(result?.current.to).toBe("2026-03-31");
    expect(result?.previous.to).toBe("2026-02-28");
    expect(comparisonPeriods("2026-05", "2026-04-01")).toBeNull();
  });
});
