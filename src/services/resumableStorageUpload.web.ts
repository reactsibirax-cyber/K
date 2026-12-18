import { Upload } from 'tus-js-client';
import { getResumableStorageEndpoint, supabase } from '@/src/lib/supabase';
import type { ResumableStorageUploadInput } from '@/src/services/resumableStorageUpload';

export async function uploadResumableIfSupported({ blob: source, bucket, filePath, contentType, upsert }: ResumableStorageUploadInput): Promise<boolean> {
  if (!(source instanceof Blob)) return false;
  const blob = source;
  if (blob.size <= 6 * 1024 * 1024) return false;

  const endpoint = getResumableStorageEndpoint();
  if (!endpoint) throw new Error('Não foi possível preparar o envio retomável. Confira a URL do Supabase.');
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error('Sua sessão expirou. Entre novamente para enviar este arquivo.');

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(blob, {
      endpoint,
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      storeFingerprintForResuming: true,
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
      onError: (cause) => {
        const response = 'originalResponse' in cause ? cause.originalResponse : null;
        const body = response?.getBody();
        reject(new Error(body ? `${cause.message}: ${body}` : cause.message));
      },
      onSuccess: () => resolve(),
    });

    void upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads[0]) upload.resumeFromPreviousUpload(previousUploads[0]);
      upload.start();
    }).catch(() => upload.start());
  });

  return true;
}
