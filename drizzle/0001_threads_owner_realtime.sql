ALTER TABLE public.threads_accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.thread_chains ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.thread_items ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.mcp_api_keys ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY threads_accounts_owner ON public.threads_accounts TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
--> statement-breakpoint
CREATE POLICY thread_chains_owner ON public.thread_chains TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id AND (account_id IS NULL OR EXISTS (
    SELECT 1 FROM public.threads_accounts AS account
    WHERE account.id = account_id AND account.user_id = (SELECT auth.uid())
  )));
--> statement-breakpoint
CREATE POLICY thread_items_owner ON public.thread_items TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.thread_chains AS chain
    WHERE chain.id = chain_id AND chain.user_id = (SELECT auth.uid())
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.thread_chains AS chain
    WHERE chain.id = chain_id AND chain.user_id = (SELECT auth.uid())
  ));
--> statement-breakpoint
CREATE POLICY mcp_api_keys_owner ON public.mcp_api_keys TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
--> statement-breakpoint
-- Only the server writes. The browser can read its own chain/item events, not token or key material.
REVOKE ALL ON public.threads_accounts, public.thread_chains, public.thread_items, public.mcp_api_keys
  FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT SELECT ON public.thread_chains, public.thread_items TO authenticated;
--> statement-breakpoint
DO $$
DECLARE
  target_table text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE EXCEPTION 'Expected Supabase publication supabase_realtime';
  END IF;
  FOREACH target_table IN ARRAY ARRAY['thread_chains', 'thread_items'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_catalog.pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = target_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', target_table);
    END IF;
  END LOOP;
END $$;
