-- Vídeos do K Clips: permite arquivos maiores no bucket "media" (até 500 MB).
-- Atenção: o limite global do projeto (Dashboard > Storage > Settings) também
-- precisa ser igual ou maior, senão o Supabase recusa o envio mesmo com este valor.
UPDATE storage.buckets
SET file_size_limit = 524288000
WHERE id = 'media';
