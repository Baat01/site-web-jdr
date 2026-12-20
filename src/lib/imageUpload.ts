import { isSupabaseConfigured, supabase } from './supabase';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_RAW_BYTES = 5 * 1024 * 1024; // 5 Mo max
const MAX_DIMENSION = 1200;

export function validateImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.has(file.type)) {
    return 'Format non supporté. Utilisez JPG, PNG, WebP ou GIF.';
  }
  if (file.size > MAX_RAW_BYTES) {
    return 'Fichier trop volumineux (5 Mo maximum).';
  }
  return null;
}

/**
 * Redimensionne et compresse une image côté client en WebP (sauf GIF animé conservé tel quel).
 */
async function compressImageClientSide(file: File): Promise<{ blob: Blob; ext: string; mime: string }> {
  if (file.type === 'image/gif') {
    return { blob: file, ext: 'gif', mime: 'image/gif' };
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
  const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return { blob: file, ext: file.name.split('.').pop() || 'png', mime: file.type };
  }

  ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
  bitmap.close();

  const webpBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', 0.85),
  );

  if (webpBlob && webpBlob.size > 0) {
    return { blob: webpBlob, ext: 'webp', mime: 'image/webp' };
  }

  return { blob: file, ext: file.name.split('.').pop() || 'png', mime: file.type };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Impossible de lire l'image."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Upload vers Supabase Storage (bucket jdr-media) ou conversion Data URL en mode aperçu local.
 */
export async function uploadJdrImage(
  file: File,
  folder: 'students' | 'top10' | 'codex' | 'avatars' | 'book-covers',
): Promise<string> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const { blob, ext, mime } = await compressImageClientSide(file);

  if (!isSupabaseConfigured || !supabase) {
    // Mode aperçu local : retourne une Data URL légère pour tester immédiatement
    return blobToDataUrl(blob);
  }

  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id || 'anon';
  const uniqueId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const objectPath = `${folder}/${userId}/${uniqueId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('jdr-media')
    .upload(objectPath, blob, {
      contentType: mime,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Échec de l'upload Supabase : ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabase.storage.from('jdr-media').getPublicUrl(objectPath);
  return publicUrlData.publicUrl;
}
