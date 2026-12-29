<!-- frontend/app/components/product/ProductTrustBadges.vue -->
<script setup lang="ts">
import {
  Truck,
  RotateCcw,
  ShieldCheck,
} from '@lucide/vue'
import { getProductTrustBadges } from '~/data'

const { freeShippingEnabled, freeShippingThreshold, returnPolicyDays } = useSiteSettings()

const iconByKey = {
  shipping: Truck,
  returns: RotateCcw,
  quality: ShieldCheck,
} as const

const dynamicPerks = computed(() =>
  getProductTrustBadges(freeShippingThreshold.value, returnPolicyDays.value).map((badge) => {
    if (badge.key === 'shipping' && !freeShippingEnabled.value) {
      return { ...badge, description: 'ارسال امن با پست پیشتاز', icon: iconByKey[badge.key] }
    }
    return {
      ...badge,
      icon: iconByKey[badge.key],
    }
  }),
)
</script>

<template>
  <div class="grid grid-cols-3 gap-2 pt-4 border-t border-sand/80 text-center">
    <div
      v-for="(perk, idx) in dynamicPerks"
      :key="perk.title"
      class="space-y-1"
      :class="idx === 1 ? 'border-x border-sand' : ''"
    >
      <component :is="perk.icon" class="w-4 h-4 mx-auto text-rose" />
      <p class="text-[11px] font-bold text-ink">
        {{ perk.title }}
      </p>
      <p class="text-[10px] text-muted-foreground">
        {{ perk.description }}
      </p>
    </div>
  </div>
</template>
