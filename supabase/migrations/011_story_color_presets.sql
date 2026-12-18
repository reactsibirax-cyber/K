-- Extend the allowed non-destructive Story color overlays.
ALTER TABLE public.stories
  DROP CONSTRAINT IF EXISTS stories_visual_filter_allowed;

ALTER TABLE public.stories
  ADD CONSTRAINT stories_visual_filter_allowed
  CHECK (visual_filter IN ('none', 'warm', 'cool', 'violet', 'rose', 'sunset', 'mint', 'night'));
