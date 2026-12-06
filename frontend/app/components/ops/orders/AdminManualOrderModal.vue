<!-- frontend/app/components/ops/orders/AdminManualOrderModal.vue -->
<script setup lang="ts">
import {
  Plus,
  Minus,
  Trash2,
  Search,
  Store,
  PhoneCall,
  CreditCard,
  X,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { toFa, toEn, formatToman } from '~/utils/format'
import type { ManualOrderSalesChannel } from '~/composables/admin/useAdminOrders'
import type { InventoryVariantRow } from '~/composables/ops/useAdminInventory'

interface SelectedPosItem {
  row: InventoryVariantRow
  quantity: number
  price: number
}

const POS_PAYMENT_METHODS = [
  'دستگاه کارت‌خوان (POS)',
  'کارت به کارت',
  'نقد',
] as const

const {
  isManualOrderModalOpen,
  manualOrderDefaultChannel,
  createManualOrder,
} = useAdminOrders()

const {
  variantRows,
  isLoading: isInventoryLoading,
  loadInventory,
} = useAdminInventory()

const salesChannel = ref<ManualOrderSalesChannel>('offline_pos')
const paymentMethod = ref<string>(POS_PAYMENT_METHODS[0])
const customerName = ref('')
const customerPhone = ref('')
const shippingAddress = ref('')
const postalCode = ref('')
const manualDiscount = ref<number>(0)
const pickerSearch = ref('')
const selectedItems = ref<SelectedPosItem[]>([])
const isSubmitting = ref(false)

watch(isManualOrderModalOpen, (isOpen) => {
  if (isOpen) {
    const channel = manualOrderDefaultChannel.value || 'offline_pos'
    salesChannel.value = channel
    paymentMethod.value =
      channel === 'offline_pos' ? POS_PAYMENT_METHODS[0] : 'کارت به کارت'
    customerName.value = ''
    customerPhone.value = ''
    shippingAddress.value = ''
    postalCode.value = ''
    manualDiscount.value = 0
    pickerSearch.value = ''
    selectedItems.value = []
    isSubmitting.value = false
    if (variantRows.value.length === 0) {
      void loadInventory()
    }
  }
})

watch(salesChannel, (next) => {
  paymentMethod.value =
    next === 'offline_pos' ? 'دستگاه کارت‌خوان (POS)' : 'کارت به کارت'
  if (next === 'offline_pos') {
    shippingAddress.value = ''
    postalCode.value = ''
  }
})

const filteredPickerRows = computed(() => {
  const q = pickerSearch.value.trim().toLowerCase()
  const base = variantRows.value.filter((r) => r.isActive)
  if (!q) return base.slice(0, 12)
  return base
    .filter(
      (r) =>
        r.productTitle.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.color.toLowerCase().includes(q) ||
        r.size.toLowerCase().includes(q),
    )
    .slice(0, 16)
})

const getSelectedQuantity = (variantId: string) => {
  return selectedItems.value.find((i) => i.row.variantId === variantId)?.quantity ?? 0
}

const addVariantToOrder = (row: InventoryVariantRow) => {
  if (!row.hasAdminUuid) {
    toast.error('شناسه مدیریتی این تنوع در سرور ثبت نشده است؛ لطفاً لیست محصولات را بروزرسانی کنید.')
    return
  }
  if (row.availableStock <= 0) {
    toast.warning('موجودی قابل فروش این تنوع صفر است.')
    return
  }

  const existing = selectedItems.value.find((i) => i.row.variantId === row.variantId)
  if (existing) {
    if (existing.quantity >= row.availableStock) {
      toast.warning(`حداکثر موجودی قابل فروش برای این تنوع ${toFa(row.availableStock)} عدد است.`)
      return
    }
    existing.quantity += 1
  } else {
    selectedItems.value.push({
      row,
      quantity: 1,
      price: row.price,
    })
  }
}

const updateItemQuantity = (variantId: string, delta: number) => {
  const idx = selectedItems.value.findIndex((i) => i.row.variantId === variantId)
  if (idx === -1) return
  const item = selectedItems.value[idx]!
  const next = item.quantity + delta
  if (next <= 0) {
    selectedItems.value.splice(idx, 1)
    return
  }
  if (next > item.row.availableStock) {
    toast.warning(`حداکثر موجودی قابل فروش ${toFa(item.row.availableStock)} عدد است.`)
    return
  }
  item.quantity = next
}

const removeItem = (variantId: string) => {
  selectedItems.value = selectedItems.value.filter((i) => i.row.variantId !== variantId)
}

const itemsSubtotal = computed(() =>
  selectedItems.value.reduce((sum, item) => sum + item.price * item.quantity, 0),
)

const clampDiscount = () => {
  manualDiscount.value = Math.min(
    itemsSubtotal.value,
    Math.max(0, Math.round(Number(manualDiscount.value) || 0)),
  )
}

watch(itemsSubtotal, () => {
  clampDiscount()
})

const safeDiscount = computed(() =>
  Math.min(itemsSubtotal.value, Math.max(0, Math.round(Number(manualDiscount.value) || 0))),
)

const finalTotal = computed(() => Math.max(0, itemsSubtotal.value - safeDiscount.value))

const handleSubmit = async () => {
  if (isSubmitting.value) return
  if (selectedItems.value.length === 0) {
    toast.error('لطفاً حداقل یک تنوع کالا به سفارش اضافه کنید.')
    return
  }
  if (!customerName.value.trim()) {
    toast.error('لطفاً نام خریدار را وارد فرمایید.')
    return
  }
  const normalizedPhone = toEn(customerPhone.value).replace(/\s+/g, '')
  if (!/^09\d{9}$/.test(normalizedPhone)) {
    toast.error('لطفاً شماره موبایل معتبر ۱۱ رقمی (با شروع ۰۹) وارد کنید.')
    return
  }
  if (salesChannel.value === 'manual_online' && !shippingAddress.value.trim()) {
    toast.error('برای سفارش ارسالی وارد کردن نشانی کامل پستی الزامی است.')
    return
  }

  isSubmitting.value = true
  try {
    await createManualOrder({
      recipientName: customerName.value.trim(),
      recipientPhone: normalizedPhone,
      shippingAddress: shippingAddress.value.trim(),
      postalCode: postalCode.value ? toEn(postalCode.value).replace(/\s+/g, '') || null : null,
      totalAmount: finalTotal.value,
      salesChannel: salesChannel.value,
      paymentMethod: paymentMethod.value,
      discountAmount: safeDiscount.value,
      items: selectedItems.value.map((item) => ({
        variantId: item.row.adminVariantId || item.row.variantId,
        productId: item.row.productId,
        slug: item.row.productSlug,
        title: item.row.productTitle,
        size: item.row.size,
        color: item.row.color,
        image: item.row.thumbnail,
        quantity: item.quantity,
        price: item.price,
      })),
    })
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isManualOrderModalOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs font-sans"
      role="dialog"
      @click.self="isManualOrderModalOpen = false"
    >
      <div class="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-slate-200">
        <!-- هدر -->
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <div class="flex items-center gap-2">
            <Store class="w-5 h-5 text-ink" />
            <h2 class="text-base font-black text-slate-900 tracking-tight">
              ثبت فروش حضوری (POS) یا سفارش دستی
            </h2>
          </div>
          <button
            type="button"
            aria-label="بستن پنجره"
            class="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            @click="isManualOrderModalOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- کانال فروش و روش پرداخت -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="space-y-1.5">
            <span class="block font-bold text-slate-800">کانال ثبت فروش:</span>
            <div class="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
              <button
                type="button"
                data-testid="pos-channel-offline"
                class="h-8.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                :class="salesChannel === 'offline_pos' ? 'bg-ink text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'"
                @click="salesChannel = 'offline_pos'"
              >
                <Store class="w-3.5 h-3.5" />
                <span>فروش حضوری / فروشگاه</span>
              </button>
              <button
                type="button"
                data-testid="pos-channel-online"
                class="h-8.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                :class="salesChannel === 'manual_online' ? 'bg-ink text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'"
                @click="salesChannel = 'manual_online'"
              >
                <PhoneCall class="w-3.5 h-3.5" />
                <span>تلفنی / اینستاگرام</span>
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <label class="font-bold text-slate-800 flex items-center gap-1.5">
              <CreditCard class="w-3.5 h-3.5 text-slate-500" />
              <span>روش پرداخت:</span>
            </label>
            <select
              v-model="paymentMethod"
              class="w-full h-10.5 px-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-bold text-slate-900 outline-hidden focus:border-ink"
            >
              <option v-for="method in POS_PAYMENT_METHODS" :key="method" :value="method">
                {{ method }}
              </option>
            </select>
          </div>
        </div>

        <!-- انتخابگر واقعی محصول و تنوع -->
        <div class="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 text-xs">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-slate-800">انتخاب کالا و تنوع از انبار:</span>
            <span class="text-[11px] text-slate-500 font-mono">
              {{ toFa(selectedItems.length) }} ردیف انتخاب‌شده
            </span>
          </div>

          <div class="relative">
            <Search class="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              v-model="pickerSearch"
              type="text"
              placeholder="جست‌وجوی نام لباس، کد SKU، رنگ یا سایز..."
              class="w-full h-9.5 ps-9 pe-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 outline-hidden focus:border-ink"
            >
          </div>

          <div v-if="isInventoryLoading && variantRows.length === 0" class="py-4 text-center text-slate-500">
            در حال بارگذاری موجودی تنوع‌ها...
          </div>

          <div v-else class="max-h-44 overflow-y-auto divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-white">
            <div
              v-for="row in filteredPickerRows"
              :key="`pick-${row.productSlug}-${row.variantId}-${row.sku}`"
              class="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
            >
              <div class="flex items-center gap-2.5 min-w-0">
                <span
                  class="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                  :style="{ backgroundColor: row.colorHex }"
                />
                <div class="min-w-0">
                  <div class="font-bold text-slate-900 truncate">
                    {{ row.productTitle }}
                  </div>
                  <div class="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <span>{{ row.color }} • سایز {{ row.size }}</span>
                    <span>•</span>
                    <span class="font-mono" dir="ltr">{{ row.sku }}</span>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2.5 shrink-0">
                <div class="text-end font-mono tabular-nums">
                  <div class="font-bold text-slate-800">{{ formatToman(row.price) }}</div>
                  <div
                    class="text-[10px] font-bold"
                    :class="row.availableStock > 0 ? 'text-emerald-700' : 'text-rose'"
                  >
                    موجودی: {{ toFa(row.availableStock) }}
                  </div>
                </div>

                <button
                  type="button"
                  :disabled="row.availableStock <= 0 || getSelectedQuantity(row.variantId) >= row.availableStock"
                  class="h-7.5 px-2.5 rounded-lg bg-ink hover:bg-ink/90 disabled:opacity-40 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  @click="addVariantToOrder(row)"
                >
                  <Plus class="w-3 h-3" />
                  <span>افزودن</span>
                </button>
              </div>
            </div>

            <div v-if="filteredPickerRows.length === 0" class="p-4 text-center text-slate-500">
              تنوع فعالی با این عبارت پیدا نشد.
            </div>
          </div>

          <!-- اقلام انتخاب‌شده -->
          <div v-if="selectedItems.length > 0" class="space-y-2 pt-1">
            <div
              v-for="item in selectedItems"
              :key="`selected-${item.row.variantId}`"
              class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
            >
              <div class="min-w-0">
                <div class="font-bold text-slate-900 truncate">{{ item.row.productTitle }}</div>
                <div class="text-[11px] text-slate-500">
                  {{ item.row.color }} • سایز {{ item.row.size }} — {{ formatToman(item.price) }}
                </div>
              </div>

              <div class="flex items-center gap-2 shrink-0">
                <div class="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    aria-label="کاهش تعداد"
                    class="w-7 h-7 flex items-center justify-center text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                    @click="updateItemQuantity(item.row.variantId, -1)"
                  >
                    <Minus class="w-3 h-3" />
                  </button>
                  <span class="w-7 text-center font-mono font-bold text-slate-900 tabular-nums">
                    {{ toFa(item.quantity) }}
                  </span>
                  <button
                    type="button"
                    aria-label="افزایش تعداد"
                    :disabled="item.quantity >= item.row.availableStock"
                    class="w-7 h-7 flex items-center justify-center text-slate-700 hover:bg-slate-200/70 disabled:opacity-40 cursor-pointer"
                    @click="updateItemQuantity(item.row.variantId, 1)"
                  >
                    <Plus class="w-3 h-3" />
                  </button>
                </div>

                <span class="font-mono font-bold text-slate-900 tabular-nums w-24 text-end">
                  {{ formatToman(item.price * item.quantity) }}
                </span>

                <button
                  type="button"
                  aria-label="حذف کالا"
                  class="p-1.5 rounded-lg text-slate-400 hover:text-rose hover:bg-rose-50 cursor-pointer"
                  @click="removeItem(item.row.variantId)"
                >
                  <Trash2 class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- مشخصات مشتری و ارسال -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
          <div class="space-y-1">
            <div class="flex items-center justify-between">
              <label class="block font-bold text-slate-800">نام خریدار:</label>
              <button
                v-if="salesChannel === 'offline_pos'"
                type="button"
                class="text-[11px] font-bold text-ink hover:underline cursor-pointer"
                @click="customerName = 'مشتری حضوری بوتیک'"
              >
                مشتری حضوری
              </button>
            </div>
            <input
              v-model="customerName"
              type="text"
              placeholder="مثال: سارا رادمنش"
              class="w-full h-9.5 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink"
            >
          </div>

          <div class="space-y-1">
            <label class="block font-bold text-slate-800">شماره موبایل:</label>
            <input
              v-model="customerPhone"
              type="text"
              dir="ltr"
              placeholder="09121112233"
              class="w-full h-9.5 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink text-start"
            >
          </div>

          <template v-if="salesChannel === 'manual_online'">
            <div class="space-y-1 sm:col-span-2">
              <label class="block font-bold text-slate-800">نشانی کامل پستی:</label>
              <textarea
                v-model="shippingAddress"
                rows="2"
                placeholder="مثال: استان، شهر، نشانی دقیق، پلاک و واحد"
                class="w-full p-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink resize-none"
              />
            </div>

            <div class="space-y-1">
              <label class="block font-bold text-slate-800">کد پستی (اختیاری):</label>
              <input
                v-model="postalCode"
                type="text"
                dir="ltr"
                maxlength="10"
                placeholder="1965943211"
                class="w-full h-9.5 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink text-start"
              >
            </div>
          </template>

          <div v-else class="space-y-1 sm:col-span-2">
            <label class="block font-bold text-slate-800">توضیحات / یادداشت فروش حضوری (اختیاری):</label>
            <input
              v-model="shippingAddress"
              type="text"
              placeholder="تحویل حضوری در بوتیک — بدون نیاز به آدرس پستی"
              class="w-full h-9.5 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink"
            >
          </div>
        </div>

        <!-- جمع مالی -->
        <div class="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
          <div class="flex items-center justify-between text-slate-600">
            <span>جمع کل اقلام:</span>
            <span class="font-mono font-bold text-slate-900 tabular-nums">{{ formatToman(itemsSubtotal) }}</span>
          </div>

          <div class="flex items-center justify-between gap-4">
            <label class="text-slate-600 shrink-0">تخفیف دستی (تومان):</label>
            <input
              v-model.number="manualDiscount"
              type="number"
              min="0"
              :max="itemsSubtotal"
              class="w-36 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-end font-mono font-bold text-slate-900 outline-hidden focus:border-ink"
              @blur="clampDiscount"
            >
          </div>

          <div class="border-t border-slate-200 pt-2.5 flex items-center justify-between text-sm font-black text-slate-900">
            <span>مبلغ نهایی قابل دریافت:</span>
            <span class="font-mono tabular-nums text-ink">{{ formatToman(finalTotal) }}</span>
          </div>
        </div>

        <!-- دکمه‌ها -->
        <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            class="h-9 px-3 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
            @click="isManualOrderModalOpen = false"
          >
            انصراف
          </button>
          <button
            type="button"
            data-testid="submit-manual-order-btn"
            :disabled="isSubmitting || selectedItems.length === 0"
            class="h-9 px-5 rounded-xl bg-ink hover:bg-ink/90 disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-2xs"
            @click="handleSubmit"
          >
            {{ isSubmitting ? 'در حال ثبت...' : (salesChannel === 'offline_pos' ? 'ثبت فروش حضوری و کسر انبار' : 'ثبت سفارش و کسر انبار') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
