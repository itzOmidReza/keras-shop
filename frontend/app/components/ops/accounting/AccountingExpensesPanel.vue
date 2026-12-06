<!-- frontend/app/components/ops/accounting/AccountingExpensesPanel.vue -->
<script setup lang="ts">
import { Plus, Trash2, Receipt, X } from '@lucide/vue'
import { formatDate, formatToman } from '~/utils/format'
import {
  EXPENSE_CATEGORIES,
  type AccountingExpense,
  type ExpenseCategory,
} from '~/composables/ops/useAdminAccounting'

const props = defineProps<{
  expenses: AccountingExpense[]
  isSaving: boolean
  modalOpen: boolean
}>()

const emit = defineEmits<{
  'update:modalOpen': [open: boolean]
  add: [payload: {
    title: string
    category: ExpenseCategory | string
    amount: number
    date: string
    note?: string
  }]
  delete: [id: string]
}>()

const titleInput = ref('')
const categoryInput = ref<ExpenseCategory>(EXPENSE_CATEGORIES[0])
const amountInput = ref<number | null>(null)
const dateInput = ref(new Date().toISOString().slice(0, 10))
const noteInput = ref('')

watch(
  () => props.modalOpen,
  (isOpen) => {
    if (isOpen) {
      titleInput.value = ''
      categoryInput.value = EXPENSE_CATEGORIES[0]
      amountInput.value = null
      dateInput.value = new Date().toISOString().slice(0, 10)
      noteInput.value = ''
    }
  },
)

const sanitizeAmount = () => {
  if (amountInput.value == null) return
  amountInput.value = Math.max(0, Math.round(Number(amountInput.value) || 0))
}

const handleCreate = () => {
  sanitizeAmount()
  emit('add', {
    title: titleInput.value.trim(),
    category: categoryInput.value,
    amount: Math.max(0, Math.round(Number(amountInput.value) || 0)),
    date: dateInput.value || new Date().toISOString().slice(0, 10),
    note: noteInput.value.trim() || undefined,
  })
}
</script>

<template>
  <div class="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
    <div class="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-sm font-black text-slate-900">
          هزینه‌های جاری فروشگاه و آتلیه
        </h2>
        <p class="text-[11px] text-slate-500 mt-0.5">
          ثبت اجاره، بسته‌بندی، ارسال، تبلیغات و حقوق جهت محاسبه دقیق سود خالص
        </p>
      </div>

      <button
        type="button"
        class="h-9 px-3.5 rounded-xl bg-ink hover:bg-ink/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        @click="emit('update:modalOpen', true)"
      >
        <Plus class="w-3.5 h-3.5" />
        <span>ثبت هزینه جدید</span>
      </button>
    </div>

    <div v-if="expenses.length === 0" class="p-10 text-center space-y-2">
      <Receipt class="w-8 h-8 text-slate-300 mx-auto" />
      <p class="text-sm font-bold text-slate-700">
        هنوز هزینه‌ای در این بازه ثبت نشده است
      </p>
      <p class="text-xs text-slate-500">
        با ثبت هزینه‌های جاری (اجاره، بسته‌بندی، تبلیغات و ...)، سود خالص دوره به‌طور خودکار محاسبه می‌شود.
      </p>
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-start text-xs border-collapse">
        <thead class="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
          <tr>
            <th class="p-3.5 text-start">عنوان هزینه</th>
            <th class="p-3.5 text-start">دسته‌بندی</th>
            <th class="p-3.5 text-start">تاریخ</th>
            <th class="p-3.5 text-start">توضیحات</th>
            <th class="p-3.5 text-end">مبلغ (تومان)</th>
            <th class="p-3.5 text-end">حذف</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="exp in expenses" :key="exp.id" class="hover:bg-slate-50/70">
            <td class="p-3.5 font-bold text-slate-900">{{ exp.title }}</td>
            <td class="p-3.5">
              <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                {{ exp.category }}
              </span>
            </td>
            <td class="p-3.5 text-slate-600 whitespace-nowrap">
              {{ formatDate(exp.date) || exp.date }}
            </td>
            <td class="p-3.5 text-slate-500 max-w-xs truncate">
              {{ exp.note || '—' }}
            </td>
            <td class="p-3.5 text-end font-mono tabular-nums font-bold text-rose whitespace-nowrap">
              {{ formatToman(exp.amount) }}
            </td>
            <td class="p-3.5 text-end">
              <button
                type="button"
                aria-label="حذف هزینه"
                class="p-1.5 rounded-lg text-slate-400 hover:text-rose hover:bg-rose-50 cursor-pointer transition-colors"
                @click="emit('delete', exp.id)"
              >
                <Trash2 class="w-3.5 h-3.5" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- مودال ثبت هزینه جدید -->
    <Teleport to="body">
      <div
        v-if="modalOpen"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans"
        role="dialog"
        @click.self="emit('update:modalOpen', false)"
      >
        <div class="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
          <div class="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 class="text-sm font-black text-slate-900">
              ثبت هزینه جاری جدید
            </h3>
            <button
              type="button"
              aria-label="بستن پنجره"
              class="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              @click="emit('update:modalOpen', false)"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <div class="space-y-3 text-xs">
            <div class="space-y-1">
              <label class="block font-bold text-slate-800">عنوان هزینه:</label>
              <input
                v-model="titleInput"
                type="text"
                placeholder="مثال: خرید کارتن و کاغذ پوستی بسته‌بندی"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 outline-hidden focus:border-ink"
              >
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="space-y-1">
                <label class="block font-bold text-slate-800">دسته‌بندی:</label>
                <select
                  v-model="categoryInput"
                  class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 outline-hidden focus:border-ink"
                >
                  <option v-for="cat in EXPENSE_CATEGORIES" :key="cat" :value="cat">
                    {{ cat }}
                  </option>
                </select>
              </div>

              <div class="space-y-1">
                <label class="block font-bold text-slate-800">تاریخ هزینه:</label>
                <input
                  v-model="dateInput"
                  type="date"
                  dir="ltr"
                  class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono text-slate-900 outline-hidden focus:border-ink"
                >
              </div>
            </div>

            <div class="space-y-1">
              <label class="block font-bold text-slate-800">مبلغ هزینه (تومان):</label>
              <input
                v-model.number="amountInput"
                type="number"
                min="0"
                step="1000"
                placeholder="مثال: 450000"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white font-mono font-bold text-slate-900 outline-hidden focus:border-ink"
                @blur="sanitizeAmount"
              >
            </div>

            <div class="space-y-1">
              <label class="block font-bold text-slate-800">یادداشت (اختیاری):</label>
              <input
                v-model="noteInput"
                type="text"
                placeholder="توضیحات تکمیلی یا شماره فاکتور"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-slate-900 outline-hidden focus:border-ink"
              >
            </div>
          </div>

          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              class="h-9 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              @click="emit('update:modalOpen', false)"
            >
              انصراف
            </button>
            <button
              type="button"
              data-testid="submit-expense-btn"
              :disabled="isSaving"
              class="h-9 px-4 rounded-xl bg-ink hover:bg-ink/90 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              @click="handleCreate"
            >
              {{ isSaving ? 'در حال ذخیره...' : 'ثبت هزینه' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
