import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authUserQuery, createAuthChangeHandler } from "@/lib/auth-query";
import { ctxQuery } from "@/lib/ledger-api";
import { invalidateTransactionData } from "@/lib/transaction-cache";
const mocks = vi.hoisted(() => ({ user: vi.fn(), rpc: vi.fn(), reads: vi.fn(), missing: false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: mocks.user }, rpc: mocks.rpc,
  from: (table: string) => { const q = { select: () => q, order: () => q, then: (resolve: (value: unknown) => unknown) => {
    mocks.reads(table);
    return Promise.resolve(resolve({ error: null, data: table === "ledgers" ? (mocks.missing ? [] : [{ id: "l", name: "日常生活", timezone: "Asia/Taipei", base_currency: "TWD", is_default: true }]) : [{ id: table, name: "測試", created_at: "" }] }));
  } }; return q; },
} }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); mocks.missing = false; });
function setup() {
  mocks.user.mockResolvedValue({ data: { user: { id: "u", email: "test@example.test" } }, error: null });
  mocks.rpc.mockImplementation(() => { mocks.missing = false; return Promise.resolve({ error: null }); });
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}
describe("navigation and write performance safeguards", () => {
  it("shares one validated auth request between route guards and context loading", async () => {
    const client = setup();
    await client.fetchQuery(authUserQuery);
    await client.fetchQuery(ctxQuery);
    await client.fetchQuery(authUserQuery);
    expect(mocks.user).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.reads.mock.calls.map(([table]) => table).sort()).toEqual(["categories", "ledgers", "payment_methods"]);
  });
  it("still repairs missing signup defaults, then reads the repaired context", async () => {
    const client = setup(); mocks.missing = true;
    const data = await client.fetchQuery(ctxQuery);
    expect(mocks.rpc).toHaveBeenCalledWith("ensure_my_defaults");
    expect(data.ledger.id).toBe("l");
    expect(mocks.user).toHaveBeenCalledTimes(1);
  });
  it("does not reuse cached financial data across account changes or logout", () => {
    vi.useFakeTimers(); const client = setup(); const route = vi.fn();
    const handler = createAuthChangeHandler(client, route);
    handler("INITIAL_SESSION", { user: { id: "a" } });
    client.setQueryData(["report"], "private-a");
    handler("SIGNED_IN", { user: { id: "a" } });
    handler("TOKEN_REFRESHED", { user: { id: "a" } });
    expect(client.getQueryData(["report"])).toBe("private-a");
    expect(route).not.toHaveBeenCalled();
    handler("SIGNED_IN", { user: { id: "b" } });
    expect(client.getQueryData(["report"])).toBeUndefined();
    client.setQueryData(["report"], "private-b");
    handler("SIGNED_OUT", null);
    expect(client.getQueryData(["report"])).toBeUndefined();
    vi.runAllTimers(); expect(route).toHaveBeenCalledTimes(2);
  });
  it("marks stale data immediately but does not refetch the screen being left", async () => {
    const client = setup(); const read = vi.fn().mockResolvedValue("stored");
    const observer = new QueryObserver(client, { queryKey: ["report", "l"], queryFn: read, staleTime: 30_000 });
    const stop = observer.subscribe(() => {});
    await client.fetchQuery({ queryKey: ["report", "l"], queryFn: read });
    read.mockClear();
    invalidateTransactionData(client);
    expect(client.getQueryState(["report", "l"])?.isInvalidated).toBe(true);
    expect(read).not.toHaveBeenCalled();
    await client.fetchQuery({ queryKey: ["report", "l"], queryFn: read, staleTime: 30_000 });
    expect(read).toHaveBeenCalledTimes(1);
    stop();
  });
});
