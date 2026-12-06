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
