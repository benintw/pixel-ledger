import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BreakdownList } from "@/components/breakdown";
import { ReportCategoryDetails } from "@/components/report-category-details";
import { reportCategoryQuery } from "@/lib/report-details";
import type { LedgerCtx, Tx } from "@/lib/ledger-api";

const mocks = vi.hoisted(() => ({ eq: vi.fn(), gte: vi.fn(), lt: vi.fn(), order: vi.fn(), range: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, ...props }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const q = { select: () => q, eq: (...a: unknown[]) => { mocks.eq(...a); return q; }, gte: (...a: unknown[]) => { mocks.gte(...a); return q; }, lt: (...a: unknown[]) => { mocks.lt(...a); return q; }, order: (...a: unknown[]) => { mocks.order(...a); return q; }, range: mocks.range };
  return q;
} } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const ledger = { id: "ledger-a", name: "日常生活", type: "daily", base_currency: "TWD", timezone: "Asia/Taipei" };
const ctx: LedgerCtx = { ledger, ledgers: [ledger], categories: [{ id: "dinner", name: "晚餐", created_at: "" }], methods: [{ id: "pm", name: "現金", created_at: "" }], email: "test@example.test" };
const category = { id: "dinner", name: "晚餐", total: "600.00", count: 3 };
function tx(id: number): Tx { return { id: String(id), ledger_id: "ledger-a", description: id === 0 ? "" : `晚餐細項 ${id}`, category_id: "dinner", payment_method_id: "pm", amount_twd: "200.00", original_amount: "200.00", original_currency: "TWD", exchange_rate_to_twd: "1", occurred_at: "2026-12-01T10:00:00Z", notes: id === 1 ? "與朋友吃火鍋" : null, created_at: "", updated_at: "" }; }
function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><BreakdownList title="分類" rows={[category]} total="600.00" renderDetails={(c) => <ReportCategoryDetails ctx={ctx} from="2026-12-01" to="2026-12-31" category={c} />} /></QueryClientProvider>);
  return client;
}
describe("report category drill-down", () => {
  it("fetches on expansion only and shows all three amounts, full descriptions and notes", async () => {
    mocks.range.mockResolvedValue({ data: [tx(0), tx(1), tx(2)], error: null });
    show(); expect(mocks.range).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /晚餐.*查看明細/ }));
    expect(await screen.findByText("晚餐細項 1")).toBeInTheDocument();
    expect(screen.getByText("與朋友吃火鍋")).toBeInTheDocument();
    expect(screen.getByText("未填補充說明")).toBeInTheDocument();
    expect(screen.getAllByText("NT$200")).toHaveLength(3);
    expect(mocks.eq).toHaveBeenCalledWith("ledger_id", "ledger-a");
    expect(mocks.eq).toHaveBeenCalledWith("category_id", "dinner");
    expect(mocks.gte).toHaveBeenCalledWith("occurred_at", "2026-11-30T16:00:00.000Z");
    expect(mocks.lt).toHaveBeenCalledWith("occurred_at", "2026-12-31T16:00:00.000Z");
    fireEvent.click(screen.getByRole("button", { name: /晚餐.*收合明細/ }));
    expect(screen.queryByRole("region", { name: "晚餐支出明細" })).not.toBeInTheDocument();
  });
  it("loads beyond a page without silently stopping at 50 records", async () => {
    mocks.range.mockImplementation((offset: number) => Promise.resolve({ data: offset === 0 ? Array.from({ length: 50 }, (_, i) => tx(i)) : [tx(50)], error: null }));
    show(); fireEvent.click(screen.getByRole("button", { name: /查看明細/ }));
    fireEvent.click(await screen.findByRole("button", { name: "載入更多明細" }));
    expect(await screen.findByText("晚餐細項 50")).toBeInTheDocument();
    expect(mocks.range).toHaveBeenCalledWith(50, 99);
    expect(screen.queryByRole("button", { name: "載入更多明細" })).not.toBeInTheDocument();
  });
  it("offers retry after a failed request", async () => {
    mocks.range.mockResolvedValueOnce({ data: null, error: { message: "Failed to fetch" } }).mockResolvedValue({ data: [], error: null });
    show(); fireEvent.click(screen.getByRole("button", { name: /查看明細/ }));
    fireEvent.click(await screen.findByRole("button", { name: "重新讀取" }));
    expect(await screen.findByText("此分類在這段期間沒有支出。")).toBeInTheDocument();
  });
  it("uses Berlin DST boundaries and isolates caches across periods and ledgers", async () => {
    mocks.range.mockResolvedValue({ data: [], error: null });
    const client = new QueryClient();
    await client.fetchInfiniteQuery(reportCategoryQuery("eur-ledger", "Europe/Berlin", "2026-03-01", "2026-03-31", "dinner"));
    expect(mocks.gte).toHaveBeenCalledWith("occurred_at", "2026-02-28T23:00:00.000Z");
    expect(mocks.lt).toHaveBeenCalledWith("occurred_at", "2026-03-31T22:00:00.000Z");
    const a = reportCategoryQuery("a", "Asia/Taipei", "2026-12-01", "2026-12-31", "dinner");
    expect(a.queryKey).not.toEqual(reportCategoryQuery("b", "Asia/Taipei", "2026-12-01", "2026-12-31", "dinner").queryKey);
    expect(a.queryKey).not.toEqual(reportCategoryQuery("a", "Asia/Taipei", "2026-11-01", "2026-11-30", "dinner").queryKey);
  });
});
