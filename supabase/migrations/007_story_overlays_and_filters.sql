ALTER TABLE public.stories
  ADD COLUMN IF NOT EXISTS overlays jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS visual_filter text NOT NULL DEFAULT 'none';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stories_overlays_array_limit'
      AND conrelid = 'public.stories'::regclass
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_overlays_array_limit
      CHECK (
        CASE
          WHEN jsonb_typeof(overlays) = 'array'
            THEN jsonb_array_length(overlays) <= 20 AND octet_length(overlays::text) <= 8192
          ELSE false
        END
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stories_visual_filter_allowed'
      AND conrelid = 'public.stories'::regclass
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_visual_filter_allowed
      CHECK (visual_filter IN ('none', 'warm', 'cool', 'violet'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'stories_close_friends_requires_private_path'
      AND conrelid = 'public.stories'::regclass
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_close_friends_requires_private_path
      CHECK (
        audience <> 'close_friends'
        OR (media_path IS NOT NULL AND btrim(media_path) <> '')
      ) NOT VALID;
  END IF;
END
$$;
