<script setup lang="ts">
import { siteConfig } from '~/data'

const isMobileNavOpen = ref(false)
const cartStore = useCartStore()
const authStore = useAuthStore()

// بارگذاری تنبل دراور سبد خرید و مدال ورود فقط هنگام اولین باز شدن
const hasOpenedCart = ref(false)
const hasOpenedAuth = ref(false)

watch(
  () => cartStore.isOpen,
  (open) => {
    if (open) hasOpenedCart.value = true
  },
  { immediate: true },
)

watch(
  () => authStore.isAuthModalOpen,
  (open) => {
    if (open) hasOpenedAuth.value = true
  },
  { immediate: true },
)

useSchemaOrg([
  defineOrganization({
    name: siteConfig.name,
    alternateName: siteConfig.seo.organizationAlternateName,
    url: siteConfig.url,
    logo: siteConfig.logo,
    description: siteConfig.seo.organizationDescription,
  }),
  defineWebSite({
    name: siteConfig.seo.webSiteName,
    url: siteConfig.url,
    description: siteConfig.seo.webSiteDescription,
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

    <LazyMobileNav
      v-if="isMobileNavOpen"
      :is-open="isMobileNavOpen"
      class="print:hidden"
      @close="isMobileNavOpen = false"
    />
    <LazyCartDrawer v-if="hasOpenedCart" class="print:hidden" />
    <LazyAuthModal v-if="hasOpenedAuth" class="print:hidden" />
  </div>
</template>
