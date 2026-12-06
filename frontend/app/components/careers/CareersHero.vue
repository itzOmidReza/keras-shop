<script setup lang="ts">
import { Briefcase, Building, Laptop, Sparkles } from '@lucide/vue'
</script>

<template>
  <section class="border-b border-sand/70 bg-sand/20 py-16 lg:py-24 px-4 text-center">
    <div class="container mx-auto max-w-4xl space-y-4">
      <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-sand/60 border border-sand text-xs font-bold text-muted-foreground uppercase tracking-widest">
        <Briefcase class="w-3.5 h-3.5 text-rose" />
        <span>پیوستن به تیم فروشگاه کراس</span>
      </div>

      <h1 class="text-3xl sm:text-5xl font-bold tracking-tight text-ink leading-tight">
        همراه ما در ساخت تجربه خرید آنلاین پوشاک باشید
      </h1>

      <p class="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
        ما در فروشگاه کراس در کنار هم روی انتخاب بهترین پوشاک، ارائه تجربه کاربری سریع و پشتیبانی صمیمی به مشتریان کار می‌کنیم. اگر به دنیای مد، تجارت الکترونیک و کیفیت اهمیت می‌دهید، جای شما کنار ماست.
      </p>

      <div class="flex flex-wrap items-center justify-center gap-3 pt-4 text-xs font-bold text-muted-foreground">
        <span class="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-sand">
          <Building class="w-3.5 h-3.5 text-rose" />
          دفتر مرکزی تهران
        </span>
        <span class="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-sand">
          <Laptop class="w-3.5 h-3.5 text-sage" />
          مدل کاری هیبریدی و انعطاف‌پذیر
        </span>
        <span class="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-sand">
          <Sparkles class="w-3.5 h-3.5 text-clay" />
          تیم چابک، پیشرو و خودمختار
        </span>
      </div>
    </div>
  </section>
</template>
