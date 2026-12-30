\set ON_ERROR_STOP on
BEGIN;
-- Disposable fixture accounts only. NEVER execute this file against production.
INSERT INTO auth.users(id,email) VALUES
 ('c9a00000-0000-4000-8000-000000000001','beta-a@example.invalid'),
 ('c9a00000-0000-4000-8000-000000000002','beta-b@example.invalid');
DO $$ BEGIN
 IF (SELECT count(*) FROM public.ledgers WHERE user_id='c9a00000-0000-4000-8000-000000000001' AND is_default) <> 1 THEN
   RAISE EXCEPTION 'signup trigger did not provision exactly one default';
 END IF;
 IF has_function_privilege('anon','public.handle_new_user()','execute')
 OR has_function_privilege('authenticated','public.handle_new_user()','execute') THEN
   RAISE EXCEPTION 'trigger callable by API role';
 END IF;
 IF has_function_privilege('anon','public.ensure_my_defaults()','execute') THEN
   RAISE EXCEPTION 'anonymous repair RPC';
 END IF;
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','c9a00000-0000-4000-8000-000000000001',true);
SELECT public.ensure_my_defaults();
SELECT public.ensure_my_defaults();
INSERT INTO public.category_budgets(ledger_id,category_id,month_start,amount_cents)
SELECT l.id,c.id,'2026-12-01',1000000 FROM public.ledgers l CROSS JOIN public.categories c LIMIT 1;
INSERT INTO public.category_budgets(ledger_id,category_id,month_start,amount_cents)
SELECT l.id,c.id,'2026-12-01',1200000 FROM public.ledgers l CROSS JOIN public.categories c
JOIN public.category_budgets b ON b.category_id=c.id WHERE b.ledger_id=l.id
ON CONFLICT(user_id,ledger_id,month_start,category_id)
DO UPDATE SET amount_cents=excluded.amount_cents;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.category_budgets WHERE amount_cents=1200000) <> 1 THEN RAISE EXCEPTION 'owner upsert failed'; END IF;
 BEGIN
   UPDATE public.category_budgets SET user_id='c9a00000-0000-4000-8000-000000000002';
   RAISE EXCEPTION 'owner reassignment accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   UPDATE public.category_budgets SET amount_cents=0;
   RAISE EXCEPTION 'zero budget accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
   UPDATE public.category_budgets SET month_start='2026-12-15';
   RAISE EXCEPTION 'non-month-start accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF (SELECT count(*) FROM public.ledgers WHERE is_default) <> 1 THEN RAISE EXCEPTION 'repair duplicated default'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','c9a00000-0000-4000-8000-000000000002',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.category_budgets) THEN RAISE EXCEPTION 'budget read leak'; END IF;
 UPDATE public.category_budgets SET amount_cents=1;
 IF FOUND THEN RAISE EXCEPTION 'budget cross-user update'; END IF;
 DELETE FROM public.category_budgets;
 IF FOUND THEN RAISE EXCEPTION 'budget cross-user delete'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','c9a00000-0000-4000-8000-000000000001',true);
DO $$ BEGIN
 DELETE FROM public.category_budgets;
 IF NOT FOUND THEN RAISE EXCEPTION 'owner delete failed'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN
   PERFORM * FROM public.category_budgets;
   RAISE EXCEPTION 'anonymous budget access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
ROLLBACK;
