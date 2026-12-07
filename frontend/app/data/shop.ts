// frontend/app/data/shop.ts
import { siteConfig } from './site'

export interface SortOptionItem {
  value: string
  label: string
}

export const shopContent = {
  seo: {
    title: `فروشگاه پوشاک و اکسسوری | ${siteConfig.name}`,
    description:
      'کاتالوگ آنلاین پوشاک روزمره، پالتو، کت، بافت، شومیز، شلوار و اکسسوری در فروشگاه اینترنتی کراس با ارسال سریع.',
    canonicalPath: '/shop',
  },
  header: {
    badge: `کاتالوگ آنلاین ${siteConfig.name}`,
    title: 'فروشگاه پوشاک و اکسسوری',
    subtitle:
      'مجموعه منتخب کت، مانتو، شومیز، بافت، شلوار و اکسسوری‌های روزمره با تنوع سایز و کنترل کیفیت پیش از ارسال.',
    totalPrefix: 'نمایش',
    totalSuffix: 'کالا در فروشگاه',
  },
  sortOptions: [
    { value: 'bestseller', label: 'محبوب‌ترین' },
    { value: 'newest', label: 'جدیدترین‌ها' },
    { value: 'price_asc', label: 'ارزان‌ترین' },
    { value: 'price_desc', label: 'گران‌ترین' },
  ] satisfies SortOptionItem[],
  emptyState: {
    title: 'محصولی با فیلترهای انتخابی یافت نشد',
    description:
      'ترکیب فیلترهای اعمال شده نتیجه‌ای در بر نداشت. می‌توانید فیلترها را حذف کرده یا محدوده قیمت را تغییر دهید.',
    resetLabel: 'پاک کردن همه فیلترها',
  },
  filters: {
    colorTitle: 'رنگ‌بندی',
    colorChipPrefix: 'رنگ:',
  },
} as const
