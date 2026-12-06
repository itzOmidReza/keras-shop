<!-- frontend/app/components/ops/inventory/AdminInventoryKpis.vue -->
<script setup lang="ts">
import {
  Boxes,
  PackageCheck,
  AlertTriangle,
  PackageX,
} from '@lucide/vue'
import { toFa } from '~/utils/format'

defineProps<{
  totalSkus: number
  totalPhysicalUnits: number
  lowStockCount: number
  outOfStockCount: number
}>()
</script>

<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    <div class="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">تنوع‌های فعال (SKU)</span>
        <div class="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
          <Boxes class="w-4 h-4" />
        </div>
      </div>
      <div class="text-2xl font-black text-slate-900 font-mono tabular-nums">
        {{ toFa(totalSkus) }} <span class="text-xs font-sans font-normal text-slate-500">تنوع</span>
      </div>
    </div>

    <div class="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">موجودی فیزیکی انبار</span>
        <div class="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
          <PackageCheck class="w-4 h-4" />
        </div>
      </div>
      <div class="text-2xl font-black text-slate-900 font-mono tabular-nums">
        {{ toFa(totalPhysicalUnits) }} <span class="text-xs font-sans font-normal text-slate-500">عدد</span>
      </div>
    </div>

    <div class="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">رو به اتمام (کمتر از ۵)</span>
        <div class="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
          <AlertTriangle class="w-4 h-4" />
        </div>
      </div>
      <div class="text-2xl font-black text-amber-700 font-mono tabular-nums">
        {{ toFa(lowStockCount) }} <span class="text-xs font-sans font-normal text-slate-500">تنوع</span>
      </div>
    </div>

    <div class="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-2xs space-y-2.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-500">ناموجود در انبار</span>
        <div class="w-8 h-8 rounded-xl bg-rose-50 text-rose flex items-center justify-center">
          <PackageX class="w-4 h-4" />
        </div>
      </div>
      <div class="text-2xl font-black text-rose font-mono tabular-nums">
        {{ toFa(outOfStockCount) }} <span class="text-xs font-sans font-normal text-slate-500">تنوع</span>
      </div>
    </div>
  </div>
</template>
