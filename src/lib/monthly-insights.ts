import { monthRange } from "@/lib/time";

/** Match elapsed calendar days in the ledger timezone, including short months. */
export function comparisonPeriods(month: string, today: string) {
  const current = monthRange(month);
  const previous = monthRange(new Date(Date.parse(current.from) - 86_400_000).toISOString().slice(0, 7));
  if (current.from > today) return null;
  if (month !== today.slice(0, 7)) return { current, previous };
  const day = String(Math.min(Number(today.slice(8, 10)), previous.days)).padStart(2, "0");
  return {
    current: { ...current, to: current.from.slice(0, 8) + day },
    previous: { ...previous, to: previous.from.slice(0, 8) + day },
  };
}
