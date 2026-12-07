<!-- frontend/app/components/catalog/filters/FilterColorSwatches.vue -->
<script setup lang="ts">
import { Check } from '@lucide/vue'
import { AVAILABLE_COLORS } from '~/composables/catalog/useCatalogFilters'
import { useTaxonomyStore } from '~/stores/taxonomy'
import { shopContent } from '~/data'

const props = withDefaults(
  defineProps<{
    modelValue: string[]
    availableColors?: { name: string; hex: string }[]
  }>(),
  {
    availableColors: () => [],
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', val: string[]): void
}>()

const taxonomyStore = useTaxonomyStore()
const hoveredColor = ref<string | null>(null)

const colorsList = computed(() => {
  const merged = new Map<string, { id: number | string; name: string; hex: string }>()
  for (const c of props.availableColors || []) {
    if (c.name && !merged.has(c.name)) {
      merged.set(c.name, { id: c.name, name: c.name, hex: c.hex })
    }
  }
  for (const c of taxonomyStore.colors || []) {
    if (c.name && !merged.has(c.name)) {
      merged.set(c.name, { id: c.id || c.name, name: c.name, hex: c.hex })
    }
  }
  if (merged.size > 0) {
    return Array.from(merged.values())
  }
  return AVAILABLE_COLORS.map((c, i) => ({
    id: i,
    name: c.name,
    hex: c.hex,
  }))
})

const selectedColorNames = computed(() => {
  if (props.modelValue.length === 0) return ''
  return props.modelValue.join('، ')
})

function isDarkColor(hex?: string): boolean {
  if (!hex || !hex.startsWith('#')) return false
  const c = hex.substring(1)
  const rgb = parseInt(c.length === 3 ? c.split('').map(x => x + x).join('') : c, 16)
  const r = (rgb >> 16) & 0xff
  const g = (rgb >> 8) & 0xff
  const b = (rgb >> 0) & 0xff
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return luma < 150
}

function toggleColor(colorName: string) {
  const current = [...props.modelValue]
  const idx = current.indexOf(colorName)
  if (idx > -1) {
    current.splice(idx, 1)
  } else {
    current.push(colorName)
  }
  emit('update:modelValue', current)
}
</script>

<template>
  <div class="space-y-3.5 border-t border-neutral-100 pt-6">
    <div class="flex items-center justify-between">
      <h3 class="text-xs font-bold text-neutral-900 uppercase tracking-wider">
        {{ shopContent.filters.colorTitle }}
      </h3>
      <span class="text-[11px] text-neutral-500 font-medium transition-colors">
        {{ hoveredColor || selectedColorNames }}
      </span>
    </div>

    <div class="flex flex-wrap gap-3.5">
      <button
        v-for="color in colorsList"
        :key="color.id || color.name"
        type="button"
        class="w-8 h-8 rounded-full border border-neutral-200/90 shadow-2xs transition-all duration-200 cursor-pointer relative flex items-center justify-center"
        :style="{ backgroundColor: color.hex }"
        :class="[
          modelValue.includes(color.name)
            ? 'ring-2 ring-neutral-900 ring-offset-2 scale-105 shadow-xs'
            : 'hover:scale-110 hover:shadow-xs',
        ]"
        :title="color.name"
        :aria-label="color.name"
        @mouseenter="hoveredColor = color.name"
        @mouseleave="hoveredColor = null"
        @click="toggleColor(color.name)"
      >
        <Check
          v-if="modelValue.includes(color.name)"
          class="w-3.5 h-3.5 stroke-[2.5]"
          :class="isDarkColor(color.hex) ? 'text-white' : 'text-neutral-900'"
        />
      </button>
    </div>
  </div>
</template>
