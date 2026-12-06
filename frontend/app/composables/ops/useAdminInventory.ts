// frontend/app/composables/ops/useAdminInventory.ts
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'
import { useAdminProducts } from './useAdminProducts'

export type InventoryStatusFilter = 'all' | 'low_stock' | 'out_of_stock'
export type StockAdjustmentReason = 'restock' | 'adjustment' | 'damage'

export const LOW_STOCK_THRESHOLD = 5

export const STOCK_MOVEMENT_LABELS: Record<string, string> = {
  restock: 'شارژ انبار',
  adjustment: 'اصلاح موجودی',
  damage: 'آسیب‌دیدگی / کسری',
  online_sale: 'فروش آنلاین',
  offline_sale: 'فروش حضوری / دستی',
  return: 'مرجوعی / لغو سفارش',
}

export interface InventoryVariantRow {
  productId: number | string
  adminProductId?: string
  productTitle: string
  productSlug: string
  thumbnail: string
  isActive: boolean
  variantId: string
  adminVariantId?: string
  hasAdminUuid: boolean
  sku: string
  color: string
  colorHex: string
  size: string
  stock: number
  reserved: number
  availableStock: number
  price: number
  costPrice: number | null
}

export interface InventoryMovementEntry {
  id: string
  variantId: string
  productTitle: string
  sku: string
  variantLabel: string
  delta: number
  previousStock?: number
  newStock?: number
  reason: string
  orderNumber?: string
  note?: string
  createdAt: string
  source: 'api' | 'order' | 'local'
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUuid = (val: string | undefined | null): val is string =>
  Boolean(val && UUID_RE.test(val))

export function useAdminInventory() {
  const authStore = useAuthStore()
  const {
    productsList,
    adminProductMetaBySlug,
    fetchProducts,
    enrichAdminMeta,
  } = useAdminProducts()

  const searchQuery = useState<string>('admin_inventory_search', () => '')
  const statusFilter = useState<InventoryStatusFilter>('admin_inventory_status', () => 'all')
  const isLoading = useState<boolean>('admin_inventory_loading', () => false)
  const updatingVariantIds = useState<Record<string, boolean>>(
    'admin_inventory_updating_ids',
    () => ({}),
  )
  const movementsList = useState<InventoryMovementEntry[]>('admin_inventory_movements', () => [])
  const movementsSupported = useState<boolean | null>('admin_inventory_movements_supported', () => null)
  const isLoadingMovements = useState<boolean>('admin_inventory_movements_loading', () => false)

  const loadInventory = async (force = false) => {
    if (isLoading.value && !force) return
    isLoading.value = true
    try {
      await fetchProducts(force)
    } finally {
      isLoading.value = false
    }
  }

  const variantRows = computed<InventoryVariantRow[]>(() => {
    const rows: InventoryVariantRow[] = []

    for (const p of productsList.value) {
      const meta = adminProductMetaBySlug.value[p.slug]
      const adminProductId = meta?.adminId || (isUuid(String(p.id)) ? String(p.id) : undefined)
      const firstImage = p.images?.[0]
      const thumbnail =
        typeof firstImage === 'string'
          ? firstImage
          : firstImage?.url || ''

      const variants = p.variants || []
      if (variants.length === 0) {
        const legacyRaw = p as unknown as {
          total_stock?: number | null
          stock_quantity?: number | null
          stock?: number | null
        }
        const legacyStock = Math.max(
          0,
          Number(legacyRaw.total_stock ?? legacyRaw.stock_quantity ?? legacyRaw.stock ?? 0) || 0,
        )
        rows.push({
          productId: p.id,
          adminProductId,
          productTitle: p.title,
          productSlug: p.slug,
          thumbnail,
          isActive: p.is_active !== false,
          variantId: `legacy-${p.id}`,
          hasAdminUuid: false,
          sku: p.slug,
          color: 'پیش‌فرض',
          colorHex: '#1C1917',
          size: 'استاندارد',
          stock: legacyStock,
          reserved: 0,
          availableStock: legacyStock,
          price: Number(p.price ?? 0) || 0,
          costPrice: null,
        })
        continue
      }

      for (const v of variants) {
        const resolvedVariantUuid =
          meta?.variantIdsBySku[v.sku] ||
          meta?.variantIdsByColorSize[`${v.color || ''}__${v.size || ''}`] ||
          (isUuid(String(v.id)) ? String(v.id) : undefined)

        const rawVariant = v as unknown as {
          cost_price?: number | null
          cost_price_rial?: number | null
        }
        const costPrice =
          rawVariant.cost_price != null
            ? Math.max(0, Number(rawVariant.cost_price) || 0)
            : rawVariant.cost_price_rial != null
              ? Math.max(0, Math.round((Number(rawVariant.cost_price_rial) || 0) / 10))
              : null

        const stock = Math.max(0, Math.round(Number(v.stock) || 0))
        const reserved = Math.max(0, Math.round(Number(v.reserved) || 0))

        rows.push({
          productId: p.id,
          adminProductId,
          productTitle: p.title,
          productSlug: p.slug,
          thumbnail,
          isActive: p.is_active !== false,
          variantId: resolvedVariantUuid || String(v.id),
          adminVariantId: resolvedVariantUuid,
          hasAdminUuid: Boolean(adminProductId && resolvedVariantUuid),
          sku: v.sku || `${p.slug}-${v.size}`,
          color: v.color || 'پیش‌فرض',
          colorHex: v.color_hex || '#1C1917',
          size: String(v.size || 'Free'),
          stock,
          reserved,
          availableStock: Math.max(0, stock - reserved),
          price: Number(v.price_override ?? p.price ?? 0) || 0,
          costPrice,
        })
      }
    }

    return rows
  })

  const totalSkus = computed(() => variantRows.value.length)
  const totalPhysicalUnits = computed(() =>
    variantRows.value.reduce((sum, r) => sum + r.stock, 0),
  )
  const lowStockCount = computed(
    () =>
      variantRows.value.filter(
        (r) => r.availableStock > 0 && r.availableStock < LOW_STOCK_THRESHOLD,
      ).length,
  )
  const outOfStockCount = computed(
    () => variantRows.value.filter((r) => r.availableStock === 0).length,
  )
  const lowStockAlertCount = computed(
    () => lowStockCount.value + outOfStockCount.value,
  )

  const filteredRows = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    return variantRows.value.filter((row) => {
      const matchesStatus =
        statusFilter.value === 'all' ||
        (statusFilter.value === 'low_stock' &&
          row.availableStock > 0 &&
          row.availableStock < LOW_STOCK_THRESHOLD) ||
        (statusFilter.value === 'out_of_stock' && row.availableStock === 0)

      if (!matchesStatus) return false
      if (!q) return true

      return (
        row.productTitle.toLowerCase().includes(q) ||
        row.productSlug.toLowerCase().includes(q) ||
        row.sku.toLowerCase().includes(q) ||
        row.color.toLowerCase().includes(q) ||
        row.size.toLowerCase().includes(q)
      )
    })
  })

  const recordLocalMovement = (entry: Omit<InventoryMovementEntry, 'id' | 'createdAt'>) => {
    movementsList.value.unshift({
      ...entry,
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toLocaleDateString('fa-IR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    })
  }

  const adjustVariantStock = async (params: {
    row: InventoryVariantRow
    newStock: number
    reason: StockAdjustmentReason
    note?: string
  }): Promise<boolean> => {
    const { row, newStock, reason, note } = params
    const clampedStock = Math.max(0, Math.round(Number(newStock) || 0))
    const delta = clampedStock - row.stock

    if (delta === 0) return true
    if (updatingVariantIds.value[row.variantId]) return false

    updatingVariantIds.value = {
      ...updatingVariantIds.value,
      [row.variantId]: true,
    }
    try {
      let adminProductId = row.adminProductId
      let adminVariantId = row.adminVariantId

      if (!adminProductId || !adminVariantId) {
        await enrichAdminMeta()
        const meta = adminProductMetaBySlug.value[row.productSlug]
        adminProductId = adminProductId || meta?.adminId
        adminVariantId =
          adminVariantId ||
          meta?.variantIdsBySku[row.sku] ||
          meta?.variantIdsByColorSize[`${row.color || ''}__${row.size}`]
      }

      if (!adminProductId || !adminVariantId) {
        toast.error('شناسه مدیریتی محصول یا تنوع برای بروزرسانی موجودی یافت نشد.')
        return false
      }

      await $fetch(`/api/admin/products/${adminProductId}`, {
        method: 'PATCH',
        headers: authStore.getAuthHeaders(),
        body: {
          variants: [
            {
              variant_id: adminVariantId,
              stock_qty: clampedStock,
            },
          ],
        },
      })

      // همگام‌سازی فوری موجودی تنوع در لیست مشترک کلاینت
      const targetProd = productsList.value.find((p) => p.slug === row.productSlug)
      const targetVariant = targetProd?.variants?.find(
        (v) =>
          v.sku === row.sku ||
          String(v.id) === row.variantId ||
          (v.color === row.color && String(v.size) === row.size),
      )
      if (targetVariant) {
        targetVariant.stock = clampedStock
      }

      recordLocalMovement({
        variantId: adminVariantId,
        productTitle: row.productTitle,
        sku: row.sku,
        variantLabel: `${row.color} • سایز ${row.size}`,
        delta,
        previousStock: row.stock,
        newStock: clampedStock,
        reason,
        note: note?.trim() || undefined,
        source: 'local',
      })

      toast.success(
        `موجودی «${row.productTitle}» (${row.size}) به ${clampedStock} عدد تغییر یافت.`,
      )
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در به‌روزرسانی موجودی انبار.'))
      return false
    } finally {
      updatingVariantIds.value = Object.fromEntries(
        Object.entries(updatingVariantIds.value).filter(([key]) => key !== row.variantId),
      )
    }
  }

  const fetchMovements = async () => {
    if (movementsSupported.value === false) return

    isLoadingMovements.value = true
    try {
      const res = await $fetch<
        | InventoryMovementEntry[]
        | { items?: Array<Record<string, unknown>> }
      >('/api/admin/inventory/movements', {
        headers: authStore.getAuthHeaders(),
      })

      movementsSupported.value = true
      const rawItems = Array.isArray(res) ? res : res?.items || []
      const mapped: InventoryMovementEntry[] = rawItems.map((m, idx) => ({
        id: String((m as { id?: string }).id || `api-mov-${idx}`),
        variantId: String((m as { variant_id?: string }).variant_id || ''),
        productTitle: String((m as { product_title?: string }).product_title || 'کالا'),
        sku: String((m as { sku?: string }).sku || ''),
        variantLabel: String((m as { variant_title?: string }).variant_title || ''),
        delta: Number((m as { delta?: number }).delta ?? 0),
        reason: String((m as { reason?: string }).reason || 'adjustment'),
        orderNumber: (m as { order_number?: string }).order_number,
        note: (m as { note?: string }).note,
        createdAt: String((m as { created_at?: string }).created_at || ''),
        source: 'api',
      }))

      const localOnly = movementsList.value.filter((entry) => entry.source !== 'api')
      movementsList.value = [...localOnly, ...mapped]
    } catch (err: unknown) {
      const status =
        (err as { statusCode?: number; status?: number })?.statusCode ??
        (err as { status?: number })?.status
      if (status === 404 || status === 405) {
        movementsSupported.value = false
      }
    } finally {
      isLoadingMovements.value = false
    }
  }

  return {
    searchQuery,
    statusFilter,
    isLoading,
    updatingVariantIds,
    variantRows,
    filteredRows,
    totalSkus,
    totalPhysicalUnits,
    lowStockCount,
    outOfStockCount,
    lowStockAlertCount,
    movementsList,
    movementsSupported,
    isLoadingMovements,
    loadInventory,
    adjustVariantStock,
    recordLocalMovement,
    fetchMovements,
  }
}
