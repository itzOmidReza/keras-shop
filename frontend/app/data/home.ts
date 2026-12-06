// frontend/app/data/home.ts
import { siteConfig } from './site'
import { announcementBar, brandPerks } from './value-props'

export interface HomeHeroContent {
  badgeText: string
  titlePrefix: string
  titleHighlight: string
  titleSuffix: string
  description: string
  primaryCtaText: string
  primaryCtaLink: string
  secondaryCtaText: string
  secondaryCtaLink: string
  bottomBadgeText: string
  imageUrl: string
  imageAlt: string
  imageBadgeLabel: string
  imageBadgeValue: string
}

export interface BentoCardContent {
  id: string
  title: string
  subtitle: string
  ctaText: string
  href: string
  image: string
  bgClass: string
}

export interface SeasonalCardContent {
  id: string
  seasonLabel: string
  title: string
  description: string
  badge: string
  href: string
  image: string
}

export const homeContent = {
  seo: {
    title: siteConfig.seo.defaultTitle,
    description: siteConfig.seo.defaultDescription,
  },
  announcement: announcementBar,
  valueProps: brandPerks,
  hero: {
    badgeText: 'کلکسیون جدید فصل • ارسال سریع سراسر کشور',
    titlePrefix: 'استایل روزمره و شیک',
    titleHighlight: 'با انتخاب‌های تازه',
    titleSuffix: siteConfig.name,
    description:
      'مجموعه‌ای دست‌چین از کت، مانتو، بافت، شومیز و اکسسوری با دوخت تمیز و پارچه‌های باکیفیت برای استایل روزمره و چهارفصل.',
    primaryCtaText: 'مشاهده جدیدترین‌ها',
    primaryCtaLink: '/shop?sort=newest',
    secondaryCtaText: 'مشاهده پوشاک',
    secondaryCtaLink: '/shop?division=apparel',
    bottomBadgeText: 'تضمین کیفیت دوخت و پارچه • تعویض آسان سایز تا ۷ روز کاری',
    imageUrl: '/images/hero.JPG',
    imageAlt: 'استایل پاییزه با کت کوتاه، بلوز دانتل و کیف دوشی کرم از فروشگاه پوشاک کراس',
    imageBadgeLabel: 'انتخاب فصل',
    imageBadgeValue: 'کت کوتاه و استایل روزمره کراس',
  } satisfies HomeHeroContent,
  brandMarquee: {
    heading: 'برندها و سبک‌های منتخب فروشگاه',
    defaultBrands: [
      { id: 'toteme', slug: 'toteme', name: 'TOTÊME' },
      { id: 'massimo-dutti', slug: 'massimo-dutti', name: 'MASSIMO DUTTI' },
      { id: 'cos', slug: 'cos', name: 'COS' },
      { id: 'zara', slug: 'zara', name: 'ZARA' },
      { id: 'mango', slug: 'mango', name: 'MANGO' },
      { id: 'keras-atelier', slug: 'keras-atelier', name: 'KERAS COLLECTION' },
    ],
  },
  bentoCategories: {
    badge: 'دسته‌بندی‌های منتخب فروشگاه',
    title: 'خرید بر اساس دسته‌بندی پوشاک و اکسسوری',
    viewAllLabel: 'مشاهده تمامی محصولات',
    featuredCard: {
      badge: 'کلکسیون جدید فصل',
      title: 'پوشاک روزمره و فصلی',
      description:
        'کت و بارانی، شومیزهای سبک، بافت و شلوارهای خوش‌فرم برای استفاده روزمره و استایل چهارفصل.',
      ctaText: 'مشاهده همه پوشاک',
      href: '/shop?division=apparel',
      image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=80',
      alt: 'پوشاک روزمره و فصلی فروشگاه کراس',
    },
    smallCards: [
      {
        id: 'shirts-blouses',
        title: 'پیراهن و شومیز',
        subtitle: 'لینن و کتان سبک',
        ctaText: 'خرید شومیز',
        href: '/shop?category=shirts-blouses',
        image: 'https://images.unsplash.com/photo-1598554747436-c9293d6a588f?auto=format&fit=crop&w=600&q=80',
        bgClass: 'bg-sand/30 border-sand/70',
      },
      {
        id: 'knitwear',
        title: 'بافت و پلیور',
        subtitle: 'گرم، لطیف و روزمره',
        ctaText: 'مشاهده بافت‌ها',
        href: '/shop?category=knitwear',
        image: 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=600&q=80',
        bgClass: 'bg-paper border-sand/80',
      },
      {
        id: 'scarves',
        title: 'اسکارف و دستمال سر',
        subtitle: 'شال، روسری و طرح‌های منتخب',
        ctaText: 'خرید اسکارف',
        href: '/shop?category=scarves',
        image: 'https://images.unsplash.com/photo-1520903920243-00d872a2d1c9?auto=format&fit=crop&w=600&q=80',
        bgClass: 'bg-sand/20 border-sand/60',
      },
      {
        id: 'hair-accessories',
        title: 'اکسسوری‌های مو',
        subtitle: 'اسکرانچی و گیره مو',
        ctaText: 'مشاهده اکسسوری مو',
        href: '/shop?category=hair-accessories',
        image: 'https://images.unsplash.com/photo-1606760227091-3dd870d97f1d?auto=format&fit=crop&w=600&q=80',
        bgClass: 'bg-rose/5 border-rose/20',
      },
    ] satisfies BentoCardContent[],
  },
  seasonalShowcase: {
    badge: 'پیشنهادهای فصلی فروشگاه',
    title: 'انتخاب پوشاک بر اساس فصل و کاربرد',
    subtitle:
      'تنوعی از پوشاک پاییزی، بافت‌های گرم زمستانی، لباس‌های خنک چهارفصل و اکسسوری‌های روزمره با ارسال سریع.',
    ctaLabel: 'مشاهده محصولات',
    items: [
      {
        id: 'fall-1405',
        seasonLabel: 'پاییز و زمستان',
        title: 'استایل پاییز و زمستان: کت، بارانی و پالتو',
        description:
          'کت‌های کوتاه و پالتوهای گرم در کنار شومیز و بارانی‌های خوش‌فرم برای روزهای خنک.',
        badge: 'منتخب فصل',
        href: '/shop?season=fall-1405',
        image: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=800&q=80',
      },
      {
        id: 'winter-1405',
        seasonLabel: 'بافت و هوای سرد',
        title: 'بافت، پلیور و کاپشن‌های روزمره',
        description: 'پلیورهای نرم و گرم، بافت‌های راحت و کاپشن‌های سبک برای هوای سرد.',
        badge: 'گرم و راحت',
        href: '/shop?season=winter-1405',
        image: 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=800&q=80',
      },
      {
        id: 'spring-1406',
        seasonLabel: 'پوشاک روزمره و کژوال',
        title: 'پوشاک روزمره و کژوال با پارچه‌های سبک',
        description: 'شومیزهای نخی، تیشرت و شلوارهای راحت برای استایل روزمره در تمام طول سال.',
        badge: 'چهارفصل',
        href: '/shop?season=spring-1406',
        image: 'https://images.unsplash.com/photo-1509551388413-e18d0ac5d495?auto=format&fit=crop&w=800&q=80',
      },
      {
        id: 'accessories-capsule',
        seasonLabel: 'اکسسوری و شال',
        title: 'اکسسوری، شال و دستمال سر برای تکمیل استایل',
        description: 'اسکارف، شال، دستمال سر و اکسسوری مو برای کامل کردن تیپ روزمره و مهمانی.',
        badge: 'تنوع بالا',
        href: '/shop?division=accessories',
        image: 'https://images.unsplash.com/photo-1601924994987-69e26d50dc26?auto=format&fit=crop&w=800&q=80',
      },
    ] satisfies SeasonalCardContent[],
  },
  carousels: {
    flashDeals: {
      badge: 'تخفیف‌های محدود فروشگاه',
      title: 'پیشنهادهای ویژه و حراج فصل',
      timerLabel: 'زمان باقی‌مانده:',
      viewAllLabel: 'مشاهده همه حراجی‌ها',
    },
    accessories: {
      badge: 'ریزجزئیات استایل',
      title: 'اکسسوری، شال و دستمال سر',
      subtitle:
        'مجموعه شال، اسکارف، دستمال سر و اکسسوری مو برای کامل کردن استایل روزمره و مهمانی',
      viewAllLabel: 'مشاهده همه اکسسوری‌ها',
    },
    trending: {
      badge: 'پرطرفدارترین‌های این فصل',
      title: 'محصولات پرفروش و محبوب',
      tabs: [
        { id: 'all', label: 'همه ترندها' },
        { id: 'shirts-blouses', label: 'شومیز و پیراهن' },
        { id: 'knitwear', label: 'بافت و پلیور' },
        { id: 'accessories', label: 'اکسسوری و شال' },
      ] as const,
    },
  },
  shopTheLook: {
    badge: 'پیشنهاد ست لباس',
    title: 'خرید ست کامل (Shop The Look)',
    subtitle: 'ترکیب‌های آماده پوشاک و اکسسوری با ۱۰٪ تخفیف ویژه خرید یکجا',
  },
  journalSection: {
    badge: 'مجله استایل و پوشاک کراس',
    title: 'راهنمای انتخاب لباس و نگهداری از پارچه',
    description:
      'نکات کاربردی برای ست کردن لباس‌های روزمره، انتخاب سایز مناسب و شست‌وشوی اصولی پارچه‌ها.',
    viewAllLabel: 'مشاهده همه مقالات مجله',
  },
}

// صادرات سازگار به عقب برای ارجاعات قدیمی
export const heroContent = {
  badge: homeContent.hero.badgeText,
  title: `${homeContent.hero.titlePrefix} ${homeContent.hero.titleHighlight} ${homeContent.hero.titleSuffix}`,
  subtitle: homeContent.hero.description,
  primaryCta: { label: homeContent.hero.primaryCtaText, href: homeContent.hero.primaryCtaLink },
  secondaryCta: { label: homeContent.hero.secondaryCtaText, href: homeContent.hero.secondaryCtaLink },
} as const
