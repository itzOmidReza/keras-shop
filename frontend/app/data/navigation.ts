// frontend/app/data/navigation.ts
export interface HeaderNavChild {
  label: string
  href: string
}

export interface HeaderNavItem {
  label: string
  href: string
  badge?: string
  children?: readonly HeaderNavChild[]
}

export const headerNav: readonly HeaderNavItem[] = [
  { label: 'جدیدترین‌ها', href: '/shop?sort=newest' },
  {
    label: 'پوشاک',
    href: '/shop?division=apparel',
    children: [
      { label: 'همه پوشاک', href: '/shop?division=apparel' },
      { label: 'پالتو و کاپشن', href: '/shop?category=coats-jackets' },
      { label: 'بافت و پلیور', href: '/shop?category=knitwear' },
      { label: 'شومیز و پیراهن', href: '/shop?category=shirts-blouses' },
      { label: 'شلوار', href: '/shop?category=pants' },
      { label: 'تیشرت و تاپ', href: '/shop?category=tops' },
    ],
  },
  {
    label: 'اکسسوری',
    href: '/shop?division=accessories',
    children: [
      { label: 'همه اکسسوری‌ها', href: '/shop?division=accessories' },
      { label: 'اسکارف و شال', href: '/shop?category=scarves' },
      { label: 'دستمال سر', href: '/shop?category=bandanas' },
      { label: 'اکسسوری مو', href: '/shop?category=hair-accessories' },
    ],
  },
  { label: 'تخفیف‌های ویژه', href: '/shop?badge=sale', badge: 'حراج' },
  { label: 'راهنمای سایز', href: '/size-guide' },
  { label: 'مجله استایل', href: '/journal' },
]

export const mobileNavItems = [
  { label: 'جدیدترین‌ها', href: '/shop?sort=newest', badge: 'جدید' },
  { label: 'همه پوشاک', href: '/shop?division=apparel', badge: null },
  { label: 'پالتو و کاپشن', href: '/shop?category=coats-jackets', badge: null },
  { label: 'بافت، شومیز و شلوار', href: '/shop?category=shirts-blouses', badge: null },
  { label: 'اکسسوری و اسکارف', href: '/shop?division=accessories', badge: null },
  { label: 'تخفیف‌های ویژه', href: '/shop?badge=sale', badge: 'حراج' },
  { label: 'همه محصولات فروشگاه', href: '/shop', badge: null },
  { label: 'راهنمای سایز', href: '/size-guide', badge: null },
  { label: 'مجله استایل', href: '/journal', badge: null },
] as const

export const footerSections = {
  shop: {
    title: 'دسته‌بندی و کالکشن‌ها',
    links: [
      { label: 'تمام محصولات', href: '/shop' },
      { label: 'کالکشن پاییز ۱۴۰۵ (جدید)', href: '/shop?season=fall-1405' },
      { label: 'پوشاک چهارفصل', href: '/shop?division=apparel' },
      { label: 'شومیز و پیراهن', href: '/shop?category=shirts-blouses' },
      { label: 'بافت و پلیور', href: '/shop?category=knitwear' },
      { label: 'پالتو و بارانی', href: '/shop?category=coats-jackets' },
      { label: 'اکسسوری و اسکارف', href: '/shop?division=accessories' },
      { label: 'حراج فصل', href: '/shop?badge=sale' },
    ],
  },
  services: {
    title: 'خدمات و پشتیبانی',
    links: [
      { label: 'راهنمای اندازه‌گیری سایز', href: '/size-guide' },
      { label: 'پیگیری سفارش‌ها', href: '/tracking' },
      { label: 'رویه بازگشت و تعویض ۷ روزه', href: '/returns' },
      { label: 'پرسش‌های متداول', href: '/faq' },
      { label: 'تماس با ما', href: '/contact' },
    ],
  },
  brand: {
    title: 'برند کراس',
    links: [
      { label: 'داستان کراس', href: '/about' },
      { label: 'تست شفافیت و کیفیت الیاف', href: '/fabric-standards' },
      { label: 'ژورنال و مقالات استایل', href: '/journal' },
      { label: 'فرصت‌های شغلی', href: '/careers' },
    ],
  },
} as const
