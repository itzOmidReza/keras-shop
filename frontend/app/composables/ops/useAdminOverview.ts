// frontend/app/composables/ops/useAdminOverview.ts
import { toast } from 'vue-sonner'
import { useAdminOrders } from '~/composables/admin/useAdminOrders'
import { useAdminProducts } from './useAdminProducts'
import { extractApiErrorMessage } from '~/utils/apiError'

export interface DashboardMetricSummary {
  total_revenue_rial: number
  total_orders_count: number
  successful_orders_count: number
  average_order_value_rial: number
  payment_success_rate: number
}

export interface DashboardRevenueTrend {
  date: string
  revenue_rial: number
  orders_count: number
}

export interface DashboardTopVariant {
  variant_id: string
  product_title: string
  variant_title: string
  units_sold: number
  total_revenue_rial: number
}

export interface DashboardStatusDistribution {
  status: string
  count: number
}

export interface DashboardLowStockAlert {
  variant_id: string
  product_title: string
  variant_title: string
  current_stock: number
}

export interface DashboardAnalyticsResponse {
  summary: DashboardMetricSummary
  revenue_trends: DashboardRevenueTrend[]
  top_selling_variants: DashboardTopVariant[]
  status_distribution: DashboardStatusDistribution[]
  low_stock_alerts: DashboardLowStockAlert[]
}

export function useAdminOverview() {
  const authStore = useAuthStore()
  const { ordersList, counts, advanceOrderStatus, fetchOrders } = useAdminOrders()
  const { productsList, fetchProducts } = useAdminProducts()

  const analyticsData = useState<DashboardAnalyticsResponse | null>('admin_overview_analytics', () => null)
  const isLoading = useState<boolean>('admin_overview_loading', () => false)
  const error = useState<string | null>('admin_overview_error', () => null)

  const fetchAnalytics = async () => {
    isLoading.value = true
    error.value = null
    try {
      const data = await $fetch<DashboardAnalyticsResponse>('/api/admin/analytics/dashboard', {
        params: { low_stock_threshold: 2 },
        headers: authStore.getAuthHeaders(),
      })
      analyticsData.value = data
    } catch (err: unknown) {
      console.error('Failed to fetch dashboard analytics:', err)
      const msg = extractApiErrorMessage(err, 'خطا در دریافت آمار فروش و موجودی داشبورد.')
      error.value = msg
      toast.error(msg)
    } finally {
      isLoading.value = false
    }
  }

  const refreshOverview = async () => {
    await Promise.all([
      fetchAnalytics(),
      fetchOrders(),
      fetchProducts(true),
    ])
  }

  if (import.meta.client) {
    onMounted(() => {
      fetchAnalytics()
      if (ordersList.value.length === 0) {
        fetchOrders()
      }
      if (productsList.value.length === 0) {
        fetchProducts()
      }
    })
  }

  // ۱. فروش امروز (تومان) از روند روزانه سرور با استفاده از تاریخ محلی
  const todaySales = computed(() => {
    const now = new Date()
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const todayTrend = analyticsData.value?.revenue_trends?.find((t) => t.date === todayIso)
    return Math.round((todayTrend?.revenue_rial ?? 0) / 10)
  })

  // ۲. فروش ۳۰ روز اخیر / این ماه (تومان) از متریک تجمیعی سرور
  const monthSales = computed(() => {
    return Math.round((analyticsData.value?.summary?.total_revenue_rial ?? 0) / 10)
  })

  // ۳. سفارش‌های نیازمند آماده‌سازی و بسته‌بندی
  const pendingOrders = computed(() => {
    return ordersList.value.filter(
      (o) => o.status === 'pending' || o.status === 'registered' || o.status === 'processing',
    )
  })

  const pendingOrdersCount = computed(() => {
    const dist = analyticsData.value?.status_distribution
    if (dist && dist.length > 0) {
      return dist
        .filter((d) => ['pending', 'registered', 'processing'].includes(d.status.toLowerCase()))
        .reduce((sum, d) => sum + d.count, 0)
    }
    return counts.value.processing || pendingOrders.value.length
  })

  // ۴. اقلام با موجودی بحرانی (از هشدارهای سرور همراه با تصویر محصول در صورت وجود در کاتالوگ)
  const lowStockItems = computed(() => {
    const alerts = analyticsData.value?.low_stock_alerts
    if (alerts) {
      return alerts.map((alert) => {
        const matchedProduct = productsList.value.find((p) => p.title === alert.product_title)
        const parts = (alert.variant_title || '').split(' - ')
        const rawSpec = parts.length > 1 ? parts[parts.length - 1] || '' : alert.variant_title
        const [rawColor, rawSize] = rawSpec.split('/').map((s) => s.trim())

        return {
          productId: matchedProduct?.id ?? 0,
          title: alert.product_title,
          color: rawColor || '—',
          size: rawSize || 'Free',
          stock: alert.current_stock,
          image: matchedProduct?.images?.[0]?.url || '',
          sku: alert.variant_id,
        }
      })
    }

    const items: {
      productId: number | string
      title: string
      color: string
      size: string
      stock: number
      image: string
      sku: string
    }[] = []

    for (const p of productsList.value) {
      if (p.variants && p.variants.length > 0) {
        for (const v of p.variants) {
          if (v.stock <= 2) {
            items.push({
              productId: p.id,
              title: p.title,
              color: v.color || '—',
              size: v.size,
              stock: v.stock,
              image: p.images[0]?.url || '',
              sku: v.sku || `SKU-${p.id}-${v.size}`,
            })
          }
        }
      } else if (!p.inStock) {
        items.push({
          productId: p.id,
          title: p.title,
          color: '—',
          size: 'Free',
          stock: 0,
          image: p.images[0]?.url || '',
          sku: `SKU-${p.id}`,
        })
      }
    }

    return items
  })

  const lowStockCount = computed(() => lowStockItems.value.length)

  // تغییر وضعیت سریع ۱ کلیکی از داشبورد
  const quickAdvanceOrder = (orderNumber: string) => {
    advanceOrderStatus(orderNumber)
  }

  return {
    todaySales,
    monthSales,
    pendingOrders,
    pendingOrdersCount,
    lowStockItems,
    lowStockCount,
    isLoading,
    error,
    fetchAnalytics,
    refreshOverview,
    quickAdvanceOrder,
  }
}
