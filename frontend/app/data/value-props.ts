export const FREE_SHIPPING_THRESHOLD = 1500000 // ۱,۵۰۰,۰۰۰ تومان به عنوان حد نصاب ارسال رایگان

export const announcementBar = {
  text: 'ارسال رایگان برای تمام سفارش‌های بالای ۱٫۵۰۰٫۰۰۰ تومان',
  highlight: 'ضمانت تعویض تا ۷ روز کاری',
} as const

export const brandPerks = [
  {
    icon: 'Truck',
    title: 'ارسال سریع کشوری',
    description: 'سفارش‌های بالای ۱٫۵ م رایگان',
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
] as const
