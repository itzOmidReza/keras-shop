// Proxy /media/** directly to MinIO (stripping /media prefix) so uploaded MinIO
// objects work identically on localhost:3100 and behind Caddy in production.
export default defineEventHandler(async (event) => {
  const minioBase = (process.env.NUXT_MINIO_URL || process.env.MINIO_URL || 'http://minio:9000').replace(/\/$/, '')
  const strippedPath = event.path.replace(/^\/media(?=\/|$)/, '') || '/'
  const targetUrl = `${minioBase}${strippedPath}`

  try {
    return await proxyRequest(event, targetUrl, {
      onResponse(ev, response) {
        if (response.ok) {
          setResponseHeader(ev, 'cache-control', 'public, max-age=2592000, stale-while-revalidate=86400')
        } else {
          setResponseHeader(ev, 'cache-control', 'no-store')
        }
      },
    })
  } catch (error: unknown) {
    const err = error as { statusCode?: number; message?: string; data?: unknown }
    throw createError({
      statusCode: err?.statusCode || 404,
      statusMessage: 'Media object not found in MinIO',
      data: err?.data || err?.message,
    })
  }
})
