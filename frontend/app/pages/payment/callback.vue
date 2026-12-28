<!-- frontend/app/pages/payment/callback.vue -->
<script setup lang="ts">
import {
  Loader2,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  ShoppingBag,
} from '@lucide/vue'
import { extractApiErrorMessage } from '~/utils/apiError'

interface PaymentsVerifyApiResponse {
  success: boolean
  message: string
  ref_id?: string | null
  status?: string | null
  order_number?: string | null
}

useSeoMeta({
  title: 'اعتبارسنجی پرداخت بانکی | کراس',
  robots: 'noindex, nofollow',
})

const route = useRoute()
const router = useRouter()
const cartStore = useCartStore()
const authStore = useAuthStore()

type VerificationStatus = 'verifying' | 'success' | 'failed' | 'cancelled'

const status = ref<VerificationStatus>('verifying')
const verifyData = ref<PaymentsVerifyApiResponse | null>(null)
const errorMessage = ref('')
let redirectTimer: ReturnType<typeof setTimeout> | null = null

const getQueryParam = (keys: string[]): string => {
  for (const key of keys) {
    const val = route.query[key]
    const single = Array.isArray(val) ? val[0] : val
    if (single && String(single).trim() !== '') {
      return String(single).trim()
    }
  }
  return ''
}

const orderId = computed(() => getQueryParam(['order_id', 'orderId']))
const cbSig = computed(() => getQueryParam(['cb_sig']))
const authority = computed(() => getQueryParam(['authority', 'token', 'Token']))
const refNum = computed(() => getQueryParam(['RefNum', 'refNum']))
const resNum = computed(() => getQueryParam(['ResNum', 'resNum']))
const sepState = computed(() => getQueryParam(['State', 'state']))
const sepStatus = computed(() => getQueryParam(['Status', 'status']))
const traceNo = computed(() => getQueryParam(['TraceNo', 'traceNo', 'Rrn', 'rrn']))

const runVerification = async () => {
  if (!orderId.value && !authority.value && !resNum.value) {
    status.value = 'failed'
    errorMessage.value = 'اطلاعات سفارش یا شناسه پرداخت در بازگشت از درگاه یافت نشد.'
    return
  }

  status.value = 'verifying'

  try {
    const res = await $fetch<PaymentsVerifyApiResponse>('/api/payments/verify', {
      method: 'POST',
      headers: authStore.getAuthHeaders(),
      body: {
        order_id: orderId.value || undefined,
        cb_sig: cbSig.value || undefined,
        authority: authority.value || undefined,
        RefNum: refNum.value || undefined,
        ResNum: resNum.value || undefined,
        State: sepState.value || undefined,
        Status: sepStatus.value || undefined,
      },
    })

    verifyData.value = res

    if (res.success) {
      status.value = 'success'
      cartStore.clearCart({ silent: true })

      if (authStore.isAuthenticated) {
        authStore.fetchOrders()
      }

      if (import.meta.client) {
        sessionStorage.setItem('keras_last_payment_rrn', res.ref_id || '')
      }

      if (redirectTimer) clearTimeout(redirectTimer)
      redirectTimer = setTimeout(() => {
        router.replace({
          path: '/checkout/success',
          query: {
            order: res.order_number || resNum.value || '',
            rrn: res.ref_id || '',
          },
        })
      }, 1500)
    } else {
      const isCancelled = sepState.value === 'CanceledByUser' || sepStatus.value === '1'
      status.value = isCancelled ? 'cancelled' : 'failed'
      errorMessage.value = res.message || 'تراکنش توسط درگاه بانکی تایید نشد.'
    }
  } catch (err: unknown) {
    status.value = 'failed'
    errorMessage.value = extractApiErrorMessage(err, 'خطا در اعتبارسنجی تراکنش با سرور پرداخت.')
  }
}

onMounted(() => {
  runVerification()
})

onUnmounted(() => {
  if (redirectTimer) {
    clearTimeout(redirectTimer)
    redirectTimer = null
  }
})
</script>

<template>
  <div class="container mx-auto px-4 py-12 lg:py-20 max-w-2xl text-ink" dir="rtl">
    <div
      v-if="status === 'verifying'"
      class="rounded-3xl border border-sand bg-white p-8 sm:p-12 text-center shadow-xs space-y-6"
    >
      <div class="w-16 h-16 rounded-full bg-rose/10 text-rose mx-auto flex items-center justify-center">
        <Loader2 class="w-8 h-8 animate-spin" />
      </div>
      <div class="space-y-2">
        <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-ink">
          در حال اعتبارسنجی تراکنش بانکی
        </h1>
        <p class="text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
          لطفاً چند لحظه شکیبا باشید؛ سیستم در حال تایید تراکنش شما با درگاه پرداخت سپ است...
        </p>
      </div>
      <div class="inline-flex items-center gap-2 bg-sand/30 border border-sand px-3 py-1.5 rounded-full text-xs text-muted-foreground">
        <ShieldCheck class="w-4 h-4 text-sage" />
        <span>پروتکل امن تبادل داده شاپرک</span>
      </div>
    </div>

    <div
      v-else-if="status === 'success'"
      class="rounded-3xl border border-sage/40 bg-white p-8 sm:p-12 text-center shadow-xs space-y-6"
    >
      <div class="w-16 h-16 rounded-full bg-sage/15 text-sage mx-auto flex items-center justify-center animate-bounce">
        <CheckCircle2 class="w-10 h-10" />
      </div>
      <div class="space-y-2">
        <span class="text-xs font-bold text-sage uppercase tracking-wider">
          تراکنش موفقیت‌آمیز
        </span>
        <h1 class="text-xl sm:text-2xl font-bold text-ink">
          پرداخت شما با موفقیت تایید شد
        </h1>
        <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          سفارش شما ثبت و وارد مرحله آماده‌سازی شد. در حال انتقال به صفحه رسید سفارش...
        </p>
      </div>

      <div class="rounded-2xl border border-sand bg-sand/20 p-4 max-w-md mx-auto space-y-2 text-xs">
        <div class="flex items-center justify-between">
          <span class="text-muted-foreground">شماره سفارش:</span>
          <span class="font-mono font-bold text-rose">{{ verifyData?.order_number || resNum }}</span>
        </div>
        <div v-if="verifyData?.ref_id || refNum" class="flex items-center justify-between">
          <span class="text-muted-foreground">شماره مرجع بانکی (RRN):</span>
          <span class="font-mono font-bold text-ink">{{ toFa(verifyData?.ref_id || refNum) }}</span>
        </div>
        <div v-if="traceNo" class="flex items-center justify-between">
          <span class="text-muted-foreground">کد پیگیری بانکی:</span>
          <span class="font-mono font-bold text-ink">{{ toFa(traceNo) }}</span>
        </div>
      </div>

      <NuxtLink
        :to="`/checkout/success?order=${encodeURIComponent(verifyData?.order_number || resNum || '')}&rrn=${encodeURIComponent(verifyData?.ref_id || refNum || '')}`"
        class="inline-flex items-center gap-2 text-xs font-bold text-rose hover:underline"
      >
        <span>انتقال فوری به رسید سفارش</span>
        <ArrowRight class="w-3.5 h-3.5" />
      </NuxtLink>
    </div>

    <div
      v-else
      class="rounded-3xl border border-destructive/30 bg-white p-8 sm:p-12 text-center shadow-xs space-y-6"
    >
      <div class="w-16 h-16 rounded-full bg-destructive/10 text-destructive mx-auto flex items-center justify-center">
        <XCircle v-if="status === 'failed'" class="w-10 h-10" />
        <AlertTriangle v-else class="w-10 h-10" />
      </div>

      <div class="space-y-2">
        <span class="text-xs font-bold text-destructive uppercase tracking-wider">
          {{ status === 'cancelled' ? 'انصراف از پرداخت' : 'خطا در پرداخت بانکی' }}
        </span>
        <h1 class="text-xl sm:text-2xl font-bold text-ink">
          {{ status === 'cancelled' ? 'فرآیند پرداخت لغو شد' : 'تراکنش بانکی به پایان نرسید' }}
        </h1>
        <p class="text-xs sm:text-sm text-destructive/90 max-w-md mx-auto leading-relaxed font-medium">
          {{ errorMessage }}
        </p>
      </div>

      <div class="rounded-2xl border border-sand bg-paper p-4 max-w-md mx-auto text-xs text-muted-foreground flex items-center gap-3 text-start">
        <ShoppingBag class="w-5 h-5 text-rose shrink-0" />
        <div>
          <span class="font-bold text-ink block">موجودی کالا و سبد خرید شما:</span>
          <span>در صورت ناموفق بودن یا لغو پرداخت، موجودی سفارش به انبار بازگردانده شده و در صورت کسر وجه، مبلغ ظرف ۷۲ ساعت به حساب شما عودت می‌شود.</span>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <NuxtLink
          to="/checkout"
          class="w-full sm:w-auto py-3 px-6 rounded-xl bg-rose hover:bg-rose/90 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors"
        >
          <span>بازگشت به تسویه حساب</span>
        </NuxtLink>
        <NuxtLink
          to="/account"
          class="w-full sm:w-auto py-3 px-5 rounded-xl border border-sand bg-sand/30 hover:bg-sand/60 text-ink text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
        >
          <span>مشاهده سفارش‌ها</span>
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
