"""Test real app rendering with synthetic Auth/API responses; never use real accounts."""
from __future__ import annotations

import base64
import json
import re
import time
import urllib.request
from pathlib import Path
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:5173"
UID = "11111111-1111-4111-8111-111111111111"
LID = "22222222-2222-4222-8222-222222222222"
USER = {"id": UID, "aud": "authenticated", "role": "authenticated", "email": "appearance@example.test", "created_at": "2026-01-01T00:00:00Z", "app_metadata": {}, "user_metadata": {}}
LEDGER = {"id": LID, "user_id": UID, "name": "日常生活", "type": "daily", "base_currency": "TWD", "timezone": "Asia/Taipei", "is_default": True, "default_exchange_rate_to_twd": None}
THEMES = [("紙本手帳", "paper"), ("無印良品風", "muji"), ("晨霧忍者", "shinobi"), ("粉紅小豬", "pig")]
OUTPUT = Path("test-results/appearance")
BUDGETS: list[dict] = []

DINNER = "55555555-5555-4555-8555-555555555555"
BREAKFAST = "33333333-3333-4333-8333-333333333333"
PAYMENT = "44444444-4444-4444-8444-444444444444"

def expense(number: int, description: str, amount: str, at: str, category: str = DINNER, notes: str | None = None) -> dict:
    return {"id": f"66666666-6666-4666-8666-{number:012d}", "ledger_id": LID, "description": description,
            "category_id": category, "payment_method_id": PAYMENT, "original_amount": amount,
            "original_currency": "TWD", "amount_twd": amount, "exchange_rate_to_twd": "1", "occurred_at": at,
            "notes": notes, "created_at": at, "updated_at": at}

EXPENSES = [
    expense(1, "拉麵晚餐", "100.00", "2026-11-30T16:00:00Z"),
    expense(2, "火鍋晚餐", "200.00", "2026-12-06T10:00:00Z", notes="加點豆腐與青菜"),
    expense(3, "", "300.00", "2026-12-31T15:59:59Z"),
    expense(4, "十一月晚餐", "90.00", "2026-11-30T15:59:59Z"),
    expense(5, "隔年一月晚餐", "999.00", "2026-12-31T16:00:00Z"),
    expense(6, "早餐吐司", "50.00", "2026-12-03T00:00:00Z", BREAKFAST),
]


def instant(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def local_date(row: dict) -> str:
    return instant(row["occurred_at"]).astimezone(timezone(timedelta(hours=8))).date().isoformat()


def report_response(request) -> dict:
    args = request.post_data_json
    rows = [r for r in EXPENSES if args["p_ledger"] == LID and args["p_from"] <= local_date(r) <= args["p_to"]]
    def breakdown(field: str, names: dict) -> list:
        return [{"id": key, "name": name, "total": str(sum((Decimal(r["original_amount"]) for r in rows if r[field] == key), Decimal(0))), "count": sum(r[field] == key for r in rows)} for key, name in names.items() if any(r[field] == key for r in rows)]
    return {"total": str(sum((Decimal(r["original_amount"]) for r in rows), Decimal(0))), "currency": "TWD", "count": len(rows),
            "by_category": breakdown("category_id", {DINNER: "晚餐", BREAKFAST: "早餐"}),
            "by_payment": breakdown("payment_method_id", {PAYMENT: "現金"}), "by_day": []}


def transaction_response(request) -> list:
    query = parse_qs(urlparse(request.url).query)
    rows = EXPENSES[:]
    for field in ("ledger_id", "category_id"):
        if field in query:
            rows = [r for r in rows if r[field] == query[field][0].removeprefix("eq.")]
    for condition in query.get("occurred_at", []):
        op, bound = condition.split(".", 1)
        if op == "gte": rows = [r for r in rows if instant(r["occurred_at"]) >= instant(bound)]
        if op == "lt": rows = [r for r in rows if instant(r["occurred_at"]) < instant(bound)]
    rows.sort(key=lambda r: (r["occurred_at"], r["id"]), reverse=True)
    offset = int(query.get("offset", ["0"])[0])
    limit = int(query.get("limit", ["1000"])[0])
    return rows[offset:offset + limit]


def token_part(value: dict) -> str:
    """Encode a test-only token segment; the API is fully intercepted."""
    return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")


def api_response(route) -> None:
    """Serve deterministic test data instead of contacting Supabase."""
    path = urlparse(route.request.url).path
    if route.request.method == "OPTIONS":
        route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
        return
    if path == "/auth/v1/user":
        value = USER
    elif path.endswith("/rpc/ensure_my_defaults"):
        value = None
    elif path.endswith("/ledgers"):
        value = [LEDGER]
    elif path.endswith("/categories"):
        value = [{"id": BREAKFAST, "name": "早餐", "created_at": "2026-01-01T00:00:00Z"}, {"id": DINNER, "name": "晚餐", "created_at": "2026-01-01T00:00:00Z"}]
    elif path.endswith("/payment_methods"):
        value = [{"id": "44444444-4444-4444-8444-444444444444", "name": "現金", "created_at": "2026-01-01T00:00:00Z"}]
    elif path.endswith("/rpc/ledger_report"):
        value = report_response(route.request)
    elif path.endswith("/transactions"):
        value = transaction_response(route.request)
    elif path.endswith("/category_budgets"):
        query = parse_qs(urlparse(route.request.url).query)
        if route.request.method == "POST":
            row = route.request.post_data_json
            if isinstance(row, list):
                row = row[0]
            BUDGETS[:] = [b for b in BUDGETS if not all(b[k] == row[k] for k in ("ledger_id", "category_id", "month_start"))]
            BUDGETS.append(row)
        elif route.request.method == "DELETE":
            BUDGETS[:] = [b for b in BUDGETS if not all(b[k] == values[0].removeprefix("eq.") for k, values in query.items() if k in ("ledger_id", "category_id", "month_start"))]
        value = [b for b in BUDGETS if all(b[k] == values[0].removeprefix("eq.") for k, values in query.items() if k in ("ledger_id", "category_id", "month_start"))]
    elif path.endswith("/recurring_expenses"):
        value = []
    else:
        raise AssertionError(f"Unexpected mock API request: {path}")
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(value))


def check_category_details(page, width: int) -> None:
    """Exercise real report controls and exclude adjacent months and categories."""
    page.goto(BASE + "/reports")
    page.get_by_role("tab", name="月報", exact=True).click()
    page.get_by_label("選擇月份").fill("2026-12")
    page.get_by_role("button", name=re.compile("晚餐.*3 筆.*查看明細")).click()
    region = page.get_by_role("region", name="晚餐支出明細")
    region.get_by_text("拉麵晚餐", exact=True).wait_for()
    assert region.get_by_role("link").count() == 3
    assert region.get_by_text("火鍋晚餐", exact=True).count() == 1
    assert region.get_by_text("加點豆腐與青菜", exact=True).count() == 1
    assert region.get_by_text("未填補充說明", exact=True).count() == 1
    for other in ("十一月晚餐", "隔年一月晚餐", "早餐吐司"):
        assert region.get_by_text(other, exact=True).count() == 0
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=str(OUTPUT / f"category-details-{width}.png"), full_page=True)
    page.get_by_label("選擇月份").fill("2026-11")
    page.get_by_role("button", name=re.compile("晚餐.*1 筆.*查看明細")).wait_for()
    assert page.get_by_role("region", name="晚餐支出明細").count() == 0
    page.get_by_role("button", name=re.compile("晚餐.*1 筆.*查看明細")).click()
    page.get_by_role("region", name="晚餐支出明細").get_by_text("十一月晚餐", exact=True).wait_for()
    page.get_by_role("tab", name="日報", exact=True).click()
    page.get_by_label("選擇日期").fill("2026-12-06")
    page.get_by_role("button", name=re.compile("晚餐.*1 筆.*查看明細")).click()
    day = page.get_by_role("region", name="晚餐支出明細")
    day.get_by_text("火鍋晚餐", exact=True).wait_for()
    assert day.get_by_role("link").count() == 1



def check_monthly_insights(page, width: int) -> None:
    """Use the real form and native disclosures with isolated, stateful API fixtures."""
    page.goto(BASE + "/reports")
    page.get_by_role("tab", name="月報", exact=True).click()
    page.get_by_label("選擇月份").fill("2026-12")
    budget = page.locator("section").filter(has=page.get_by_role("heading", name="分類預算", exact=True))
    budget.get_by_label("預算分類").select_option(DINNER)
    budget.get_by_label("預算金額（TWD）").fill("1000")
    budget.get_by_role("button", name="儲存預算", exact=True).click()
    budget.get_by_role("status").get_by_text("預算已更新。").wait_for()
    budget.get_by_text("已花 NT$600 · 剩餘 NT$400", exact=True).wait_for()
    budget.locator("summary").filter(has_text="晚餐").click()
    budget.get_by_text("火鍋晚餐", exact=True).wait_for()
    page.reload()
    page.get_by_role("tab", name="月報", exact=True).click()
    page.get_by_label("選擇月份").fill("2026-12")
    budget.get_by_text("已花 NT$600 · 剩餘 NT$400", exact=True).wait_for()
    budget.get_by_label("預算分類").select_option(DINNER)
    budget.get_by_label("預算金額（TWD）").fill("500")
    budget.get_by_role("button", name="儲存預算", exact=True).click()
    budget.get_by_text("已花 NT$600 · 超支 NT$100", exact=True).wait_for()
    page.get_by_label("選擇月份").fill("2026-11")
    budget.get_by_text("這個月還沒設定分類預算。", exact=True).wait_for()
    comparison = page.locator("details").filter(has=page.locator("summary").get_by_text("選定月份 vs. 上一個月", exact=True))
    comparison.locator(":scope > summary").click()
    comparison.get_by_text("本期：2026-11-01 ～ 2026-11-30", exact=True).wait_for()
    comparison.get_by_text("總計：支出多 NT$90", exact=True).wait_for()
    comparison.locator("summary").filter(has_text="晚餐").click()
    comparison.locator("summary").filter(has_text="本期明細").click()
    comparison.get_by_text("十一月晚餐", exact=True).wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.screenshot(path=str(OUTPUT / f"monthly-insights-{width}.png"), full_page=True)
    page.get_by_label("選擇月份").fill("2026-12")
    budget.get_by_label("預算分類").select_option(DINNER)
    budget.get_by_role("button", name="移除預算", exact=True).click()
    budget.get_by_text("這個月還沒設定分類預算。", exact=True).wait_for()

def main() -> None:
    """Check theme persistence, light mode and mobile layouts in Chromium."""
    OUTPUT.mkdir(parents=True, exist_ok=True)
    deadline = time.monotonic() + 60
    while True:
        try:
            urllib.request.urlopen(BASE, timeout=2).close()
            break
        except Exception:
            if time.monotonic() > deadline:
                raise TimeoutError("Vite server did not start")
            time.sleep(1)
    expiry = int(time.time()) + 3600
    token = ".".join([token_part({"alg": "HS256", "typ": "JWT"}), token_part({"sub": UID, "aud": "authenticated", "role": "authenticated", "exp": expiry}), "test-signature"])
    session = {"access_token": token, "refresh_token": "test-refresh", "token_type": "bearer", "expires_at": expiry, "expires_in": 3600, "user": USER}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, color_scheme="dark")
        context.route("https://pixel-ledger-test.supabase.co/**", api_response)
        context.route("https://fonts.googleapis.com/**", lambda route: route.abort())
        context.route("https://fonts.gstatic.com/**", lambda route: route.abort())
        context.add_init_script("localStorage.setItem('sb-pixel-ledger-test-auth-token', " + json.dumps(json.dumps(session)) + ");")
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for width in (390, 320):
            page.set_viewport_size({"width": width, "height": 844})
            for label, theme in THEMES:
                page.goto(BASE + "/settings")
                page.get_by_role("radio", name=re.compile(label)).check()
                assert page.locator("html").get_attribute("data-theme") == theme
                page.reload()
                page.get_by_role("radio", name=re.compile(label)).wait_for()
                assert page.get_by_role("radio", name=re.compile(label)).is_checked()
                assert page.locator("html").get_attribute("data-theme") == theme
                assert page.evaluate("getComputedStyle(document.documentElement).colorScheme") == "light"
                for path in ("/", "/add", "/history", "/reports", "/settings"):
                    page.goto(BASE + path)
                    page.get_by_role("navigation", name="主選單").wait_for()
                    assert page.locator("html").get_attribute("data-theme") == theme
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"Overflow {width}px {theme} {path}"
                    assert not page.get_by_text("頁面載入失敗", exact=True).count()
                    if path == "/" and width == 390:
                        if theme == "pig":
                            image = page.locator(".theme-pig img")
                            assert image.evaluate("img => img.complete && img.naturalWidth > 0"), f"Mascot asset did not load: {theme}"
                        page.screenshot(path=str(OUTPUT / f"{theme}-{width}.png"), full_page=True)
            check_category_details(page, width)
            check_monthly_insights(page, width)
        assert not errors, errors
        browser.close()
    print("PASS: all 4 themes, persistence, dark-device/light-app, 320/390px x 5 pages, mascot assets, category drill-down and month/day filtering, no page errors")


if __name__ == "__main__":
    main()
