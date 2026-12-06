<!-- frontend/app/pages/internal-ops-nexus/products/[id]/edit.vue -->
<script setup lang="ts">
definePageMeta({
  layout: 'ops',
  middleware: ['ops-guard'],
})

const route = useRoute()
const productId = computed(() => String(route.params.id || ''))

useSeoMeta({ title: 'ویرایش محصول کاتالوگ | مرکز عملیات کراس', robots: 'noindex, nofollow' })
</script>

<template>
  <AdminProductStudioForm mode="edit" :product-id="productId" />
</template>
