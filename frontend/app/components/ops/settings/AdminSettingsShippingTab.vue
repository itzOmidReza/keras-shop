<!-- frontend/app/components/ops/settings/AdminSettingsShippingTab.vue -->
<script setup lang="ts">
import {
  Truck,
  Sparkles,
  ShoppingBag,
  Calendar,
  AlertCircle,
  Save,
  Loader2,
} from '@lucide/vue'
import type { SiteShippingSettings, SiteCheckoutRules } from '~/types/domain'

const shipping = defineModel<SiteShippingSettings>('shipping', { required: true })
const checkoutRules = defineModel<SiteCheckoutRules>('checkoutRules', { required: true })

const settingsStore = useSettingsStore()
const isSavingShipping = ref(false)

const handleSaveShipping = async () => {
  if (isSavingShipping.value) return
  isSavingShipping.value = true
  try {
    await settingsStore.updateShippingSettings({
      shippingCost: Math.max(0, Number(shipping.value.flatShippingFee) || 0),
      freeShippingEnabled: Boolean(shipping.value.freeShippingEnabled),
      freeShippingThreshold: Math.max(0, Number(shipping.value.freeShippingThreshold) || 0),
    })
  } finally {
    isSavingShipping.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- بخش ۱: حمل‌ونقل و نوار اعلان -->
    <div class="rounded-2xl border border-sand bg-white p-5 sm:p-6 shadow-2xs space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sand/70 pb-4">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-rose/10 flex items-center justify-center text-rose shrink-0">
            <Truck class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-ink">
              تنظیمات هزینه ارسال
            </h3>
            <p class="text-xs text-muted-foreground">
              مدیریت هزینه ثابت پست پیشتاز و شرط ارسال رایگان بالای سقف خرید
            </p>
          </div>
        </div>

        <Button
          size="sm"
          data-testid="save-shipping-settings-btn"
          class="h-9 px-4 text-xs font-bold rounded-xl bg-rose text-white hover:bg-rose/90 shadow-xs cursor-pointer flex items-center gap-2 shrink-0 self-start sm:self-auto"
          :disabled="isSavingShipping || settingsStore.isSaving"
          @click="handleSaveShipping"
        >
          <Loader2 v-if="isSavingShipping" class="w-4 h-4 animate-spin" />
          <Save v-else class="w-4 h-4" />
          <span>{{ isSavingShipping ? 'در حال ذخیره...' : 'ذخیره تنظیمات' }}</span>
        </Button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div class="space-y-1.5">
          <label for="shipping-fee" class="text-xs font-bold text-ink">
            هزینه ارسال پیش‌فرض (پست پیشتاز) — تومان
          </label>
          <input
            id="shipping-fee"
            v-model.number="shipping.flatShippingFee"
            type="number"
            min="0"
            step="5000"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
          >
          <p class="text-[11px] text-muted-foreground">
            هزینه پست پیشتاز کشوری زمانی که سفارش مشمول ارسال رایگان نیست.
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="shipping-threshold" class="text-xs font-bold text-ink">
            حداقل مبلغ خرید برای ارسال رایگان — تومان
          </label>
          <input
            id="shipping-threshold"
            v-model.number="shipping.freeShippingThreshold"
            type="number"
            min="0"
            step="50000"
            :disabled="!shipping.freeShippingEnabled"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-sand/25"
          >
          <p class="text-[11px] text-muted-foreground">
            {{ shipping.freeShippingEnabled ? 'سفارش‌های برابر یا بیشتر از این مبلغ رایگان ارسال می‌شوند.' : 'برای اعمال سقف خرید، ابتدا کلید ارسال رایگان را فعال کنید.' }}
          </p>
        </div>

        <div class="sm:col-span-2 flex items-center justify-between rounded-xl border border-sand/70 bg-paper/60 p-4 gap-4">
          <div class="space-y-0.5">
            <label for="free-shipping-enabled" class="text-xs font-bold text-ink block cursor-pointer select-none">
              فعال‌سازی ارسال رایگان بالای سقف خرید
            </label>
            <p class="text-[11px] text-muted-foreground">
              در صورت غیرفعال بودن، هزینه ارسال پیش‌فرض برای تمام سفارش‌ها محاسبه می‌شود.
            </p>
          </div>
          <div class="flex items-center gap-2.5 shrink-0">
            <span
              class="text-[11px] font-bold"
              :class="shipping.freeShippingEnabled ? 'text-rose' : 'text-muted-foreground'"
            >
              {{ shipping.freeShippingEnabled ? 'فعال' : 'غیرفعال' }}
            </span>
            <Switch
              id="free-shipping-enabled"
              v-model="shipping.freeShippingEnabled"
              data-testid="free-shipping-enabled-switch"
              class="cursor-pointer border border-ink/25 data-[state=unchecked]:bg-ink/20 data-[state=checked]:bg-rose data-[state=checked]:border-rose"
            />
          </div>
        </div>

        <div class="sm:col-span-2 space-y-1.5">
          <label for="shipping-dispatch-text" class="text-xs font-bold text-ink">
            متن بازه زمانی تحویل مرسوله
          </label>
          <input
            id="shipping-dispatch-text"
            v-model="shipping.estimatedDispatchText"
            type="text"
            placeholder="مثال: ارسال ۲ تا ۴ روز کاری با پست پیشتاز"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
          >
          <p class="text-[11px] text-muted-foreground">
            در صفحه تسویه حساب و دراور سبد خرید به خریدار نمایش داده می‌شود.
          </p>
        </div>
      </div>

      <!-- نوار اعلان سربرگ -->
      <div class="pt-4 border-t border-sand/70 space-y-4">
        <div class="flex items-center justify-between">
          <div class="space-y-0.5">
            <label for="announcement-bar-visible" class="text-xs font-bold text-ink flex items-center gap-2 cursor-pointer select-none">
              <Sparkles class="w-4 h-4 text-rose" />
              <span>نمایش نوار اعلان بالای سایت (Announcement Bar)</span>
            </label>
            <p class="text-[11px] text-muted-foreground">
              فعال‌سازی نوار ظریف اطلاع‌رسانی در بالاترین بخش هدر فروشگاه
            </p>
          </div>
          <Switch
            id="announcement-bar-visible"
            v-model="shipping.announcementBarVisible"
            class="cursor-pointer border border-ink/25 data-[state=unchecked]:bg-ink/20 data-[state=checked]:bg-rose data-[state=checked]:border-rose"
          />
        </div>

        <div v-if="shipping.announcementBarVisible" class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div class="space-y-1.5">
            <label for="announcement-text" class="text-xs font-bold text-ink">
              متن اصلی اعلان
            </label>
            <input
              id="announcement-text"
              v-model="shipping.announcementBarText"
              type="text"
              placeholder="مثال: ارسال رایگان برای تمام سفارش‌های بالای ۱٫۵۰۰٫۰۰۰ تومان"
              class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
            >
            <p class="text-[11px] text-muted-foreground">
              در صورت فعال بودن ارسال رایگان، مبلغ سقف خرید در نوار اعلان سربرگ به‌طور خودکار با مقدار «حداقل مبلغ خرید برای ارسال رایگان» همگام‌سازی می‌شود.
            </p>
          </div>

          <div class="space-y-1.5">
            <label for="announcement-highlight" class="text-xs font-bold text-ink">
              متن نشان ویژه / هایلایت
            </label>
            <input
              id="announcement-highlight"
              v-model="shipping.announcementBarHighlight"
              type="text"
              placeholder="مثال: ضمانت تعویض تا ۷ روز کاری"
              class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
            >
          </div>
        </div>
      </div>
    </div>

    <!-- بخش ۲: قوانین سبد خرید و تسویه حساب -->
    <div class="rounded-2xl border border-sand bg-white p-5 sm:p-6 shadow-2xs space-y-6">
      <div class="flex items-center gap-3 border-b border-sand/70 pb-4">
        <div class="w-9 h-9 rounded-xl bg-sage/15 flex items-center justify-center text-sage">
          <ShoppingBag class="w-5 h-5" />
        </div>
        <div>
          <h3 class="text-sm font-bold text-ink">
            قوانین سبد خرید و ثبت نهایی سفارش
          </h3>
          <p class="text-xs text-muted-foreground">
            محدودیت‌های حداقل خرید، تعداد مجاز و مهلت زمان خدمات پس از فروش
          </p>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div class="space-y-1.5">
          <label for="min-cart-total" class="text-xs font-bold text-ink">
            حداقل مبلغ مجاز برای ثبت سفارش (تومان)
          </label>
          <input
            id="min-cart-total"
            v-model.number="checkoutRules.minCartTotal"
            type="number"
            min="0"
            step="10000"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
          >
          <p class="text-[11px] text-muted-foreground">
            اگر مجموع سبد خرید کمتر از این مبلغ باشد، دکمه تسویه حساب فعال نخواهد شد.
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="max-item-quantity" class="text-xs font-bold text-ink">
            حداکثر تعداد مجاز از یک کالا در هر سفارش
          </label>
          <input
            id="max-item-quantity"
            v-model.number="checkoutRules.maxItemQuantityPerCart"
            type="number"
            min="1"
            max="50"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
          >
          <p class="text-[11px] text-muted-foreground">
            جلوگیری از خریدهای عمده غیرمجاز و احتکار موجودی در دراپ‌ها.
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="reservation-timeout" class="text-xs font-bold text-ink">
            زمان رزرو سبد خرید در درگاه پرداخت (دقیقه)
          </label>
          <input
            id="reservation-timeout"
            v-model.number="checkoutRules.reservationTimeoutMinutes"
            type="number"
            min="5"
            max="60"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
          >
          <p class="text-[11px] text-muted-foreground">
            مدت زمانی که موجودی کالا برای کاربر در فرآیند پرداخت شاپرک نگه‌داشته می‌شود.
          </p>
        </div>

        <div class="space-y-1.5">
          <label for="return-policy-days" class="text-xs font-bold text-ink">
            مهلت ضمانت تعویض و بازگشت (روز)
          </label>
          <input
            id="return-policy-days"
            v-model.number="checkoutRules.returnPolicyDays"
            type="number"
            min="1"
            max="30"
            class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
          >
          <p class="text-[11px] text-muted-foreground">
            در فوتر، جزئیات محصول (PDP) و فاکتور به مشتری اعلام می‌گردد.
          </p>
        </div>
      </div>
    </div>

    <!-- بخش ۳: حالت تعطیلات و تعلیق فروشگاه -->
    <div class="rounded-2xl border border-sand bg-white p-5 sm:p-6 shadow-2xs space-y-5">
      <div class="flex items-center justify-between border-b border-sand/70 pb-4">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-clay/15 flex items-center justify-center text-clay">
            <Calendar class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-sm font-bold text-ink">
              وضعیت تعطیلات و توقف موقت سفارش‌گیری (Holiday Mode)
            </h3>
            <p class="text-xs text-muted-foreground">
              تعلیق موقت ثبت سفارش در ایام تعطیلات رسمی، انبارگردانی یا شرایط اضطراری
            </p>
          </div>
        </div>
        <Switch
          v-model="checkoutRules.holidayModeEnabled"
          class="cursor-pointer border border-ink/25 data-[state=unchecked]:bg-ink/20 data-[state=checked]:bg-rose data-[state=checked]:border-rose"
        />
      </div>

      <div v-if="checkoutRules.holidayModeEnabled" class="space-y-2 pt-1">
        <div class="flex items-center gap-2 text-xs font-bold text-clay">
          <AlertCircle class="w-4 h-4" />
          <span>پیام هشدار بنر بالای سایت برای اطلاع خریداران</span>
        </div>
        <input
          v-model="checkoutRules.holidayNoticeText"
          type="text"
          placeholder="مثال: فروشگاه به دلیل انبارگردانی تا ۱۵ فروردین امکان ارسال سفارش ندارد."
          class="h-10 w-full rounded-xl border border-sand bg-sand/15 px-3 text-xs text-ink focus:border-rose focus:bg-white focus:outline-none transition-all"
        >
      </div>
    </div>
  </div>
</template>

