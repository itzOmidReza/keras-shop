// frontend/app/stores/auth.ts
import { defineStore } from 'pinia'
import type {
  OtpSendResponse,
  OtpVerifyResponse,
  User,
  UserAddress,
  UserOrderSummary,
  UserProfileUpdateRequest,
} from '~/types/domain'
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const token = ref<string | null>(null)
  const addresses = ref<UserAddress[]>([])
  const orders = ref<UserOrderSummary[]>([])
  const isAuthModalOpen = ref(false)
  const isHydrated = ref(false)
  const isInitialized = ref(false)
  const isLoading = ref(false)
  const lastAuthError = ref<string | null>(null)

  let initPromise: Promise<void> | null = null

  // کوکی‌های SSR برای دسترسی پایدار میان کلاینت و سرور (انقضا: ۷۲ ساعت)
  const SESSION_MAX_AGE_SECONDS = 72 * 60 * 60
  const cookieAuthToken = useCookie<string | null>('auth_token', { maxAge: SESSION_MAX_AGE_SECONDS, path: '/' })
  const cookieAuthUser = useCookie<User | null>('auth_user', { maxAge: SESSION_MAX_AGE_SECONDS, path: '/' })
  const cookieKerasToken = useCookie<string | null>('keras_auth_token', { maxAge: SESSION_MAX_AGE_SECONDS, path: '/' })
  const cookieKerasUser = useCookie<User | null>('keras_user_data', { maxAge: SESSION_MAX_AGE_SECONDS, path: '/' })

  // خواندن اولیه از کوکی‌ها فقط در کلاینت تا صفحات کش‌شده SWR هیچ‌گاه داده کاربر را در HTML/Payload نپزند
  if (import.meta.client && !token.value) {
    const initialToken = cookieAuthToken.value || cookieKerasToken.value
    const initialUser = cookieAuthUser.value || cookieKerasUser.value
    if (initialToken && initialUser) {
      token.value = initialToken
      user.value = initialUser
    }
  }

  function persistSession(newUser: User | null, newToken: string | null) {
    const compactUser = newUser
      ? ({ ...newUser, addresses: undefined } as User)
      : null

    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        if (newToken && newUser) {
          window.localStorage.setItem('keras_auth_token', newToken)
          window.localStorage.setItem('keras_user_data', JSON.stringify(newUser))
        } else {
          window.localStorage.removeItem('keras_auth_token')
          window.localStorage.removeItem('keras_user_data')
        }
      } catch {
        // نادیده گرفتن خطای فضای ذخیره‌سازی
      }
    }

    if (newToken && compactUser) {
      cookieAuthToken.value = newToken
      cookieAuthUser.value = compactUser
      cookieKerasToken.value = newToken
      cookieKerasUser.value = compactUser
    } else {
      cookieAuthToken.value = null
      cookieAuthUser.value = null
      cookieKerasToken.value = null
      cookieKerasUser.value = null
    }
  }

  function clearSessionState() {
    user.value = null
    token.value = null
    addresses.value = []
    orders.value = []
    persistSession(null, null)
  }

  function resolveStoredToken(): string | null {
    if (token.value) return token.value
    const cookieToken = cookieAuthToken.value || cookieKerasToken.value
    if (cookieToken) return cookieToken

    if (import.meta.client && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      try {
        return window.localStorage.getItem('keras_auth_token')
      } catch {
        return null
      }
    }
    return null
  }

  function extractHttpStatus(err: unknown): number | undefined {
    const typed = err as { statusCode?: number; status?: number; response?: { status?: number } } | null
    return typed?.statusCode ?? typed?.status ?? typed?.response?.status
  }

  /**
   * اعتبارسنجی یکباره‌ی نشست موجود در برابر `/api/user/profile` (برای گاردها و هیدراتاسیون کلاینت/سرور)
   */
  async function ensureInitialized(): Promise<void> {
    if (isInitialized.value) return
    if (initPromise) return initPromise

    initPromise = (async () => {
      const candidateToken = resolveStoredToken()
      if (!candidateToken) {
        clearSessionState()
        isHydrated.value = true
        isInitialized.value = true
        return
      }

      token.value = candidateToken
      try {
        const profile = await $fetch<User>('/api/user/profile', {
          headers: { Authorization: `Bearer ${candidateToken}` },
        })
        if (profile && profile.id) {
          user.value = profile
          token.value = candidateToken
          persistSession(profile, candidateToken)
        } else {
          clearSessionState()
        }
      } catch (err: unknown) {
        const status = extractHttpStatus(err)
        // تنها در صورت رد صریح توکن (401/403) نشست پاک شود؛ در خطاهای موقت 502/503 یا قطع شبکه نشست حفظ بماند
        if (status === 401 || status === 403) {
          clearSessionState()
        }
      } finally {
        isHydrated.value = true
        isInitialized.value = true
      }
    })().finally(() => {
      initPromise = null
    })

    return initPromise
  }

  // ۱. هیدراتاسیون ایمن در کلاینت و اعتبارسنجی توکن نشست
  if (import.meta.client) {
    const hydrate = async () => {
      await ensureInitialized()
      if (token.value && user.value) {
        fetchAddresses()
        fetchOrders()
      }
    }

    try {
      onNuxtReady(() => {
        hydrate()
      })
    } catch {
      hydrate()
    }

    watch(
      [user, token],
      ([newUser, newToken]) => {
        if (isHydrated.value) {
          persistSession(newUser, newToken)
        }
      },
      { deep: true },
    )
  }

  // ۲. گترها (Getters)
  const isAuthenticated = computed(() => Boolean(token.value && user.value))
  const defaultAddress = computed(() => {
    return addresses.value.find((addr) => addr.isDefault) || addresses.value[0] || null
  })

  // ۳. کنترل وضعیت مودال
  function openAuthModal() {
    isAuthModalOpen.value = true
  }

  function closeAuthModal() {
    isAuthModalOpen.value = false
  }

  // ۴. اکشن‌های ورود پیامکی OTP
  async function sendOtp(phoneNumber: string): Promise<OtpSendResponse> {
    isLoading.value = true
    lastAuthError.value = null
    try {
      const response = await $fetch<OtpSendResponse>('/api/auth/otp/send', {
        method: 'POST',
        body: { phoneNumber },
      })
      toast.success(response.message || 'کد تایید با موفقیت ارسال شد.')
      return response
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, 'خطا در ارسال کد تایید. لطفاً شماره را بررسی فرمایید.')
      lastAuthError.value = msg
      toast.error(msg)
      throw err
    } finally {
      isLoading.value = false
    }
  }

  async function verifyOtp(phoneNumber: string, code: string): Promise<boolean> {
    isLoading.value = true
    lastAuthError.value = null
    try {
      const response = await $fetch<OtpVerifyResponse>('/api/auth/otp/verify', {
        method: 'POST',
        body: { phoneNumber, code },
      })

      token.value = response.tokens.accessToken
      user.value = response.user
      isHydrated.value = true
      isInitialized.value = true
      initPromise = null
      persistSession(response.user, response.tokens.accessToken)
      closeAuthModal()

      await Promise.all([fetchAddresses(), fetchOrders()])
      return true
    } catch (err: unknown) {
      const msg = extractApiErrorMessage(err, 'کد تایید وارد شده نامعتبر است.')
      lastAuthError.value = msg
      toast.error(msg)
      return false
    } finally {
      isLoading.value = false
    }
  }

  function logout() {
    clearSessionState()
    initPromise = null
    isInitialized.value = true
    lastAuthError.value = null

    try {
      clearNuxtState(
        (key) =>
          key.startsWith('admin_') ||
          key.startsWith('ops_') ||
          key === 'shared_journal_articles',
        { reset: true },
      )
    } catch {
      // در صورت فراخوانی خارج از چرخه Nuxt نادیده گرفته می‌شود
    }

    toast.info('از حساب کاربری خود خارج شدید.')

    if (import.meta.client) {
      if (
        window.location.pathname.startsWith('/account') ||
        window.location.pathname.startsWith('/internal-ops-nexus')
      ) {
        navigateTo('/')
      }
    }
  }

  // کمک‌کننده هدرهای احراز هویت
  const getAuthHeaders = (): Record<string, string> => {
    return token.value ? { Authorization: `Bearer ${token.value}` } : {}
  }

  function handleAuthFailure(err: unknown): boolean {
    const status = extractHttpStatus(err)
    if (status === 401 || status === 403) {
      clearSessionState()
      return true
    }
    return false
  }

  // ۵. اکشن‌های پروفایل و اطلاعات کاربر
  async function fetchProfile(): Promise<void> {
    if (!token.value) return
    try {
      const profile = await $fetch<User>('/api/user/profile', { headers: getAuthHeaders() })
      if (profile) {
        user.value = profile
      }
    } catch (err: unknown) {
      handleAuthFailure(err)
    }
  }

  async function updateProfile(payload: UserProfileUpdateRequest): Promise<boolean> {
    isLoading.value = true
    try {
      const updated = await $fetch<User>('/api/user/profile', {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: payload,
      })
      user.value = updated
      toast.success('اطلاعات حساب کاربری شما با موفقیت به‌روزرسانی شد.')
      return true
    } catch (err: unknown) {
      handleAuthFailure(err)
      toast.error(extractApiErrorMessage(err, 'خطا در ذخیره‌سازی اطلاعات حساب کاربری.'))
      return false
    } finally {
      isLoading.value = false
    }
  }

  // ۶. اکشن‌های دفترچه نشانی‌ها
  async function fetchAddresses(): Promise<void> {
    if (!token.value) {
      addresses.value = []
      return
    }
    try {
      const list = await $fetch<UserAddress[]>('/api/user/addresses', { headers: getAuthHeaders() })
      addresses.value = list || []
    } catch (err: unknown) {
      handleAuthFailure(err)
      addresses.value = []
    }
  }

  async function addAddress(address: Omit<UserAddress, 'id'>): Promise<boolean> {
    isLoading.value = true
    try {
      const created = await $fetch<UserAddress>('/api/user/addresses', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: address,
      })
      if (created.isDefault) {
        addresses.value.forEach((a) => {
          a.isDefault = false
        })
      }
      addresses.value.unshift(created)
      toast.success('نشانی جدید به دفترچه آدرس‌های شما افزوده شد.')
      return true
    } catch (err: unknown) {
      handleAuthFailure(err)
      toast.error(extractApiErrorMessage(err, 'خطا در افزودن نشانی جدید.'))
      return false
    } finally {
      isLoading.value = false
    }
  }

  async function deleteAddress(id: string): Promise<boolean> {
    try {
      await $fetch(`/api/user/addresses/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      })
      addresses.value = addresses.value.filter((a) => a.id !== id)
      toast.info('نشانی با موفقیت حذف شد.')
      return true
    } catch (err: unknown) {
      handleAuthFailure(err)
      toast.error(extractApiErrorMessage(err, 'خطا در حذف نشانی.'))
      return false
    }
  }

  async function setDefaultAddress(id: string): Promise<void> {
    const previousDefaultId = addresses.value.find((a) => a.isDefault)?.id
    addresses.value.forEach((a) => {
      a.isDefault = a.id === id
    })
    try {
      await $fetch(`/api/user/addresses/${id}/default`, {
        method: 'PUT',
        headers: getAuthHeaders(),
      })
      toast.success('نشانی پیش‌فرض تحویل سفارش تنظیم شد.')
    } catch (err: unknown) {
      handleAuthFailure(err)
      addresses.value.forEach((a) => {
        a.isDefault = previousDefaultId ? a.id === previousDefaultId : false
      })
      toast.error(extractApiErrorMessage(err, 'خطا در تنظیم نشانی پیش‌فرض.'))
    }
  }

  // ۷. اکشن‌های سوابق سفارش‌ها
  async function fetchOrders(): Promise<void> {
    if (!token.value) {
      orders.value = []
      return
    }
    try {
      const list = await $fetch<UserOrderSummary[]>('/api/user/orders', { headers: getAuthHeaders() })
      orders.value = list || []
    } catch (err: unknown) {
      handleAuthFailure(err)
      orders.value = []
    }
  }

  return {
    user,
    token,
    addresses,
    orders,
    isAuthModalOpen,
    isHydrated,
    isInitialized,
    isLoading,
    lastAuthError,
    isAuthenticated,
    defaultAddress,
    ensureInitialized,
    openAuthModal,
    closeAuthModal,
    sendOtp,
    verifyOtp,
    logout,
    fetchProfile,
    updateProfile,
    fetchAddresses,
    addAddress,
    deleteAddress,
    setDefaultAddress,
    fetchOrders,
    getAuthHeaders,
  }
})

export default useAuthStore
