import { useId, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { decimalToCents, formatMoney, ratioPercent } from "@/lib/money";
import type { Breakdown as B } from "@/lib/ledger-api";
import { Empty } from "@/components/pixel";

export function BreakdownList({ title, rows, total, currency = "TWD", renderDetails }: { title: string; rows: B[]; total: string; currency?: string; renderDetails?: (row: B) => ReactNode }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const prefix = useId();
  const t = decimalToCents(total);
  return (
    <section className="pixel-box p-4">
      <h2 className="mb-3 text-lg">{title}</h2>
      {renderDetails && rows.length > 0 && <p className="mb-2 text-xs text-muted-foreground">點分類可查看每筆支出</p>}
      {!rows.length ? (
        <Empty>沒有資料</Empty>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const pct = ratioPercent(decimalToCents(r.total), t);
            const expanded = expandedId === r.id;
            const content = <>
                <div className="flex justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words text-left">
                    {r.name} <span className="text-muted-foreground">×{r.count}</span>
                  </span>
                  <span className="money shrink-0 text-right">
                    {formatMoney(r.total, currency)} <span className="text-xs font-normal text-muted-foreground">{pct}%</span>
                  </span>
                </div>
                <div className="mt-1 h-3 border-2 border-border bg-muted">
                  <div className="h-full bg-secondary" style={{ width: `${pct}%` }} />
                </div>
              </>;
            return (
              <li key={r.id}>
                {renderDetails ? <>
                  <button type="button" className="w-full rounded py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    aria-expanded={expanded} aria-controls={`${prefix}-${r.id}`}
                    aria-label={`${r.name}，${r.count} 筆，${expanded ? "收合" : "查看"}明細`}
                    onClick={() => setExpandedId(expanded ? null : r.id)}>
                    {content}
                    <span className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground">{expanded ? "收合明細" : "查看明細"}{expanded ? <ChevronUp size={14} aria-hidden /> : <ChevronDown size={14} aria-hidden />}</span>
                  </button>
                  {expanded && <div id={`${prefix}-${r.id}`} role="region" aria-label={`${r.name}支出明細`}>{renderDetails(r)}</div>}
                </> : content}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function DailyBars({ days, currency = "TWD" }: { currency?: string; days: { date: string; total: string; count: number }[] }) {
  const vals = days.map((d) => decimalToCents(d.total));
  const max = vals.reduce((a, b) => (b > a ? b : a), 0n);
  return (
    <section className="pixel-box p-4">
      <h2 className="mb-3 text-lg">每日支出</h2>
      <div className="flex h-40 items-end gap-[2px]" role="img" aria-label="每日支出長條圖">
        {days.map((d, i) => (
          <div key={d.date} className="flex h-full flex-1 flex-col justify-end" title={`${d.date}：${formatMoney(d.total, currency)}`}>
            {(vals[i] ?? 0n) > 0n && <div className="bar-pixel" style={{ height: `${Math.max(ratioPercent(vals[i] ?? 0n, max), 3)}%` }} />}
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between font-pixel-latin text-[10px] text-muted-foreground">
        <span>1</span>
        <span>{Math.ceil(days.length / 2)}</span>
        <span>{days.length}</span>
      </div>
    </section>
  );
}

