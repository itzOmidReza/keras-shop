<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { formatToman, toEn } from '~/utils/format'

const props = withDefaults(
  defineProps<{
    modelValue: number | null | undefined
    id?: string
    placeholder?: string
    disabled?: boolean
    invalid?: boolean
    required?: boolean
    compact?: boolean
    showUnitHint?: boolean
    ariaLabel?: string
  }>(),
  {
    id: undefined,
    placeholder: '',
    disabled: false,
    invalid: false,
    required: false,
    compact: false,
    showUnitHint: true,
    ariaLabel: undefined,
  }
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: number | null): void
  (e: 'blur' | 'focus', event: FocusEvent): void
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const isFocused = ref(false)

function formatRawDigits(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''
  const num = typeof value === 'number' ? value : Number(toEn(String(value)).replace(/,/g, ''))
  if (!Number.isFinite(num)) return ''
  const rounded = Math.trunc(num)
  if (rounded < 0) return ''
  return rounded.toLocaleString('en-US')
}

const displayValue = ref(formatRawDigits(props.modelValue))

watch(
  () => props.modelValue,
  (next) => {
    const formatted = formatRawDigits(next)
    if (formatted !== displayValue.value) {
      displayValue.value = formatted
    }
  }
)

const numericValue = computed<number | null>(() => {
  if (props.modelValue === null || props.modelValue === undefined || !Number.isFinite(props.modelValue)) {
    return null
  }
  return Math.trunc(props.modelValue)
})

const readableHint = computed(() => {
  if (!props.showUnitHint) return ''
  const val = numericValue.value
  if (val === null || val <= 0) return ''
  if (!isFocused.value && props.compact) return ''
  return formatToman(val)
})

function countDigitsBeforeCursor(str: string, cursor: number): number {
  let count = 0
  for (let i = 0; i < Math.min(cursor, str.length); i++) {
    const ch = str[i]
    if (ch && /[0-9۰-۹٠-٩]/.test(ch)) count++
  }
  return count
}

function findCursorIndexForDigitCount(str: string, digitCount: number): number {
  if (digitCount <= 0) return 0
  let seen = 0
  for (let i = 0; i < str.length; i++) {
    if (/[0-9]/.test(str[i] || '')) {
      seen++
      if (seen >= digitCount) return i + 1
    }
  }
  return str.length
}

function handleInput(event: Event) {
  const target = event.target as HTMLInputElement
  const raw = target.value
  const selectionStart = target.selectionStart ?? raw.length
  const digitsBeforeCursor = countDigitsBeforeCursor(raw, selectionStart)

  const normalizedDigits = toEn(raw).replace(/[^0-9]/g, '')
  if (!normalizedDigits) {
    displayValue.value = ''
    target.value = ''
    emit('update:modelValue', null)
    return
  }

  // Strip leading zeros cleanly unless the user entered just "0"
  const cleanDigits = normalizedDigits.replace(/^0+(?=\d)/, '')
  const parsed = Number(cleanDigits)

  if (!Number.isSafeInteger(parsed)) {
    // Keep prior valid value if input overflows JS safe integer
    const fallback = formatRawDigits(props.modelValue)
    displayValue.value = fallback
    target.value = fallback
    return
  }

  const formatted = parsed.toLocaleString('en-US')
  displayValue.value = formatted
  target.value = formatted
  emit('update:modelValue', parsed)

  nextTick(() => {
    const el = inputRef.value
    if (!el || document.activeElement !== el) return
    const nextCursor = findCursorIndexForDigitCount(formatted, digitsBeforeCursor)
    el.setSelectionRange(nextCursor, nextCursor)
  })
}

function handleFocus(event: FocusEvent) {
  isFocused.value = true
  emit('focus', event)
}

function handleBlur(event: FocusEvent) {
  isFocused.value = false
  displayValue.value = formatRawDigits(props.modelValue)
  emit('blur', event)
}
</script>

<template>
  <div class="w-full space-y-1">
    <div class="relative flex items-center">
      <input
        :id="id"
        ref="inputRef"
        :value="displayValue"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        dir="ltr"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
        :aria-label="ariaLabel"
        :aria-invalid="invalid || undefined"
        class="w-full rounded-xl border font-mono tabular-nums font-bold text-slate-900 bg-slate-50 focus:bg-white outline-hidden transition-colors text-end disabled:opacity-60 disabled:cursor-not-allowed placeholder:text-end placeholder:font-sans placeholder:font-normal placeholder:text-slate-400"
        :class="[
          compact
            ? 'h-8 px-2.5 pe-11 text-[11px]'
            : 'h-10 px-3.5 pe-12 text-xs',
          invalid
            ? 'border-rose focus:border-rose bg-rose/5'
            : 'border-slate-200 focus:border-ink',
        ]"
        @input="handleInput"
        @focus="handleFocus"
        @blur="handleBlur"
      >
      <span
        class="pointer-events-none select-none absolute end-2.5 text-[10px] font-medium text-slate-400"
      >
        تومان
      </span>
    </div>
    <p
      v-if="readableHint"
      class="text-[10px] font-medium text-slate-500 tabular-nums text-start"
    >
      {{ readableHint }}
    </p>
  </div>
</template>
