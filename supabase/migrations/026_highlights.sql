-- Destaques: stories guardados no perfil, que não somem em 24 horas.
-- A mídia é copiada para o bucket público "media" ao destacar, então continua
-- existindo mesmo depois que o story original expira ou é apagado.
CREATE TABLE IF NOT EXISTS public.highlights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 30),
  cover_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_highlights_user ON public.highlights (user_id, created_at);

CREATE TABLE IF NOT EXISTS public.highlight_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  highlight_id uuid NOT NULL REFERENCES public.highlights(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
  caption text CHECK (caption IS NULL OR char_length(caption) <= 2200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_highlight_items_highlight ON public.highlight_items (highlight_id, created_at);

ALTER TABLE public.highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.highlight_items ENABLE ROW LEVEL SECURITY;

-- Qualquer pessoa logada vê os destaques, menos quando há bloqueio entre as contas.
DROP POLICY IF EXISTS "highlights_select" ON public.highlights;
CREATE POLICY "highlights_select" ON public.highlights FOR SELECT TO authenticated
  USING (
    NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = highlights.user_id)
         OR (b.blocker_id = highlights.user_id AND b.blocked_id = (SELECT auth.uid()))
    )
  );
DROP POLICY IF EXISTS "highlights_insert_own" ON public.highlights;
CREATE POLICY "highlights_insert_own" ON public.highlights FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT count(*) FROM public.highlights h WHERE h.user_id = (SELECT auth.uid())) < 30);
DROP POLICY IF EXISTS "highlights_update_own" ON public.highlights;
CREATE POLICY "highlights_update_own" ON public.highlights FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "highlights_delete_own" ON public.highlights;
CREATE POLICY "highlights_delete_own" ON public.highlights FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "highlight_items_select" ON public.highlight_items;
CREATE POLICY "highlight_items_select" ON public.highlight_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.highlights h WHERE h.id = highlight_items.highlight_id));
DROP POLICY IF EXISTS "highlight_items_insert_own" ON public.highlight_items;
CREATE POLICY "highlight_items_insert_own" ON public.highlight_items FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.highlights h WHERE h.id = highlight_items.highlight_id AND h.user_id = (SELECT auth.uid()))
    AND (SELECT count(*) FROM public.highlight_items i WHERE i.highlight_id = highlight_items.highlight_id) < 100
  );
DROP POLICY IF EXISTS "highlight_items_delete_own" ON public.highlight_items;
CREATE POLICY "highlight_items_delete_own" ON public.highlight_items FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.highlights, public.highlight_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.highlights TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.highlight_items TO authenticated;
