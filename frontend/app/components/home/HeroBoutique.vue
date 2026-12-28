<!-- frontend/app/components/home/HeroBoutique.vue -->
<script setup lang="ts">
import {
  Sparkles,
  ArrowLeft,
} from '@lucide/vue'
import { homeContent } from '~/data'

const settingsStore = useSettingsStore()

const LEGACY_HERO_IMAGE_TOKENS = [
  'photo-1539109136881-3be0616acf4b',
  '/images/hero.JPG',
]

const isLegacyHeroImage = (url: string | undefined): boolean => {
  if (!url) return true
  return LEGACY_HERO_IMAGE_TOKENS.some((token) => url.includes(token))
}

const isLegacyText = (val: string | undefined): boolean => {
  if (!val) return true
  return (
    val.includes('آتلیه') ||
    val.includes('پاییز ۱۴۰۵ • Fall Drop') ||
    val.includes('ابریشم خالص با الگوهای مدرن')
  )
}

const pickHeroText = (val: string | undefined, fallback: string): string => {
  return val && !isLegacyText(val) ? val : fallback
}

const hero = computed(() => {
  const remote = settingsStore.settings.homeHero
  const rawImage = remote?.imageUrl
  const fallbackHero = homeContent.hero
  const imageUrl = isLegacyHeroImage(rawImage)
    ? fallbackHero.imageUrl
    : rawImage!

  const hasLegacyHeadline =
    !remote?.titlePrefix ||
    remote.titlePrefix === 'استایل منحصربه‌فرد' ||
    isLegacyText(remote?.description)

  return {
    badgeText: pickHeroText(remote?.badgeText, fallbackHero.badgeText),
    titlePrefix: hasLegacyHeadline ? fallbackHero.titlePrefix : (remote?.titlePrefix || fallbackHero.titlePrefix),
    titleHighlight: hasLegacyHeadline ? fallbackHero.titleHighlight : (remote?.titleHighlight || fallbackHero.titleHighlight),
    titleSuffix: hasLegacyHeadline ? fallbackHero.titleSuffix : (remote?.titleSuffix || fallbackHero.titleSuffix),
    description: pickHeroText(remote?.description, fallbackHero.description),
    primaryCtaText: hasLegacyHeadline ? fallbackHero.primaryCtaText : (remote?.primaryCtaText || fallbackHero.primaryCtaText),
    primaryCtaLink: hasLegacyHeadline ? fallbackHero.primaryCtaLink : (remote?.primaryCtaLink || fallbackHero.primaryCtaLink),
    secondaryCtaText: hasLegacyHeadline ? fallbackHero.secondaryCtaText : (remote?.secondaryCtaText || fallbackHero.secondaryCtaText),
    secondaryCtaLink: hasLegacyHeadline ? fallbackHero.secondaryCtaLink : (remote?.secondaryCtaLink || fallbackHero.secondaryCtaLink),
    bottomBadgeText: pickHeroText(remote?.bottomBadgeText, fallbackHero.bottomBadgeText),
    imageUrl,
    imageAlt: pickHeroText(remote?.imageAlt, fallbackHero.imageAlt),
    imageBadgeLabel: pickHeroText(remote?.imageBadgeLabel, fallbackHero.imageBadgeLabel),
    imageBadgeValue: pickHeroText(remote?.imageBadgeValue, fallbackHero.imageBadgeValue),
  }
})
</script>

<template>
  <section class="container mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8 sm:pb-12">
    <!-- کادر اصلی بخش هیرو با زمینه گرم و کنتراست واضح متن -->
    <div class="relative overflow-hidden rounded-3xl sm:rounded-[2.5rem] border border-sand/80 bg-gradient-to-bl from-paper via-paper to-sand/45 p-6 sm:p-10 lg:p-14 shadow-2xs">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <!-- ستون متنی و دکمه‌های اقدام (در RTL سمت راست) -->
        <div class="lg:col-span-7 space-y-6 text-start">
          <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sand/70 border border-sand text-ink text-xs font-bold shadow-2xs">
            <Sparkles class="w-3.5 h-3.5 text-rose" />
            <span>{{ hero.badgeText }}</span>
          </div>

          <h1 class="text-3xl sm:text-5xl lg:text-[3.25rem] xl:text-6xl font-bold tracking-tight text-ink leading-[1.2] sm:leading-[1.15]">
            {{ hero.titlePrefix }}
            <span class="text-rose"> {{ hero.titleHighlight }} </span>
            {{ hero.titleSuffix }}
          </h1>

          <p class="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-xl">
            {{ hero.description }}
          </p>

          <div class="space-y-5 pt-2">
            <div class="flex flex-wrap items-center gap-3.5 sm:gap-4">
              <NuxtLink
                :to="hero.primaryCtaLink"
                class="inline-flex items-center justify-center gap-2 rounded-2xl bg-ink px-7 py-3.5 text-xs sm:text-sm font-bold text-paper hover:bg-rose transition-all shadow-xs active:scale-95 cursor-pointer"
              >
                <span>{{ hero.primaryCtaText }}</span>
                <ArrowLeft class="w-4 h-4" />
              </NuxtLink>

              <NuxtLink
                :to="hero.secondaryCtaLink"
                class="inline-flex items-center justify-center gap-2 rounded-2xl border border-sand bg-white/90 hover:bg-sand/40 px-6 py-3.5 text-xs sm:text-sm font-bold text-ink transition-all active:scale-95 cursor-pointer"
              >
                <span>{{ hero.secondaryCtaText }}</span>
              </NuxtLink>
            </div>

            <div class="flex items-center gap-2.5 pt-1 text-xs text-muted-foreground">
              <span class="w-2 h-2 rounded-full bg-sage shrink-0" />
              <span class="font-medium text-ink">{{ hero.bottomBadgeText }}</span>
            </div>
          </div>
        </div>

        <!-- ستون تصویر پرتره مدل با قاب و گرادیان جهتی خوانا (در RTL سمت چپ) -->
        <div class="lg:col-span-5 relative flex justify-center">
          <div class="relative w-full max-w-[380px] sm:max-w-[430px] aspect-[4/5] rounded-[2.5rem] bg-sand/60 p-2.5 sm:p-3.5 border border-sand shadow-sm">
            <div class="w-full h-full rounded-[2rem] overflow-hidden bg-sand/30 relative">
              <NuxtImg
                :src="hero.imageUrl"
                :alt="hero.imageAlt"
                width="900"
                height="1371"
                sizes="(max-width: 640px) 380px, 430px"
                class="w-full h-full object-cover object-top transition-transform duration-700 hover:scale-[1.03]"
                loading="eager"
                fetchpriority="high"
                decoding="sync"
              />

              <!-- گرادیان جهتی ملایم برای خوانایی بج روی لبه پایین تصویر بدون تیره‌کردن چهره -->
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/60 via-ink/10 to-transparent"
              />

              <!-- نشانگر روی تصویر با کنتراست بالا -->
              <div class="absolute bottom-4 inset-s-4 rounded-2xl bg-paper/92 backdrop-blur-md px-4 py-2.5 border border-sand/80 text-start shadow-sm">
                <span class="block text-[10px] text-muted-foreground font-medium">{{ hero.imageBadgeLabel }}</span>
                <span class="block text-xs font-bold text-ink mt-0.5">{{ hero.imageBadgeValue }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
