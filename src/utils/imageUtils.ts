export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
  thumbnailUrl: string;
  width: number;
  height: number;
}

const MAX_ANALYSIS_DIMENSION = 1400;
const MAX_THUMBNAIL_DIMENSION = 420;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function resizeToDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  outputMime: 'image/jpeg' | 'image/png',
  quality: number
): string {
  const ratio = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const targetWidth = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
  const targetHeight = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering context is unavailable in this browser.');
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  return canvas.toDataURL(outputMime, quality);
}

export async function prepareImageFromDataUrl(sourceUrl: string): Promise<PreparedImage> {
  const img = await loadImageElement(sourceUrl);
  const analysisDataUrl = resizeToDataUrl(img, MAX_ANALYSIS_DIMENSION, 'image/jpeg', 0.88);
  const thumbnailUrl = resizeToDataUrl(img, MAX_THUMBNAIL_DIMENSION, 'image/jpeg', 0.72);
  const base64 = analysisDataUrl.slice(analysisDataUrl.indexOf(',') + 1);

  return {
    dataUrl: analysisDataUrl,
    base64,
    mimeType: 'image/jpeg',
    thumbnailUrl,
    width: img.naturalWidth,
    height: img.naturalHeight,
  };
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function prepareImageFromFile(file: File): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload a standard image file (PNG, JPEG, or WebP).');
  }
  const rawUrl = await readFileAsDataUrl(file);
  return prepareImageFromDataUrl(rawUrl);
}

export async function prepareImageFromUrl(url: string): Promise<PreparedImage> {
  return prepareImageFromDataUrl(url);
}
