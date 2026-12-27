const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif)$/i;

export function sanitizeImageAssetFileName(rawName: string): string {
  const leaf = rawName.split(/[\\/]/).pop()?.trim() || 'image.png';
  const dotIdx = leaf.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? leaf.slice(0, dotIdx) : leaf;
  const rawExt = dotIdx > 0 ? leaf.slice(dotIdx).toLowerCase() : '.png';
  const safeStem = rawStem
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'image';
  const safeExt = IMAGE_EXT_REGEX.test(rawExt) ? rawExt : '.png';
  return `${safeStem}${safeExt}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Unable to read image "${file.name}".`));
      }
    };
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

/**
 * Encodes an uploaded image into a compact data URL, preserving PNG transparency for logos/signatures
 * while keeping avatars and larger graphics crisp and fast to persist.
 */
export async function encodeUploadedImageFile(
  file: File,
  options?: { isAvatar?: boolean },
): Promise<string> {
  const isImageMime = file.type.startsWith('image/');
  const isImageExt = IMAGE_EXT_REGEX.test(file.name);
  if (!isImageMime && !isImageExt) {
    throw new Error(`"${file.name}" is not a PNG, JPG, WebP, or GIF image.`);
  }

  const isAvatar = options?.isAvatar ?? false;
  const maxDimension = isAvatar ? 360 : 960;
  const keepOriginalLimit = isAvatar ? 140 * 1024 : 240 * 1024;
  const isPngOrGif = file.type === 'image/png' || file.type === 'image/gif' || /\.(png|gif)$/i.test(file.name);
  const isWebp = file.type === 'image/webp' || /\.webp$/i.test(file.name);

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image "${file.name}".`));
      el.src = objectUrl;
    });

    const largestSide = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    if (file.size <= keepOriginalLimit && largestSide <= maxDimension) {
      return await readFileAsDataUrl(file);
    }

    const scale = Math.min(1, maxDimension / Math.max(1, largestSide));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    if (isPngOrGif) {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= 360_000) return pngUrl;
    }
    if (isWebp) {
      const webpUrl = canvas.toDataURL('image/webp', 0.88);
      if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= 360_000) return webpUrl;
    }
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses a selected portrait image file into a compact data URL.
 */
export async function compressImageToDataUrl(file: File): Promise<string> {
  return encodeUploadedImageFile(file, { isAvatar: true });
}
