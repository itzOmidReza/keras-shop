import type { H3Event } from 'h3'

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

export function resolveImageMimeType(urlPath: string): string | null {
  const cleanPath = urlPath.split('?')[0]?.split('#')[0]?.toLowerCase() || ''
  const dotIdx = cleanPath.lastIndexOf('.')
  if (dotIdx === -1) return null
  const ext = cleanPath.slice(dotIdx)
  return IMAGE_MIME_BY_EXT[ext] ?? null
}

/**
 * Proxies static media (/images/**, /uploads/**) from the FastAPI backend
 * while ensuring valid image/* Content-Type headers so X-Content-Type-Options: nosniff
 * never blocks browser decoding (e.g. when backend StaticFiles returns text/plain for .webp).
 */
export async function proxyBackendMedia(event: H3Event) {
  const config = useRuntimeConfig(event)
  const targetBase = (
    process.env.NUXT_BACKEND_URL ||
    process.env.BACKEND_URL ||
    config.backendUrl ||
    'http://127.0.0.1:8000'
  ).replace(/\/$/, '')
  const targetUrl = `${targetBase}${event.path}`
  const expectedMime = resolveImageMimeType(event.path)

  try {
    return await proxyRequest(event, targetUrl, {
      onResponse(ev, response) {
        if (!response.ok) {
          setResponseHeader(ev, 'cache-control', 'no-store')
          return
        }
        const upstreamType = (response.headers.get('content-type') || '').toLowerCase()
        const isGenericOrText =
          !upstreamType ||
          upstreamType.startsWith('text/plain') ||
          upstreamType.startsWith('application/octet-stream')
        if (expectedMime && isGenericOrText) {
          setResponseHeader(ev, 'content-type', expectedMime)
        }
        setResponseHeader(ev, 'cache-control', 'public, max-age=2592000, stale-while-revalidate=86400')
      },
    })
  } catch (error: unknown) {
    const err = error as { statusCode?: number; message?: string; data?: unknown }
    throw createError({
      statusCode: err?.statusCode || 404,
      statusMessage: 'Image not found or backend unreachable',
      data: err?.data || err?.message,
    })
  }
}
