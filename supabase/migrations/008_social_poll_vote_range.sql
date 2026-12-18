-- K Social formats: keep poll payloads bounded and reject votes outside the
-- selected poll's JSON option array. Existing poll rows are not rewritten.
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.polls'::regclass
      AND conname = 'polls_options_array_bounds'
  ) THEN
    ALTER TABLE public.polls
      ADD CONSTRAINT polls_options_array_bounds
      CHECK (
        CASE
          WHEN jsonb_typeof(options) = 'array'
          THEN jsonb_array_length(options) BETWEEN 2 AND 4
          ELSE false
        END
      ) NOT VALID;
  END IF;
END $$;

DROP POLICY IF EXISTS "poll_votes_insert_visible" ON public.poll_votes;
CREATE POLICY "poll_votes_insert_visible" ON public.poll_votes FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.polls p
      WHERE p.id = poll_id
        AND CASE
          WHEN jsonb_typeof(p.options) = 'array'
          THEN option_index >= 0 AND option_index < jsonb_array_length(p.options)
          ELSE false
        END
    )
  );
