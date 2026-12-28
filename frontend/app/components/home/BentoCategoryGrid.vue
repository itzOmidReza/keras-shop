<!-- frontend/app/components/home/BentoCategoryGrid.vue -->
<script setup lang="ts">
import { ArrowLeft, Sparkles } from '@lucide/vue'
import { homeContent } from '~/data'

const { badge, title, viewAllLabel, featuredCard, smallCards } = homeContent.bentoCategories
</script>

<template>
  <section class="container mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
    <div class="space-y-6 sm:space-y-8">
      <!-- هدر بخش بنتو گرید با لینک مشاهده همه -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-sand/70 pb-4">
        <div class="space-y-1.5 text-start">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold">
            <Sparkles class="w-3.5 h-3.5 text-rose" />
            <span>{{ badge }}</span>
          </div>
          <h2 class="text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            {{ title }}
          </h2>
        </div>

        <NuxtLink
          to="/shop"
          class="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-ink hover:text-rose transition-colors"
        >
          <span>{{ viewAllLabel }}</span>
          <ArrowLeft class="w-4 h-4" />
        </NuxtLink>
      </div>

      <!-- ساختار شبکه نامتقارن بنتو -->
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-6">
        <!-- کارت بزرگ شاخص (اسپن ۲ ردیف) -->
        <NuxtLink
          :to="featuredCard.href"
          class="group relative lg:col-span-5 lg:row-span-2 min-h-[420px] lg:min-h-[500px] rounded-3xl overflow-hidden border border-sand/80 shadow-xs flex flex-col justify-end p-6 sm:p-8 transition-all duration-500 hover:shadow-md cursor-pointer"
        >
          <!-- تصویر تمام قد مدل -->
          <NuxtImg
            :src="featuredCard.image"
            :alt="featuredCard.alt"
            width="600"
            height="750"
            class="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
            loading="lazy"
            decoding="async"
          />

          <!-- گرادیان عمودی محافظ خوانایی متن -->
          <div class="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent group-hover:from-ink/95 transition-colors" />

          <!-- محتوای کارت بزرگ -->
          <div class="relative z-10 space-y-3 text-start text-paper">
            <span class="inline-block px-3 py-1 rounded-full bg-paper/20 backdrop-blur-md border border-paper/30 text-[11px] font-bold">
              {{ featuredCard.badge }}
            </span>

            <h3 class="text-2xl sm:text-3xl font-bold leading-tight group-hover:text-sand transition-colors">
              {{ featuredCard.title }}
            </h3>

            <p class="text-xs sm:text-sm text-sand/90 leading-relaxed max-w-sm">
              {{ featuredCard.description }}
            </p>

            <div class="pt-2 flex items-center gap-2 text-xs sm:text-sm font-bold text-paper group-hover:text-rose transition-colors">
              <span>{{ featuredCard.ctaText }}</span>
              <ArrowLeft class="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            </div>
          </div>
        </NuxtLink>

        <!-- ۴ کارت دسته‌بندی فرعی در چیدمان ۲ در ۲ (سمت دیگر بنتو) -->
        <div class="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          <NuxtLink
            v-for="card in smallCards"
            :key="card.id"
            :to="card.href"
            class="group relative rounded-3xl border p-5 sm:p-6 flex flex-col justify-between overflow-hidden shadow-2xs hover:shadow-md transition-all duration-300 min-h-[230px] sm:min-h-[240px] cursor-pointer"
            :class="card.bgClass"
          >
            <!-- بخش متنی بالای کارت -->
            <div class="space-y-1.5 text-start relative z-10 max-w-[65%]">
              <h3 class="text-base sm:text-lg font-bold text-ink group-hover:text-rose transition-colors leading-snug">
                {{ card.title }}
              </h3>

              <p class="text-xs text-muted-foreground leading-relaxed">
                {{ card.subtitle }}
              </p>

              <div class="pt-2 flex items-center gap-1.5 text-xs font-bold text-ink group-hover:text-rose transition-colors">
                <span>{{ card.ctaText }}</span>
                <ArrowLeft class="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
              </div>
            </div>

            <!-- تصویر محصول گوشه پایین کارت -->
            <div class="absolute bottom-2 inset-e-2 w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-sand/50 shadow-2xs pointer-events-none">
              <NuxtImg
                :src="card.image"
                :alt="card.title"
                width="144"
                height="144"
                class="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-110"
                loading="lazy"
                decoding="async"
              />
            </div>
          </NuxtLink>
        </div>
      </div>
    </div>
  </section>
</template>
