const INTERNAL_MEDIA_ORIGINS = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|backend)(?::\d+)?(?=\/|$)/i
const INSECURE_SITE_ORIGIN = /^http:\/\/((?:www\.)?kerass\.ir)(?::\d+)?(?=\/|$)/i

/**
 * Converts internal/insecure backend media origins (e.g. http://localhost:8000/uploads/...)
 * to root-relative paths (/uploads/..., /images/...) safe under HTTPS production.
 */
export function normalizeMediaUrl(input: unknown): string {
  if (typeof input !== 'string') return ''
  const raw = input.trim()
  if (!raw) return ''

  if (INTERNAL_MEDIA_ORIGINS.test(raw)) {
    const stripped = raw.replace(INTERNAL_MEDIA_ORIGINS, '')
    return stripped.startsWith('/') ? stripped : `/${stripped}`
  }

  if (INSECURE_SITE_ORIGIN.test(raw)) {
    const stripped = raw.replace(INSECURE_SITE_ORIGIN, '')
    return stripped.startsWith('/') ? stripped : `/${stripped}`
  }

  if (/^(?:uploads|images)\//i.test(raw)) {
    return `/${raw}`
  }

  return raw
}

export function extractNormalizedImageUrl(img: unknown): string {
  if (!img) return ''
  if (typeof img === 'string') return normalizeMediaUrl(img)
  if (typeof img === 'object' && img !== null && 'url' in img) {
    return normalizeMediaUrl((img as { url: unknown }).url)
  }
  return ''
}

export function fallbackProductImage(event: Event | string, fallback = '/placeholder.jpg'): void {
  if (typeof event !== 'object' || event === null || !('target' in event)) return
  const target = event.target as HTMLImageElement | null
  if (!target || target.dataset.fallbackApplied === 'true') return

  target.dataset.fallbackApplied = 'true'
  if (!target.src.endsWith(fallback)) {
    target.srcset = ''
    target.src = fallback
  }
}
