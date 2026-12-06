// frontend/app/data/checkout.ts
import { siteConfig } from './site'

export const checkoutContent = {
  cart: {
    seoTitle: `سبد خرید | ${siteConfig.name}`,
    seoDescription: `مدیریت و تسویه اقلام افزوده شده به سبد خرید ${siteConfig.fullName}`,
    title: 'سبد خرید شما',
    subtitle: `بررسی نهایی، تغییر تعداد و اعمال کدهای تخفیف در فروشگاه ${siteConfig.name}`,
    continueShoppingLabel: 'ادامه خرید از فروشگاه',
    emptyTitle: 'سبد خرید شما در حال حاضر خالی است',
    emptyPageSubtitle: `جدیدترین پوشاک روزمره، فصلی و اکسسوری‌های فروشگاه ${siteConfig.name} را مشاهده کنید و استایل دلخواه خود را بسازید.`,
    emptyDrawerSubtitle: `پوشاک روزمره، فصلی و اکسسوری‌های فروشگاه ${siteConfig.name} را متناسب با سایز و سلیقه خود انتخاب کنید.`,
    emptyCtaLabel: 'مشاهده کاتالوگ فروشگاه',
    drawerTitle: 'سبد خرید',
    clearLabel: 'خالی کردن سبد',
    clearFullLabel: 'خالی کردن کل سبد',
    freeShippingAchieved: 'تبریک! سفارش شما مشمول ارسال رایگان کشوری شد 🎉',
    checkoutBtnLabel: 'نهایی‌سازی و ثبت سفارش',
    drawerTrustNote: `ضمانت اصالت و تعویض ${siteConfig.policies.returnPolicyDays === 7 ? '۷' : siteConfig.policies.returnPolicyDays} روزه پوشاک ${siteConfig.name}`,
  },
  steps: [
    { step: 1 as const, title: '۱. مشخصات و آدرس تحویل' },
    { step: 2 as const, title: '۲. شیوه ارسال و پرداخت' },
  ],
  paymentStep: {
    shippingHeading: 'شیوه ارسال مرسوله',
    shippingSubheading: `سفارش شما با بسته‌بندی امن و تمیز ${siteConfig.fullName} ارسال می‌گردد.`,
  },
  tracking: {
    seoTitle: `پیگیری سفارش و رهگیری مرسولات | ${siteConfig.name}`,
    seoDescription: `سامانه پیگیری وضعیت سفارش، مشاهده بارکد پستی ۲۴ رقمی و مراحل آماده‌سازی سفارش در ${siteConfig.fullName}`,
    timelineHeading: 'مراحل آماده‌سازی و ارسال مرسوله',
    autoUpdateBadge: 'به‌روزرسانی خودکار',
  },
  success: {
    seoTitle: `سفارش ثبت شد | ${siteConfig.name}`,
    seoDescription: `رسید نهایی و اطلاعات رهگیری سفارش در ${siteConfig.fullName}`,
    invoiceTitle: siteConfig.invoiceTitle,
    invoiceSubtitle: siteConfig.invoiceSubtitle,
    invoiceContactLine: `${siteConfig.contact.address} • وب‌سایت: ${siteConfig.url.replace(/^https?:\/\//, '')} • تلفن: ${siteConfig.contact.phone}`,
    guaranteeNotes: [
      `کلیه کالاهای فروشگاه ${siteConfig.name} پیش از ارسال کنترل کیفی می‌شوند و شامل ضمانت سلامت کالا هستند.`,
      `امکان تعویض یا مرجوعی کالا تا ${siteConfig.policies.returnPolicyDays === 7 ? '۷' : siteConfig.policies.returnPolicyDays} روز پس از تحویل طبق ضوابط فروشگاه فراهم است.`,
      `جهت پشتیبانی با شماره ${siteConfig.contact.phone} تماس حاصل فرمایید.`,
    ],
    sellerSignLabel: `مهر و تایید فروشنده: ${siteConfig.fullName}`,
  },
} as const
