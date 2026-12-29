// app/stores/cart.ts
import { defineStore } from 'pinia'
import type {
  CartItem,
  CartSummary,
  CouponValidationResponse,
  OrderReceipt,
  ShippingMethod,
} from '~/types/domain'
import { FREE_SHIPPING_THRESHOLD } from '~/data/value-props'
import { useSettingsStore } from '~/stores/settings'
import { extractApiErrorMessage } from '~/utils/apiError'
import { toast } from 'vue-sonner'

export interface AppliedCoupon {
  code: string
  discountAmount: number
  discountPercent?: number
  minOrder?: number
}

export const useCartStore = defineStore('cart', () => {
  const settingsStore = useSettingsStore()
  const items = ref<CartItem[]>([])
  const isOpen = ref(false)
  const isHydrated = ref(false)
  const appliedCoupon = ref<AppliedCoupon | null>(null)
  const selectedShippingMethod = ref<ShippingMethod>('standard')
  const lastOrderReceipt = ref<OrderReceipt | null>(null)
  let couponRevalidateTimer: ReturnType<typeof setTimeout> | null = null
  let couponRevalidateSeq = 0

  const cancelPendingCouponRevalidation = () => {
    couponRevalidateSeq += 1
    if (couponRevalidateTimer) {
      clearTimeout(couponRevalidateTimer)
      couponRevalidateTimer = null
    }
  }


  let hasClearedBeforeHydrate = false

  // ۱. بازیابی و ذخیره‌سازی امن در localStorage/sessionStorage برای جلوگیری از عدم تطابق هیدریشن SSR
  if (import.meta.client) {
    const hydrate = () => {
      try {
        if (!hasClearedBeforeHydrate && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
          const savedItems = window.localStorage.getItem('keras_cart_items')
          if (savedItems) {
            items.value = JSON.parse(savedItems)
          }
          const savedCoupon = window.localStorage.getItem('keras_cart_coupon')
          if (savedCoupon) {
            appliedCoupon.value = JSON.parse(savedCoupon)
          }
        }
        if (typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined') {
          const savedReceipt = window.sessionStorage.getItem('keras_last_order')
          if (savedReceipt) {
            lastOrderReceipt.value = JSON.parse(savedReceipt)
          }
        }
      } catch {
        // نادیده گرفتن خطای پارس در صورت دستکاری دیتای لوکال
      }
      isHydrated.value = true
    }

    try {
      onNuxtReady(hydrate)
    } catch {
      hydrate()
    }

    watch(
      items,
      (newItems) => {
        if (isHydrated.value) {
          try {
            if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
              window.localStorage.setItem('keras_cart_items', JSON.stringify(newItems))
            }
          } catch {
            // نادیده گرفتن محدودیت‌های لوکال‌استوریج
          }
        }
      },
      { deep: true },
    )

    watch(
      appliedCoupon,
      (newCoupon) => {
        if (isHydrated.value) {
          try {
            if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
              if (newCoupon) {
                window.localStorage.setItem('keras_cart_coupon', JSON.stringify(newCoupon))
              } else {
                window.localStorage.removeItem('keras_cart_coupon')
              }
            }
          } catch {
            // نادیده گرفتن محدودیت‌های استوریج
          }
        }
      },
      { deep: true },
    )
  }

  // ۲. گترها (Getters)
  const itemCount = computed(() => {
    return (items.value || []).reduce((total, item) => total + (item.quantity || 0), 0)
  })

  const subtotal = computed(() => {
    return items.value.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    )
  })

  const discountTotal = computed(() => {
    return items.value.reduce((total, item) => {
      if (item.compareAtPrice && item.compareAtPrice > item.price) {
        return total + (item.compareAtPrice - item.price) * item.quantity
      }
      return total
    }, 0)
  })

  const couponDiscount = computed(() => appliedCoupon.value?.discountAmount ?? 0)

  const combinedDiscountTotal = computed(() => discountTotal.value + couponDiscount.value)

  const freeShippingEnabled = computed(() => {
    return Boolean(settingsStore.settings.shipping.freeShippingEnabled)
  })

  const freeShippingThreshold = computed(() => {
    return settingsStore.settings.shipping.freeShippingThreshold ?? FREE_SHIPPING_THRESHOLD
  })

  const flatShippingFee = computed(() => {
    return settingsStore.settings.shipping.flatShippingFee ?? 65000
  })

  const amountNeededForFreeShipping = computed(() => {
    if (!freeShippingEnabled.value) return 0
    return Math.max(0, freeShippingThreshold.value - subtotal.value)
  })

  const isFreeShipping = computed(() => {
    if (subtotal.value <= 0) return false
    if (flatShippingFee.value === 0) return true
    return freeShippingEnabled.value && subtotal.value >= freeShippingThreshold.value
  })

  const freeShippingProgress = computed(() => {
    if (!freeShippingEnabled.value || subtotal.value <= 0 || freeShippingThreshold.value <= 0) return 0
    return Math.min(
      100,
      Math.round((subtotal.value / freeShippingThreshold.value) * 100),
    )
  })

  const shippingEstimate = computed(() => {
    if (subtotal.value <= 0) return 0
    return isFreeShipping.value ? 0 : flatShippingFee.value
  })

  const finalTotal = computed(() => {
    return Math.max(0, subtotal.value - couponDiscount.value + shippingEstimate.value)
  })

  const summary = computed((): CartSummary => {
    return {
      subtotal: subtotal.value,
      discountTotal: combinedDiscountTotal.value,
      shippingEstimate: shippingEstimate.value,
      finalTotal: finalTotal.value,
      freeShippingRemaining: amountNeededForFreeShipping.value,
    }
  })

  if (import.meta.client) {
    const revalidateAppliedCoupon = async () => {
      const current = appliedCoupon.value
      if (!current) return

      if (subtotal.value <= 0) {
        appliedCoupon.value = null
        return
      }

      if (current.minOrder && subtotal.value < current.minOrder) {
        appliedCoupon.value = null
        toast.warning('مبلغ سبد خرید کمتر از حداقل خرید کد تخفیف شد و کد تخفیف حذف گردید.')
        return
      }

      const seq = ++couponRevalidateSeq
      const code = current.code
      const currentSubtotal = subtotal.value

      try {
        const res = await $fetch<CouponValidationResponse>('/api/coupons/validate', {
          method: 'POST',
          body: {
            code,
            subtotal: currentSubtotal,
          },
        })

        if (seq !== couponRevalidateSeq || appliedCoupon.value?.code !== code) return

        if (!res.valid) {
          appliedCoupon.value = null
          toast.warning(res.message || 'کد تخفیف با مبلغ فعلی سبد خرید معتبر نیست و حذف شد.')
          return
        }

        appliedCoupon.value = {
          ...appliedCoupon.value,
          code: res.code,
          discountAmount: res.discountAmount,
          discountPercent: res.discountPercent ?? appliedCoupon.value.discountPercent,
        }
      } catch (err: unknown) {
        if (seq !== couponRevalidateSeq || appliedCoupon.value?.code !== code) return
        const status =
          (err as { statusCode?: number; status?: number })?.statusCode ??
          (err as { status?: number })?.status
        if (status && status >= 400 && status < 500) {
          appliedCoupon.value = null
          toast.warning(
            extractApiErrorMessage(err, 'کد تخفیف با مبلغ فعلی سبد خرید معتبر نیست و حذف شد.'),
          )
        }
      }
    }

    watch(
      [subtotal, isHydrated],
      ([newSubtotal, hydrated], [oldSubtotal, wasHydrated]) => {
        if (!hydrated || !appliedCoupon.value) return
        if (wasHydrated && newSubtotal === oldSubtotal) return

        if (newSubtotal <= 0) {
          cancelPendingCouponRevalidation()
          appliedCoupon.value = null
          return
        }

        if (appliedCoupon.value.minOrder && newSubtotal < appliedCoupon.value.minOrder) {
          cancelPendingCouponRevalidation()
          appliedCoupon.value = null
          toast.warning('مبلغ سبد خرید کمتر از حداقل خرید کد تخفیف شد و کد تخفیف حذف گردید.')
          return
        }

        if (couponRevalidateTimer) clearTimeout(couponRevalidateTimer)
        couponRevalidateTimer = setTimeout(() => {
          void revalidateAppliedCoupon()
        }, 250)
      },
    )
  }

  // ۳. اکشن‌ها (Actions)
  function openCart() {
    isOpen.value = true
  }

  function closeCart() {
    isOpen.value = false
  }

  function toggleCart() {
    isOpen.value = !isOpen.value
  }

  function addItem(
    newItem: Omit<CartItem, 'quantity' | 'id'>,
    quantity: number = 1,
  ) {
    const fallbackVariantKey = newItem.color ? `${newItem.size}-${newItem.color}` : newItem.size
    const compositeId = `${newItem.productId}-${newItem.variantId ?? fallbackVariantKey}`
    const variantSummary = newItem.color ? `سایز ${newItem.size} - ${newItem.color}` : `سایز ${newItem.size}`
    const existingIndex = items.value.findIndex(
      (item) => item.id === compositeId,
    )
    const settingMaxQty = settingsStore.settings.checkoutRules.maxItemQuantityPerCart ?? 5
    const availableStock =
      newItem.maxStock !== undefined && newItem.maxStock !== null
        ? newItem.maxStock
        : 10
    const maxStock = Math.min(availableStock, settingMaxQty)


    if (maxStock <= 0) {
      toast.warning(`متأسفانه موجودی این محصول به اتمام رسیده است.`)
      return
    }

    if (existingIndex > -1) {
      const existing = items.value[existingIndex]!
      if (existing.quantity + quantity > maxStock) {
        existing.quantity = maxStock
        toast.warning(
          `حداکثر موجودی قابل سفارش (${maxStock} عدد) در سبد شما قرار دارد.`,
        )
      } else {
        existing.quantity += quantity
        toast.success(
          `تعداد ${newItem.title} (${variantSummary}) به ${existing.quantity} افزایش یافت.`,
        )
      }
    } else {
      const addQty = Math.min(quantity, maxStock)
      items.value.push({
        ...newItem,
        id: compositeId,
        quantity: addQty,
      })
      toast.success(
        `${newItem.title} (${variantSummary}) به سبد خرید افزوده شد.`,
      )
    }

    // باز شدن دراور مینی‌کارت بلافاصله پس از افزودن کالا
    openCart()
  }

  function updateQuantity(id: string, delta: number) {
    const target = items.value.find((item) => item.id === id)
    if (!target) return

    const newQty = target.quantity + delta
    if (newQty <= 0) {
      removeItem(id)
      return
    }

    const settingMaxQty = settingsStore.settings.checkoutRules.maxItemQuantityPerCart ?? 5
    const maxAllowed = Math.min(target.maxStock, settingMaxQty)

    if (newQty > maxAllowed) {
      toast.warning(
        target.maxStock < settingMaxQty
          ? `متاسفانه موجودی انبار برای این کالا حداکثر ${target.maxStock} عدد است.`
          : `حداکثر تعداد مجاز برای خرید این کالا در هر سفارش ${settingMaxQty} عدد است.`,
      )
      return
    }

    target.quantity = newQty
  }

  function removeItem(id: string) {
    const target = items.value.find((item) => item.id === id)
    items.value = items.value.filter((item) => item.id !== id)
    if (target) {
      toast.info(`${target.title} از سبد خرید حذف شد.`)
    }
  }

  function applyCoupon(coupon: AppliedCoupon) {
    cancelPendingCouponRevalidation()
    appliedCoupon.value = coupon
    toast.success(`کد تخفیف «${coupon.code}» اعمال شد.`)
  }

  function removeCoupon() {
    cancelPendingCouponRevalidation()
    appliedCoupon.value = null
    toast.info('کد تخفیف حذف شد.')
  }

  function setShippingMethod(method: ShippingMethod) {
    selectedShippingMethod.value = method
  }

  function setLastOrderReceipt(receipt: OrderReceipt) {
    lastOrderReceipt.value = receipt
    if (import.meta.client) {
      try {
        sessionStorage.setItem('keras_last_order', JSON.stringify(receipt))
      } catch {
        // نادیده گرفتن خطا
      }
    }
  }

  function getLastOrderReceipt(): OrderReceipt | null {
    if (lastOrderReceipt.value) return lastOrderReceipt.value
    if (import.meta.client) {
      try {
        const saved = sessionStorage.getItem('keras_last_order')
        if (saved) {
          lastOrderReceipt.value = JSON.parse(saved)
          return lastOrderReceipt.value
        }
      } catch {
        // نادیده گرفتن خطا
      }
    }
    return null
  }

  function clearCart(options?: { silent?: boolean }) {
    cancelPendingCouponRevalidation()
    if (!isHydrated.value) {
      hasClearedBeforeHydrate = true
    }
    items.value = []
    appliedCoupon.value = null
    if (import.meta.client && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        window.localStorage.setItem('keras_cart_items', '[]')
        window.localStorage.removeItem('keras_cart_coupon')
      } catch {
        // نادیده گرفتن محدودیت‌های استوریج
      }
    }
    if (!options?.silent) {
      toast.info('سبد خرید شما خالی شد.')
    }
  }

  return {
    items,
    isOpen,
    isHydrated,
    itemCount,
    subtotal,
    discountTotal,
    couponDiscount,
    combinedDiscountTotal,
    appliedCoupon,
    selectedShippingMethod,
    lastOrderReceipt,
    freeShippingEnabled,
    freeShippingThreshold,
    flatShippingFee,
    amountNeededForFreeShipping,
    isFreeShipping,
    freeShippingProgress,
    shippingEstimate,
    finalTotal,
    summary,
    openCart,
    closeCart,
    toggleCart,
    addItem,
    updateQuantity,
    removeItem,
    applyCoupon,
    removeCoupon,
    setShippingMethod,
    setLastOrderReceipt,
    getLastOrderReceipt,
    clearCart,
  }
})

export default useCartStore
