// frontend/app/data/site.ts

export interface SiteConfig {
  name: string
  enName: string
  fullName: string
  storeSubtitle: string
  url: string
  logo: string
  logoAlt: string
  slogan: string
  subSlogan: string
  footerSummary: string
  copyright: string
  invoiceTitle: string
  invoiceSubtitle: string
  contact: {
    phone: string
    phoneRaw: string
    supportHours: string
    email: string
    address: string
    postalCode: string
    replySla: string
  }
  socials: {
    instagram: string
    telegram: string
  }
  policies: {
    freeShippingThreshold: number
    returnPolicyDays: number
    standardShippingFee: number
    expressShippingFee: number
    refundWindow: string
  }
  seo: {
    siteName: string
    defaultTitle: string
    defaultDescription: string
    organizationAlternateName: string
    organizationDescription: string
    webSiteName: string
    webSiteDescription: string
  }
}

export const siteConfig: SiteConfig = {
  name: 'کراس',
  enName: 'Keras',
  fullName: 'فروشگاه آنلاین پوشاک کراس',
  storeSubtitle: 'فروشگاه آنلاین پوشاک',
  url: 'https://kerass.ir',
  logo: '/logo.jpg',
  logoAlt: 'لوگوی فروشگاه پوشاک کراس',
  slogan: 'انتخاب‌های تازه برای استایل روزمره و شیک',
  subSlogan: 'فروشگاه آنلاین پوشاک و اکسسوری',
  footerSummary:
    'مجموعه‌ای دست‌چین از لباس‌های روزمره، فصلی و اکسسوری، راهنمای دقیق سایزبندی و ارسال سریع کشوری.',
  copyright: '© تمامی حقوق متعلق به فروشگاه آنلاین کراس است.',
  invoiceTitle: 'فروشگاه آنلاین پوشاک کراس (KERAS)',
  invoiceSubtitle: 'صورت‌حساب فروش کالا و خدمات الکترونیکی',
  contact: {
    phone: '۰۲۱-۸۸۸۸۴۴۲۲',
    phoneRaw: '02188884422',
    supportHours: 'شنبه تا پنج‌شنبه: ۹ الی ۱۸',
    email: 'care@kerass.ir',
    address: 'تهران، جردن، خیابان سعیدی، پلاک ۲۴',
    postalCode: '۱۹۶۵۹۴۳۲۱۱',
    replySla: 'پاسخگویی در ساعات کاری اداری',
  },
  socials: {
    instagram: 'https://instagram.com/keras.brand',
    telegram: 'https://t.me/kerasbrand',
  },
  policies: {
    freeShippingThreshold: 1500000,
    returnPolicyDays: 7,
    standardShippingFee: 65000,
    expressShippingFee: 120000,
    refundWindow: '۲۴ الی ۴۸ ساعت کاری',
  },
  seo: {
    siteName: 'کراس | Keras',
    defaultTitle: 'کراس | فروشگاه آنلاین پوشاک و اکسسوری',
    defaultDescription:
      'فروشگاه آنلاین پوشاک کراس؛ خرید اینترنتی کت، مانتو، بافت، شومیز، شلوار و اکسسوری با کیفیت بالا، راهنمای سایزبندی دقیق و ارسال سریع کشوری.',
    organizationAlternateName: 'Keras Collection',
    organizationDescription:
      'فروشگاه آنلاین پوشاک و اکسسوری کراس؛ خرید اینترنتی لباس‌های روزمره و فصلی با کیفیت بالا و ارسال سریع',
    webSiteName: 'فروشگاه اینترنتی پوشاک کراس',
    webSiteDescription:
      'خرید آنلاین انواع کت، مانتو، بافت، شومیز، شلوار و اکسسوری در فروشگاه پوشاک کراس',
  },
}

export const FREE_SHIPPING_THRESHOLD = siteConfig.policies.freeShippingThreshold
