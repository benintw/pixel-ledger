CREATE TABLE public.category_budgets (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  ledger_id uuid NOT NULL,
  category_id uuid NOT NULL,
  month_start date NOT NULL CHECK (extract(day FROM month_start) = 1),
  amount_cents bigint NOT NULL CHECK (amount_cents BETWEEN 1 AND 999999999999),
  PRIMARY KEY (user_id, ledger_id, month_start, category_id),
  FOREIGN KEY (ledger_id, user_id) REFERENCES public.ledgers(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (category_id, user_id) REFERENCES public.categories(id, user_id) ON DELETE CASCADE
);
CREATE INDEX category_budgets_category_owner_idx ON public.category_budgets(category_id, user_id);

ALTER TABLE public.category_budgets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.category_budgets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.category_budgets TO authenticated;
CREATE POLICY category_budgets_owner ON public.category_budgets
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
