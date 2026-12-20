-- Direct: figurinhas e mensagens temporárias.

-- Tempo de desaparecimento da conversa (NULL = mensagens ficam para sempre).
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS disappear_after_seconds integer
  CHECK (disappear_after_seconds IS NULL OR disappear_after_seconds IN (3600, 86400, 604800));

ALTER TABLE public.direct_messages ADD COLUMN IF NOT EXISTS expires_at timestamptz;
ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS sticker text
  CHECK (sticker IS NULL OR sticker ~ '^[a-z0-9_-]{1,40}$');
CREATE INDEX IF NOT EXISTS idx_direct_messages_expires ON public.direct_messages (expires_at) WHERE expires_at IS NOT NULL;

ALTER TABLE public.direct_messages DROP CONSTRAINT IF EXISTS direct_messages_has_payload;
ALTER TABLE public.direct_messages
  ADD CONSTRAINT direct_messages_has_payload
  CHECK (content IS NOT NULL OR media_url IS NOT NULL OR sticker IS NOT NULL);

-- O prazo é definido pelo servidor ao enviar; o app não consegue burlar.
CREATE OR REPLACE FUNCTION public.set_direct_message_expiry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE secs integer;
BEGIN
  SELECT c.disappear_after_seconds INTO secs FROM public.conversations c WHERE c.id = NEW.conversation_id;
  NEW.expires_at := CASE WHEN secs IS NULL THEN NULL ELSE now() + make_interval(secs => secs) END;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_direct_messages_expiry ON public.direct_messages;
CREATE TRIGGER trg_direct_messages_expiry
  BEFORE INSERT ON public.direct_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_direct_message_expiry();

-- Mensagens vencidas deixam de aparecer na hora, mesmo antes da limpeza.
DROP POLICY IF EXISTS "direct_messages_select_participant" ON public.direct_messages;
CREATE POLICY "direct_messages_select_participant"
  ON public.direct_messages FOR SELECT
  TO authenticated
  USING (
    (direct_messages.expires_at IS NULL OR direct_messages.expires_at > now())
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = direct_messages.conversation_id
        AND (c.participant_one_id = (select auth.uid()) OR c.participant_two_id = (select auth.uid()))
        AND NOT EXISTS (
          SELECT 1 FROM public.blocks b
          WHERE (b.blocker_id = c.participant_one_id AND b.blocked_id = c.participant_two_id)
             OR (b.blocker_id = c.participant_two_id AND b.blocked_id = c.participant_one_id)
        )
    )
  );

-- Prévia da conversa para figurinhas.
CREATE OR REPLACE FUNCTION public.handle_new_direct_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.conversations
  SET
    last_message_text = COALESCE(
      NEW.content,
      CASE
        WHEN NEW.sticker IS NOT NULL THEN '[Figurinha]'
        WHEN NEW.media_type = 'video' THEN '[Video]'
        ELSE '[Photo]'
      END
    ),
    last_message_at = NEW.created_at,
    updated_at = now()
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

-- Ligar/desligar mensagens temporárias (qualquer um dos dois da conversa).
CREATE OR REPLACE FUNCTION public.set_conversation_disappearing(p_conversation_id uuid, p_seconds integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := (select auth.uid());
  secs integer := NULLIF(p_seconds, 0);
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Sessão necessária.'; END IF;
  IF secs IS NOT NULL AND secs NOT IN (3600, 86400, 604800) THEN
    RAISE EXCEPTION 'Prazo inválido. Use 1 hora, 24 horas ou 7 dias.';
  END IF;
  UPDATE public.conversations
  SET disappear_after_seconds = secs
  WHERE id = p_conversation_id AND (participant_one_id = uid OR participant_two_id = uid);
  IF NOT FOUND THEN RAISE EXCEPTION 'Conversa não encontrada.'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_conversation_disappearing(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_conversation_disappearing(uuid, integer) TO authenticated;

-- Limpeza definitiva das mensagens vencidas.
CREATE OR REPLACE FUNCTION public.purge_expired_direct_messages()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE removed integer;
BEGIN
  DELETE FROM public.direct_messages WHERE expires_at IS NOT NULL AND expires_at < now();
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;
REVOKE ALL ON FUNCTION public.purge_expired_direct_messages() FROM PUBLIC, anon, authenticated;

-- Agenda a limpeza a cada 10 minutos, se o pg_cron estiver disponível no projeto.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'k-purge-expired-messages';
    PERFORM cron.schedule('k-purge-expired-messages', '*/10 * * * *', 'SELECT public.purge_expired_direct_messages()');
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron indisponível (%). As mensagens vencidas já ficam ocultas; a limpeza definitiva pode ser feita depois.', SQLERRM;
END $$;
