import type { QueryClient } from "@tanstack/react-query";

/** Mark dependent values stale without waiting for unrelated screens to refetch. */
export function invalidateTransactionData(client: QueryClient, refreshActive = false): void {
  for (const key of ["report", "ledger-total", "tx", "tx-one"]) {
    void client.invalidateQueries({ queryKey: [key], refetchType: refreshActive ? "active" : "none" });
  }
}
