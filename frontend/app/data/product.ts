// frontend/app/data/product.ts
import { siteConfig } from './site'
import { toFa, formatToman } from '~/utils/format'

export const DEFAULT_SWATCH_HEX = '#1C1917'

export interface ProductTrustBadgeItem {
  key: 'shipping' | 'returns' | 'quality'
  title: string
  description: string
}

export const getProductTrustBadges = (
  freeShippingThreshold: number = siteConfig.policies.freeShippingThreshold,
  returnPolicyDays: number = siteConfig.policies.returnPolicyDays,
): ProductTrustBadgeItem[] => [
  {
    key: 'shipping',
    title: 'ارسال سریع کشوری',
    description: `سفارش بالای ${formatToman(freeShippingThreshold)} رایگان`,
  },
  {
    key: 'returns',
    title: 'تعویض آسان سایز',
    description: `تا ${toFa(returnPolicyDays)} روز کاری`,
  },
  {
    key: 'quality',
    title: 'تضمین کیفیت و دوخت',
    description: 'کنترل کیفی پیش از ارسال',
  },
]

export const productContent = {
  seo: {
    titleFallback: 'محصول',
    fallbackDescription: 'خرید آنلاین پوشاک و اکسسوری باکیفیت در فروشگاه کراس',
  },
  badges: {
    inStock: 'موجود در انبار',
    outOfStock: 'ناموجود',
  },
  actions: {
    addToCart: 'افزودن به سبد خرید',
    selectSizePrompt: 'انتخاب سایز الزامی است',
    wishlistAdd: 'افزودن به علاقه‌مندی‌ها',
    wishlistRemove: 'حذف از علاقه‌مندی‌ها',
  },
  variants: {
    colorLabel: 'رنگ',
    sizeLabel: 'سایز',
    sizeGuideLabel: 'راهنمای سایز',
    outOfStockColorSuffix: '(ناموجود)',
    selectColorPrompt: 'انتخاب رنگ',
    sizeOutOfStockToast: 'متأسفانه موجودی این رنگ و سایز به اتمام رسیده است.',
    quickAddSizeLabel: 'انتخاب سریع سایز:',
    moreColorsPrefix: '+',
  },
  tabs: {
    seasonMap: {
      'fall-1405': 'پاییزه و خنک / استایل روزمره و کژوال',
      'winter-1405': 'زمستانه و گرم / استایل چندلایه و روزمره',
      'spring-1406': 'بهاره و معتدل / روزمره، کاری و مهمانی',
      'summer-1405': 'تابستانه و خنک / گردش و استفاده روزمره',
    } as Record<string, string>,
    fallbackSeason: 'چهارفصل / روزمره و نیمه‌رسمی',
    fallbackFitNote: 'قواره استاندارد و خوش‌فرم برای استفاده راحت روزمره',
    fallbackCare:
      'شست‌وشوی دستی با آب سرد ۳۰ درجه با شوینده ملایم، عدم استفاده از سفیدکننده، اتوکشی در دمای پایین.',
    highlights: [
      'بافت باکیفیت، لطیف و تنفس‌پذیر برای استفاده روزمره',
      'دوخت تمیز و ایستایی خوش‌فرم روی اندام',
      'تنوع سایز دقیق با جدول اندازه‌گیری استاندارد',
      'کنترل کیفی کامل پیش از ارسال مرسوله',
      'مقاومت بالا در برابر پرزدهی و تغییر رنگ پس از شست‌وشو',
    ],
    articleTitle: 'طراحی کاربردی، دوخت تمیز و راحتی روزمره',
    articleSubtitle: 'بررسی جزئیات جنس پارچه و تنخور محصول در فروشگاه کراس',
    articleSecondParagraph:
      'این محصول با تمرکز بر ایستایی خوش‌فرم، لطافت پارچه و آزادی حرکت برای استفاده روزمره، محیط کار و موقعیت‌های نیمه‌رسمی انتخاب شده است. لطفاً پیش از انتخاب سایز، جدول ابعاد محصول را بررسی نمایید.',
    stylingAsideTitle: 'پیشنهاد استایلینگ کراس',
    stylingAsideBody:
      'برای ایجاد بهترین هارمونی استایل، می‌توانید این محصول را با شال‌ها و اکسسوری‌های فروشگاه کراس ست کنید.',
    stylingAsideCta: 'مشاهده محصولات مکمل',
    careInstructions: [
      {
        title: 'دمای شست‌وشو',
        desc: 'حداکثر ۳۰ درجه سانتی‌گراد با دور ملایم ماشین لباس‌شویی.',
      },
      {
        title: 'شوینده ملایم',
        desc: 'از شوینده‌های بدون آنزیم قوی و بدون سفیدکننده استفاده نمایید.',
      },
      {
        title: 'خشک‌کردن طبیعی',
        desc: 'پهن کردن در سایه؛ از خشک‌کن حرارتی داغ استفاده نکنید.',
      },
      {
        title: 'اتوکشی اصولی',
        desc: 'در دمای ملایم و ترجیحاً از پشت لباس یا با بخار غیرمستقیم اتو کنید.',
      },
    ],
  },
  related: {
    eyebrow: 'پیشنهاد فروشگاه',
    title: 'تکمیل استایل با محصولات مکمل',
    subtitle: 'آیتم‌های هماهنگ فروشگاه برای ساخت یک استایل کامل و روزمره',
  },
  reviews: {
    defaultReplyAuthor: 'پاسخ پشتیبانی کراس',
  },
} as const
