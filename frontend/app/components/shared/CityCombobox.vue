<!-- frontend/app/components/shared/CityCombobox.vue -->
<script setup lang="ts">
import { ChevronDown, Check, PenLine, RotateCcw } from '@lucide/vue'
import { getCitiesByProvince } from '~/data/iranCities'

const OTHER_CITY_LABEL = 'سایر شهرها (وارد کردن دستی)'

const props = withDefaults(
  defineProps<{
    id?: string
    province?: string
    invalid?: boolean
    inputClass?: string
  }>(),
  {
    id: 'city',
    province: '',
    invalid: false,
    inputClass: 'h-11 bg-sand/15',
  },
)

const modelValue = defineModel<string>({ default: '' })

const containerRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const manualInputRef = ref<HTMLInputElement | null>(null)
const listRef = ref<HTMLElement | null>(null)

const isOpen = ref(false)
const searchQuery = ref('')
const isManualMode = ref(false)
const highlightedIndex = ref(-1)

const isDisabled = computed(() => !props.province)
const provinceCities = computed(() => getCitiesByProvince(props.province))

const filteredCities = computed(() => {
  const q = searchQuery.value.trim()
  if (!q) return provinceCities.value
  return provinceCities.value.filter((c) => c.includes(q))
})

// Total navigable options = filteredCities + manual fallback option
const totalOptions = computed(() => filteredCities.value.length + 1)

const displayValue = computed(() => (isOpen.value ? searchQuery.value : modelValue.value))

const openDropdown = () => {
  if (isDisabled.value || isManualMode.value) return
  if (!isOpen.value) {
    searchQuery.value = ''
    isOpen.value = true
    const currentIdx = filteredCities.value.indexOf(modelValue.value)
    highlightedIndex.value = currentIdx >= 0 ? currentIdx : 0
  }
}

const closeDropdown = () => {
  isOpen.value = false
  searchQuery.value = ''
  highlightedIndex.value = -1
}

const selectCity = (city: string) => {
  modelValue.value = city
  isManualMode.value = false
  closeDropdown()
}

const enterManualMode = async () => {
  isManualMode.value = true
  closeDropdown()
  modelValue.value = ''
  await nextTick()
  manualInputRef.value?.focus()
}

const exitManualMode = async () => {
  isManualMode.value = false
  if (modelValue.value && !provinceCities.value.includes(modelValue.value)) {
    modelValue.value = ''
  }
  await nextTick()
  inputRef.value?.focus()
  openDropdown()
}

const handleInput = (event: Event) => {
  const val = (event.target as HTMLInputElement).value
  if (!isOpen.value) {
    isOpen.value = true
  }
  searchQuery.value = val
  highlightedIndex.value = 0
}

const scrollHighlightedIntoView = () => {
  nextTick(() => {
    const listEl = listRef.value
    if (!listEl) return
    const itemEl = listEl.querySelector<HTMLElement>(`[data-option-index="${highlightedIndex.value}"]`)
    itemEl?.scrollIntoView({ block: 'nearest' })
  })
}

const handleKeydown = (event: KeyboardEvent) => {
  if (isDisabled.value) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (!isOpen.value) {
      openDropdown()
      return
    }
    highlightedIndex.value = (highlightedIndex.value + 1) % totalOptions.value
    scrollHighlightedIntoView()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (!isOpen.value) {
      openDropdown()
      return
    }
    highlightedIndex.value = (highlightedIndex.value - 1 + totalOptions.value) % totalOptions.value
    scrollHighlightedIntoView()
  } else if (event.key === 'Enter') {
    if (!isOpen.value) return
    event.preventDefault()
    if (highlightedIndex.value >= 0 && highlightedIndex.value < filteredCities.value.length) {
      const target = filteredCities.value[highlightedIndex.value]
      if (target) selectCity(target)
    } else if (highlightedIndex.value === filteredCities.value.length) {
      enterManualMode()
    }
  } else if (event.key === 'Escape') {
    if (isOpen.value) {
      event.preventDefault()
      closeDropdown()
    }
  }
}

const handleOutsidePointerDown = (event: PointerEvent) => {
  if (!isOpen.value) return
  if (containerRef.value && !containerRef.value.contains(event.target as Node)) {
    closeDropdown()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleOutsidePointerDown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleOutsidePointerDown)
})

// Preserve custom city in edit/saved-address mode, and reset cleanly when province changes
watch(
  [() => props.province, () => modelValue.value],
  ([newProv, newCity], [oldProv] = [undefined, undefined]) => {
    if (!newProv) {
      isManualMode.value = false
      closeDropdown()
      return
    }

    const validCities = getCitiesByProvince(newProv)

    if (oldProv !== undefined && newProv !== oldProv) {
      searchQuery.value = ''
      highlightedIndex.value = -1
      isOpen.value = false
      if (!newCity || validCities.includes(newCity)) {
        isManualMode.value = false
      } else {
        // Saved address switched both province + custom city simultaneously
        isManualMode.value = true
      }
      return
    }

    if (newCity && !validCities.includes(newCity)) {
      isManualMode.value = true
    }
  },
  { immediate: true },
)
</script>

<template>
  <div ref="containerRef" class="relative w-full">
    <!-- حالت وارد کردن دستی شهر -->
    <template v-if="isManualMode && !isDisabled">
      <input
        :id="id"
        ref="manualInputRef"
        v-model="modelValue"
        type="text"
        placeholder="نام شهر یا روستای خود را بنویسید..."
        class="w-full rounded-xl border border-sand px-3.5 text-xs text-ink placeholder:text-muted-foreground focus:border-rose focus:bg-white focus:outline-none transition-all"
        :class="[inputClass, { 'border-rose': invalid }]"
      >
      <button
        type="button"
        class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-rose hover:underline cursor-pointer"
        @click="exitManualMode"
      >
        <RotateCcw class="w-3 h-3" />
        <span>بازگشت به لیست شهرها</span>
      </button>
    </template>

    <!-- حالت کمبوباکس قابل جستجو -->
    <template v-else>
      <div class="relative">
        <input
          :id="id"
          ref="inputRef"
          :value="displayValue"
          type="text"
          role="combobox"
          autocomplete="off"
          :aria-expanded="isOpen"
          :aria-controls="`${id}-listbox`"
          aria-autocomplete="list"
          :disabled="isDisabled"
          :placeholder="isDisabled ? 'ابتدا استان را انتخاب کنید' : 'جستجو یا انتخاب شهر...'"
          class="w-full rounded-xl border border-sand ps-3.5 pe-9 text-xs text-ink placeholder:text-muted-foreground focus:border-rose focus:bg-white focus:outline-none transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-sand/20"
          :class="[inputClass, { 'border-rose': invalid }]"
          @focus="openDropdown"
          @click="openDropdown"
          @input="handleInput"
          @keydown="handleKeydown"
        >
        <ChevronDown
          class="pointer-events-none absolute top-1/2 -translate-y-1/2 inset-e-3 w-4 h-4 text-muted-foreground transition-transform duration-200"
          :class="{ 'rotate-180 text-rose': isOpen, 'opacity-50': isDisabled }"
        />
      </div>

      <!-- لیست کشویی شهرها -->
      <div
        v-if="isOpen && !isDisabled"
        :id="`${id}-listbox`"
        ref="listRef"
        role="listbox"
        class="absolute z-50 mt-1.5 w-full max-h-60 overflow-y-auto rounded-xl border border-sand bg-white p-1.5 shadow-lg space-y-0.5 text-start"
      >
        <template v-if="filteredCities.length > 0">
          <button
            v-for="(cityOption, idx) in filteredCities"
            :key="cityOption"
            type="button"
            role="option"
            :aria-selected="modelValue === cityOption"
            :data-option-index="idx"
            class="w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs text-start transition-colors cursor-pointer"
            :class="[
              highlightedIndex === idx
                ? 'bg-rose/10 text-ink font-bold'
                : modelValue === cityOption
                  ? 'bg-sand/40 text-ink font-bold'
                  : 'text-ink hover:bg-sand/30',
            ]"
            @mousedown.prevent="selectCity(cityOption)"
            @mouseenter="highlightedIndex = idx"
          >
            <span>{{ cityOption }}</span>
            <Check v-if="modelValue === cityOption" class="w-3.5 h-3.5 text-rose shrink-0" />
          </button>
        </template>

        <p
          v-else
          class="px-3 py-2 text-xs text-muted-foreground text-center"
        >
          شهری با این عبارت یافت نشد.
        </p>

        <!-- گزینه ثابت وارد کردن دستی -->
        <div class="border-t border-sand/60 pt-1 mt-1">
          <button
            type="button"
            role="option"
            aria-selected="false"
            :data-option-index="filteredCities.length"
            class="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-rose text-start transition-colors cursor-pointer"
            :class="highlightedIndex === filteredCities.length ? 'bg-rose/10' : 'hover:bg-rose/5'"
            @mousedown.prevent="enterManualMode"
            @mouseenter="highlightedIndex = filteredCities.length"
          >
            <PenLine class="w-3.5 h-3.5 shrink-0" />
            <span>{{ OTHER_CITY_LABEL }}</span>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>
