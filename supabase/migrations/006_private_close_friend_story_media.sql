-- Keep public Stories and public feed media in their existing public buckets.
-- Close Friends media is uploaded separately and stays private.
ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS media_path text;

INSERT INTO storage.buckets (id, name, public)
VALUES ('stories-private', 'stories-private', false)
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "stories_private_select_close_friends" ON storage.objects;
CREATE POLICY "stories_private_select_close_friends"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'stories-private'
    AND EXISTS (
      SELECT 1
      FROM public.stories s
      WHERE s.media_path = storage.objects.name
        AND s.user_id::text = (storage.foldername(storage.objects.name))[1]
        AND s.audience = 'close_friends'
        AND (
          s.user_id = (select auth.uid())
          OR (
            s.expires_at > now()
            AND EXISTS (
              SELECT 1
              FROM public.close_friends cf
              WHERE cf.user_id = s.user_id
                AND cf.friend_id = (select auth.uid())
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "stories_private_insert_own" ON storage.objects;
CREATE POLICY "stories_private_insert_own"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'stories-private'
    AND (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
  );

DROP POLICY IF EXISTS "stories_private_delete_own" ON storage.objects;
CREATE POLICY "stories_private_delete_own"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'stories-private'
    AND (storage.foldername(storage.objects.name))[1] = (select auth.uid())::text
  );
