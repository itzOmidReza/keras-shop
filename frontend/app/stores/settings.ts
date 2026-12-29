// app/stores/settings.ts
import { defineStore } from 'pinia'
import type { SiteSettings } from '~/types/domain'
import { extractApiErrorMessage } from '~/utils/apiError'
import { toast } from 'vue-sonner'
import { announcementBar, homeContent, siteConfig } from '~/data'

export const defaultSiteSettings: SiteSettings = {
  branding: {
    brandNameFa: siteConfig.name,
    brandNameEn: siteConfig.enName,
    tagline: siteConfig.slogan,
    subTagline: siteConfig.subSlogan,
    logoUrl: siteConfig.logo,
    faviconUrl: '/favicon/favicon.ico',
    metaDescription: siteConfig.seo.defaultDescription,
  },
  contact: {
    supportPhone: siteConfig.contact.phone,
    supportPhoneRaw: siteConfig.contact.phoneRaw,
    inquiryMobile: '09120000000',
    whatsappNumber: '09120000000',
    officialEmail: siteConfig.contact.email,
    atelierAddress: siteConfig.contact.address,
    workingHours: siteConfig.contact.supportHours,
  },
  shipping: {
    freeShippingEnabled: false,
    freeShippingThreshold: siteConfig.policies.freeShippingThreshold,
    flatShippingFee: siteConfig.policies.standardShippingFee,
    estimatedDispatchText: 'ارسال ۲ تا ۴ روز کاری با پست پیشتاز',
    announcementBarText: '',
    announcementBarHighlight: announcementBar.highlight,
    announcementBarVisible: true,
  },
  checkoutRules: {
    minCartTotal: 100000,
    maxItemQuantityPerCart: 5,
    reservationTimeoutMinutes: 15,
    returnPolicyDays: siteConfig.policies.returnPolicyDays,
    holidayModeEnabled: false,
    holidayNoticeText: 'فروشگاه موقتاً به دلیل تعطیلات ارسال سفارشات را متوقف کرده است.',
  },
  social: {
    instagram: siteConfig.socials.instagram,
    telegram: siteConfig.socials.telegram,
    pinterest: 'https://pinterest.com/kerasbrand',
    youtube: 'https://youtube.com/@kerasbrand',
  },
  integrations: {
    googleAnalyticsId: 'G-KERAS2026',
    googleTagManagerId: 'GTM-KERAS01',
    enamadCode: '12345678',
    samandehiCode: '87654321',
    smsProviderSender: '30007788',
    smsProviderBalance: 125000,
  },
  homeHero: {
    ...homeContent.hero,
  },
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<SiteSettings>(JSON.parse(JSON.stringify(defaultSiteSettings)))
  const isLoading = ref(false)
  const isSaving = ref(false)
  const isHydrated = ref(false)
  const error = ref<string | null>(null)

  // بازیابی اولیه‌ در کلاینت برای اطمینان از به‌روز بودن متغیرها
  if (import.meta.client) {
    onNuxtReady(() => {
      fetchSettings().catch(() => {})
      isHydrated.value = true
    })
  }

  async function fetchSettings() {
    isLoading.value = true
    error.value = null
    try {
      const data = await $fetch<SiteSettings>('/api/settings')
      if (data) {
        settings.value = {
          ...defaultSiteSettings,
          ...data,
          shipping: {
            ...defaultSiteSettings.shipping,
            ...(data.shipping || {}),
            freeShippingEnabled: Boolean(data.shipping?.freeShippingEnabled),
          },
          homeHero: data.homeHero ?? JSON.parse(JSON.stringify(defaultSiteSettings.homeHero)),
        }
      }
      return data
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'خطا در دریافت تنظیمات فروشگاه')
      return null
    } finally {
      isLoading.value = false
    }
  }

  async function updateSettings(updated: Partial<SiteSettings>) {
    isSaving.value = true
    error.value = null
    try {
      const authStore = useAuthStore()
      const data = await $fetch<SiteSettings>('/api/settings', {
        method: 'PUT',
        headers: authStore.getAuthHeaders(),
        body: updated,
      })
      if (data) {
        settings.value = data
        toast.success('تنظیمات فروشگاه با موفقیت ذخیره شد.')
      }
      return data
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, 'خطا در ذخیره تنظیمات')
      error.value = msg
      toast.error(msg)
      throw err
    } finally {
      isSaving.value = false
    }
  }

  async function resetSettings() {
    isSaving.value = true
    try {
      const authStore = useAuthStore()
      const data = await $fetch<SiteSettings>('/api/settings', {
        method: 'PUT',
        headers: authStore.getAuthHeaders(),
        body: JSON.parse(JSON.stringify(defaultSiteSettings)),
      })
      if (data) {
        settings.value = data
        toast.success('تنظیمات به مقادیر پیش‌فرض بازگردانی شدند.')
      }
      return data
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در بازگردانی تنظیمات.'))
      throw err
    } finally {
      isSaving.value = false
    }
  }

  async function fetchShippingSettings() {
    try {
      const data = await $fetch<{
        shippingCost: number
        freeShippingEnabled: boolean
        freeShippingThreshold: number
      }>('/api/settings/shipping')
      if (data) {
        settings.value = {
          ...settings.value,
          shipping: {
            ...settings.value.shipping,
            flatShippingFee: data.shippingCost,
            freeShippingEnabled: Boolean(data.freeShippingEnabled),
            freeShippingThreshold: data.freeShippingThreshold,
          },
        }
      }
      return data
    } catch (err: unknown) {
      error.value = extractApiErrorMessage(err, 'خطا در دریافت تنظیمات هزینه ارسال')
      return null
    }
  }

  async function updateShippingSettings(payload: {
    shippingCost: number
    freeShippingEnabled: boolean
    freeShippingThreshold: number
  }) {
    isSaving.value = true
    error.value = null
    try {
      const authStore = useAuthStore()
      const data = await $fetch<{
        shippingCost: number
        freeShippingEnabled: boolean
        freeShippingThreshold: number
      }>('/api/admin/settings/shipping', {
        method: 'PATCH',
        headers: authStore.getAuthHeaders(),
        body: payload,
      })
      if (data) {
        settings.value = {
          ...settings.value,
          shipping: {
            ...settings.value.shipping,
            flatShippingFee: data.shippingCost,
            freeShippingEnabled: Boolean(data.freeShippingEnabled),
            freeShippingThreshold: data.freeShippingThreshold,
          },
        }
        toast.success('تنظیمات هزینه ارسال با موفقیت ذخیره شد.')
      }
      return data
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, 'خطا در ذخیره تنظیمات هزینه ارسال')
      error.value = msg
      toast.error(msg)
      throw err
    } finally {
      isSaving.value = false
    }
  }

  return {
    settings,
    isLoading,
    isSaving,
    isHydrated,
    error,
    fetchSettings,
    fetchShippingSettings,
    updateSettings,
    updateShippingSettings,
    resetSettings,
  }
})

export default useSettingsStore
