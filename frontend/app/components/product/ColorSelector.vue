<!-- frontend/app/components/product/ColorSelector.vue -->
<script setup lang="ts">
import { Check } from '@lucide/vue'
import { productContent } from '~/data'

export interface ColorOption {
  name: string
  hex: string
  inStock: boolean
}

const props = defineProps<{
  modelValue: string | null
  colors: ColorOption[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const isDarkColor = (hex?: string): boolean => {
  if (!hex || !hex.startsWith('#')) return false
  const c = hex.slice(1)
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c
  const rgb = parseInt(full, 16)
  if (Number.isNaN(rgb)) return false
  const r = (rgb >> 16) & 0xff
  const g = (rgb >> 8) & 0xff
  const b = rgb & 0xff
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 150
}

const selectedColorObj = computed(() =>
  props.colors.find((c) => c.name === props.modelValue) || null,
)
</script>

<template>
  <div v-if="colors.length > 0" class="space-y-3">
    <div class="flex items-center justify-between text-sm">
      <div class="flex items-center gap-1.5 font-bold text-ink">
        <span>{{ productContent.variants.colorLabel }}:</span>
        <span v-if="modelValue" class="text-rose font-bold">
          {{ modelValue }}
          <span
            v-if="selectedColorObj && !selectedColorObj.inStock"
            class="text-xs font-normal text-muted-foreground ms-1"
          >
            {{ productContent.variants.outOfStockColorSuffix }}
          </span>
        </span>
      </div>
    </div>

    <div
      role="radiogroup"
      :aria-label="productContent.variants.selectColorPrompt"
      class="flex flex-wrap gap-3"
    >
      <button
        v-for="color in colors"
        :key="color.name"
        type="button"
        role="radio"
        :aria-checked="modelValue === color.name"
        :aria-label="color.inStock ? color.name : `${color.name} ${productContent.variants.outOfStockColorSuffix}`"
        :title="color.inStock ? color.name : `${color.name} ${productContent.variants.outOfStockColorSuffix}`"
        class="relative w-9 h-9 rounded-full border border-ink/20 transition-all duration-200 flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2"
        :class="[
          modelValue === color.name
            ? 'ring-2 ring-ink ring-offset-2 ring-offset-paper scale-105 shadow-xs'
            : 'hover:scale-108',
          !color.inStock ? 'opacity-55' : '',
        ]"
        :style="{ backgroundColor: color.hex }"
        @click="emit('update:modelValue', color.name)"
      >
        <Check
          v-if="modelValue === color.name && color.inStock"
          class="w-4 h-4 stroke-[2.5]"
          :class="isDarkColor(color.hex) ? 'text-white' : 'text-ink'"
        />
        <span
          v-if="!color.inStock"
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0.5 h-0.5 -rotate-45 rounded-full"
          :class="isDarkColor(color.hex) ? 'bg-white/85' : 'bg-ink/75'"
        />
      </button>
    </div>
  </div>
</template>
