// frontend/app/utils/imageOptimizer.ts
import { toFa } from '~/utils/format'

export interface OptimizeImageOptions {
  /** حداکثر طول یا عرض مجاز بر حسب پیکسل (پیش‌فرض: ۱۴۰۰) */
  maxDimension?: number
  /** کیفیت خروجی WebP بین ۰ تا ۱ (پیش‌فرض: ۰.۸۴) */
  quality?: number
}

export interface OptimizeImageResult {
  file: File
  optimized: boolean
  originalSize: number
  optimizedSize: number
}

const SKIPPED_MIME_TYPES = new Set(['image/svg+xml', 'image/gif'])
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|bmp)$/i
const DEFAULT_MAX_DIMENSION = 1400
const DEFAULT_WEBP_QUALITY = 0.84

function toOptimizedFilename(originalName: string, mimeType: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').trim() || 'image'
  const ext = mimeType === 'image/jpeg' ? 'jpg' : 'webp'
  return `${base}.${ext}`
}

async function decodeWithImageElement(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file)
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('Failed to decode image via HTMLImageElement'))
      img.src = objectUrl
    })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality)
  })
}

/**
 * تبدیل حجم فایل به متن خوانای فارسی (کیلوبایت / مگابایت)
 */
export function formatFileSizeFa(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${toFa(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`
  }
  const mb = (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')
  return `${toFa(mb)} مگابایت`
}

/**
 * پیام فارسی خلاصه برای نمایش نتیجه بهینه‌سازی تصویر
 */
export function formatCompressionNotice(originalSize: number, optimizedSize: number): string {
  return `تصویر بهینه‌سازی شد (${formatFileSizeFa(originalSize)} ← ${formatFileSizeFa(optimizedSize)})`
}

/**
 * بهینه‌سازی و فشرده‌سازی بدون افت کیفیت محسوس (WebP) پیش از آپلود در سرور.
 * - فرمت‌های SVG و GIF دست‌نخورده باقی می‌مانند.
 * - فقط تصاویر بزرگ‌تر از `maxDimension` به صورت متناسب کوچک می‌شوند.
 * - تنها در صورتی فایل WebP جایگزین می‌شود که حجم نهایی از فایل اصلی کمتر باشد.
 */
export async function optimizeImageForUpload(
  file: File,
  options: OptimizeImageOptions = {},
): Promise<OptimizeImageResult> {
  const originalSize = file.size
  const fallback: OptimizeImageResult = {
    file,
    optimized: false,
    originalSize,
    optimizedSize: originalSize,
  }

  const isImageMimeOrExt = file.type.startsWith('image/') || (!file.type && IMAGE_EXT_REGEX.test(file.name))
  if (
    !import.meta.client ||
    typeof document === 'undefined' ||
    !isImageMimeOrExt ||
    SKIPPED_MIME_TYPES.has(file.type.toLowerCase())
  ) {
    return fallback
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION
  const quality = options.quality ?? DEFAULT_WEBP_QUALITY

  let bitmap: ImageBitmap | null = null
  try {
    let source: CanvasImageSource
    let srcWidth = 0
    let srcHeight = 0

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file)
        source = bitmap
        srcWidth = bitmap.width
        srcHeight = bitmap.height
      } catch {
        const img = await decodeWithImageElement(file)
        source = img
        srcWidth = img.naturalWidth || img.width
        srcHeight = img.naturalHeight || img.height
      }
    } else {
      const img = await decodeWithImageElement(file)
      source = img
      srcWidth = img.naturalWidth || img.width
      srcHeight = img.naturalHeight || img.height
    }

    if (srcWidth <= 0 || srcHeight <= 0) {
      return fallback
    }

    const longestSide = Math.max(srcWidth, srcHeight)
    const scale = longestSide > maxDimension ? maxDimension / longestSide : 1
    const targetWidth = Math.max(1, Math.round(srcWidth * scale))
    const targetHeight = Math.max(1, Math.round(srcHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight

    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return fallback
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight)

    let blob = await canvasToBlob(canvas, 'image/webp', quality)
    let outputMime = 'image/webp'
    // Fallback to JPEG for browsers like Safari/iOS that return image/png for webp
    if (!blob || blob.type !== 'image/webp') {
      blob = await canvasToBlob(canvas, 'image/jpeg', quality)
      outputMime = 'image/jpeg'
    }

    if (!blob || blob.size <= 0 || blob.size >= originalSize) {
      return fallback
    }

    const optimizedFile = new File([blob], toOptimizedFilename(file.name, outputMime), {
      type: outputMime,
      lastModified: file.lastModified,
    })

    return {
      file: optimizedFile,
      optimized: true,
      originalSize,
      optimizedSize: optimizedFile.size,
    }
  } catch {
    return fallback
  } finally {
    bitmap?.close()
  }
}
