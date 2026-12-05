<!-- frontend/app/pages/internal-ops-nexus/orders/index.vue -->
<script setup lang="ts">
definePageMeta({
  layout: 'ops',
  middleware: ['ops-guard'],
})

useSeoMeta({
  title: 'میز مدیریت سفارش‌ها و ارسال مرسولات | آتلیه کراس',
  robots: 'noindex, nofollow',
})

const {
  activeStatusTab,
  searchQuery,
  carrierFilter,
  filteredOrders,
  counts,
  currentPage,
  pageSize,
  totalOrders,
  totalPages,
  isLoading,
  setPage,
  setPageSize,
  updateStatus,
  openOrderDetail,
  openPackingSlip,
  openBarcodeModal,
  openManualOrderModal,
} = useAdminOrders({ syncWithRoute: true })

const tabs = computed(() => [
  { id: 'all', label: 'همه سفارش‌ها', count: counts.value.all },
  { id: 'processing', label: 'در حال آماده‌سازی', count: counts.value.processing },
  { id: 'shipped', label: 'ارسال‌شده به پست', count: counts.value.shipped },
  { id: 'delivered', label: 'تحویل نهایی', count: counts.value.delivered },
  { id: 'archived', label: 'مرجوعی / لغو', count: counts.value.archived },
] as const)
</script>

<template>
  <div class="space-y-6 font-sans" data-testid="nexus-fulfillment-view">
    <!-- هدر، فیلتر وضعیت، فیلتر شرکت حمل و جست‌وجوی ترکیبی -->
    <AdminOrdersFilterBar
      v-model:active-status-tab="activeStatusTab"
      v-model:carrier-filter="carrierFilter"
      v-model:search-query="searchQuery"
      :tabs="tabs"
      @open-manual-order="openManualOrderModal"
    />

    <!-- جدول استاندارد سفارش‌ها با سلکتور وضعیت خط لوله و صفحه‌بندی سروری -->
    <AdminOrdersTable
      :orders="filteredOrders"
      :is-loading="isLoading"
      :current-page="currentPage"
      :page-size="pageSize"
      :total-orders="totalOrders"
      :total-pages="totalPages"
      @page-change="setPage"
      @page-size-change="setPageSize"
      @update-status="updateStatus"
      @open-detail="openOrderDetail"
      @open-packing-slip="openPackingSlip"
      @open-barcode="openBarcodeModal"
    />

    <!-- دراور و مودال‌های مدیریت سفارش به صورت کامپوننت‌های Lazy -->
    <LazyAdminOrderDetailDrawer />
    <LazyAdminPackingSlipModal />
    <LazyAdminBarcodeModal />
    <LazyAdminManualOrderModal />
  </div>
</template>
