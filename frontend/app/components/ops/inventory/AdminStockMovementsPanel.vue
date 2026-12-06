<!-- frontend/app/components/ops/inventory/AdminStockMovementsPanel.vue -->
<script setup lang="ts">
import { History, ArrowDownLeft, ArrowUpRight, Info } from '@lucide/vue'
import { toFa } from '~/utils/format'
import {
  STOCK_MOVEMENT_LABELS,
  type InventoryMovementEntry,
} from '~/composables/ops/useAdminInventory'

defineProps<{
  movements: InventoryMovementEntry[]
  isLoading: boolean
  apiSupported: boolean | null
}>()
</script>

<template>
  <div class="space-y-4">
    <div
      v-if="apiSupported === false"
      class="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-100/70 p-3.5 text-xs text-slate-600"
    >
      <Info class="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
      <p>
        اندپوینت تاریخچه سراسری گردش انبار هنوز در سرور فعال نشده است؛ تغییرات موجودی و فروش‌های حضوری ثبت‌شده در این نشست در جدول زیر نمایش داده می‌شوند.
      </p>
    </div>

    <div class="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
      <div v-if="isLoading" class="p-6 space-y-3">
        <div v-for="i in 4" :key="i" class="h-11 rounded-xl bg-slate-100 animate-pulse" />
      </div>

      <div v-else-if="movements.length === 0" class="p-12 text-center space-y-2">
        <History class="w-8 h-8 text-slate-300 mx-auto" />
        <p class="text-sm font-bold text-slate-700">
          هنوز گردشی برای نمایش ثبت نشده است
        </p>
        <p class="text-xs text-slate-500">
          با افزایش یا اصلاح موجودی کالاها و ثبت فروش حضوری، رخدادهای انبار در این فهرست ثبت می‌شوند.
        </p>
      </div>

      <div v-else class="overflow-x-auto">
        <table class="w-full text-start text-xs border-collapse">
          <thead class="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
            <tr>
              <th class="p-3.5 text-start">کالا و تنوع</th>
              <th class="p-3.5 text-start">علت گردش</th>
              <th class="p-3.5 text-center">تغییر</th>
              <th class="p-3.5 text-start">توضیحات / سفارش</th>
              <th class="p-3.5 text-end">زمان</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            <tr v-for="item in movements" :key="item.id" class="hover:bg-slate-50/70">
              <td class="p-3.5">
                <div class="font-bold text-slate-900">{{ item.productTitle }}</div>
                <div class="text-[11px] text-slate-500">
                  {{ item.variantLabel }}
                  <span v-if="item.sku" class="font-mono ms-1" dir="ltr">({{ item.sku }})</span>
                </div>
              </td>

              <td class="p-3.5">
                <span class="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                  {{ STOCK_MOVEMENT_LABELS[item.reason] || item.reason }}
                </span>
              </td>

              <td class="p-3.5 text-center font-mono tabular-nums font-bold">
                <span
                  class="inline-flex items-center gap-0.5"
                  :class="item.delta >= 0 ? 'text-emerald-700' : 'text-rose'"
                >
                  <ArrowUpRight v-if="item.delta >= 0" class="w-3.5 h-3.5" />
                  <ArrowDownLeft v-else class="w-3.5 h-3.5" />
                  {{ item.delta >= 0 ? `+${toFa(item.delta)}` : toFa(item.delta) }}
                </span>
              </td>

              <td class="p-3.5 text-slate-600">
                <span v-if="item.orderNumber" class="font-mono font-bold text-ink">
                  {{ item.orderNumber }}
                </span>
                <span v-else-if="item.note">{{ item.note }}</span>
                <span v-else class="text-slate-400">—</span>
              </td>

              <td class="p-3.5 text-end text-[11px] text-slate-500 font-mono">
                {{ item.createdAt }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
