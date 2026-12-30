-- Hosted Supabase may grant broader default table privileges than local tests.
-- Anonymous visitors need no financial table access; signed-in clients need CRUD only.
REVOKE ALL ON public.ledgers, public.categories, public.payment_methods, public.transactions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ledgers, public.categories, public.payment_methods, public.transactions TO authenticated;

-- Trigger-only functions do not need to be callable by API roles.
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  -- Supabase adds this event trigger on some hosted projects, not local tests.
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- Keep all existing ownership predicates; evaluate the identity once per query.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ledgers','categories','payment_methods','transactions'] LOOP
    EXECUTE format('ALTER POLICY own_select ON public.%I USING (user_id = (SELECT auth.uid()))', t);
    EXECUTE format('ALTER POLICY own_insert ON public.%I WITH CHECK (user_id = (SELECT auth.uid()))', t);
    EXECUTE format('ALTER POLICY own_update ON public.%I USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()))', t);
    EXECUTE format('ALTER POLICY own_delete ON public.%I USING (user_id = (SELECT auth.uid()))', t);
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS category_budgets_ledger_owner_idx ON public.category_budgets(ledger_id, user_id);
CREATE INDEX IF NOT EXISTS transactions_ledger_owner_idx ON public.transactions(ledger_id, user_id);
CREATE INDEX IF NOT EXISTS transactions_recurring_owner_idx ON public.transactions(recurring_expense_id, user_id);

-- Explicitly trusted, authenticated-only repair RPC; it accepts no user ID,
-- checks auth.uid() internally, and only provisions the calling user's defaults.
-- ensure_my_defaults remains SECURITY DEFINER intentionally.
