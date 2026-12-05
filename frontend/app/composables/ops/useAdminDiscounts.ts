// frontend/app/composables/ops/useAdminDiscounts.ts
import { toast } from 'vue-sonner'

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

const discountsList = ref<AdminDiscountCoupon[]>([])
const isLoading = ref(false)
const error = ref<string | null>(null)
const isCreateModalOpen = ref(false)
const searchQuery = ref('')

export function useAdminDiscounts() {
  const fetchDiscounts = async () => {
    isLoading.value = true
    error.value = null
    try {
      const data = await $fetch<AdminDiscountCoupon[]>('/api/coupons')
      discountsList.value = Array.isArray(data) ? data : []
    } catch (err) {
      console.error('Failed to fetch coupons from API:', err)
      error.value = 'خطا در دریافت لیست کدهای تخفیف.'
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
      await $fetch(`/api/coupons/${coupon.id}/toggle`, { method: 'PATCH' })
      coupon.isActive = nextActive
      toast.info(
        coupon.isActive
          ? `کد تخفیف ${coupon.code} فعال گردید.`
          : `کد تخفیف ${coupon.code} غیرفعال شد.`,
      )
    } catch {
      toast.error(`خطا در تغییر وضعیت کد تخفیف ${coupon.code}.`)
    }
  }

  const deleteDiscount = async (id: string) => {
    try {
      await $fetch(`/api/coupons/${id}`, { method: 'DELETE' })
      const idx = discountsList.value.findIndex((d) => d.id === id)
      if (idx !== -1) {
        const removed = discountsList.value.splice(idx, 1)[0]
        toast.success(`کد تخفیف «${removed?.code}» با موفقیت حذف گردید.`)
      }
      return true
    } catch (err) {
      console.error('Failed to delete coupon:', err)
      toast.error('خطا در حذف کد تخفیف.')
      return false
    }
  }

  const createDiscount = async (data: Partial<AdminDiscountCoupon>) => {
    if (!data.code) {
      toast.error('کد کوپن الزامی است.')
      return null
    }

    const code = data.code.trim().toUpperCase()
    if (discountsList.value.some((d) => d.code === code)) {
      toast.error('این کد تخفیف قبلاً ایجاد شده است.')
      return null
    }

    try {
      const created = await $fetch<AdminDiscountCoupon>('/api/coupons', {
        method: 'POST',
        body: {
          code,
          type: data.type || 'percent',
          value: Number(data.value) || 15,
          minOrder: Number(data.minOrder) || 1000000,
          maxDiscount: Number(data.maxDiscount) || 500000,
          limit: Number(data.limit) || 100,
        },
      })
      discountsList.value.unshift(created)
      isCreateModalOpen.value = false
      toast.success(`کد تخفیف جدید «${code}» با موفقیت ایجاد گردید.`)
      return created
    } catch (err) {
      console.error('Failed to create coupon:', err)
      toast.error('خطا در ایجاد کد تخفیف جدید.')
      return null
    }
  }

  return {
    discountsList,
    filteredDiscounts,
    searchQuery,
    isLoading,
    error,
    isCreateModalOpen,
    toggleDiscount,
    deleteDiscount,
    createDiscount,
    fetchDiscounts,
  }
}
