export function isSafeImageDataUrl(url?: string): boolean {
  return Boolean(url && url.startsWith('data:image/'));
}

export async function compressImageToDataUrl(
  file: File,
  maxDim = 960,
  maxChars = 340000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, WebP).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode the selected image.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
  const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const qualities = [0.82, 0.68, 0.52, 0.38];
  for (const q of qualities) {
    const candidate = canvas.toDataURL('image/jpeg', q);
    if (candidate.length <= maxChars) {
      return candidate;
    }
  }

  // Fallback: downscale further by 60% if still over budget
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = Math.max(1, Math.round(targetW * 0.6));
  smallCanvas.height = Math.max(1, Math.round(targetH * 0.6));
  const sCtx = smallCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#ffffff';
    sCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
    sCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
    const smaller = smallCanvas.toDataURL('image/jpeg', 0.5);
    if (smaller.length <= maxChars) {
      return smaller;
    }
  }

  throw new Error('Selected photo is too large. Please pick a smaller image.');
}
