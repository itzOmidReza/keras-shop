// app/stores/settings.ts
import { defineStore } from 'pinia'
import type { SiteSettings } from '~/types/domain'
import { extractApiErrorMessage } from '~/utils/apiError'
import { toast } from 'vue-sonner'

export const defaultSiteSettings: SiteSettings = {
  branding: {
    brandNameFa: 'کراس',
    brandNameEn: 'Keras',
    tagline: 'انتخاب‌های تازه برای استایل روزمره و شیک',
    subTagline: 'فروشگاه آنلاین پوشاک و اکسسوری',
    logoUrl: '/logo.svg',
    faviconUrl: '/favicon.ico',
    metaDescription: 'پوشاک تخصصی زنانه کراس - بافت‌های بدون درز، راحتی و آزادی حرکت',
  },
  contact: {
    supportPhone: '۰۲۱-۸۸۸۸۴۴۲۲',
    supportPhoneRaw: '02188884422',
    inquiryMobile: '09120000000',
    whatsappNumber: '09120000000',
    officialEmail: 'care@kerass.ir',
    atelierAddress: 'تهران، جردن، خیابان سعیدی، پلاک ۲۴',
    workingHours: 'شنبه تا پنج‌شنبه: ۹ الی ۱۸',
  },
  shipping: {
    freeShippingThreshold: 1500000,
    flatShippingFee: 65000,
    estimatedDispatchText: 'ارسال ۲ تا ۴ روز کاری با پست پیشتاز و تیپاکس',
    announcementBarText: 'ارسال رایگان برای تمام سفارش‌های بالای ۱٫۵۰۰٫۰۰۰ تومان',
    announcementBarHighlight: 'ضمانت تعویض تا ۷ روز کاری',
    announcementBarVisible: true,
  },
  checkoutRules: {
    minCartTotal: 100000,
    maxItemQuantityPerCart: 5,
    reservationTimeoutMinutes: 15,
    returnPolicyDays: 7,
    holidayModeEnabled: false,
    holidayNoticeText: 'فروشگاه موقتاً به دلیل تعطیلات ارسال سفارشات را متوقف کرده است.',
  },
  social: {
    instagram: 'https://instagram.com/keras.brand',
    telegram: 'https://t.me/kerasbrand',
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
    badgeText: 'کلکسیون جدید فصل • ارسال سریع سراسر کشور',
    titlePrefix: 'استایل روزمره و شیک',
    titleHighlight: 'با انتخاب‌های تازه',
    titleSuffix: 'کراس',
    description: 'مجموعه‌ای دست‌چین از کت، مانتو، بافت، شومیز و اکسسوری با دوخت تمیز و پارچه‌های باکیفیت برای استایل روزمره و چهارفصل.',
    primaryCtaText: 'مشاهده جدیدترین‌ها',
    primaryCtaLink: '/shop?sort=newest',
    secondaryCtaText: 'مشاهده پوشاک',
    secondaryCtaLink: '/shop?division=apparel',
    bottomBadgeText: 'تضمین کیفیت دوخت و پارچه • تعویض آسان سایز تا ۷ روز کاری',
    imageUrl: '/images/hero.JPG',
    imageAlt: 'استایل پاییزه با کت کوتاه، بلوز دانتل و کیف دوشی کرم از فروشگاه پوشاک کراس',
    imageBadgeLabel: 'انتخاب فصل',
    imageBadgeValue: 'کت کوتاه و استایل روزمره کراس',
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

  return {
    settings,
    isLoading,
    isSaving,
    isHydrated,
    error,
    fetchSettings,
    updateSettings,
    resetSettings,
  }
})

export default useSettingsStore
