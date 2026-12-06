<!-- frontend/app/components/ops/inventory/AdminInventoryTable.vue -->
<script setup lang="ts">
import {
  Shirt,
  Plus,
  Minus,
  SlidersHorizontal,
  X,
} from '@lucide/vue'
import { toFa, formatToman } from '~/utils/format'
import {
  LOW_STOCK_THRESHOLD,
  type InventoryVariantRow,
  type StockAdjustmentReason,
} from '~/composables/ops/useAdminInventory'

const props = defineProps<{
  rows: InventoryVariantRow[]
  isLoading: boolean
  updatingVariantIds: Record<string, boolean>
}>()

const emit = defineEmits<{
  adjust: [payload: {
    row: InventoryVariantRow
    newStock: number
    reason: StockAdjustmentReason
    note?: string
  }]
}>()

const editingRow = ref<InventoryVariantRow | null>(null)
const targetStock = ref<number>(0)
const adjustReason = ref<StockAdjustmentReason>('restock')
const adjustNote = ref('')

const openAdjustModal = (row: InventoryVariantRow) => {
  editingRow.value = row
  targetStock.value = row.stock
  adjustReason.value = 'restock'
  adjustNote.value = ''
}

const isRowUpdating = (variantId: string) => Boolean(props.updatingVariantIds[variantId])

const clampTargetStock = () => {
  targetStock.value = Math.max(0, Math.round(Number(targetStock.value) || 0))
}

const submitModalAdjust = () => {
  if (!editingRow.value || isRowUpdating(editingRow.value.variantId)) return
  clampTargetStock()
  emit('adjust', {
    row: editingRow.value,
    newStock: targetStock.value,
    reason: adjustReason.value,
    note: adjustNote.value.trim() || undefined,
  })
  editingRow.value = null
}

const quickDelta = (row: InventoryVariantRow, delta: number) => {
  const next = Math.max(0, row.stock + delta)
  emit('adjust', {
    row,
    newStock: next,
    reason: delta > 0 ? 'restock' : 'adjustment',
  })
}

const getStockStatusBadge = (available: number) => {
  if (available === 0) {
    return {
      label: 'ناموجود',
      cls: 'bg-rose-50 text-rose border-rose-200',
    }
  }
  if (available < LOW_STOCK_THRESHOLD) {
    return {
      label: 'کم‌موجودی',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    }
  }
  return {
    label: 'موجود',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  }
}
</script>

<template>
  <div class="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
    <div v-if="props.isLoading && props.rows.length === 0" class="p-6 space-y-3">
      <div v-for="i in 5" :key="i" class="h-12 rounded-xl bg-slate-100 animate-pulse" />
    </div>

    <div v-else-if="props.rows.length === 0" class="p-12 text-center space-y-2">
      <Shirt class="w-8 h-8 text-slate-300 mx-auto" />
      <p class="text-sm font-bold text-slate-700">
        تنوع کالایی با این فیلتر یافت نشد
      </p>
      <p class="text-xs text-slate-500">
        فیلتر جست‌وجو یا وضعیت موجودی را تغییر دهید تا تنوع‌های کاتالوگ نمایش داده شوند.
      </p>
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-start text-xs border-collapse">
        <thead class="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
          <tr>
            <th class="p-3.5 text-start">محصول و کد SKU</th>
            <th class="p-3.5 text-start">رنگ و سایز</th>
            <th class="p-3.5 text-start">قیمت فروش</th>
            <th class="p-3.5 text-center">فیزیکی / قابل فروش</th>
            <th class="p-3.5 text-center">وضعیت</th>
            <th class="p-3.5 text-end">تنظیم موجودی</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr
            v-for="row in props.rows"
            :key="`${row.productSlug}-${row.variantId}-${row.sku}`"
            class="hover:bg-slate-50/70 transition-colors"
            data-testid="inventory-variant-row"
          >
            <td class="p-3.5">
              <div class="flex items-center gap-3">
                <img
                  v-if="row.thumbnail"
                  :src="row.thumbnail"
                  :alt="row.productTitle"
                  class="w-10 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                >
                <div v-else class="w-10 h-12 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                  <Shirt class="w-4 h-4 text-slate-400" />
                </div>
                <div class="min-w-0">
                  <NuxtLink
                    :to="`/internal-ops-nexus/products/${row.productId}/edit`"
                    class="font-bold text-slate-900 hover:text-ink text-xs truncate max-w-[220px] block"
                  >
                    {{ row.productTitle }}
                  </NuxtLink>
                  <div class="flex items-center gap-1.5 mt-0.5">
                    <span class="text-[10px] text-slate-500 font-mono" dir="ltr">
                      {{ row.sku }}
                    </span>
                    <span
                      v-if="!row.isActive"
                      class="px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 text-[10px] font-medium"
                    >
                      غیرفعال
                    </span>
                  </div>
                </div>
              </div>
            </td>

            <td class="p-3.5">
              <div class="flex items-center gap-2">
                <span
                  class="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                  :style="{ backgroundColor: row.colorHex }"
                />
                <span class="font-medium text-slate-800">{{ row.color }}</span>
                <span class="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                  {{ row.size }}
                </span>
              </div>
            </td>

            <td class="p-3.5 font-mono tabular-nums text-slate-800">
              <div class="font-bold">{{ formatToman(row.price) }}</div>
              <div v-if="row.costPrice != null" class="text-[10px] text-slate-400">
                خرید: {{ formatToman(row.costPrice) }}
              </div>
            </td>

            <td class="p-3.5 text-center font-mono tabular-nums">
              <div class="text-sm font-black text-slate-900">
                {{ toFa(row.availableStock) }}
              </div>
              <div v-if="row.reserved > 0" class="text-[10px] text-slate-500">
                فیزیکی: {{ toFa(row.stock) }} • رزرو: {{ toFa(row.reserved) }}
              </div>
            </td>

            <td class="p-3.5 text-center">
              <span
                class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold"
                :class="getStockStatusBadge(row.availableStock).cls"
              >
                {{ getStockStatusBadge(row.availableStock).label }}
              </span>
            </td>

            <td class="p-3.5">
              <div v-if="row.hasAdminUuid" class="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  :disabled="row.stock <= 0 || isRowUpdating(row.variantId)"
                  class="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
                  title="کاهش ۱ عدد"
                  aria-label="کاهش ۱ عدد"
                  @click="quickDelta(row, -1)"
                >
                  <Minus class="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  :disabled="isRowUpdating(row.variantId)"
                  class="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 flex items-center justify-center cursor-pointer transition-colors"
                  title="افزایش ۱ عدد"
                  aria-label="افزایش ۱ عدد"
                  @click="quickDelta(row, 1)"
                >
                  <Plus class="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  :disabled="isRowUpdating(row.variantId)"
                  class="h-7 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  @click="openAdjustModal(row)"
                >
                  <SlidersHorizontal class="w-3 h-3" />
                  <span>اصلاح</span>
                </button>
              </div>
              <div v-else class="flex justify-end">
                <NuxtLink
                  :to="`/internal-ops-nexus/products/${row.productId}/edit`"
                  class="text-[11px] font-bold text-amber-700 hover:underline"
                >
                  تعریف تنوع در ویرایش
                </NuxtLink>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- مودال اصلاح دقیق موجودی با ثبت علت -->
    <Teleport to="body">
      <div
        v-if="editingRow"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans"
        role="dialog"
        @click.self="editingRow = null"
      >
        <div class="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 class="text-sm font-black text-slate-900">
                اصلاح موجودی تنوع
              </h3>
              <p class="text-[11px] text-slate-500 mt-0.5">
                {{ editingRow.productTitle }} — {{ editingRow.color }} ({{ editingRow.size }})
              </p>
            </div>
            <button
              type="button"
              class="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="بستن پنجره"
              @click="editingRow = null"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <div class="space-y-3 text-xs">
            <div class="space-y-1">
              <label class="block font-bold text-slate-800">
                تعداد موجودی جدید (موجودی فعلی: {{ toFa(editingRow.stock) }}):
              </label>
              <input
                v-model.number="targetStock"
                type="number"
                min="0"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono font-bold text-slate-900 outline-hidden focus:border-ink"
                @blur="clampTargetStock"
              >
            </div>

            <div class="space-y-1">
              <label class="block font-bold text-slate-800">علت تغییر موجودی:</label>
              <select
                v-model="adjustReason"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 outline-hidden focus:border-ink"
              >
                <option value="restock">شارژ انبار</option>
                <option value="adjustment">اصلاح موجودی</option>
                <option value="damage">آسیب‌دیدگی / کسری</option>
              </select>
            </div>

            <div class="space-y-1">
              <label class="block font-bold text-slate-800">یادداشت (اختیاری):</label>
              <input
                v-model="adjustNote"
                type="text"
                placeholder="مثال: تحویل پارت جدید از کارگاه"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 outline-hidden focus:border-ink"
              >
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              class="h-9 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              @click="editingRow = null"
            >
              انصراف
            </button>
            <button
              type="button"
              class="h-9 px-4 rounded-xl bg-ink hover:bg-ink/90 text-white text-xs font-bold cursor-pointer"
              @click="submitModalAdjust"
            >
              ذخیره موجودی
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
