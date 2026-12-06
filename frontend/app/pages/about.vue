<!-- frontend/app/pages/about.vue -->
<script setup lang="ts">
import {
  Sparkles,
  Zap,
  Feather,
  ShieldCheck,
  Compass,
  HeartHandshake,
  ArrowLeft,
  CheckCircle2,
} from '@lucide/vue'

useHead({
  link: [
    {
      rel: 'canonical',
      href: 'https://kerass.ir/about',
    },
  ],
})

useSeoMeta({
  title: 'درباره ما و داستان فروشگاه | کراس',
  description: 'آشنایی با فروشگاه آنلاین پوشاک و اکسسوری کراس؛ انتخاب‌های تازه، پارچه‌های باکیفیت، راهنمای سایزبندی دقیق و ارسال سریع کشوری',
  ogTitle: 'درباره ما و داستان فروشگاه | کراس',
  ogDescription: 'آشنایی با فروشگاه آنلاین پوشاک و اکسسوری کراس؛ انتخاب‌های تازه، پارچه‌های باکیفیت، راهنمای سایزبندی دقیق و ارسال سریع کشوری',
  ogLocale: 'fa_IR',
  ogSiteName: 'کراس | Keras',
})

const coreValues = [
  {
    icon: Zap,
    title: 'انتخاب پارچه‌های باکیفیت',
    description: 'گلچین پارچه‌های لطیف، تنفس‌پذیر و مقاوم برای استفاده روزمره، محیط کار و موقعیت‌های نیمه‌رسمی با کنترل کیفی پیش از ارسال.',
  },
  {
    icon: Compass,
    title: 'تنوع سایز و راهنمای دقیق',
    description: 'اندازه‌گیری دقیق هر محصول بر حسب سانتی‌متر و راهنمایی کامل تا قبل از ثبت سفارش با خیال راحت سایز مناسب خود را انتخاب کنید.',
  },
  {
    icon: ShieldCheck,
    title: 'تضمین رضایت و بسته‌بندی استاندارد',
    description: 'بسته‌بندی تمیز و امن، ارسال سریع به سراسر ایران و مهلت ۷ روزه برای تعویض سایز یا بازگشت کالا.',
  },
]

const milestones = [
  { value: 'تنوع فصلی', label: 'مجموعه‌ای کامل از پوشاک روزمره، پاییزه، بافت و اکسسوری' },
  { value: 'کنترل کیفیت', label: 'بررسی دوخت، اتوکشی و سلامت کالا پیش از بسته‌بندی' },
  { value: '۷ روز مهلت بررسی', label: 'ضمانت تعویض و بازگشت ساده برای آسودگی خیال در خرید آنلاین' },
  { value: 'ارسال سریع کشوری', label: 'ارسال با پیک در تهران و پست پیشتاز به سراسر ایران' },
]
</script>

<template>
  <div class="min-h-screen bg-paper text-ink pb-20">
    <!-- بخش معرفی و هیرو -->
    <section class="border-b border-sand/60 bg-sand/20 py-16 sm:py-24">
      <div class="container mx-auto px-4 max-w-4xl text-center space-y-6">
        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold">
          <Sparkles class="w-3.5 h-3.5" />
          <span>هویت و فلسفه کراس</span>
        </div>

        <h1 class="text-3xl sm:text-5xl font-bold tracking-tight text-ink leading-tight sm:leading-tight">
          فروشگاه آنلاین پوشاک و استایل روزمره کراس
        </h1>

        <p class="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl mx-auto">
          فروشگاه آنلاین پوشاک کراس (Keras) با هدف ارائه تجربه‌ای ساده، مطمئن و لذت‌بخش برای خرید اینترنتی لباس شکل گرفته است. ما هر فصل مجموعه‌ای دست‌چین از پوشاک و اکسسوری‌های خوش‌دوخت و کاربردی را برای استایل روزمره و مهمانی گردآوری می‌کنیم.
        </p>
      </div>
    </section>

    <!-- بخش مانیفست دو خط هویتی Move و Calm -->
    <section class="py-16 sm:py-24 container mx-auto px-4 max-w-5xl">
      <div class="text-center space-y-3 mb-12">
        <span class="text-xs font-bold tracking-widest text-muted-foreground uppercase">دوگانگی مکمل</span>
        <h2 class="text-2xl sm:text-3xl font-bold text-ink">
          فلسفه دوگانه: پویایی در حرکت، سکون در آرامش
        </h2>
        <p class="text-xs sm:text-sm text-muted-foreground max-w-xl mx-auto">
          بدن انسان در چرخه‌ای مداوم از فعالیت پرفشار و بازسازی آرام سیر می‌کند. کالکشن‌های کراس بر اساس این دو نیاز بنیادین شکل گرفته‌اند.
        </p>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
        <!-- کارت خط Move -->
        <div class="rounded-3xl border border-sand bg-white p-8 sm:p-10 space-y-6 flex flex-col justify-between shadow-2xs relative overflow-hidden group hover:border-rose/40 transition-colors">
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <span class="px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold font-mono">
                MOVE LINE
              </span>
              <Zap class="w-5 h-5 text-rose" />
            </div>

            <h3 class="text-xl font-bold text-ink">
              پویایی، فشردگی و تمرکز بالا
            </h3>

            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              طراحی‌شده برای تمرینات اینتروال شدید، کراس‌فیت، دویدن و وزنه‌برداری. الیاف متراکم با گرماژ ۳۰۰ گرم بر متر مربع حمایت کامل عضلانی فراهم کرده و از لغزش یا جابه‌جایی لباس هنگام حرکات انفجاری جلوگیری می‌کنند.
            </p>

            <ul class="space-y-2.5 pt-2 text-xs text-ink/80 font-medium">
              <li class="flex items-center gap-2">
                <CheckCircle2 class="w-4 h-4 text-rose shrink-0" />
                <span>فشردگی متوسط رو به بالا برای تثبیت عضلات فعال</span>
              </li>
              <li class="flex items-center gap-2">
                <CheckCircle2 class="w-4 h-4 text-rose shrink-0" />
                <span>۱۰۰٪ کدر در آزمون‌های کشش و خمیدگی اسکات</span>
              </li>
              <li class="flex items-center gap-2">
                <CheckCircle2 class="w-4 h-4 text-rose shrink-0" />
                <span>فناوری Quick-Dry جهت تبخیر سریع تعریق</span>
              </li>
            </ul>
          </div>

          <div class="pt-6 border-t border-sand/60">
            <NuxtLink
              to="/shop?line=move"
              class="inline-flex items-center gap-2 text-xs font-bold text-rose hover:underline"
            >
              <span>مشاهده محصولات خط Move</span>
              <ArrowLeft class="w-3.5 h-3.5" />
            </NuxtLink>
          </div>
        </div>

        <!-- کارت خط Calm -->
        <div class="rounded-3xl border border-sand bg-white p-8 sm:p-10 space-y-6 flex flex-col justify-between shadow-2xs relative overflow-hidden group hover:border-sage/40 transition-colors">
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <span class="px-3 py-1 rounded-full bg-sage/15 text-sage text-xs font-bold font-mono">
                CALM LINE
              </span>
              <Feather class="w-5 h-5 text-sage" />
            </div>

            <h3 class="text-xl font-bold text-ink">
              رهایی، لطافت و جریان سیال
            </h3>

            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              خلق‌شده برای یوگا، پیلاتس، تن‌آرامی و روزمرگی هوشمندانه. بافت سبک ۲۲۰ گرمی با لمس هلو و الیاف نرم ابریشمی که احساس رهایی مطلق و عدم حضور هرگونه مانع پارچه‌ای را القا می‌کند.
            </p>

            <ul class="space-y-2.5 pt-2 text-xs text-ink/80 font-medium">
              <li class="flex items-center gap-2">
                <CheckCircle2 class="w-4 h-4 text-sage shrink-0" />
                <span>لمس بسیار لطیف پوست دوم (Second-Skin Feel)</span>
              </li>
              <li class="flex items-center gap-2">
                <CheckCircle2 class="w-4 h-4 text-sage shrink-0" />
                <span>تنفس‌پذیری فوق‌العاده برای جریان طبیعی هوا</span>
              </li>
              <li class="flex items-center gap-2">
                <CheckCircle2 class="w-4 h-4 text-sage shrink-0" />
                <span>کمر پهن کشسان بدون ایجاد ردی بر روی پوست</span>
              </li>
            </ul>
          </div>

          <div class="pt-6 border-t border-sand/60">
            <NuxtLink
              to="/shop?line=calm"
              class="inline-flex items-center gap-2 text-xs font-bold text-sage hover:underline"
            >
              <span>مشاهده محصولات خط Calm</span>
              <ArrowLeft class="w-3.5 h-3.5" />
            </NuxtLink>
          </div>
        </div>
      </div>
    </section>

    <!-- نقل‌قول مانیفست ادیتوریال -->
    <section class="border-y border-sand/60 bg-sand/30 py-16">
      <div class="container mx-auto px-4 max-w-3xl text-center space-y-4">
        <HeartHandshake class="w-8 h-8 text-rose mx-auto" />
        <blockquote class="text-lg sm:text-xl font-bold text-ink leading-relaxed tracking-tight">
          «ما بر این باوریم که خرید آنلاین لباس باید به اندازه پوشیدن آن لذت‌بخش و بی‌دغدغه باشد؛ از شفافیت در سایز و جنس پارچه تا تحویل سریع و پشتیبانی صمیمی.»
        </blockquote>
        <p class="text-xs text-muted-foreground font-medium pt-2">
          تیم فروشگاه آنلاین کراس
        </p>
      </div>
    </section>

    <!-- سه ارزش محوری -->
    <section class="py-16 sm:py-24 container mx-auto px-4 max-w-5xl">
      <div class="text-center space-y-3 mb-12">
        <span class="text-xs font-bold tracking-widest text-muted-foreground uppercase">تعهد به کیفیت</span>
        <h2 class="text-2xl sm:text-3xl font-bold text-ink">
          ارزش‌های بنیادین در ساخت هر قطعه
        </h2>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div
          v-for="val in coreValues"
          :key="val.title"
          class="rounded-3xl border border-sand bg-white p-7 space-y-4 shadow-2xs"
        >
          <div class="w-12 h-12 rounded-2xl bg-sand/40 text-rose flex items-center justify-center">
            <component :is="val.icon" class="w-6 h-6" />
          </div>
          <h3 class="text-base font-bold text-ink">{{ val.title }}</h3>
          <p class="text-xs text-muted-foreground leading-relaxed">{{ val.description }}</p>
        </div>
      </div>
    </section>

    <!-- آمار و شاخص‌های کلیدی -->
    <section class="container mx-auto px-4 max-w-5xl pb-8">
      <div class="rounded-3xl border border-sand bg-white p-8 sm:p-12 shadow-2xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-center">
          <div v-for="item in milestones" :key="item.value" class="space-y-2">
            <span class="text-xl sm:text-2xl font-bold font-mono text-ink block">{{ item.value }}</span>
            <p class="text-xs text-muted-foreground leading-relaxed">{{ item.label }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- دعوت به عمل پایانی -->
    <section class="container mx-auto px-4 max-w-4xl pt-8 text-center space-y-5">
      <h2 class="text-xl sm:text-2xl font-bold text-ink">
        تجربه خرید آنلاین پوشاک کراس را امتحان کنید
      </h2>
      <div>
        <NuxtLink
          to="/shop"
          class="inline-flex items-center gap-2 rounded-xl bg-rose px-8 py-3.5 text-xs font-bold text-white hover:bg-rose/90 shadow-xs transition-colors cursor-pointer"
        >
          <span>مشاهده تمامی کالکشن‌ها</span>
          <ArrowLeft class="w-4 h-4" />
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
