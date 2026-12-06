'use client';

export interface CompressedImageResult {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

const MAX_DIMENSION = 1280;
const WEBP_QUALITY = 0.78;
const JPEG_FALLBACK_QUALITY = 0.8;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Scales an image so its longest side is at most 1280px and encodes it
 * as WebP (0.78 quality) with automatic JPEG fallback.
 */
export async function compressImageFile(
  file: File
): Promise<CompressedImageResult> {
  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  const longestSide = Math.max(srcWidth, srcHeight);
  const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_FALLBACK_QUALITY);
  }
  if (!blob) {
    throw new Error('Failed to compress image.');
  }

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    width: targetWidth,
    height: targetHeight,
    sizeBytes: blob.size,
  };
}

/**
 * Compresses a profile picture to WebP (max 512px) and returns a Blob + preview URL
 * suitable for Supabase Storage upload.
 */
export async function compressAvatarFile(
  file: File
): Promise<{ blob: Blob; previewUrl: string; sizeBytes: number }> {
  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  const maxAvatarDim = 512;
  const longestSide = Math.max(srcWidth, srcHeight);
  const scale = longestSide > maxAvatarDim ? maxAvatarDim / longestSide : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_FALLBACK_QUALITY);
  }
  if (!blob) {
    throw new Error('Failed to compress avatar.');
  }

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    sizeBytes: blob.size,
  };
}

/**
 * Compresses a profile picture to WebP (max 512px) and returns a persistent data URL.
 */
export async function compressAvatarToDataUrl(
  file: File
): Promise<{ dataUrl: string; sizeBytes: number }> {
  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  const maxAvatarDim = 512;
  const longestSide = Math.max(srcWidth, srcHeight);
  const scale = longestSide > maxAvatarDim ? maxAvatarDim / longestSide : 1;
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_FALLBACK_QUALITY);
  }
  if (!blob) {
    throw new Error('Failed to compress avatar.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read compressed avatar.'));
    reader.readAsDataURL(blob);
  });

  return { dataUrl, sizeBytes: blob.size };
}
