<!-- frontend/app/components/ops/accounting/AccountingProfitTable.vue -->
<script setup lang="ts">
import { Store, Globe, FileSpreadsheet } from '@lucide/vue'
import { toFa, formatToman } from '~/utils/format'
import type { AccountingOrderRow } from '~/composables/ops/useAdminAccounting'

defineProps<{
  rows: AccountingOrderRow[]
  isLoading: boolean
}>()

const getPaymentBadge = (status: AccountingOrderRow['paymentStatus']) => {
  switch (status) {
    case 'paid':
      return { label: 'تسویه‌شده', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    case 'canceled':
      return { label: 'لغو / مرجوع', cls: 'bg-rose-50 text-rose border-rose-200' }
    default:
      return { label: 'در انتظار پرداخت', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
  }
}
</script>

<template>
  <div class="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
    <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
      <div>
        <h2 class="text-sm font-black text-slate-900">
          دفتر کل فروش و سود ناخالص سفارش‌ها
        </h2>
        <p class="text-[11px] text-slate-500 mt-0.5">
          جزئیات فروش خالص، بهای تمام‌شده (COGS) و حاشیه سود به تفکیک هر سفارش
        </p>
      </div>
      <span class="text-xs font-mono font-bold text-slate-600 tabular-nums">
        {{ toFa(rows.length) }} ردیف
      </span>
    </div>

    <div v-if="isLoading && rows.length === 0" class="p-6 space-y-3">
      <div v-for="i in 5" :key="i" class="h-11 rounded-xl bg-slate-100 animate-pulse" />
    </div>

    <div v-else-if="rows.length === 0" class="p-12 text-center space-y-2">
      <FileSpreadsheet class="w-8 h-8 text-slate-300 mx-auto" />
      <p class="text-sm font-bold text-slate-700">
        سفارشی در بازه و کانال انتخاب‌شده یافت نشد
      </p>
      <p class="text-xs text-slate-500">
        بازه زمانی یا فیلتر کانال فروش را تغییر دهید تا گردش مالی سفارش‌ها نمایش داده شود.
      </p>
    </div>

    <div v-else class="overflow-x-auto">
      <table class="w-full text-start text-xs border-collapse">
        <thead class="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
          <tr>
            <th class="p-3.5 text-start">شماره سفارش</th>
            <th class="p-3.5 text-start">تاریخ</th>
            <th class="p-3.5 text-start">کانال فروش</th>
            <th class="p-3.5 text-end">فروش خالص</th>
            <th class="p-3.5 text-end">بهای تمام‌شده</th>
            <th class="p-3.5 text-end">سود ناخالص</th>
            <th class="p-3.5 text-center">حاشیه سود</th>
            <th class="p-3.5 text-center">وضعیت پرداخت</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr v-for="row in rows" :key="row.orderNumber" class="hover:bg-slate-50/70">
            <td class="p-3.5 font-mono font-bold text-slate-900">
              {{ row.orderNumber }}
            </td>
            <td class="p-3.5 text-slate-600 whitespace-nowrap">
              {{ row.createdAt }}
            </td>
            <td class="p-3.5">
              <span
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold"
                :class="
                  row.salesChannel === 'offline_pos'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                "
              >
                <Store v-if="row.salesChannel === 'offline_pos'" class="w-2.5 h-2.5" />
                <Globe v-else class="w-2.5 h-2.5" />
                <span>{{ row.salesChannel === 'offline_pos' ? 'حضوری (POS)' : 'آنلاین' }}</span>
              </span>
            </td>
            <td class="p-3.5 text-end font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
              {{ formatToman(row.netSales) }}
            </td>
            <td class="p-3.5 text-end font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {{ formatToman(row.cogs) }}
            </td>
            <td
              class="p-3.5 text-end font-mono tabular-nums font-bold whitespace-nowrap"
              :class="row.grossProfit >= 0 ? 'text-emerald-700' : 'text-rose'"
            >
              {{ formatToman(row.grossProfit) }}
            </td>
            <td class="p-3.5 text-center font-mono tabular-nums font-bold text-slate-700">
              {{ toFa(row.marginPercent.toFixed(1)) }}٪
            </td>
            <td class="p-3.5 text-center">
              <span
                class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold"
                :class="getPaymentBadge(row.paymentStatus).cls"
              >
                {{ getPaymentBadge(row.paymentStatus).label }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
