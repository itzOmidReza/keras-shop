// frontend/app/composables/ops/useAdminAccounting.ts
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'
import { formatDate, formatToman } from '~/utils/format'
import type { PaginatedOrdersResponse, TrackOrderResponse } from '~/types/domain'
import { useAdminInventory } from './useAdminInventory'

export type AccountingPeriod = 'today' | '7d' | '30d' | 'all' | 'custom'
export type AccountingChannelFilter = 'all' | 'online' | 'offline_pos'

export const EXPENSE_CATEGORIES = [
  'اجاره و شارژ',
  'بسته‌بندی و ارسال',
  'تبلیغات و بازاریابی',
  'حقوق و دستمزد',
  'سایر هزینه‌ها',
] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export interface AccountingExpense {
  id: string
  title: string
  category: ExpenseCategory | string
  amount: number
  date: string
  note?: string
  source?: 'api' | 'local'
}

export interface AccountingOrderRow {
  orderNumber: string
  createdAt: string
  createdAtMs: number
  status: string
  salesChannel: 'online' | 'offline_pos'
  paymentMethod: string
  paymentStatus: 'paid' | 'pending' | 'canceled'
  itemCount: number
  grossRevenue: number
  discount: number
  shippingCost: number
  netSales: number
  cogs: number
  grossProfit: number
  marginPercent: number
  totalAmount: number
}

export interface ChannelMetric {
  channel: 'online' | 'offline_pos'
  label: string
  ordersCount: number
  netSales: number
  cogs: number
  grossProfit: number
  sharePercent: number
}

export interface PaymentBreakdownRow {
  method: string
  ordersCount: number
  totalAmount: number
  sharePercent: number
}

export interface AccountingSummaryMetrics {
  grossRevenue: number
  totalDiscounts: number
  shippingCollected: number
  netSales: number
  totalCogs: number
  grossProfit: number
  grossMarginPercent: number
  operatingExpenses: number
  netProfit: number
  ordersCount: number
  unitsSold: number
}

const EXPENSES_STORAGE_KEY = 'keras_ops_accounting_expenses'
const CANCELLED_STATUSES = new Set(['canceled', 'cancelled', 'returned', 'failed'])

export const getLocalIsoDate = (): string => {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const todayIsoDate = (): string => getLocalIsoDate()

const parseTimestampMs = (raw?: string): number => {
  if (!raw) return 0
  const parsed = new Date(raw)
  const ms = parsed.getTime()
  return Number.isNaN(ms) ? 0 : ms
}

const normalizePaymentLabel = (raw?: string, salesChannel?: string): string => {
  const val = (raw || '').trim()
  if (!val) {
    return salesChannel === 'offline_pos' ? 'دستگاه کارت‌خوان (POS)' : 'درگاه اینترنتی'
  }
  const lower = val.toLowerCase()
  if (lower.includes('pos') || val.includes('کارت‌خوان') || val.includes('کارتخوان')) {
    return 'دستگاه کارت‌خوان (POS)'
  }
  if (lower.includes('cash') || val.includes('نقد')) {
    return 'نقد'
  }
  if (lower.includes('card') || val.includes('کارت به کارت') || val.includes('فیش')) {
    return 'کارت به کارت'
  }
  if (
    lower.includes('online') ||
    lower.includes('gateway') ||
    lower.includes('zarinpal') ||
    lower.includes('sep') ||
    val.includes('درگاه') ||
    val.includes('شاپرک')
  ) {
    return 'درگاه اینترنتی'
  }
  return val
}

const normalizeOrderChannel = (
  raw: TrackOrderResponse & { sales_channel?: string },
): 'online' | 'offline_pos' => {
  const explicit = raw.salesChannel || raw.sales_channel
  if (explicit === 'offline_pos') return 'offline_pos'
  if (
    typeof raw.shippingAddress === 'string' &&
    raw.shippingAddress.startsWith('فروش حضوری')
  ) {
    return 'offline_pos'
  }
  return 'online'
}

const escapeCsvCell = (val: string | number): string => {
  let str = String(val ?? '')
  // محافظت در برابر فرمول اکسل (CSV Formula Injection)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function useAdminAccounting() {
  const authStore = useAuthStore()
  const { variantRows, loadInventory } = useAdminInventory()

  const period = useState<AccountingPeriod>('admin_accounting_period', () => '30d')
  const dateFrom = useState<string>('admin_accounting_date_from', () => '')
  const dateTo = useState<string>('admin_accounting_date_to', () => '')
  const channelFilter = useState<AccountingChannelFilter>('admin_accounting_channel', () => 'all')

  const rawOrders = useState<
    Array<
      TrackOrderResponse & {
        sales_channel?: string
        payment_method?: string
        payment_status?: string
        subtotal?: number
        discount?: number
        discountAmount?: number
        shippingCost?: number
      }
    >
  >('admin_accounting_orders', () => [])

  const expensesList = useState<AccountingExpense[]>('admin_accounting_expenses', () => [])
  const expensesHydrated = useState<boolean>('admin_accounting_expenses_hydrated', () => false)
  const serverSummary = useState<Record<string, unknown> | null>(
    'admin_accounting_server_summary',
    () => null,
  )
  const summaryApiSupported = useState<boolean | null>(
    'admin_accounting_summary_supported',
    () => null,
  )
  const expensesApiSupported = useState<boolean | null>(
    'admin_accounting_expenses_supported',
    () => null,
  )
  const isLoading = useState<boolean>('admin_accounting_loading', () => false)
  const isSavingExpense = useState<boolean>('admin_accounting_saving_expense', () => false)
  const errorMessage = useState<string | null>('admin_accounting_error', () => null)

  const readLocalExpenses = (): AccountingExpense[] => {
    if (!import.meta.client) return []
    try {
      const saved = window.localStorage.getItem(EXPENSES_STORAGE_KEY)
      if (!saved) return []
      const parsed = JSON.parse(saved)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e, idx) => ({
          id: String(e.id || `exp-local-${idx}`),
          title: String(e.title || 'هزینه'),
          category: String(e.category || EXPENSE_CATEGORIES[4]),
          amount: Math.max(0, Math.round(Number(e.amount) || 0)),
          date: String(e.date || todayIsoDate()),
          note: e.note ? String(e.note) : undefined,
          source: 'local',
        }))
    } catch {
      return []
    }
  }

  const writeLocalExpenses = (items: AccountingExpense[]) => {
    if (!import.meta.client) return
    try {
      window.localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(items))
    } catch {
      // نادیده گرفتن محدودیت‌های localStorage
    }
  }

  const fetchAllOrdersForAccounting = async () => {
    const headers = authStore.getAuthHeaders()
    const collected: typeof rawOrders.value = []
    let page = 1
    let totalPages = 1
    const maxPages = 10

    while (page <= totalPages) {
      const res = await $fetch<PaginatedOrdersResponse>('/api/orders', {
        params: { page, limit: 100 },
        headers,
      })
      if (!res || !Array.isArray(res.items)) break
      collected.push(...res.items)
      totalPages = Math.min(maxPages, Math.max(1, res.total_pages ?? 1))
      page += 1
    }

    rawOrders.value = collected
  }

  const fetchAccountingEndpoints = async () => {
    const headers = authStore.getAuthHeaders()

    if (summaryApiSupported.value !== false) {
      try {
        const res = await $fetch<Record<string, unknown>>('/api/admin/accounting/summary', {
          params: {
            period: period.value,
            date_from: dateFrom.value || undefined,
            date_to: dateTo.value || undefined,
            channel: channelFilter.value,
          },
          headers,
        })
        summaryApiSupported.value = true
        serverSummary.value = res
      } catch (err: unknown) {
        const status =
          (err as { statusCode?: number; status?: number })?.statusCode ??
          (err as { status?: number })?.status
        if (status === 404 || status === 405) {
          summaryApiSupported.value = false
        }
      }
    }

    if (expensesApiSupported.value !== false) {
      try {
        const res = await $fetch<
          AccountingExpense[] | { items?: AccountingExpense[] }
        >('/api/admin/accounting/expenses', { headers })
        expensesApiSupported.value = true
        const items = Array.isArray(res) ? res : res?.items || []
        expensesList.value = items.map((e) => ({
          ...e,
          amount: Math.max(0, Number(e.amount) || 0),
          source: 'api',
        }))
        expensesHydrated.value = true
      } catch (err: unknown) {
        const status =
          (err as { statusCode?: number; status?: number })?.statusCode ??
          (err as { status?: number })?.status
        if (status === 404 || status === 405) {
          expensesApiSupported.value = false
        }
      }
    }

    if (!expensesHydrated.value) {
      expensesList.value = readLocalExpenses()
      expensesHydrated.value = true
    }
  }

  const loadAccountingData = async (force = false) => {
    if (isLoading.value && !force) return
    isLoading.value = true
    errorMessage.value = null

    try {
      await Promise.all([
        fetchAllOrdersForAccounting(),
        loadInventory(force),
        fetchAccountingEndpoints(),
      ])
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, 'خطا در بارگذاری داده‌های مالی و حسابداری.')
      errorMessage.value = msg
      toast.error(msg)
    } finally {
      isLoading.value = false
    }
  }

  // ساخت جدول جستجوی بهای تمام‌شده واریانت‌ها برای محاسبه COGS
  const variantCostIndex = computed(() => {
    const byId = new Map<string, number>()
    const byTitleColorSize = new Map<string, number>()
    const byTitleSize = new Map<string, number>()

    for (const v of variantRows.value) {
      if (v.costPrice == null || v.costPrice <= 0) continue
      if (v.adminVariantId) {
        byId.set(v.adminVariantId, v.costPrice)
      }
      byId.set(v.variantId, v.costPrice)
      const tKey = v.productTitle.trim().toLowerCase()
      const cKey = v.color.trim().toLowerCase()
      const sKey = v.size.trim().toLowerCase()
      byTitleColorSize.set(`${tKey}__${cKey}__${sKey}`, v.costPrice)
      if (!byTitleSize.has(`${tKey}__${sKey}`)) {
        byTitleSize.set(`${tKey}__${sKey}`, v.costPrice)
      }
    }

    return { byId, byTitleColorSize, byTitleSize }
  })

  const dateBounds = computed(() => {
    const now = new Date()
    let startMs = 0
    let endMs = Number.POSITIVE_INFINITY

    if (period.value === 'today') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
      startMs = start.getTime()
    } else if (period.value === '7d') {
      startMs = now.getTime() - 7 * 24 * 60 * 60 * 1000
    } else if (period.value === '30d') {
      startMs = now.getTime() - 30 * 24 * 60 * 60 * 1000
    } else if (period.value === 'custom') {
      if (dateFrom.value) {
        const from = new Date(`${dateFrom.value}T00:00:00`)
        if (!Number.isNaN(from.getTime())) startMs = from.getTime()
      }
      if (dateTo.value) {
        const to = new Date(`${dateTo.value}T23:59:59.999`)
        if (!Number.isNaN(to.getTime())) endMs = to.getTime()
      }
    }

    return { startMs, endMs }
  })

  const isInSelectedPeriod = (ms: number): boolean => {
    if (period.value === 'all') return true
    if (ms <= 0) return false
    const { startMs, endMs } = dateBounds.value
    return ms >= startMs && ms <= endMs
  }

  const normalizedOrders = computed<AccountingOrderRow[]>(() => {
    const { byId, byTitleColorSize, byTitleSize } = variantCostIndex.value

    return rawOrders.value.map((order) => {
      const salesChannel = normalizeOrderChannel(order)
      const statusLower = (order.status || '').toLowerCase()
      const isCanceled = CANCELLED_STATUSES.has(statusLower)
      const createdAtMs = parseTimestampMs(order.createdAt)
      const totalAmount = Math.max(0, Number(order.totalAmount) || 0)

      let itemsSubtotal = 0
      let itemCount = 0
      let cogs = 0

      for (const rawIt of order.items || []) {
        const it = rawIt as {
          title?: string
          size?: string
          color?: string
          quantity?: number
          price?: number
          variantId?: string | number
          costPrice?: number
          cost_price?: number
          cost_price_rial?: number
        }
        const qty = Math.max(0, Number(it.quantity) || 0)
        const price = Math.max(0, Number(it.price) || 0)
        itemsSubtotal += qty * price
        itemCount += qty

        let unitCost: number
        if (it.costPrice != null && Number(it.costPrice) > 0) {
          unitCost = Number(it.costPrice)
        } else if (it.cost_price != null && Number(it.cost_price) > 0) {
          unitCost = Number(it.cost_price)
        } else if (it.cost_price_rial != null && Number(it.cost_price_rial) > 0) {
          unitCost = Math.round(Number(it.cost_price_rial) / 10)
        } else if (it.variantId && byId.has(String(it.variantId))) {
          unitCost = byId.get(String(it.variantId)) || 0
        } else {
          const tKey = (it.title || '').trim().toLowerCase()
          const cKey = (it.color || '').trim().toLowerCase()
          const sKey = (it.size || 'free').trim().toLowerCase()
          unitCost =
            byTitleColorSize.get(`${tKey}__${cKey}__${sKey}`) ??
            byTitleSize.get(`${tKey}__${sKey}`) ??
            0
        }
        cogs += qty * Math.max(0, unitCost)
      }

      const explicitSubtotal = order.subtotal != null ? Math.max(0, Number(order.subtotal) || 0) : null
      const explicitDiscount =
        order.discountAmount != null
          ? Math.max(0, Number(order.discountAmount) || 0)
          : order.discount != null
            ? Math.max(0, Number(order.discount) || 0)
            : null
      const explicitShipping =
        order.shippingCost != null ? Math.max(0, Number(order.shippingCost) || 0) : null

      const grossRevenue = explicitSubtotal ?? (itemsSubtotal > 0 ? itemsSubtotal : totalAmount)
      const shippingCost =
        explicitShipping ??
        (salesChannel !== 'offline_pos' && itemsSubtotal > 0 && totalAmount > itemsSubtotal
          ? totalAmount - itemsSubtotal
          : 0)
      const discount =
        explicitDiscount ??
        (itemsSubtotal > 0 && itemsSubtotal + shippingCost > totalAmount
          ? itemsSubtotal + shippingCost - totalAmount
          : 0)

      const netSales = Math.max(0, grossRevenue - discount)
      const grossProfit = netSales - cogs
      const marginPercent = netSales > 0 ? (grossProfit / netSales) * 100 : 0

      let paymentStatus: 'paid' | 'pending' | 'canceled' = 'pending'
      if (isCanceled) {
        paymentStatus = 'canceled'
      } else if (
        order.payment_status === 'PAID' ||
        salesChannel === 'offline_pos' ||
        ['processing', 'shipped', 'handed_over', 'delivered'].includes(statusLower)
      ) {
        paymentStatus = 'paid'
      }

      return {
        orderNumber: order.orderNumber,
        createdAt: order.createdAt ? formatDate(order.createdAt) || order.createdAt : '—',
        createdAtMs,
        status: statusLower,
        salesChannel,
        paymentMethod: normalizePaymentLabel(order.paymentMethod || order.payment_method, salesChannel),
        paymentStatus,
        itemCount,
        grossRevenue: isCanceled ? 0 : grossRevenue,
        discount: isCanceled ? 0 : discount,
        shippingCost: isCanceled ? 0 : shippingCost,
        netSales: isCanceled ? 0 : netSales,
        cogs: isCanceled ? 0 : cogs,
        grossProfit: isCanceled ? 0 : grossProfit,
        marginPercent: isCanceled ? 0 : marginPercent,
        totalAmount: isCanceled ? 0 : totalAmount,
      }
    })
  })

  const filteredLedgerOrders = computed(() => {
    return normalizedOrders.value.filter((row) => {
      if (!isInSelectedPeriod(row.createdAtMs)) return false
      if (channelFilter.value !== 'all' && row.salesChannel !== channelFilter.value) {
        return false
      }
      return true
    })
  })

  const activeLedgerOrders = computed(() =>
    filteredLedgerOrders.value.filter((row) => !CANCELLED_STATUSES.has(row.status)),
  )

  const filteredExpenses = computed(() => {
    return expensesList.value.filter((exp) => {
      const ms = parseTimestampMs(exp.date ? `${exp.date}T12:00:00` : undefined)
      return isInSelectedPeriod(ms)
    })
  })

  const metrics = computed<AccountingSummaryMetrics>(() => {
    const orders = activeLedgerOrders.value
    const grossRevenue = orders.reduce((sum, o) => sum + o.grossRevenue, 0)
    const totalDiscounts = orders.reduce((sum, o) => sum + o.discount, 0)
    const shippingCollected = orders.reduce((sum, o) => sum + o.shippingCost, 0)
    const netSales = Math.max(0, grossRevenue - totalDiscounts)
    const totalCogs = orders.reduce((sum, o) => sum + o.cogs, 0)
    const grossProfit = netSales - totalCogs
    const grossMarginPercent = netSales > 0 ? (grossProfit / netSales) * 100 : 0
    const operatingExpenses = filteredExpenses.value.reduce((sum, e) => sum + e.amount, 0)
    const netProfit = grossProfit - operatingExpenses
    const unitsSold = orders.reduce((sum, o) => sum + o.itemCount, 0)

    return {
      grossRevenue,
      totalDiscounts,
      shippingCollected,
      netSales,
      totalCogs,
      grossProfit,
      grossMarginPercent,
      operatingExpenses,
      netProfit,
      ordersCount: orders.length,
      unitsSold,
    }
  })

  const channelBreakdown = computed<ChannelMetric[]>(() => {
    // نمایش هر دو کانال در بازه زمانی انتخاب‌شده برای مقایسه واقعی
    const periodOrders = normalizedOrders.value.filter(
      (row) => isInSelectedPeriod(row.createdAtMs) && !CANCELLED_STATUSES.has(row.status),
    )
    const totalNet = periodOrders.reduce((s, o) => s + o.netSales, 0)

    const buildChannel = (ch: 'online' | 'offline_pos', label: string): ChannelMetric => {
      const list = periodOrders.filter((o) => o.salesChannel === ch)
      const netSales = list.reduce((s, o) => s + o.netSales, 0)
      const cogs = list.reduce((s, o) => s + o.cogs, 0)
      return {
        channel: ch,
        label,
        ordersCount: list.length,
        netSales,
        cogs,
        grossProfit: netSales - cogs,
        sharePercent: totalNet > 0 ? Math.round((netSales / totalNet) * 100) : 0,
      }
    }

    return [
      buildChannel('online', 'فروش آنلاین'),
      buildChannel('offline_pos', 'فروش حضوری (POS)'),
    ]
  })

  const paymentBreakdown = computed<PaymentBreakdownRow[]>(() => {
    const orders = activeLedgerOrders.value
    const totalAmount = orders.reduce((s, o) => s + o.totalAmount, 0)
    const buckets = new Map<string, { count: number; amount: number }>()

    for (const order of orders) {
      const current = buckets.get(order.paymentMethod) || { count: 0, amount: 0 }
      current.count += 1
      current.amount += order.totalAmount
      buckets.set(order.paymentMethod, current)
    }

    return Array.from(buckets.entries())
      .map(([method, data]) => ({
        method,
        ordersCount: data.count,
        totalAmount: data.amount,
        sharePercent: totalAmount > 0 ? Math.round((data.amount / totalAmount) * 100) : 0,
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount)
  })

  const addExpense = async (payload: {
    title: string
    category: ExpenseCategory | string
    amount: number
    date?: string
    note?: string
  }): Promise<boolean> => {
    if (isSavingExpense.value) return false
    const cleanTitle = payload.title.trim()
    const cleanAmount = Math.max(0, Math.round(Number(payload.amount) || 0))
    if (!cleanTitle) {
      toast.error('لطفاً عنوان هزینه را وارد فرمایید.')
      return false
    }
    if (cleanAmount <= 0) {
      toast.error('لطفاً مبلغ معتبر بیشتر از صفر وارد فرمایید.')
      return false
    }

    const entryDate = payload.date || todayIsoDate()
    const cleanNote = payload.note?.trim() || undefined

    isSavingExpense.value = true
    try {
      if (expensesApiSupported.value !== false) {
        try {
          const created = await $fetch<AccountingExpense>('/api/admin/accounting/expenses', {
            method: 'POST',
            headers: authStore.getAuthHeaders(),
            body: {
              title: cleanTitle,
              category: payload.category,
              amount: cleanAmount,
              date: entryDate,
              note: cleanNote,
            },
          })
          expensesApiSupported.value = true
          expensesList.value.unshift({ ...created, source: 'api' })
          toast.success('هزینه جدید در دفتر مالی ثبت شد.')
          return true
        } catch (err: unknown) {
          const status =
            (err as { statusCode?: number; status?: number })?.statusCode ??
            (err as { status?: number })?.status
          if (status === 404 || status === 405) {
            expensesApiSupported.value = false
          } else {
            throw err
          }
        }
      }

      const localEntry: AccountingExpense = {
        id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: cleanTitle,
        category: payload.category,
        amount: cleanAmount,
        date: entryDate,
        note: cleanNote,
        source: 'local',
      }
      expensesList.value = [localEntry, ...expensesList.value]
      writeLocalExpenses(expensesList.value)
      toast.success('هزینه جدید با موفقیت ثبت شد.')
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در ثبت هزینه جدید.'))
      return false
    } finally {
      isSavingExpense.value = false
    }
  }

  const deleteExpense = async (expenseId: string): Promise<boolean> => {
    try {
      if (expensesApiSupported.value === true) {
        await $fetch(`/api/admin/accounting/expenses/${expenseId}`, {
          method: 'DELETE',
          headers: authStore.getAuthHeaders(),
        })
      }
      expensesList.value = expensesList.value.filter((e) => e.id !== expenseId)
      if (expensesApiSupported.value !== true) {
        writeLocalExpenses(expensesList.value)
      }
      toast.info('ردیف هزینه حذف شد.')
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در حذف هزینه.'))
      return false
    }
  }

  const exportAccountingCsv = () => {
    if (!import.meta.client) return
    const rows = filteredLedgerOrders.value
    if (rows.length === 0) {
      toast.warning('سفارشی در بازه انتخاب‌شده برای خروجی اکسل وجود ندارد.')
      return
    }

    const headers = [
      'شماره سفارش',
      'تاریخ',
      'کانال فروش',
      'روش پرداخت',
      'وضعیت پرداخت',
      'تعداد اقلام',
      'فروش ناخالص (تومان)',
      'تخفیف (تومان)',
      'حمل‌ونقل (تومان)',
      'فروش خالص (تومان)',
      'بهای تمام‌شده COGS (تومان)',
      'سود ناخالص (تومان)',
      'حاشیه سود (%)',
    ]

    const lines = [headers.map(escapeCsvCell).join(',')]
    for (const r of rows) {
      lines.push(
        [
          r.orderNumber,
          r.createdAt,
          r.salesChannel === 'offline_pos' ? 'فروش حضوری (POS)' : 'فروش آنلاین',
          r.paymentMethod,
          r.paymentStatus === 'paid'
            ? 'پرداخت‌شده'
            : r.paymentStatus === 'canceled'
              ? 'لغو / مرجوع'
              : 'در انتظار پرداخت',
          r.itemCount,
          r.grossRevenue,
          r.discount,
          r.shippingCost,
          r.netSales,
          r.cogs,
          r.grossProfit,
          r.marginPercent.toFixed(1),
        ]
          .map(escapeCsvCell)
          .join(','),
      )
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `keras-accounting-${todayIsoDate()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    toast.success(`فایل اکسل گزارش مالی (${formatToman(metrics.value.netSales)} فروش خالص) آماده شد.`)
  }

  return {
    period,
    dateFrom,
    dateTo,
    channelFilter,
    isLoading,
    isSavingExpense,
    errorMessage,
    summaryApiSupported,
    expensesApiSupported,
    serverSummary,
    metrics,
    channelBreakdown,
    paymentBreakdown,
    filteredLedgerOrders,
    filteredExpenses,
    loadAccountingData,
    addExpense,
    deleteExpense,
    exportAccountingCsv,
  }
}
