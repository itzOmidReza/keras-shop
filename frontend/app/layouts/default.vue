<script setup lang="ts">
import { siteConfig } from '~/data'

const isMobileNavOpen = ref(false)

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

    <MobileNav :is-open="isMobileNavOpen" class="print:hidden" @close="isMobileNavOpen = false" />
    <LazyCartDrawer class="print:hidden" />
    <LazyAuthModal class="print:hidden" />
  </div>
</template>
