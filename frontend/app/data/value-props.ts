// frontend/app/data/value-props.ts
import { siteConfig } from './site'

export const FREE_SHIPPING_THRESHOLD = siteConfig.policies.freeShippingThreshold

export const announcementBar = {
  text: 'ارسال سریع با پست پیشتاز به سراسر کشور',
  highlight: `ضمانت تعویض تا ${siteConfig.policies.returnPolicyDays === 7 ? '۷' : siteConfig.policies.returnPolicyDays} روز کاری`,
} as const

export interface BrandPerkItem {
  icon: 'Truck' | 'RotateCcw' | 'ShieldCheck' | 'Sparkles'
  title: string
  description: string
}

export const brandPerks: readonly BrandPerkItem[] = [
  {
    icon: 'Truck',
    title: 'ارسال سریع کشوری',
    description: 'ارسال امن با پست پیشتاز',
  },
  {
    icon: 'RotateCcw',
    title: 'تعویض آسان سایز',
    description: 'تا ۷ روز کاری بدون دغدغه',
  },
  {
    icon: 'ShieldCheck',
    title: 'تضمین کیفیت و دوخت',
    description: 'کنترل کیفی پیش از ارسال',
  },
  {
    icon: 'Sparkles',
    title: 'انتخاب‌های تازه هر هفته',
    description: 'پوشاک روزمره، فصلی و اکسسوری',
  },
]
