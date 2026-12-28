<!-- frontend/app/pages/index.vue -->
<script setup lang="ts">
import { homeContent, siteConfig } from '~/data'

useHead({
  link: [
    {
      rel: 'canonical',
      href: `${siteConfig.url}/`,
    },
    {
      rel: 'preload',
      as: 'image',
      href: homeContent.hero.imageUrl,
      fetchpriority: 'high',
    },
  ],
})

useSeoMeta({
  title: homeContent.seo.title,
  description: homeContent.seo.description,
  ogTitle: homeContent.seo.title,
  ogDescription: homeContent.seo.description,
  ogLocale: 'fa_IR',
  ogSiteName: siteConfig.seo.siteName,
})

const { getProducts } = useProducts()

// دریافت محصولات برگزیده و کاتالوگ با کش SWR و جلوگیری از درخواست تکراری
const { data: featuredProducts } = await useAsyncData(
  'home-featured-products',
  () => getProducts(),
  {
    dedupe: 'defer',
    getCachedData: (key, nuxtApp) => (nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined),
  },
)
</script>

<template>
  <div class="space-y-16 lg:space-y-24 pb-16 overflow-hidden">
    <!-- بخش ۱: هیرو بالای چین با اولویت بارگذاری LCP -->
    <HeroBoutique />

    <!-- بخش ۲: کاروسل تخفیف‌های ویژه -->
    <FlashDealsCarousel :products="featuredProducts || []" />

    <!-- بخش ۳: شبکه بنتو دسته‌بندی‌های بصری -->
    <LazyBentoCategoryGrid hydrate-on-visible />

    <!-- بخش ۴: کاروسل اختصاصی اکسسوری -->
    <LazyAccessoriesCarousel :products="featuredProducts || []" hydrate-on-visible />

    <!-- بخش ۵: کاروسل محصولات محبوب -->
    <LazyTrendingCarousel :products="featuredProducts || []" hydrate-on-visible />

    <!-- بخش ۶: اسلایدر خرید ست کامل -->
    <LazyShopTheLookSlider hydrate-on-visible />

    <!-- بخش ۷: نوار برندها و سبک‌های منتخب -->
    <!-- <LazyBrandLogosMarquee hydrate-on-visible /> -->

    <!-- بخش ۸: شبکه مقالات مجله استایل -->
    <LazyStoreJournalGrid hydrate-on-visible />
  </div>
</template>
