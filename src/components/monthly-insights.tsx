import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError, reportQuery, type Breakdown, type LedgerCtx } from "@/lib/ledger-api";
import { decimalToCents, formatMoney } from "@/lib/money";
import { comparisonPeriods } from "@/lib/monthly-insights";
import { ReportCategoryDetails } from "@/components/report-category-details";

export function MonthlyBudgets({ ctx, from, to, rows }: {
  ctx: LedgerCtx; from: string; to: string; rows: Breakdown[] | undefined;
}) {
  const client = useQueryClient();
  const ledgerId = ctx.ledger.id;
  const currency = ctx.ledger.base_currency;
  const key = ["category-budgets", ledgerId, from];
  const budgets = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("category_budgets")
        .select("category_id,amount_cents").eq("ledger_id", ledgerId).eq("month_start", from);
      if (error) throw error;
      return data;
    },
  });
  const [openBudget, setOpenBudget] = useState<string | null>(null);
  const [selected, setSelected] = useState("");
  const [amount, setAmount] = useState("");
  const [validation, setValidation] = useState("");
  const mutation = useMutation({
    mutationFn: async ({ category, cents }: { category: string; cents: number | null }) => {
      const result = cents === null
        ? await supabase.from("category_budgets").delete().eq("ledger_id", ledgerId)
          .eq("month_start", from).eq("category_id", category)
        : await supabase.from("category_budgets").upsert({
          ledger_id: ledgerId, category_id: category, month_start: from, amount_cents: cents,
        });
      if (result.error) throw result.error;
    },
    onSuccess: async (_, variables) => {
      await client.invalidateQueries({ queryKey: key });
      if (variables.cents === null) setAmount("");
    },
  });
  const selectedBudget = budgets.data?.find((b) => b.category_id === selected);
  return <section className="pixel-box space-y-3 p-4">
    <h2 className="text-lg">分類預算</h2>
    <p className="text-xs text-muted-foreground">只套用到這個月，金額以帳本幣別計算。</p>
    {budgets.isPending ? <p>讀取預算中…</p> : budgets.isError
      ? <button type="button" onClick={() => budgets.refetch()}>預算讀取失敗，點此重試</button>
      : <>
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          setValidation("");
          const input = amount.trim();
          const valid = currency === "KRW" ? /^\d{1,10}$/.test(input) : /^\d{1,10}(\.\d{1,2})?$/.test(input);
          const cents = valid ? decimalToCents(input) : 0n;
          if (cents <= 0n) {
            setValidation(currency === "KRW" ? "請輸入大於 0 的整數金額。" : "請輸入大於 0 的金額，最多兩位小數。");
            return;
          }
          mutation.mutate({ category: selected, cents: Number(cents) });
        }}>
          <label className="block text-sm">預算分類
            <select className="field-pixel" required value={selected} disabled={mutation.isPending} onChange={(event) => {
              const category = event.target.value;
              const current = budgets.data?.find((b) => b.category_id === category);
              setSelected(category);
              setAmount(current ? String(current.amount_cents / 100) : "");
              setValidation("");
              mutation.reset();
            }}>
              <option value="">選擇分類</option>
              {ctx.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block text-sm">預算金額（{currency}）
            <input className="field-pixel" inputMode="decimal" value={amount} disabled={!selected || mutation.isPending}
              onChange={(event) => { setAmount(event.target.value); setValidation(""); mutation.reset(); }} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button className="btn-pixel" disabled={!selected || mutation.isPending}>{mutation.isPending ? "處理中…" : "儲存預算"}</button>
            {selectedBudget && <button className="btn-pixel btn-ghost" type="button" disabled={mutation.isPending}
              onClick={() => { setValidation(""); mutation.mutate({ category: selected, cents: null }); }}>移除預算</button>}
          </div>
          {(validation || mutation.error) && <p role="alert" className="text-sm">{validation || friendlyError(mutation.error)}</p>}
          {mutation.isSuccess && <p role="status" className="text-sm">預算已更新。</p>}
        </form>
        {budgets.data?.length === 0 && <p className="text-sm">這個月還沒設定分類預算。</p>}
        {budgets.data?.map((budget) => {
          const id = budget.category_id;
          const row = rows?.find((r) => r.id === id);
          const name = ctx.categories.find((c) => c.id === id)?.name ?? "分類";
          const limit = BigInt(budget.amount_cents);
          const spent = decimalToCents(row?.total ?? "0");
          const remaining = limit - spent;
          return <details key={id} className="border-t border-border py-2" open={openBudget === id}
            onToggle={(event) => {
              const open = event.currentTarget.open;
              setOpenBudget((old) => open ? id : old === id ? null : old);
            }}>
            <summary className="cursor-pointer py-2 text-sm">
              <span className="font-semibold">{name}</span> · 預算 {formatMoney(limit, currency)}
              <span className="block">{rows ? <>已花 {formatMoney(spent, currency)} · {remaining < 0n ? "超支" : "剩餘"} {formatMoney(remaining < 0n ? -remaining : remaining, currency)}</> : "支出尚未載入"}</span>
            </summary>
            {rows && openBudget === id && <ReportCategoryDetails ctx={ctx} from={from} to={to}
              category={row ?? { id, name, total: "0", count: 0 }} />}
          </details>;
        })}
      </>}
  </section>;
}

function LazyDetails({ label, ctx, from, to, row }: { label: string; ctx: LedgerCtx; from: string; to: string; row: Breakdown }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer py-2 text-sm">{label}</summary>
    {open && <ReportCategoryDetails ctx={ctx} from={from} to={to} category={row} />}
  </details>;
}

export function MonthlyComparison({ ctx, month, today }: { ctx: LedgerCtx; month: string; today: string }) {
  const [open, setOpen] = useState(false);
  const periods = comparisonPeriods(month, today);
  if (!periods) return null;
  const { current, previous } = periods;
  const label = month === today.slice(0, 7) ? "本月 vs. 上月同期" : "選定月份 vs. 上一個月";
  return <details className="pixel-box p-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer py-2 text-lg">{label}</summary>
    {open && <ComparisonBody ctx={ctx} current={current} previous={previous} />}
  </details>;
}

function ComparisonBody({ ctx, current, previous }: {
  ctx: LedgerCtx; current: { from: string; to: string }; previous: { from: string; to: string };
}) {
  const a = useQuery(reportQuery(ctx.ledger.id, current.from, current.to));
  const b = useQuery(reportQuery(ctx.ledger.id, previous.from, previous.to));
  const currency = ctx.ledger.base_currency;
  if (a.isError || b.isError) return <button type="button" onClick={() => { void a.refetch(); void b.refetch(); }}>比較讀取失敗，點此重試</button>;
  if (!a.data || !b.data) return <p role="status">讀取比較中…</p>;
  const left = new Map(a.data.by_category.map((row) => [row.id, row]));
  const right = new Map(b.data.by_category.map((row) => [row.id, row]));
  const ids = new Set([...left.keys(), ...right.keys()]);
  const diffText = (delta: bigint) => delta === 0n ? "相同" : `支出${delta > 0n ? "多" : "少"} ${formatMoney(delta > 0n ? delta : -delta, currency)}`;
  return <div className="space-y-2 text-sm">
    <p>本期：{current.from} ～ {current.to}</p>
    <p>前期：{previous.from} ～ {previous.to}</p>
    <p className="font-semibold">總計：{diffText(decimalToCents(a.data.total) - decimalToCents(b.data.total))}</p>
    {!ids.size && <p>兩段期間都沒有支出。</p>}
    {[...ids].map((id) => {
      const name = left.get(id)?.name ?? right.get(id)?.name ?? "分類";
      const empty = { id, name, total: "0", count: 0 };
      const now = left.get(id) ?? empty;
      const before = right.get(id) ?? empty;
      return <ComparisonRow key={id} ctx={ctx} current={current} previous={previous} now={now} before={before}
        delta={diffText(decimalToCents(now.total) - decimalToCents(before.total))} />;
    })}
  </div>;
}

function ComparisonRow({ ctx, current, previous, now, before, delta }: {
  ctx: LedgerCtx; current: { from: string; to: string }; previous: { from: string; to: string };
  now: Breakdown; before: Breakdown; delta: string;
}) {
  const [open, setOpen] = useState(false);
  const currency = ctx.ledger.base_currency;
  return <details className="border-t border-border py-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer py-2">
      <strong>{now.name}</strong> · {delta}
      <span className="block">本期 {formatMoney(now.total, currency)} ／ 前期 {formatMoney(before.total, currency)}</span>
    </summary>
    {open && <>
      <LazyDetails label="本期明細" ctx={ctx} {...current} row={now} />
      <LazyDetails label="前期明細" ctx={ctx} {...previous} row={before} />
    </>}
  </details>;
}
