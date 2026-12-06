import { Link } from "@tanstack/react-router";
import { formatMoney } from "@/lib/money";
import { utcToZoned } from "@/lib/time";
import type { LedgerCtx, Tx } from "@/lib/ledger-api";
import { Empty } from "@/components/pixel";

export function TxList({ ctx, items, showDate = true, detailed = false, empty = "還沒有紀錄" }: { ctx: LedgerCtx; items: Tx[]; showDate?: boolean; detailed?: boolean; empty?: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  const cat = new Map(ctx.categories.map((c) => [c.id, c.name]));
  const pm = new Map(ctx.methods.map((m) => [m.id, m.name]));
  return (
    <ul className="divide-y-2 divide-dashed divide-border">
      {items.map((t) => {
        const local = utcToZoned(t.occurred_at, ctx.ledger.timezone);
        return (
          <li key={t.id}>
            <Link to="/edit/$id" params={{ id: t.id }} className="flex min-h-[56px] items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className={detailed ? "whitespace-pre-wrap break-words font-semibold" : "truncate font-semibold"}>{t.description.trim() || cat.get(t.category_id) || "未分類支出"}</p>
                <p className="text-xs text-muted-foreground">
                  {showDate ? `${local.date.slice(5).replace("-", "/")} ` : ""}
                  {local.time}・{cat.get(t.category_id) ?? "—"}・{pm.get(t.payment_method_id) ?? "—"}
                </p>
                {detailed && !t.description.trim() && <p className="text-xs text-muted-foreground">未填補充說明</p>}
                {detailed && t.notes && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{t.notes}</p>}
              </div>
              <span className="shrink-0 text-right"><span className="money block">{formatMoney(t.original_amount, t.original_currency)}</span>{t.original_currency === "KRW" && t.amount_twd !== null && <span className="text-xs text-muted-foreground">約 {formatMoney(t.amount_twd, "TWD")}</span>}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}


