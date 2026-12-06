<script setup lang="ts">
const isMobileNavOpen = ref(false)

useSchemaOrg([
  defineOrganization({
    name: 'کراس',
    alternateName: 'Keras Collection',
    url: 'https://kerass.ir',
    logo: '/logo.jpg',
    description: 'فروشگاه آنلاین پوشاک و اکسسوری کراس؛ خرید اینترنتی لباس‌های روزمره و فصلی با کیفیت بالا و ارسال سریع',
  }),
  defineWebSite({
    name: 'فروشگاه اینترنتی پوشاک کراس',
    url: 'https://kerass.ir',
    description: 'خرید آنلاین انواع کت، مانتو، بافت، شومیز، شلوار و اکسسوری در فروشگاه پوشاک کراس',
  }),
])
</script>

<template>
  <div class="min-h-screen flex flex-col bg-paper text-ink">
    <AppHeader class="print:hidden" @open-mobile-menu="isMobileNavOpen = true" />

    <main class="flex-1">
      <slot />
    </main>

    <AppFooter class="print:hidden" />

    <MobileNav :is-open="isMobileNavOpen" class="print:hidden" @close="isMobileNavOpen = false" />
    <LazyCartDrawer class="print:hidden" />
    <LazyAuthModal class="print:hidden" />
  </div>
</template>
