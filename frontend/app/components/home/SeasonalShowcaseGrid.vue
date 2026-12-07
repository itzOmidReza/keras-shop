<!-- frontend/app/components/home/SeasonalShowcaseGrid.vue -->
<script setup lang="ts">
import { ArrowLeft, Sparkles, Wind, Sun, Layers } from '@lucide/vue'
import { homeContent } from '~/data'

const iconById: Record<string, typeof Sparkles> = {
  'fall-1405': Sparkles,
  'winter-1405': Wind,
  'spring-1406': Sun,
  'accessories-capsule': Layers,
}

const seasonalHeader = homeContent.seasonalShowcase
const seasons = seasonalHeader.items.map((item) => ({
  ...item,
  icon: iconById[item.id] ?? Sparkles,
}))
</script>

<template>
  <section class="container mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14">
    <div class="space-y-8">
      <!-- هدر بخش پیشنهادهای چهارفصل -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-sand/70 pb-5">
        <div class="space-y-1.5 text-start">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold">
            <Sparkles class="w-3.5 h-3.5 text-rose" />
            <span>{{ seasonalHeader.badge }}</span>
          </div>
          <h2 class="text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            {{ seasonalHeader.title }}
          </h2>
        </div>

        <p class="text-xs sm:text-sm text-muted-foreground max-w-md text-start leading-relaxed">
          {{ seasonalHeader.subtitle }}
        </p>
      </div>

      <!-- شبکه ۴ تایی کارت‌های فصول -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <NuxtLink
          v-for="season in seasons"
          :key="season.id"
          :to="season.href"
          class="group relative h-[390px] sm:h-[430px] rounded-3xl overflow-hidden border border-sand/60 shadow-xs flex flex-col justify-end p-6 transition-all duration-500 hover:shadow-md cursor-pointer"
        >
          <!-- تصویر پس‌زمینه با افکت زوم هاور -->
          <NuxtImg
            :src="season.image"
            :alt="season.title"
            width="400"
            height="430"
            class="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-108"
            loading="lazy"
            decoding="async"
          />

          <!-- گرادیان عمودی برای تضمین خوانایی متن در حالت RTL -->
          <div class="absolute inset-0 bg-gradient-to-t from-ink via-ink/65 to-transparent opacity-85 group-hover:opacity-90 transition-opacity" />

          <!-- محتوای کارت روی تصویر -->
          <div class="relative z-10 space-y-3 text-start">
            <!-- بج فصل -->
            <div class="inline-flex items-center gap-1.5 rounded-full bg-paper/20 backdrop-blur-md px-3 py-1 border border-paper/30 text-[10px] font-bold text-paper">
              <component :is="season.icon" class="w-3.5 h-3.5 text-rose" />
              <span>{{ season.badge }}</span>
            </div>

            <!-- عنوان فصل و مانیفست استایل -->
            <h3 class="text-base sm:text-lg font-bold text-paper leading-snug group-hover:text-rose transition-colors">
              {{ season.title }}
            </h3>

            <!-- توضیح کوتاه -->
            <p class="text-xs text-sand/80 leading-relaxed line-clamp-2">
              {{ season.description }}
            </p>

            <!-- لینک و پیکان اقدام -->
            <div class="pt-1 flex items-center gap-1.5 text-xs font-bold text-paper group-hover:text-rose transition-colors">
              <span>{{ seasonalHeader.ctaLabel }}</span>
              <ArrowLeft class="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
            </div>
          </div>
        </NuxtLink>
      </div>
    </div>
  </section>
</template>
