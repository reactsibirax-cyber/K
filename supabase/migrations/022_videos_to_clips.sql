-- Vídeos já publicados sozinhos no feed passam a viver no K Clips.
-- (Publicações antigas que misturam fotos e vídeos continuam como estão.)
UPDATE public.posts p
SET post_type = 'short_video'
WHERE p.post_type = 'media'
  AND p.id IN (
    SELECT m.post_id
    FROM public.post_media m
    GROUP BY m.post_id
    HAVING count(*) = 1 AND bool_and(m.media_type = 'video')
  );
