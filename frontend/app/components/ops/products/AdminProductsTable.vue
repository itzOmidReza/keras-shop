<!-- frontend/app/components/ops/products/AdminProductsTable.vue -->
<script setup lang="ts">
import {
  Edit3,
  Trash2,
  Shirt,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ChevronLeft,
} from '@lucide/vue'
import { toFa, formatToman } from '~/utils/format'
import { extractNormalizedImageUrl } from '~/utils/image'
import type { ProductDetail } from '~/types/domain'

const taxonomyStore = useTaxonomyStore()

const props = withDefaults(
  defineProps<{
    products: ProductDetail[]
    currentPage?: number
    pageSize?: number
    totalCount?: number
  }>(),
  {
    currentPage: 1,
    pageSize: 10,
    totalCount: 0,
  },
)

const emit = defineEmits<{
  toggleActive: [product: ProductDetail]
  delete: [product: ProductDetail]
  'update:currentPage': [page: number]
  'update:pageSize': [size: number]
}>()

const totalPages = computed(() =>
  Math.max(1, Math.ceil((props.totalCount || props.products.length) / props.pageSize)),
)

const getTotalStock = (p: ProductDetail): number => {
  if (p.variants && p.variants.length > 0) {
    return p.variants.reduce((sum, v) => sum + (v.stock ?? 0), 0)
  }
  const raw = p as unknown as {
    total_stock?: number | null
    stock_quantity?: number | null
    stock?: number | null
  }
  return raw.total_stock ?? raw.stock_quantity ?? raw.stock ?? 0
}

const getCategoryLabel = (category: string) => {
  const matched = taxonomyStore.categories.find((c) => c.slug === category)
  if (matched) return matched.name
  switch (category) {
    case 'coats-jackets': return 'کت و پالتو'
    case 'shirts-blouses': return 'شومیز و پیراهن'
    case 'pants':
    case 'pants-skirts': return 'شلوار و لگ'
    case 'tops': return 'تاپ و تیشرت'
    case 'knitwear': return 'بافت و پلیور'
    case 'scarves':
    case 'scarves-shawls': return 'اسکارف و شال'
    case 'hair-accessories': return 'اکسسوری مو'
    case 'bandanas': return 'دستمال سر'
    case 'accessories': return 'اکسسوری'
    default: return category || 'پوشاک'
  }
}
</script>

<template>
  <div class="bg-white border border-slate-200/80 rounded-2xl shadow-2xs overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full text-start text-xs border-collapse">
        <thead class="bg-slate-100/75 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
          <tr>
            <th class="p-3.5 text-start">تصویر و مشخصات لباس</th>
            <th class="p-3.5 text-start">دسته‌بندی</th>
            <th class="p-3.5 text-start">تنوع رنگ و سایز</th>
            <th class="p-3.5 text-center">کل موجودی</th>
            <th class="p-3.5 text-start">قیمت (تومان)</th>
            <th class="p-3.5 text-center">وضعیت</th>
            <th class="p-3.5 text-end">عملیات</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <tr
            v-for="product in products"
            :key="product.id"
            class="hover:bg-slate-50/70 transition-colors"
          >
            <!-- تصویر و عنوان -->
            <td class="p-3.5">
              <div class="flex items-center gap-3">
                <img
                  v-if="extractNormalizedImageUrl(product.images?.[0])"
                  :src="extractNormalizedImageUrl(product.images?.[0])"
                  :alt="product.title"
                  class="w-11 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                >
                <div v-else class="w-11 h-14 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                  <Shirt class="w-5 h-5 text-slate-400" />
                </div>
                <div class="min-w-0">
                  <h3 class="font-bold text-slate-900 text-xs truncate max-w-xs">
                    {{ product.title }}
                  </h3>
                  <span class="text-[10px] text-slate-400 font-mono block mt-0.5">
                    {{ product.slug }}
                  </span>
                </div>
              </div>
            </td>

            <!-- دسته‌بندی -->
            <td class="p-3.5 text-slate-600">
              <span class="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-slate-700">
                {{ getCategoryLabel(product.category) }}
              </span>
            </td>

            <!-- خلاصه رنگ و سایز -->
            <td class="p-3.5">
              <div class="space-y-1">
                <!-- سواچ رنگ‌ها -->
                <div class="flex items-center gap-1">
                  <span
                    v-for="(c, cIdx) in (product.colors || []).slice(0, 4)"
                    :key="cIdx"
                    class="w-3.5 h-3.5 rounded-full border border-slate-300"
                    :style="{ backgroundColor: c.hex }"
                    :title="c.name"
                  />
                  <span v-if="(product.colors || []).length > 4" class="text-[10px] text-slate-400">
                    +{{ toFa((product.colors || []).length - 4) }}
                  </span>
                </div>
                <!-- سایزها -->
                <div class="text-[10px] text-slate-500 font-mono">
                  {{ (product.sizes || []).join('، ') }}
                </div>
              </div>
            </td>

            <!-- کل موجودی انبار -->
            <td class="p-3.5 text-center font-mono">
              <span
                class="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                :class="getTotalStock(product) > 5 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : getTotalStock(product) > 0 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-rose-50 text-rose border border-rose-200'"
              >
                {{ toFa(getTotalStock(product)) }} عدد
              </span>
            </td>

            <!-- قیمت -->
            <td class="p-3.5 font-mono tabular-nums">
              <div class="font-bold text-slate-900 text-xs">
                {{ formatToman(product.price) }}
              </div>
              <div v-if="product.compare_at_price && product.compare_at_price > product.price" class="text-[10px] text-slate-400 line-through">
                {{ formatToman(product.compare_at_price) }}
              </div>
            </td>

            <!-- وضعیت فعال/غیرفعال -->
            <td class="p-3.5 text-center">
              <button
                type="button"
                class="p-1 rounded-lg transition-colors cursor-pointer"
                :title="(product.is_active ?? product.inStock) ? 'کلیک جهت غیرفعال‌سازی' : 'کلیک جهت فعال‌سازی'"
                @click="emit('toggleActive', product)"
              >
                <CheckCircle2 v-if="product.is_active ?? product.inStock" class="w-4 h-4 text-emerald-600 inline" />
                <XCircle v-else class="w-4 h-4 text-slate-300 inline" />
              </button>
            </td>

            <!-- عملیات -->
            <td class="p-3.5 text-end">
              <div class="flex items-center justify-end gap-1.5">
                <NuxtLink
                  :to="`/internal-ops-nexus/products/${product.id}/edit`"
                  class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer transition-colors"
                  title="ویرایش کالا"
                >
                  <Edit3 class="w-3.5 h-3.5" />
                </NuxtLink>

                <button
                  type="button"
                  class="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose cursor-pointer transition-colors"
                  title="حذف کالا"
                  @click="emit('delete', product)"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="products.length === 0" class="p-10 text-center text-slate-400 text-xs space-y-1">
      <p class="font-bold text-slate-700">هیچ محصولی با این فیلترها یافت نشد.</p>
      <p class="text-[11px]">می‌توانید کلمه جست‌وجو را تغییر دهید.</p>
    </div>

    <!-- نوار صفحه‌بندی هوشمند (Responsive Pagination Bar) -->
    <div
      v-if="totalCount > 0 || products.length > 0"
      class="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-200/80 bg-slate-50/50 text-xs text-slate-600"
    >
      <div class="flex items-center gap-2">
        <span>نمایش</span>
        <select
          :value="pageSize"
          class="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 outline-hidden focus:border-slate-400 cursor-pointer"
          @change="emit('update:pageSize', Number(($event.target as HTMLSelectElement).value))"
        >
          <option :value="10">۱۰ مورد</option>
          <option :value="15">۱۵ مورد</option>
          <option :value="25">۲۵ مورد</option>
        </select>
        <span>از مجموع <strong class="text-slate-900 font-bold font-mono">{{ toFa(totalCount || products.length) }}</strong> کالا</span>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          class="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
          :disabled="currentPage <= 1"
          @click="emit('update:currentPage', currentPage - 1)"
        >
          <ChevronRight class="w-3.5 h-3.5" />
          <span>قبلی</span>
        </button>

        <div class="flex items-center gap-1 font-mono font-bold text-xs">
          <button
            v-for="p in totalPages"
            :key="p"
            type="button"
            class="w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            :class="p === currentPage ? 'bg-slate-900 text-white font-black' : 'bg-white border border-slate-200 hover:bg-slate-100 text-slate-700'"
            @click="emit('update:currentPage', p)"
          >
            {{ toFa(p) }}
          </button>
        </div>

        <button
          type="button"
          class="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
          :disabled="currentPage >= totalPages"
          @click="emit('update:currentPage', currentPage + 1)"
        >
          <span>بعدی</span>
          <ChevronLeft class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>
