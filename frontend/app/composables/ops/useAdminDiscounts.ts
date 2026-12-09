// frontend/app/composables/ops/useAdminDiscounts.ts
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'

export interface AdminDiscountCoupon {
  id: string
  code: string
  type: 'percent' | 'fixed'
  value: number
  minOrder: number
  maxDiscount: number
  expiresAt: string
  usedCount: number
  limit: number
  isActive: boolean
}

const parseNonNegativeNumber = (val: unknown, fallback: number): number => {
  if (val === undefined || val === null || val === '') return fallback
  const num = Number(val)
  return Number.isFinite(num) && num >= 0 ? num : fallback
}

export function useAdminDiscounts() {
  const authStore = useAuthStore()
  const discountsList = useState<AdminDiscountCoupon[]>('admin_discounts_list', () => [])
  const isLoading = useState<boolean>('admin_discounts_loading', () => false)
  const error = useState<string | null>('admin_discounts_error', () => null)
  const isCreateModalOpen = useState<boolean>('admin_discounts_create_modal_open', () => false)
  const isCreating = useState<boolean>('admin_discounts_creating', () => false)
  const searchQuery = useState<string>('admin_discounts_search', () => '')

  const fetchDiscounts = async () => {
    isLoading.value = true
    error.value = null
    try {
      const data = await $fetch<AdminDiscountCoupon[]>('/api/coupons', {
        headers: authStore.getAuthHeaders(),
      })
      discountsList.value = Array.isArray(data) ? data : []
    } catch (err) {
      console.error('Failed to fetch coupons from API:', err)
      error.value = extractApiErrorMessage(err, 'خطا در دریافت لیست کدهای تخفیف.')
      toast.error(error.value)
    } finally {
      isLoading.value = false
    }
  }

  if (import.meta.client) {
    onMounted(() => {
      fetchDiscounts()
    })
  }

  const filteredDiscounts = computed(() => {
    const q = searchQuery.value.trim().toUpperCase()
    if (!q) return discountsList.value
    return discountsList.value.filter((d) => d.code.includes(q))
  })

  const toggleDiscount = async (coupon: AdminDiscountCoupon) => {
    const nextActive = !coupon.isActive
    try {
      await $fetch(`/api/coupons/${coupon.id}/toggle`, {
        method: 'PATCH',
        headers: authStore.getAuthHeaders(),
      })
      coupon.isActive = nextActive
      toast.info(
        coupon.isActive
          ? `کد تخفیف ${coupon.code} فعال گردید.`
          : `کد تخفیف ${coupon.code} غیرفعال شد.`,
      )
    } catch (err) {
      toast.error(extractApiErrorMessage(err, `خطا در تغییر وضعیت کد تخفیف ${coupon.code}.`))
    }
  }

  const deleteDiscount = async (id: string) => {
    try {
      await $fetch(`/api/coupons/${id}`, {
        method: 'DELETE',
        headers: authStore.getAuthHeaders(),
      })
      const idx = discountsList.value.findIndex((d) => d.id === id)
      if (idx !== -1) {
        const removed = discountsList.value.splice(idx, 1)[0]
        toast.success(`کد تخفیف «${removed?.code}» با موفقیت حذف گردید.`)
      }
      return true
    } catch (err) {
      console.error('Failed to delete coupon:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در حذف کد تخفیف.'))
      return false
    }
  }

  const createDiscount = async (data: Partial<AdminDiscountCoupon>) => {
    if (isCreating.value) return null
    if (!data.code) {
      toast.error('کد کوپن الزامی است.')
      return null
    }

    const code = toEn(data.code).trim().toUpperCase()
    if (discountsList.value.some((d) => d.code === code)) {
      toast.error('این کد تخفیف قبلاً ایجاد شده است.')
      return null
    }

    isCreating.value = true
    try {
      const rawExpires = data.expiresAt?.trim() || ''
      const normalizedExpires = rawExpires
        ? (/^\d{4}-\d{2}-\d{2}$/.test(rawExpires) ? `${rawExpires}T23:59:59` : rawExpires)
        : undefined
      const parsedValue = Number(data.value)
      const created = await $fetch<AdminDiscountCoupon>('/api/coupons', {
        method: 'POST',
        headers: authStore.getAuthHeaders(),
        body: {
          code,
          type: data.type || 'percent',
          value: Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 15,
          minOrder: parseNonNegativeNumber(data.minOrder, 0),
          maxDiscount: parseNonNegativeNumber(data.maxDiscount, 0),
          limit: parseNonNegativeNumber(data.limit, 0),
          expiresAt: normalizedExpires,
        },
      })
      discountsList.value.unshift(created)
      isCreateModalOpen.value = false
      toast.success(`کد تخفیف جدید «${code}» با موفقیت ایجاد گردید.`)
      return created
    } catch (err) {
      console.error('Failed to create coupon:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در ایجاد کد تخفیف جدید.'))
      return null
    } finally {
      isCreating.value = false
    }
  }

  return {
    discountsList,
    filteredDiscounts,
    searchQuery,
    isLoading,
    isCreating,
    error,
    isCreateModalOpen,
    toggleDiscount,
    deleteDiscount,
    createDiscount,
    fetchDiscounts,
  }
}
