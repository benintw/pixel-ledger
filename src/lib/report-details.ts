import { infiniteQueryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { TX_SELECT, type Tx } from "@/lib/ledger-api";
import { addDays, zonedToUtc } from "@/lib/time";

export const REPORT_DETAIL_PAGE_SIZE = 50;

/** Page category expenses within a ledger's inclusive local report dates. */
export function reportCategoryQuery(ledgerId: string, timezone: string, from: string, to: string, categoryId: string) {
  return infiniteQueryOptions({
    queryKey: ["tx", "report-category", ledgerId, timezone, from, to, categoryId],
    initialPageParam: 0,
    queryFn: async ({ pageParam }): Promise<Tx[]> => {
      const { data, error } = await supabase.from("transactions").select(TX_SELECT)
        .eq("ledger_id", ledgerId).eq("category_id", categoryId)
        .gte("occurred_at", zonedToUtc(from, "00:00", timezone).toISOString())
        .lt("occurred_at", zonedToUtc(addDays(to, 1), "00:00", timezone).toISOString())
        .order("occurred_at", { ascending: false }).order("id", { ascending: false })
        .range(pageParam, pageParam + REPORT_DETAIL_PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      return (data ?? []) as unknown as Tx[];
    },
    getNextPageParam: (last, _pages, offset) => last.length === REPORT_DETAIL_PAGE_SIZE ? offset + REPORT_DETAIL_PAGE_SIZE : undefined,
  });
}
