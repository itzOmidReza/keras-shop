<!-- frontend/app/pages/internal-ops-nexus/inventory/index.vue -->
<script setup lang="ts">
import { RefreshCw, Search, History, Boxes, Store } from '@lucide/vue'
import { toFa } from '~/utils/format'
import type { InventoryStatusFilter } from '~/composables/ops/useAdminInventory'

definePageMeta({
  layout: 'ops',
  middleware: ['ops-guard'],
})

useSeoMeta({
  title: 'مدیریت انبار و موجودی | آتلیه کراس',
  robots: 'noindex, nofollow',
})

const {
  searchQuery,
  statusFilter,
  isLoading,
  updatingVariantIds,
  filteredRows,
  totalSkus,
  totalPhysicalUnits,
  lowStockCount,
  outOfStockCount,
  movementsList,
  movementsSupported,
  isLoadingMovements,
  loadInventory,
  adjustVariantStock,
  fetchMovements,
} = useAdminInventory()

const { openManualOrderModal } = useAdminOrders()

const activeViewTab = ref<'stock' | 'movements'>('stock')

onMounted(() => {
  void loadInventory()
})

const openMovementsTab = () => {
  activeViewTab.value = 'movements'
  void fetchMovements()
}

const filterTabs = computed<{ id: InventoryStatusFilter; label: string; count: number }[]>(() => [
  { id: 'all', label: 'همه تنوع‌ها', count: totalSkus.value },
  { id: 'low_stock', label: 'کم‌موجودی', count: lowStockCount.value },
  { id: 'out_of_stock', label: 'ناموجود', count: outOfStockCount.value },
])
</script>

<template>
  <div class="space-y-6 font-sans" data-testid="nexus-inventory-view">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          مدیریت انبار و موجودی تنوع‌ها
        </h1>
        <p class="text-xs sm:text-sm text-slate-500 mt-1">
          پایش موجودی تمام رنگ‌ها و سایزها، شارژ سریع انبار و رصد گردش کالا
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="inventory-quick-pos-btn"
          class="h-10 px-4 rounded-xl bg-ink hover:bg-ink/90 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
          @click="openManualOrderModal('offline_pos')"
        >
          <Store class="w-4 h-4" />
          <span>ثبت فروش حضوری (POS)</span>
        </button>

        <div class="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            type="button"
            class="h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            :class="activeViewTab === 'stock' ? 'bg-ink text-white' : 'text-slate-600 hover:text-slate-900'"
            @click="activeViewTab = 'stock'"
          >
            <Boxes class="w-3.5 h-3.5" />
            <span>موجودی انبار</span>
          </button>
          <button
            type="button"
            data-testid="inventory-movements-tab-btn"
            class="h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            :class="activeViewTab === 'movements' ? 'bg-ink text-white' : 'text-slate-600 hover:text-slate-900'"
            @click="openMovementsTab"
          >
            <History class="w-3.5 h-3.5" />
            <span>گردش انبار</span>
          </button>
        </div>

        <button
          type="button"
          :disabled="isLoading"
          class="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          @click="loadInventory(true)"
        >
          <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isLoading }" />
          <span>بروزرسانی</span>
        </button>
      </div>
    </div>

    <AdminInventoryKpis
      :total-skus="totalSkus"
      :total-physical-units="totalPhysicalUnits"
      :low-stock-count="lowStockCount"
      :out-of-stock-count="outOfStockCount"
    />

    <template v-if="activeViewTab === 'stock'">
      <div class="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <button
            v-for="tab in filterTabs"
            :key="tab.id"
            type="button"
            class="h-8.5 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            :class="statusFilter === tab.id ? 'bg-ink text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'"
            @click="statusFilter = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span class="font-mono text-[11px] opacity-80">({{ toFa(tab.count) }})</span>
          </button>
        </div>

        <div class="relative w-full md:w-72">
          <Search class="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="جست‌وجوی عنوان، کد SKU، رنگ یا سایز..."
            class="w-full h-9.5 ps-9 pe-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs text-slate-900 outline-hidden focus:border-ink"
          >
        </div>
      </div>

      <AdminInventoryTable
        :rows="filteredRows"
        :is-loading="isLoading"
        :updating-variant-ids="updatingVariantIds"
        @adjust="adjustVariantStock"
      />
    </template>

    <AdminStockMovementsPanel
      v-else
      :movements="movementsList"
      :is-loading="isLoadingMovements"
      :api-supported="movementsSupported"
    />

    <LazyAdminManualOrderModal />
  </div>
</template>
