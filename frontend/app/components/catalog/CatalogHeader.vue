<!-- frontend/app/components/catalog/CatalogHeader.vue -->
<script setup lang="ts">
import { Sparkles } from '@lucide/vue'
import { toFa } from '~/utils/format'
import { shopContent } from '~/data'

defineProps<{
  totalItems: number
}>()
</script>

<template>
  <header class="mb-8 border-b border-sand pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
    <div>
      <div class="flex items-center gap-2 mb-1">
        <span class="text-xs font-bold uppercase tracking-wider text-rose flex items-center gap-1">
          <Sparkles class="w-3.5 h-3.5" />
          {{ shopContent.header.badge }}
        </span>
      </div>
      <h1 class="text-2xl sm:text-3xl font-bold text-ink tracking-tight">
        {{ shopContent.header.title }}
      </h1>
      <p class="mt-1 text-xs sm:text-sm text-muted-foreground max-w-xl leading-relaxed">
        {{ shopContent.header.subtitle }}
      </p>
    </div>

    <div class="text-xs text-muted-foreground font-medium">
      <span>{{ shopContent.header.totalPrefix }} </span>
      <span class="font-bold text-ink">{{ toFa(totalItems) }}</span>
      <span> {{ shopContent.header.totalSuffix }}</span>
    </div>
  </header>
</template>
