import type { SupabaseClient } from '@supabase/supabase-js';

export const ACCEPTED_ATTACHMENT_TYPES = ['.docx', '.pdf', '.jpg', '.jpeg', '.png'];
export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_ITEM = 3;

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function getUrlExtension(urlOrName: string): string {
  const clean = urlOrName.split('#')[0].split('?')[0];
  const dot = clean.lastIndexOf('.');
  if (dot <= 0 || dot === clean.length - 1) return '';
  return clean.slice(dot + 1).toLowerCase();
}

export function isImageAttachment(urlOrName: string): boolean {
  return IMAGE_EXTENSIONS.has(getUrlExtension(urlOrName));
}

export function getAttachmentDisplayName(url: string): string {
  const clean = url.split('#')[0].split('?')[0];
  const lastSegment = clean.slice(clean.lastIndexOf('/') + 1);
  let decoded = lastSegment;
  try {
    decoded = decodeURIComponent(lastSegment);
  } catch {
    decoded = lastSegment;
  }
  const stripped = decoded.replace(/^\d+-\d+-/, '');
  return stripped || decoded || 'Attachment';
}

function sanitizeFileName(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9._-]+/g, '_');
  return clean.slice(-80) || 'file';
}

export async function uploadAttachmentsToStorage(
  supabase: SupabaseClient,
  bucketFolder: string,
  files: File[]
): Promise<string[]> {
  const limited = files.slice(0, MAX_ATTACHMENTS_PER_ITEM);
  if (limited.length === 0) return [];

  const urls: string[] = [];
  for (let i = 0; i < limited.length; i += 1) {
    const file = limited[i];
    const ext = getUrlExtension(file.name);
    const contentType =
      file.type || MIME_BY_EXT[ext] || 'application/octet-stream';
    const safeName = sanitizeFileName(file.name);
    const path = `${bucketFolder}/${i}-${Date.now()}-${safeName}`;

    const { error } = await supabase.storage
      .from('post-images')
      .upload(path, file, {
        contentType,
        upsert: false,
      });

    if (error) {
      throw new Error(error.message || `Failed to upload ${file.name}`);
    }

    const { data } = supabase.storage.from('post-images').getPublicUrl(path);
    urls.push(data.publicUrl);
  }

  return urls;
}
