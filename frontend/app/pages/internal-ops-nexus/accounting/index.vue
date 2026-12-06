<!-- frontend/app/pages/internal-ops-nexus/accounting/index.vue -->
<script setup lang="ts">
import {
  Plus,
  Download,
  RefreshCw,
  Info,
} from '@lucide/vue'
import type {
  AccountingChannelFilter,
  AccountingPeriod,
} from '~/composables/ops/useAdminAccounting'

definePageMeta({
  layout: 'ops',
  middleware: ['ops-guard'],
})

useSeoMeta({
  title: 'حسابداری و گزارش‌های مالی | آتلیه کراس',
  robots: 'noindex, nofollow',
})

const {
  period,
  dateFrom,
  dateTo,
  channelFilter,
  isLoading,
  isSavingExpense,
  expensesApiSupported,
  metrics,
  channelBreakdown,
  paymentBreakdown,
  filteredLedgerOrders,
  filteredExpenses,
  loadAccountingData,
  addExpense,
  deleteExpense,
  exportAccountingCsv,
} = useAdminAccounting()

const isExpenseModalOpen = ref(false)

onMounted(() => {
  void loadAccountingData()
})

const periodOptions: { id: AccountingPeriod; label: string }[] = [
  { id: 'today', label: 'امروز' },
  { id: '7d', label: '۷ روز گذشته' },
  { id: '30d', label: '۳۰ روز گذشته' },
  { id: 'all', label: 'کل دوره' },
  { id: 'custom', label: 'بازه دلخواه' },
]

const channelOptions: { id: AccountingChannelFilter; label: string }[] = [
  { id: 'all', label: 'همه کانال‌ها' },
  { id: 'online', label: 'فروش آنلاین' },
  { id: 'offline_pos', label: 'فروش حضوری (POS)' },
]

const handleAddExpense = async (payload: Parameters<typeof addExpense>[0]) => {
  const ok = await addExpense(payload)
  if (ok) {
    isExpenseModalOpen.value = false
  }
}
</script>

<template>
  <div class="space-y-6 font-sans" data-testid="nexus-accounting-view">
    <!-- هدر و اکشن‌های اصلی -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          حسابداری و گزارش سود و زیان
        </h1>
        <p class="text-xs sm:text-sm text-slate-500 mt-1">
          محاسبه فروش خالص، بهای تمام‌شده کالا (COGS)، سود ناخالص و هزینه‌های جاری فروشگاه
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="accounting-add-expense-btn"
          class="h-10 px-4 rounded-xl bg-ink hover:bg-ink/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
          @click="isExpenseModalOpen = true"
        >
          <Plus class="w-4 h-4" />
          <span>ثبت هزینه جدید</span>
        </button>

        <button
          type="button"
          data-testid="accounting-export-csv-btn"
          class="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          @click="exportAccountingCsv"
        >
          <Download class="w-3.5 h-3.5" />
          <span>خروجی اکسل (CSV)</span>
        </button>

        <button
          type="button"
          :disabled="isLoading"
          class="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          @click="loadAccountingData(true)"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isLoading }" />
          <span>بروزرسانی</span>
        </button>
      </div>
    </div>

    <!-- نوار فیلتر بازه زمانی و کانال فروش -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs space-y-3">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="opt in periodOptions"
            :key="opt.id"
            type="button"
            class="h-8.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            :class="period === opt.id ? 'bg-ink text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'"
            @click="period = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="ch in channelOptions"
            :key="ch.id"
            type="button"
            class="h-8.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            :class="channelFilter === ch.id ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'"
            @click="channelFilter = ch.id"
          >
            {{ ch.label }}
          </button>
        </div>
      </div>

      <div v-if="period === 'custom'" class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
        <div class="flex items-center gap-2">
          <label class="font-bold text-slate-700 shrink-0">از تاریخ:</label>
          <input
            v-model="dateFrom"
            type="date"
            dir="ltr"
            class="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-slate-900 outline-hidden focus:border-ink"
          >
        </div>
        <div class="flex items-center gap-2">
          <label class="font-bold text-slate-700 shrink-0">تا تاریخ:</label>
          <input
            v-model="dateTo"
            type="date"
            dir="ltr"
            class="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-slate-900 outline-hidden focus:border-ink"
          >
        </div>
      </div>
    </div>

    <div
      v-if="expensesApiSupported === false"
      class="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-100/70 p-3.5 text-xs text-slate-600"
    >
      <Info class="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
      <p>
        اندپوینت حسابداری سرور هنوز متصل نشده است؛ شاخص‌های فروش و سود بر اساس سفارش‌ها و قیمت خرید تنوع‌ها محاسبه شده و هزینه‌های جاری به‌صورت محلی در مرورگر ذخیره می‌شوند.
      </p>
    </div>

    <AccountingKpiCards
      :metrics="metrics"
      :expenses-count="filteredExpenses.length"
    />

    <AccountingChannelBreakdown
      :channels="channelBreakdown"
      :payments="paymentBreakdown"
    />

    <AccountingProfitTable
      :rows="filteredLedgerOrders"
      :is-loading="isLoading"
    />

    <AccountingExpensesPanel
      :expenses="filteredExpenses"
      :is-saving="isSavingExpense"
      :modal-open="isExpenseModalOpen"
      @update:modal-open="isExpenseModalOpen = $event"
      @add="handleAddExpense"
      @delete="deleteExpense"
    />
  </div>
</template>
