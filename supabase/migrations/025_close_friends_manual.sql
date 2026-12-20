-- Melhores Amigos (Close Friends): qualquer pessoa pode ser adicionada manualmente,
-- sem precisar seguir de volta. Só bloqueios continuam impedindo.
DROP POLICY IF EXISTS "close_friends_insert_mutual_follow" ON public.close_friends;
DROP POLICY IF EXISTS "close_friends_insert_manual" ON public.close_friends;
CREATE POLICY "close_friends_insert_manual" ON public.close_friends FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND friend_id <> (SELECT auth.uid())
    AND NOT EXISTS (
      SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = close_friends.friend_id)
         OR (b.blocker_id = close_friends.friend_id AND b.blocked_id = (SELECT auth.uid()))
    )
  );

-- Mesmo nome de antes para o app continuar funcionando, agora sem exigir follow recíproco.
CREATE OR REPLACE FUNCTION public.add_mutual_close_friend(target_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog, public AS $$
DECLARE v_user_id uuid := (SELECT auth.uid());
BEGIN
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '28000'; END IF;
  IF target_user_id IS NULL OR target_user_id = v_user_id THEN RAISE EXCEPTION 'Invalid close-friend target.'; END IF;
  IF EXISTS (SELECT 1 FROM public.blocks b
      WHERE (b.blocker_id = v_user_id AND b.blocked_id = target_user_id)
         OR (b.blocker_id = target_user_id AND b.blocked_id = v_user_id)) THEN
    RAISE EXCEPTION 'Blocked accounts cannot be added to Close Friends.';
  END IF;
  INSERT INTO public.close_friends (user_id, friend_id)
    VALUES (v_user_id, target_user_id) ON CONFLICT (user_id, friend_id) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.add_mutual_close_friend(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_mutual_close_friend(uuid) TO authenticated;
