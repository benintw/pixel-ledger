import { useInfiniteQuery } from "@tanstack/react-query";
import { reportCategoryQuery } from "@/lib/report-details";
import { friendlyError, type Breakdown, type LedgerCtx } from "@/lib/ledger-api";
import { formatMoney } from "@/lib/money";
import { PixelButton } from "@/components/pixel";
import { TxList } from "@/components/tx-list";

/** Fetch only the expanded category; preserve full descriptions and notes. */
export function ReportCategoryDetails({ ctx, from, to, category }: {
  ctx: LedgerCtx; from: string; to: string; category: Breakdown;
}) {
  const query = useInfiniteQuery(reportCategoryQuery(ctx.ledger.id, ctx.ledger.timezone, from, to, category.id));
  const items = query.data?.pages.flat() ?? [];
  return <div className="mt-3 space-y-3 rounded border border-border bg-card p-3">
    <p className="text-xs text-muted-foreground">{from === to ? from : `${from} ～ ${to}`}</p>
    <p className="text-sm font-semibold">{category.name}・{category.count} 筆・{formatMoney(category.total, ctx.ledger.base_currency)}</p>
    {query.isPending && <p role="status" className="text-sm">讀取明細中…</p>}
    {query.error && <div role="alert" className="space-y-2 text-sm">
      <p>{friendlyError(query.error)}</p>
      <PixelButton type="button" variant="ghost" onClick={() => query.refetch()}>重新讀取</PixelButton>
    </div>}
    {query.data && <TxList ctx={ctx} items={items} detailed empty="此分類在這段期間沒有支出。" />}
    {query.hasNextPage && <PixelButton type="button" variant="ghost" className="w-full" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
      {query.isFetchingNextPage ? "讀取中…" : "載入更多明細"}
    </PixelButton>}
    {query.data && <p className="text-xs text-muted-foreground">已顯示 {items.length} 筆。點選紀錄可查看或編輯。</p>}
  </div>;
}
