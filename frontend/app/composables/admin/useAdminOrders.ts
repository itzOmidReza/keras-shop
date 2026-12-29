// frontend/app/composables/admin/useAdminOrders.ts
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'
import type {
  TrackOrderResponse,
  OrderStatus,
  CarrierInquiryResult,
  OrderStatusCounts,
  PaginatedOrdersResponse,
} from '~/types/domain'
import {
  ORDER_STATUS_CONFIG,
} from '~/utils/orders'

export type AdminOrderStatusTab = 'all' | 'processing' | 'shipped' | 'delivered' | 'archived'
export type ManualOrderSalesChannel = 'offline_pos' | 'manual_online'

export interface AdminOrderRecord extends TrackOrderResponse {
  salesChannel?: 'online' | 'offline_pos' | 'manual_online' | string
  paymentMethod?: string
}

export interface ManualOrderLineItemInput {
  variantId: string
  productId?: number | string
  slug?: string
  title: string
  size: string
  color?: string
  image?: string
  quantity: number
  price: number
}

export interface ManualOrderCreateInput {
  recipientName: string
  recipientPhone: string
  shippingAddress?: string
  postalCode?: string | null
  totalAmount: number
  salesChannel?: ManualOrderSalesChannel
  paymentMethod?: string
  discountAmount?: number
  items: ManualOrderLineItemInput[]
}

interface AdminOrdersRuntime {
  requestId: number
  debounceTimer: ReturnType<typeof setTimeout> | null
}

const adminOrdersRuntimeMap = new WeakMap<object, AdminOrdersRuntime>()

function getAdminOrdersRuntime(nuxtApp: object): AdminOrdersRuntime {
  let runtime = adminOrdersRuntimeMap.get(nuxtApp)
  if (!runtime) {
    runtime = { requestId: 0, debounceTimer: null }
    adminOrdersRuntimeMap.set(nuxtApp, runtime)
  }
  return runtime
}

export interface UseAdminOrdersOptions {
  syncWithRoute?: boolean
}

function normalizeAdminOrder(
  raw: TrackOrderResponse & { sales_channel?: string; payment_method?: string },
  overrides?: { salesChannel?: string; paymentMethod?: string },
): AdminOrderRecord {
  const inferredChannel =
    overrides?.salesChannel ||
    raw.salesChannel ||
    raw.sales_channel ||
    (typeof raw.shippingAddress === 'string' && raw.shippingAddress.startsWith('فروش حضوری')
      ? 'offline_pos'
      : 'online')

  return {
    ...raw,
    salesChannel: inferredChannel,
    paymentMethod: overrides?.paymentMethod || raw.paymentMethod || raw.payment_method,
  }
}

export function useAdminOrders(options: UseAdminOrdersOptions = {}) {
  const { syncWithRoute = false } = options
  const nuxtApp = useNuxtApp()
  const authStore = useAuthStore()
  const route = useRoute()
  const router = useRouter()
  const runtime = getAdminOrdersRuntime(nuxtApp)

  // لیست مشترک سفارش‌ها در سطح نشست Nuxt
  const ordersList = useState<AdminOrderRecord[]>('admin_orders_list', () => [])

  // وضعیت‌های فیلتر و صفحه‌بندی
  const activeStatusTab = useState<AdminOrderStatusTab>('admin_orders_status_tab', () => 'all')
  const searchQuery = useState<string>('admin_orders_search_query', () => '')
  const debouncedSearch = useState<string>('admin_orders_debounced_search', () => '')
  const carrierFilter = useState<string>('admin_orders_carrier_filter', () => 'all')
  const currentPage = useState<number>('admin_orders_current_page', () => 1)
  const pageSize = useState<number>('admin_orders_page_size', () => 10)
  const totalOrders = useState<number>('admin_orders_total', () => 0)
  const totalPages = useState<number>('admin_orders_total_pages', () => 1)
  const isLoading = useState<boolean>('admin_orders_loading', () => false)

  // شمارنده‌های تجمیعی وضعیت‌ها
  const counts = useState<OrderStatusCounts>('admin_orders_counts', () => ({
    all: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    archived: 0,
  }))

  // دراور و مودال‌ها
  const isDetailDrawerOpen = useState<boolean>('admin_orders_detail_open', () => false)
  const selectedOrderForDetail = useState<AdminOrderRecord | null>('admin_orders_detail_item', () => null)

  const isPackingSlipOpen = useState<boolean>('admin_orders_packing_open', () => false)
  const selectedOrderForPackingSlip = useState<AdminOrderRecord | null>('admin_orders_packing_item', () => null)

  const isBarcodeModalOpen = useState<boolean>('admin_orders_barcode_open', () => false)
  const selectedOrderForBarcode = useState<AdminOrderRecord | null>('admin_orders_barcode_item', () => null)

  const isManualOrderModalOpen = useState<boolean>('admin_orders_manual_open', () => false)
  const manualOrderDefaultChannel = useState<ManualOrderSalesChannel>(
    'admin_orders_manual_channel',
    () => 'offline_pos',
  )

  // استعلام زنده وضعیت پستی
  const isInquiring = useState<boolean>('admin_orders_inquiring', () => false)
  const activeInquiryResult = useState<CarrierInquiryResult | null>('admin_orders_inquiry_result', () => null)

  // بارگذاری داده‌ها از اندپوینت سرور
  const fetchOrders = async () => {
    const reqId = ++runtime.requestId
    isLoading.value = true

    try {
      const params: Record<string, string | number> = {
        page: currentPage.value,
        limit: pageSize.value,
      }
      if (activeStatusTab.value && activeStatusTab.value !== 'all') {
        params.status = activeStatusTab.value
      }
      if (carrierFilter.value && carrierFilter.value !== 'all') {
        params.carrier = carrierFilter.value
      }
      if (debouncedSearch.value && debouncedSearch.value.trim()) {
        params.search = debouncedSearch.value.trim()
      }

      const res = await $fetch<PaginatedOrdersResponse>('/api/orders', {
        params,
        headers: authStore.getAuthHeaders(),
      })

      // اگر در حین فراخوانی، درخواست جدیدتری ارسال شده بود، درخواست قبلی دور ریخته می‌شود
      if (reqId !== runtime.requestId) return

      if (res && Array.isArray(res.items)) {
        ordersList.value = res.items.map((item) => normalizeAdminOrder(item))
        totalOrders.value = res.total ?? res.items.length
        totalPages.value = res.total_pages ?? Math.max(1, Math.ceil(totalOrders.value / pageSize.value))
        if (res.counts) {
          counts.value = {
            all: res.counts.all ?? 0,
            processing: res.counts.processing ?? 0,
            shipped: res.counts.shipped ?? 0,
            delivered: res.counts.delivered ?? 0,
            archived: res.counts.archived ?? 0,
          }
        }
      }
    } catch (err) {
      if (reqId !== runtime.requestId) return
      console.error('Failed to fetch admin orders from API:', err)
      // در صورت بروز خطا از آرایه خالی استفاده می‌شود
      ordersList.value = []
      toast.error(extractApiErrorMessage(err, 'خطا در دریافت لیست سفارش‌ها از سرور.'))
    } finally {
      if (reqId === runtime.requestId) {
        isLoading.value = false
      }
    }
  }

  // ۱. همگام‌سازی دوطرفه اولیه با Query پارامترهای آدرس URL (SSR & Client Hydration)
  const syncFromRouteQuery = () => {
    if (!route || !route.query) return

    const qPage = parseInt(route.query.page as string, 10)
    if (!isNaN(qPage) && qPage >= 1) {
      currentPage.value = qPage
    }

    const qLimit = parseInt(route.query.limit as string, 10)
    if (!isNaN(qLimit) && [10, 20, 50, 100].includes(qLimit)) {
      pageSize.value = qLimit
    }

    const qStatus = route.query.status as string
    if (['all', 'processing', 'shipped', 'delivered', 'archived'].includes(qStatus)) {
      activeStatusTab.value = qStatus as AdminOrderStatusTab
    }

    const qCarrier = route.query.carrier as string
    if (qCarrier) {
      carrierFilter.value = qCarrier
    }

    const qSearch = route.query.search as string
    if (typeof qSearch === 'string') {
      searchQuery.value = qSearch
      debouncedSearch.value = qSearch
    }
  }

  // ۴. به‌روزرسانی route.query در جهت همگام‌سازی ۲ طرفه
  const updateRouteQuery = () => {
    if (!import.meta.client || !router || !syncWithRoute) return

    const query: Record<string, string> = {}
    if (currentPage.value > 1) query.page = String(currentPage.value)
    if (pageSize.value !== 10) query.limit = String(pageSize.value)
    if (activeStatusTab.value !== 'all') query.status = activeStatusTab.value
    if (carrierFilter.value !== 'all') query.carrier = carrierFilter.value
    if (debouncedSearch.value.trim()) query.search = debouncedSearch.value.trim()

    router.replace({ query }).catch(() => {})
  }

  // فقط کامپوننت میزبان سفارش‌ها (syncWithRoute: true) ناظرها و واکشی اولیه را ثبت می‌کند
  if (syncWithRoute) {
    // ۱. اعمال اولیه کوئری در کلاینت یا سرور
    syncFromRouteQuery()

    let skipNextPageWatch = false

    // ۲. ناظر دیبانس ۳۰۰ میلی‌ثانیه‌ای فیلد جست‌وجو (Debounced Search)
    watch(searchQuery, (newVal) => {
      if (runtime.debounceTimer) clearTimeout(runtime.debounceTimer)
      runtime.debounceTimer = setTimeout(() => {
        debouncedSearch.value = newVal
      }, 300)
    })

    // ۳. بازنشانی صفحه به ۱ در زمان تغییر فیلترها و اعمال در URL
    watch([activeStatusTab, carrierFilter, debouncedSearch, pageSize], () => {
      if (currentPage.value !== 1) {
        skipNextPageWatch = true
        currentPage.value = 1
      }
      updateRouteQuery()
      fetchOrders()
    })

    // تغییر شماره صفحه
    watch(currentPage, () => {
      if (skipNextPageWatch) {
        skipNextPageWatch = false
        return
      }
      updateRouteQuery()
      fetchOrders()
    })

    // ۵. گوش دادن به ناوبری عقب/جلو مرورگر (Back/Forward)
    if (import.meta.client) {
      watch(
        () => route.query,
        (newQ, oldQ) => {
          if (JSON.stringify(newQ) === JSON.stringify(oldQ)) return
          syncFromRouteQuery()
        },
      )

      onMounted(() => {
        fetchOrders()
      })

      onUnmounted(() => {
        if (runtime.debounceTimer) {
          clearTimeout(runtime.debounceTimer)
          runtime.debounceTimer = null
        }
      })
    } else {
      // SSR
      useAsyncData('admin-orders-page', async () => {
        await fetchOrders()
        return {
          items: ordersList.value,
          total: totalOrders.value,
          counts: counts.value,
        }
      })
    }
  }

  // لیست فیلترشده جاری (در صورت پردازش سمت کلاینت یا تغییرات فوری)
  const filteredOrders = computed(() => ordersList.value)

  // تغییر مستقیم وضعیت با ثبت در دیتابیس و تاریخچه
  const updateStatus = async (
    orderNumber: string,
    newStatus: OrderStatus,
    customNote?: string,
  ): Promise<boolean> => {
    const order = ordersList.value.find((o) => o.orderNumber === orderNumber)
    const prevStatus = order?.status
    const prevStatusLabel = order?.statusLabel

    const config = ORDER_STATUS_CONFIG[newStatus] || {
      label: newStatus,
      badgeClass: '',
      step: 0,
    }

    // به‌روزرسانی خوش‌بینانه در استیت کلاینت
    if (order) {
      order.status = newStatus
      order.statusLabel = config.label

      const now = new Date()
      const faDate = now.toLocaleDateString('fa-IR')
      const faTime = now.toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
      })
      const timestampStr = `${faDate} - ${faTime}`

      if (!order.timeline) order.timeline = []
      order.timeline.push({
        status: newStatus,
        title: `تغییر وضعیت به ${config.label}`,
        description:
          customNote || `وضعیت سفارش توسط مدیر عملیات به ${config.label} تغییر یافت.`,
        timestamp: timestampStr,
        location: 'مرکز عملیات آتلیه کراس',
        completed: true,
      })
    }

    try {
      await $fetch(`/api/orders/${orderNumber}/status`, {
        method: 'PATCH',
        headers: authStore.getAuthHeaders(),
        body: {
          status: newStatus,
          customNote,
        },
      })
      toast.success(
        `وضعیت سفارش ${orderNumber} به «${config.label}» به‌روزرسانی شد.`,
      )
      // بازخوانی سبک شمارنده‌ها برای تضمین انطباق کامل با پایگاه داده
      fetchOrders()
      return true
    } catch (err) {
      console.error('Failed to patch order status:', err)
      // بازگرداندن وضعیت در صورت خطای سرور
      if (order && prevStatus) {
        order.status = prevStatus
        order.statusLabel = prevStatusLabel || ''
      }
      toast.error(extractApiErrorMessage(err, 'خطا در به‌روزرسانی وضعیت در سرور.'))
      return false
    }
  }

  // ارتقای گام‌به‌گام وضعیت (پشتیبانی از سناریوهای سریع و تست‌ها)
  const advanceOrderStatus = (orderNumber: string): boolean => {
    const order = ordersList.value.find((o) => o.orderNumber === orderNumber)
    if (!order) return false

    if (
      order.status === 'registered' ||
      order.status === 'processing' ||
      order.status === 'pending'
    ) {
      updateStatus(
        orderNumber,
        'shipped',
        'مرسوله جهت ارسال تحویل باجه پستی شد.',
      )
      return true
    } else if (order.status === 'handed_over' || order.status === 'shipped') {
      updateStatus(
        orderNumber,
        'delivered',
        'مرسوله با امضای تحویل‌گیرنده تحویل داده شد.',
      )
      return true
    }
    return false
  }

  // تولید بارکد ۲۴ رقمی استاندارد
  const generate24DigitBarcode = (carrierType: string = 'post'): string => {
    if (carrierType === 'tipax') {
      return `TPX${Math.floor(100000000000000000000 + Math.random() * 900000000000000000000)}`.slice(0, 24)
    }
    // پیشوند استاندارد پستی ۶۲۶۰۱۹
    const random18Digits = Math.floor(
      100000000000000000 + Math.random() * 900000000000000000,
    )
    return `626019${random18Digits}`.slice(0, 24)
  }

  // ثبت دستی بارکد رهگیری (تنها پس از تایید قطعی سرور استیت محلی به‌روزرسانی می‌شود)
  const setTrackingCode = async (
    orderNumber: string,
    trackingCode: string,
    carrierName?: string,
  ): Promise<boolean> => {
    const cleanCode = toEn(trackingCode).trim()
    if (!cleanCode) {
      toast.error('لطفاً کد رهگیری معتبر وارد نمایید.')
      return false
    }

    const existing = ordersList.value.find((o) => o.orderNumber === orderNumber)
    const resolvedCarrier = carrierName || existing?.carrier || 'شرکت ملی پست (پیشتاز)'

    try {
      const updatedOrder = await $fetch<TrackOrderResponse>(`/api/orders/${orderNumber}/tracking`, {
        method: 'PATCH',
        headers: authStore.getAuthHeaders(),
        body: {
          trackingCode: cleanCode,
          carrier: resolvedCarrier,
        },
      })

      const target = ordersList.value.find((o) => o.orderNumber === orderNumber)
      if (target) {
        target.trackingCode = updatedOrder?.trackingCode ?? cleanCode
        target.carrier = updatedOrder?.carrier ?? resolvedCarrier
        target.status = updatedOrder?.status ?? 'shipped'
        target.statusLabel = updatedOrder?.statusLabel ?? 'تحویل به پست / تیپاکس'
        if (updatedOrder?.timeline) {
          target.timeline = updatedOrder.timeline
        }
      }

      if (selectedOrderForDetail.value?.orderNumber === orderNumber) {
        selectedOrderForDetail.value = updatedOrder || target || selectedOrderForDetail.value
      }

      toast.success(`کد رهگیری مرسوله ${orderNumber} با موفقیت ثبت شد.`)
      fetchOrders()
      return true
    } catch (err) {
      console.error('Failed to set tracking code on server:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در ثبت کد رهگیری مرسوله در سرور.'))
      return false
    }
  }

  // اطلاع‌رسانی عدم فعال‌سازی وب‌سرویس مستقیم پستی بدون تولید بارکد جعلی
  const dispatchShippingAPI = (
    _orderNumber: string,
    _carrierName: string = 'شرکت ملی پست (پیشتاز)',
  ): string => {
    if (!useRuntimeConfig().public.postalWebserviceEnabled) {
      return ''
    }
    toast.info(
      'اتصال مستقیم به وب‌سرویس شرکت حمل‌ونقل هنوز در سرور پیکربندی نشده است؛ لطفاً بارکد پستی را به صورت دستی ثبت نمایید.',
    )
    return ''
  }

  // استعلام آنلاین وضعیت پستی (در انتظار پیاده‌سازی وب‌سرویس شرکت حمل در سرور)
  const inquireCarrierStatus = (
    _order: TrackOrderResponse,
  ): CarrierInquiryResult | null => {
    activeInquiryResult.value = null
    isInquiring.value = false
    if (!useRuntimeConfig().public.postalWebserviceEnabled) {
      return null
    }
    toast.info(
      'وب‌سرویس استعلام لحظه‌ای شرکت حمل‌ونقل هنوز در سرور متصل نشده است؛ لطفاً از پیوند مستقیم سامانه رسمی شرکت حمل استفاده نمایید.',
    )
    return null
  }

  // تولید متن پیامک ارسال مرسوله برای مشتری
  const generateCustomerSMS = (order: TrackOrderResponse): string => {
    const isTipax = (order.carrier || '').includes('تیپاکس')
    const trackUrl = isTipax
      ? `https://tipaxco.com/tracking?id=${order.trackingCode}`
      : `https://tracking.post.ir/?id=${order.trackingCode}`

    return `مشتری گرامی ${order.recipientName}،\nسفارش ${order.orderNumber} شما بسته‌بندی و به ${order.carrier} تحویل شد.\nکد رهگیری ۲۴ رقمی: ${order.trackingCode || 'در حال صدور'}\nسامانه رهگیری: ${trackUrl}\nفروشگاه آنلاین پوشاک کراس`
  }

  // دراور جزئیات
  const openOrderDetail = (order: TrackOrderResponse) => {
    selectedOrderForDetail.value = order
    activeInquiryResult.value = null
    isDetailDrawerOpen.value = true
  }

  const closeOrderDetail = () => {
    isDetailDrawerOpen.value = false
    selectedOrderForDetail.value = null
    activeInquiryResult.value = null
  }

  // پرینت برگ ارسال (Packing Slip)
  const openPackingSlip = (order: TrackOrderResponse) => {
    selectedOrderForPackingSlip.value = order
    isPackingSlipOpen.value = true
  }

  const closePackingSlip = () => {
    isPackingSlipOpen.value = false
    selectedOrderForPackingSlip.value = null
  }

  const printCurrentSlip = () => {
    if (typeof window !== 'undefined') {
      window.print()
    }
  }

  // تخصیص بارکد برای تست E2E
  const openBarcodeModal = (order: TrackOrderResponse) => {
    selectedOrderForBarcode.value = order
    isBarcodeModalOpen.value = true
  }

  const submitBarcode = async (orderNumber: string, code: string) => {
    const ok = await setTrackingCode(orderNumber, code)
    if (ok) {
      isBarcodeModalOpen.value = false
    }
    return ok
  }

  // ثبت سفارش دستی جدید
  const openManualOrderModal = (defaultChannel: ManualOrderSalesChannel = 'offline_pos') => {
    manualOrderDefaultChannel.value = defaultChannel
    isManualOrderModalOpen.value = true
  }

  const createManualOrder = async (orderData?: ManualOrderCreateInput) => {
    if (!orderData?.items || orderData.items.length === 0) {
      toast.error('لطفاً حداقل یک کالا و تنوع از انبار برای ثبت سفارش انتخاب فرمایید.')
      return null
    }

    const salesChannel: ManualOrderSalesChannel = orderData.salesChannel || 'manual_online'
    const paymentMethod =
      orderData.paymentMethod?.trim() ||
      (salesChannel === 'offline_pos' ? 'دستگاه کارت‌خوان (POS)' : 'کارت به کارت')
    const recipientName = orderData.recipientName?.trim() || 'مشتری حضوری فروشگاه کراس'
    const recipientPhone = orderData.recipientPhone?.trim() || ''
    const shippingAddress =
      orderData.shippingAddress?.trim() ||
      (salesChannel === 'offline_pos' ? `فروش حضوری بوتیک (${paymentMethod})` : '')
    const postalCode = salesChannel === 'offline_pos' ? null : (orderData.postalCode?.trim() || null)
    const totalAmount = Math.max(0, Number(orderData.totalAmount) || 0)

    const payload = {
      recipientName,
      recipientPhone,
      shippingAddress,
      totalAmount,
      postalCode,
      salesChannel,
      paymentMethod,
      discountAmount: Math.max(0, Number(orderData.discountAmount) || 0),
      items: orderData.items,
    }

    try {
      const created = await $fetch<TrackOrderResponse>('/api/orders/manual', {
        method: 'POST',
        headers: authStore.getAuthHeaders(),
        body: payload,
      })

      ordersList.value.unshift(
        normalizeAdminOrder(created, { salesChannel, paymentMethod }),
      )
      counts.value.all++
      counts.value.processing++
      totalOrders.value++
      isManualOrderModalOpen.value = false

      const { recordLocalMovement, loadInventory } = useAdminInventory()
      for (const line of orderData.items) {
        recordLocalMovement({
          variantId: line.variantId,
          productTitle: line.title,
          sku: '',
          variantLabel: `${line.color || 'پیش‌فرض'} • سایز ${line.size}`,
          delta: -line.quantity,
          reason: 'offline_sale',
          orderNumber: created.orderNumber,
          note: paymentMethod,
          source: 'order',
        })
      }
      void loadInventory(true)

      toast.success(
        `سفارش ${created.orderNumber} با موفقیت ثبت و موجودی انبار کسر شد.`,
      )
      return created
    } catch (err) {
      console.error('Failed to create manual order on backend:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در ثبت سفارش. لطفاً مجدداً تلاش کنید.'))
      return null
    }
  }

  const setPage = (page: number) => {
    if (page >= 1 && page <= totalPages.value) {
      currentPage.value = page
    }
  }

  const setPageSize = (size: number) => {
    pageSize.value = size
  }

  return {
    ordersList,
    activeStatusTab,
    searchQuery,
    carrierFilter,
    filteredOrders,
    counts,
    currentPage,
    pageSize,
    totalOrders,
    totalPages,
    isLoading,
    setPage,
    setPageSize,
    fetchOrders,
    isDetailDrawerOpen,
    selectedOrderForDetail,
    isPackingSlipOpen,
    selectedOrderForPackingSlip,
    isBarcodeModalOpen,
    selectedOrderForBarcode,
    isManualOrderModalOpen,
    manualOrderDefaultChannel,
    isInquiring,
    activeInquiryResult,
    advanceOrderStatus,
    updateStatus,
    generate24DigitBarcode,
    dispatchShippingAPI,
    setTrackingCode,
    inquireCarrierStatus,
    generateCustomerSMS,
    openOrderDetail,
    closeOrderDetail,
    openPackingSlip,
    closePackingSlip,
    printCurrentSlip,
    openBarcodeModal,
    submitBarcode,
    openManualOrderModal,
    createManualOrder,
  }
}
