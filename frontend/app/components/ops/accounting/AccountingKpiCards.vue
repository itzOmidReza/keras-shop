<!-- frontend/app/components/ops/accounting/AccountingKpiCards.vue -->
<script setup lang="ts">
import {
  TrendingUp,
  Coins,
  Percent,
  Receipt,
  Wallet,
} from '@lucide/vue'
import { toFa, formatToman } from '~/utils/format'
import type { AccountingSummaryMetrics } from '~/composables/ops/useAdminAccounting'

defineProps<{
  metrics: AccountingSummaryMetrics
  expensesCount: number
}>()
</script>

<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
    <!-- ۱. فروش خالص -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">فروش خالص</span>
        <div class="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
          <TrendingUp class="w-4 h-4" />
        </div>
      </div>
      <div class="text-lg sm:text-xl font-black text-slate-900 font-mono tabular-nums">
        {{ formatToman(metrics.netSales, false) }}
        <span class="text-[11px] font-sans font-normal text-slate-500">تومان</span>
      </div>
      <p class="text-[11px] text-slate-500 font-mono tabular-nums">
        ناخالص: {{ formatToman(metrics.grossRevenue, false) }} • تخفیف: {{ formatToman(metrics.totalDiscounts, false) }}
      </p>
    </div>

    <!-- ۲. بهای تمام‌شده کالا (COGS) -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">بهای تمام‌شده (COGS)</span>
        <div class="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
          <Coins class="w-4 h-4" />
        </div>
      </div>
      <div class="text-lg sm:text-xl font-black text-slate-900 font-mono tabular-nums">
        {{ formatToman(metrics.totalCogs, false) }}
        <span class="text-[11px] font-sans font-normal text-slate-500">تومان</span>
      </div>
      <p class="text-[11px] text-slate-500">
        مجموع {{ toFa(metrics.unitsSold) }} قلم در {{ toFa(metrics.ordersCount) }} سفارش
      </p>
    </div>

    <!-- ۳. سود ناخالص و حاشیه سود -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">سود ناخالص</span>
        <div class="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <Percent class="w-4 h-4" />
        </div>
      </div>
      <div
        class="text-lg sm:text-xl font-black font-mono tabular-nums"
        :class="metrics.grossProfit >= 0 ? 'text-slate-900' : 'text-rose'"
      >
        {{ formatToman(metrics.grossProfit, false) }}
        <span class="text-[11px] font-sans font-normal text-slate-500">تومان</span>
      </div>
      <p class="text-[11px] font-bold text-blue-700 font-mono tabular-nums">
        حاشیه سود: {{ toFa(metrics.grossMarginPercent.toFixed(1)) }}٪
      </p>
    </div>

    <!-- ۴. هزینه‌های جاری -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">هزینه‌های جاری</span>
        <div class="w-8 h-8 rounded-xl bg-rose-50 text-rose flex items-center justify-center">
          <Receipt class="w-4 h-4" />
        </div>
      </div>
      <div class="text-lg sm:text-xl font-black text-rose font-mono tabular-nums">
        {{ formatToman(metrics.operatingExpenses, false) }}
        <span class="text-[11px] font-sans font-normal text-slate-500">تومان</span>
      </div>
      <p class="text-[11px] text-slate-500">
        {{ toFa(expensesCount) }} ردیف هزینه ثبت‌شده
      </p>
    </div>

    <!-- ۵. سود خالص -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">سود خالص دوره</span>
        <div
          class="w-8 h-8 rounded-xl flex items-center justify-center"
          :class="metrics.netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose'"
        >
          <Wallet class="w-4 h-4" />
        </div>
      </div>
      <div
        class="text-lg sm:text-xl font-black font-mono tabular-nums"
        :class="metrics.netProfit >= 0 ? 'text-emerald-700' : 'text-rose'"
      >
        {{ formatToman(metrics.netProfit, false) }}
        <span class="text-[11px] font-sans font-normal text-slate-500">تومان</span>
      </div>
      <p class="text-[11px] text-slate-500 font-mono tabular-nums">
        حمل دریافتی: {{ formatToman(metrics.shippingCollected, false) }} تومان
      </p>
    </div>
  </div>
</template>
