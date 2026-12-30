import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { escapeCsvText } from "@/lib/csv";
import { authError } from "@/lib/auth-errors";
import { renderErrorPage } from "@/lib/error-page";

describe("public beta safeguards", () => {
  it("does not cache requests, and retires only known legacy caches", () => {
    const worker = readFileSync("public/sw.js", "utf8");
    expect(worker).not.toMatch(/addEventListener\(["']fetch/);
    expect(worker).toContain('name === "pages"');
    expect(worker).toContain('name.startsWith("workbox-precache-")');
    expect(worker).toContain("caches.delete(name)");
  });
  it("removes the unlicensed file and uses no franchise asset reference", () => {
    expect(existsSync("public/themes/itachi.webp")).toBe(false);
    expect(readFileSync("src/components/theme/masthead.tsx", "utf8")).not.toMatch(/itachi|naruto/i);
    expect(readFileSync("src/lib/appearance.ts", "utf8")).not.toMatch(/火影|鼬|曉組織/);
  });
  it("neutralizes formulas after whitespace and line breaks in CSV text", () => {
    for (const value of ["=1+1", "  =1+1", "\n=1+1", "\t@SUM(1)", "\uFEFF+1"]) {
      expect(escapeCsvText(value).startsWith("\"'")).toBe(true);
    }
    expect(escapeCsvText("早餐")).toBe('"早餐"');
  });
  it("shows translated auth errors without raw internal details", () => {
    expect(authError({ code: "over_email_send_rate_limit" })).toContain("太頻繁");
    expect(authError(new Error("Failed to fetch"))).toContain("網路");
    expect(authError(new Error("sensitive backend detail"))).not.toContain("sensitive");
    expect(renderErrorPage()).toContain('lang="zh-Hant-TW"');
    expect(renderErrorPage()).toContain("頁面載入失敗");
  });
});
