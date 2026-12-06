<!-- frontend/app/components/ops/accounting/AccountingChannelBreakdown.vue -->
<script setup lang="ts">
import { Store, Globe, CreditCard } from '@lucide/vue'
import { toFa, formatToman } from '~/utils/format'
import type {
  ChannelMetric,
  PaymentBreakdownRow,
} from '~/composables/ops/useAdminAccounting'

defineProps<{
  channels: ChannelMetric[]
  payments: PaymentBreakdownRow[]
}>()
</script>

<template>
  <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
    <!-- تفکیک کانال فروش (آنلاین در برابر حضوری POS) -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 class="text-sm font-black text-slate-900">
          عملکرد کانال‌های فروش
        </h2>
        <span class="text-[11px] text-slate-500">مقایسه فروش آنلاین و حضوری (POS)</span>
      </div>

      <div class="space-y-4">
        <div
          v-for="ch in channels"
          :key="ch.channel"
          class="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <div
                class="w-7 h-7 rounded-lg flex items-center justify-center"
                :class="ch.channel === 'offline_pos' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-800'"
              >
                <Store v-if="ch.channel === 'offline_pos'" class="w-3.5 h-3.5" />
                <Globe v-else class="w-3.5 h-3.5" />
              </div>
              <div>
                <div class="text-xs font-bold text-slate-900">{{ ch.label }}</div>
                <div class="text-[11px] text-slate-500">
                  {{ toFa(ch.ordersCount) }} سفارش
                </div>
              </div>
            </div>

            <div class="text-end font-mono tabular-nums">
              <div class="text-xs font-black text-slate-900">
                {{ formatToman(ch.netSales) }}
              </div>
              <div class="text-[11px] font-bold text-emerald-700">
                سود ناخالص: {{ formatToman(ch.grossProfit) }}
              </div>
            </div>
          </div>

          <div class="space-y-1">
            <div class="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                class="h-full rounded-full transition-all duration-300"
                :class="ch.channel === 'offline_pos' ? 'bg-amber-500' : 'bg-ink'"
                :style="{ width: `${Math.min(100, Math.max(0, ch.sharePercent))}%` }"
              />
            </div>
            <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono tabular-nums">
              <span>COGS: {{ formatToman(ch.cogs) }}</span>
              <span>سهم فروش: {{ toFa(ch.sharePercent) }}٪</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- تفکیک روش‌های پرداخت -->
    <div class="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 class="text-sm font-black text-slate-900 flex items-center gap-1.5">
          <CreditCard class="w-4 h-4 text-slate-600" />
          <span>تفکیک روش‌های پرداخت</span>
        </h2>
        <span class="text-[11px] text-slate-500">بر اساس فیلتر جاری</span>
      </div>

      <div v-if="payments.length === 0" class="py-10 text-center text-xs text-slate-500">
        تراکنشی در بازه و کانال انتخاب‌شده ثبت نشده است.
      </div>

      <div v-else class="space-y-3">
        <div
          v-for="pay in payments"
          :key="pay.method"
          class="space-y-1.5"
        >
          <div class="flex items-center justify-between text-xs">
            <div class="flex items-center gap-2">
              <span class="font-bold text-slate-800">{{ pay.method }}</span>
              <span class="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">
                {{ toFa(pay.ordersCount) }} سفارش
              </span>
            </div>
            <div class="font-mono tabular-nums font-bold text-slate-900">
              {{ formatToman(pay.totalAmount) }}
              <span class="text-[10px] text-slate-500 ms-1">({{ toFa(pay.sharePercent) }}٪)</span>
            </div>
          </div>

          <div class="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              class="h-full rounded-full bg-slate-700 transition-all duration-300"
              :style="{ width: `${Math.min(100, Math.max(0, pay.sharePercent))}%` }"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
