import { afterEach, expect, it, vi } from "vitest";
afterEach(() => vi.restoreAllMocks());
it("reuses a timezone formatter for a long expense list without changing its date", async () => {
  vi.resetModules();
  const { utcToZoned } = await import("@/lib/time");
  const parts = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
  for (let i = 0; i < 100; i++) {
    expect(utcToZoned("2026-11-30T16:00:00Z", "Asia/Taipei")).toEqual({ date: "2026-12-01", time: "00:00" });
  }
  expect(parts).toHaveBeenCalledTimes(100);
  expect(new Set(parts.mock.contexts).size).toBe(1);
});
