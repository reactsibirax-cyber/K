export interface ResumableStorageUploadInput {
  blob: Blob | ArrayBuffer;
  bucket: string;
  filePath: string;
  contentType: string;
  upsert: boolean;
}

/** Non-web platforms continue using the native Supabase Storage upload implementation. */
export async function uploadResumableIfSupported(_input: ResumableStorageUploadInput): Promise<boolean> {
  return false;
}
