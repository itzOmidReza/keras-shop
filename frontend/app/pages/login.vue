<!-- frontend/app/pages/login.vue -->
<script setup lang="ts">
import { Sparkles } from '@lucide/vue'
useSeoMeta({
  title: 'ورود یا عضویت | فروشگاه آنلاین پوشاک کراس',
  description: 'ورود امن و سریع به حساب کاربری فروشگاه پوشاک کراس با شماره تلفن همراه و پیامک یک‌بار مصرف',
  robots: 'noindex, nofollow',
})

const route = useRoute()

const redirectUrl = computed(() => {
  const raw = route.query.redirect
  const target = typeof raw === 'string' ? raw.trim() : ''
  if (
    target &&
    target.startsWith('/') &&
    !target.startsWith('//') &&
    !target.startsWith('/\\') &&
    !target.includes('\\') &&
    !/[\r\n]/.test(target)
  ) {
    try {
      const parsed = new URL(target, 'https://local.invalid')
      const cleanPath = parsed.pathname.toLowerCase()
      if (
        parsed.origin === 'https://local.invalid' &&
        !parsed.pathname.startsWith('//') &&
        cleanPath !== '/login' &&
        !cleanPath.startsWith('/login/')
      ) {
        return `${parsed.pathname}${parsed.search}${parsed.hash}`
      }
    } catch {
      return '/account'
    }
  }
  return '/account'
})

const {
  step,
  phoneNumber,
  otpCode,
  phoneError,
  otpError,
  acceptTerms,
  countdown,
  formattedCountdown,
  authStore,
  handleSendOtp,
  handleVerifyOtp,
  handleResendOtp,
  handleBackToPhone,
} = useAuthFlow({
  redirectUrl,
  requireTerms: true,
  onSuccess: () => {
    navigateTo(redirectUrl.value, { replace: true })
  },
})

// هدایت خودکار در صورت لاگین بودن کاربر
onMounted(async () => {
  await authStore.ensureInitialized()
  if (authStore.isAuthenticated) {
    navigateTo(redirectUrl.value, { replace: true })
  }
})

watch(() => authStore.isAuthenticated, (isAuth) => {
  if (isAuth && route.path === '/login') {
    navigateTo(redirectUrl.value, { replace: true })
  }
})
</script>

<template>
  <div class="min-h-[calc(100vh-140px)] flex flex-col justify-center">
    <div class="container mx-auto px-4 py-8 lg:py-12 max-w-6xl">
      <div class="grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-sand bg-white shadow-xs overflow-hidden items-stretch">
        <!-- ستون A: تصویر کمپین لوکس و پیام برند -->
        <AuthBrandingHero />

        <!-- ستون B: کارت اختصاصی ورود و ثبت‌نام -->
        <div class="lg:col-span-6 xl:col-span-5 p-6 sm:p-10 xl:p-12 flex flex-col justify-center bg-white text-ink">
          <!-- هدر فرم ورود -->
          <div class="space-y-2 text-start">
            <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold w-fit">
              <Sparkles class="w-3.5 h-3.5" />
              <span>باشگاه مشتریان کراس</span>
            </div>

            <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
              {{ step === 'phone' ? 'ورود یا ثبت‌نام' : 'تایید شماره موبایل' }}
            </h1>

            <p class="text-xs text-muted-foreground leading-relaxed">
              <template v-if="step === 'phone'">
                شماره موبایل خود را وارد نمایید تا رمز یک‌بار مصرف برای شما پیامک شود.
              </template>
              <template v-else>
                کد تایید ارسال‌شده به شماره
                <span class="font-bold text-ink font-mono px-1">{{ toFa(phoneNumber) }}</span>
                را وارد فرمایید.
              </template>
            </p>
          </div>

          <!-- مرحله ۱: دریافت شماره موبایل -->
          <div v-if="step === 'phone'" class="mt-8">
            <OtpPhoneStep
              v-model:phone-number="phoneNumber"
              v-model:accept-terms="acceptTerms"
              :phone-error="phoneError"
              :is-loading="authStore.isLoading"
              :require-terms="true"
              phone-input-id="login-phone-input"
              @submit="handleSendOtp"
            />
          </div>

          <!-- مرحله ۲: وارد کردن کد تایید OTP -->
          <div v-else class="mt-8">
            <OtpCodeStep
              v-model:otp-code="otpCode"
              :otp-error="otpError"
              :is-loading="authStore.isLoading"
              :countdown="countdown"
              :formatted-countdown="formattedCountdown"
              otp-test-id="login-otp-input"
              @back-to-phone="handleBackToPhone"
              @verify="handleVerifyOtp"
              @resend="handleResendOtp"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
