import { Platform } from 'react-native';
import { Upload } from 'tus-js-client';
import { getResumableStorageEndpoint, supabase } from '@/src/lib/supabase';

export interface ResumableStorageUploadInput {
  blob: Blob | ArrayBuffer;
  bucket: string;
  filePath: string;
  contentType: string;
  upsert: boolean;
  /** Progresso de 0 a 100. */
  onProgress?: (percent: number) => void;
}

/** Arquivos acima disso são enviados em partes (retomável); abaixo, em uma só requisição. */
export const RESUMABLE_THRESHOLD_BYTES = 6 * 1024 * 1024;

/**
 * Envia arquivos grandes em partes de 6 MB com nova tentativa automática.
 * Funciona na web e no celular. Retorna false quando o arquivo é pequeno
 * e deve seguir pelo upload normal do Supabase Storage.
 */
export async function uploadResumableIfSupported({ blob: source, bucket, filePath, contentType, upsert, onProgress }: ResumableStorageUploadInput): Promise<boolean> {
  if (!(source instanceof Blob)) return false;
  const blob = source;
  if (blob.size <= RESUMABLE_THRESHOLD_BYTES) return false;

  const endpoint = getResumableStorageEndpoint();
  if (!endpoint) throw new Error('Não foi possível preparar o envio retomável. Confira a URL do Supabase.');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error('Sua sessão expirou. Entre novamente para enviar este arquivo.');

  const canResume = Platform.OS === 'web';

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(blob, {
      endpoint,
      chunkSize: RESUMABLE_THRESHOLD_BYTES,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      storeFingerprintForResuming: canResume,
      fingerprint: async () => `k-storage:${bucket}/${filePath}`,
      headers: {
        authorization: `Bearer ${accessToken}`,
        ...(upsert ? { 'x-upsert': 'true' } : {}),
      },
      metadata: {
        bucketName: bucket,
        objectName: filePath,
        contentType,
        cacheControl: '3600',
      },
      onProgress: (sent, total) => onProgress?.(total > 0 ? Math.round((sent / total) * 100) : 0),
      onError: (cause) => {
        const response = 'originalResponse' in cause ? cause.originalResponse : null;
        const body = response?.getBody();
        reject(new Error(body ? `${cause.message}: ${body}` : cause.message));
      },
      onSuccess: () => resolve(),
    });

    if (!canResume) {
      upload.start();
      return;
    }
    void upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads[0]) upload.resumeFromPreviousUpload(previousUploads[0]);
      upload.start();
    }).catch(() => upload.start());
  });

  onProgress?.(100);
  return true;
}
