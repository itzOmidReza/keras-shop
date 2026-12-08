// Nuxt Nitro POST-to-GET bridge for SEP (Saman Electronic Payment) callback on /payment/callback.
export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  let body: Record<string, unknown> = {}
  try {
    body = (await readBody<Record<string, unknown>>(event)) || {}
  } catch {
    body = {}
  }

  const merged = new URLSearchParams()
  for (const [k, v] of Object.entries({ ...query, ...body })) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      merged.set(k, String(v))
    }
  }

  const qs = merged.toString()
  const target = qs ? `/payment/callback?${qs}` : '/payment/callback'
  return sendRedirect(event, target, 302)
})
