"""Compare real SPA flows under fixed synthetic API latency. No real accounts or writes."""
from __future__ import annotations

import asyncio
import json
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright
import appearance as fixture

DELAY = 0.2


def session() -> dict:
    """Create a token used only with the intercepted test API."""
    expiry = int(time.time()) + 3600
    token = ".".join([fixture.token_part({"alg": "HS256", "typ": "JWT"}), fixture.token_part({"sub": fixture.UID, "aud": "authenticated", "role": "authenticated", "exp": expiry}), "test-signature"])
    return {"access_token": token, "refresh_token": "test-refresh", "token_type": "bearer", "expires_at": expiry, "expires_in": 3600, "user": fixture.USER}


async def measure(browser, base: str, name: str) -> dict:
    """Measure cold entry, warm navigation and confirmed writes with identical data."""
    context = await browser.new_context(viewport={"width": 390, "height": 844})
    calls: list[str] = []
    state = {"fail_write": False, "committed": False}
    original = fixture.EXPENSES[:]

    async def api(route) -> None:
        request = route.request
        path = urlparse(request.url).path
        if request.method == "OPTIONS":
            await route.fulfill(status=204, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
            return
        calls.append(path)
        await asyncio.sleep(DELAY)
        headers = {"access-control-allow-origin": "*"}
        if path.endswith("/transactions") and request.method == "POST":
            if state["fail_write"]:
                await route.fulfill(status=403, content_type="application/json", headers=headers, body=json.dumps({"code": "42501", "message": "test write rejected"}))
                return
            row = request.post_data_json
            fixture.EXPENSES.append({**row, "user_id": fixture.UID, "created_at": row["occurred_at"], "updated_at": row["occurred_at"]})
            state["committed"] = True
            await route.fulfill(status=201, headers=headers, body="")
            return
        if path == "/auth/v1/user": value = fixture.USER
        elif path.endswith("/rpc/ensure_my_defaults"): value = None
        elif path.endswith("/ledgers"): value = [fixture.LEDGER]
        elif path.endswith("/categories"): value = [{"id": fixture.BREAKFAST, "name": "早餐", "created_at": "2026-01-01T00:00Z"}, {"id": fixture.DINNER, "name": "晚餐", "created_at": "2026-01-01T00:00Z"}]
        elif path.endswith("/payment_methods"): value = [{"id": fixture.PAYMENT, "name": "現金", "created_at": "2026-01-01T00:00Z"}]
        elif path.endswith("/rpc/ledger_report"): value = fixture.report_response(request)
        elif path.endswith("/transactions"): value = fixture.transaction_response(request)
        elif path.endswith("/recurring_expenses"): value = []
        else: raise AssertionError(path)
        await route.fulfill(status=200, content_type="application/json", headers=headers, body=json.dumps(value))

    await context.route("https://pixel-ledger-test.supabase.co/**", api)
    await context.route("https://fonts.googleapis.com/**", lambda route: route.abort())
    await context.route("https://fonts.gstatic.com/**", lambda route: route.abort())
    await context.add_init_script("localStorage.setItem('sb-pixel-ledger-test-auth-token', " + json.dumps(json.dumps(session())) + ");")
    page = await context.new_page()
    started = time.perf_counter()
    await page.goto(base + "/add")
    await page.get_by_label("金額（TWD）").wait_for()
    cold_ms = round((time.perf_counter() - started) * 1000)
    date_format_ms = await page.evaluate("""async () => {
      const {utcToZoned} = await import('/src/lib/time.ts');
      const start = performance.now();
      for(let i=0;i<500;i++) utcToZoned('2026-12-06T10:00:00Z','Asia/Taipei');
      return Math.round(performance.now()-start);
    }""")
    cold_auth = calls.count("/auth/v1/user")
    cold_defaults = calls.count("/rest/v1/rpc/ensure_my_defaults")

    async def navigate(label: str, ready: str) -> None:
        await page.get_by_role("navigation", name="主選單").get_by_role("link", name=label, exact=True).click()
        await page.get_by_label(ready).wait_for()

    # Warm route chunks and data before timing cached interactions.
    for label, ready in [("報表", "選擇日期"), ("紀錄", "搜尋"), ("記一筆", "金額（TWD）")]:
        await navigate(label, ready)
    await page.wait_for_timeout(400)
    calls.clear()
    started = time.perf_counter()
    for label, ready in [("報表", "選擇日期"), ("紀錄", "搜尋"), ("記一筆", "金額（TWD）")]:
        await navigate(label, ready)
    warm_ms = round((time.perf_counter() - started) * 1000)
    warm_auth = calls.count("/auth/v1/user")
    warm_calls = len(calls)

    await page.get_by_label("金額（TWD）").fill("12.34")
    await page.get_by_label("補充說明（選填）").fill("速度測試支出")
    await page.get_by_role("group", name="付款方式").get_by_role("button", name="現金").click()
    started = time.perf_counter()
    await page.get_by_role("button", name="記下這筆", exact=True).click()
    await page.wait_for_url(base + "/")
    save_ms = round((time.perf_counter() - started) * 1000)
    assert state["committed"], "Navigated before the write was confirmed"
    await page.get_by_text("速度測試支出", exact=True).wait_for()
    # A failed cloud request must leave the entered amount intact.
    await navigate("記一筆", "金額（TWD）")
    state["fail_write"] = True
    await page.get_by_label("金額（TWD）").fill("99")
    await page.get_by_role("button", name="記下這筆", exact=True).click()
    await page.get_by_role("alert").wait_for()
    assert await page.get_by_label("金額（TWD）").input_value() == "99"
    assert urlparse(page.url).path == "/add"
    if name == "after":
        assert cold_auth == 1, f"Duplicate cold auth requests: {cold_auth}"
        assert cold_defaults == 0, "Repeated default provisioning"
        assert warm_auth == 0, f"Warm navigation auth requests: {warm_auth}"
        assert warm_calls == 0, f"Warm navigation refetched fresh data: {calls}"
    fixture.EXPENSES[:] = original
    await context.close()
    return {"scenario": name, "api_delay_ms": 200, "cold_entry_ms": cold_ms, "format_500_dates_ms": date_format_ms, "cold_auth_requests": cold_auth, "cold_default_checks": cold_defaults, "warm_3_navigation_ms": warm_ms, "warm_auth_requests": warm_auth, "warm_api_requests": warm_calls, "confirmed_save_to_home_ms": save_ms}


async def main() -> None:
    """Run the baseline and changed frontend against the same synthetic backend."""
    for base in ("http://127.0.0.1:5174", "http://127.0.0.1:5173"):
        deadline = time.monotonic() + 60
        while True:
            try:
                urllib.request.urlopen(base, timeout=2).close()
                break
            except Exception:
                if time.monotonic() > deadline: raise TimeoutError(base)
                await asyncio.sleep(1)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        results = [await measure(browser, "http://127.0.0.1:5174", "before"), await measure(browser, "http://127.0.0.1:5173", "after")]
        await browser.close()
    output = Path("test-results/appearance/performance.json")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(results, ensure_ascii=False, indent=2))
    print(json.dumps(results, ensure_ascii=False, indent=2))
    print("PASS: no redundant warm requests, confirmed saves and failed-write preservation")


if __name__ == "__main__":
    asyncio.run(main())
