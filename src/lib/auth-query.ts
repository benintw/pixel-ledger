import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Cache only the server-validated identity, never an authorization decision.
// Every database request still sends its access token and is checked by RLS.
export const authUserQuery = queryOptions({
  queryKey: ["auth-user"],
  staleTime: 60_000,
  retry: false,
  queryFn: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthSessionMissingError" && error.status !== 401 && error.status !== 403) {
      throw new Error(error.message);
    }
    return data.user;
  },
});

/** Ignore repeated same-account sign-ins; discard all cached data on account changes. */
export function createAuthChangeHandler(client: QueryClient, invalidateRouter: () => void) {
  let previousId: string | null | undefined;
  return (event: string, session: { user: { id: string } } | null) => {
    const nextId = session?.user.id ?? null;
    if (event === "INITIAL_SESSION") { previousId = nextId; return; }
    if (event === "SIGNED_IN" && previousId === nextId) return;
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
      previousId = nextId;
      client.clear();
      // Supabase's callback stays synchronous; route loaders run outside its auth lock.
      setTimeout(invalidateRouter, 0);
    } else if (event === "USER_UPDATED") {
      void client.invalidateQueries({ queryKey: ["auth-user"], refetchType: "none" });
      void client.invalidateQueries({ queryKey: ["ctx"], refetchType: "none" });
      setTimeout(invalidateRouter, 0);
    }
  };
}
