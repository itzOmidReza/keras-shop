// frontend/app/composables/account/useAccountDashboard.ts
import { z } from 'zod'
import { toast } from 'vue-sonner'
import { iranianMobileRegex, iranianPostalCodeRegex } from '~/utils/validation'
import type { UserOrderSummary } from '~/types/domain'

export type AccountTabType = 'overview' | 'orders' | 'addresses' | 'profile'

export function useAccountDashboard() {
  const authStore = useAuthStore()
  const route = useRoute()
  const router = useRouter()

  const activeTab = ref<AccountTabType>('overview')

  watch(() => route.query.tab, (newTab) => {
    if (newTab && ['overview', 'orders', 'addresses', 'profile'].includes(String(newTab))) {
      activeTab.value = newTab as AccountTabType
    } else {
      activeTab.value = 'overview'
    }
  }, { immediate: true })

  const switchTab = (tab: AccountTabType) => {
    activeTab.value = tab
    if (route.query.tab !== tab) {
      router.replace({ query: { ...route.query, tab } })
    }
  }

  const activeTabTitle = computed(() => {
    switch (activeTab.value) {
      case 'orders': return 'سفارش‌های من'
      case 'addresses': return 'دفترچه نشانی‌ها'
      case 'profile': return 'اطلاعات فردی و امنیت'
      default: return 'پیشخوان حساب کاربری'
    }
  })

  const activeTabDescription = computed(() => {
    switch (activeTab.value) {
      case 'orders': return 'مشاهده و پیگیری تمام سفارش‌های ثبت‌شده در فروشگاه کراس'
      case 'addresses': return 'مدیریت و ثبت آدرس‌های تحویل مرسوله‌های پستی'
      case 'profile': return 'مشخصات هویتی، راه‌های ارتباطی و امنیت حساب کاربری'
      default: return 'خلاصه وضعیت سفارش‌های جاری و نشانی‌های تحویل در فروشگاه کراس'
    }
  })

  // فرم ویرایش اطلاعات پروفایل
  const profileForm = reactive({
    fullName: '',
    email: '',
  })

  watch(() => authStore.user, (u) => {
    if (u) {
      profileForm.fullName = u.fullName || ''
      profileForm.email = u.email || ''
    }
  }, { immediate: true })

  const handleSaveProfile = async () => {
    const cleanName = profileForm.fullName.trim()
    const cleanEmail = profileForm.email.trim()
    if (!cleanName || cleanName.length < 2) {
      toast.error('نام و نام خانوادگی باید حداقل ۲ حرف باشد.')
      return
    }
    if (cleanEmail && !z.string().email().safeParse(cleanEmail).success) {
      toast.error('لطفاً یک نشانی ایمیل معتبر وارد کنید.')
      return
    }
    await authStore.updateProfile({
      fullName: cleanName,
      email: cleanEmail,
    })
  }

  // فرم افزودن نشانی جدید (اشتراکی بین صفحه حساب و مودال آدرس از طریق useState)
  const isAddressModalOpen = useState<boolean>('account_address_modal_open', () => false)
  const newAddressForm = useState('account_new_address_form', () => ({
    title: '',
    fullName: '',
    phoneNumber: '',
    province: '',
    city: '',
    postalCode: '',
    exactAddress: '',
    buildingNumber: '',
    unit: '',
    isDefault: false,
  }))
  const addressFormError = useState<string>('account_address_form_error', () => '')

  watch(
    () => newAddressForm.value.phoneNumber,
    (val) => {
      if (val) {
        const converted = toEn(val)
        if (converted !== val) {
          newAddressForm.value.phoneNumber = converted
        }
      }
    },
  )

  watch(
    () => newAddressForm.value.postalCode,
    (val) => {
      if (val) {
        const converted = toEn(val)
        if (converted !== val) {
          newAddressForm.value.postalCode = converted
        }
      }
    },
  )

  const openNewAddressModal = () => {
    addressFormError.value = ''
    newAddressForm.value.title = ''
    newAddressForm.value.fullName = authStore.user?.fullName || ''
    newAddressForm.value.phoneNumber = authStore.user?.phoneNumber || ''
    newAddressForm.value.province = ''
    newAddressForm.value.city = ''
    newAddressForm.value.postalCode = ''
    newAddressForm.value.exactAddress = ''
    newAddressForm.value.buildingNumber = ''
    newAddressForm.value.unit = ''
    newAddressForm.value.isDefault = authStore.addresses.length === 0
    isAddressModalOpen.value = true
  }

  const addressZodSchema = z.object({
    title: z.string().min(1, 'لطفاً عنوان نشانی را مشخص کنید.'),
    fullName: z.string().min(2, 'نام تحویل‌گیرنده الزامی است.'),
    phoneNumber: z.string().regex(iranianMobileRegex, 'شماره موبایل نامعتبر است (فرمت: ۰۹xxxxxxxxx).'),
    province: z.string().min(1, 'استان الزامی است.'),
    city: z.string().min(1, 'شهر الزامی است.'),
    postalCode: z.string().regex(iranianPostalCodeRegex, 'کد پستی باید دقیقاً ۱۰ رقم باشد.'),
    exactAddress: z.string().min(10, 'آدرس پستی باید حداقل ۱۰ حرف و شامل جزئیات باشد.'),
  })

  const handleCreateAddress = async () => {
    addressFormError.value = ''

    const cleanPhone = toEn(newAddressForm.value.phoneNumber.trim())
    const cleanPostal = toEn(newAddressForm.value.postalCode.trim())

    const validation = addressZodSchema.safeParse({
      title: newAddressForm.value.title.trim(),
      fullName: newAddressForm.value.fullName.trim(),
      phoneNumber: cleanPhone,
      province: newAddressForm.value.province,
      city: newAddressForm.value.city.trim(),
      postalCode: cleanPostal,
      exactAddress: newAddressForm.value.exactAddress.trim(),
    })

    if (!validation.success) {
      addressFormError.value = validation.error.errors[0]?.message || 'اطلاعات وارد شده نامعتبر است.'
      return
    }

    const success = await authStore.addAddress({
      title: newAddressForm.value.title.trim(),
      fullName: newAddressForm.value.fullName.trim(),
      phoneNumber: cleanPhone,
      province: newAddressForm.value.province,
      city: newAddressForm.value.city.trim(),
      postalCode: cleanPostal,
      exactAddress: newAddressForm.value.exactAddress.trim(),
      buildingNumber: newAddressForm.value.buildingNumber.trim() || undefined,
      unit: newAddressForm.value.unit.trim() || undefined,
      isDefault: newAddressForm.value.isDefault,
    })

    if (success) {
      isAddressModalOpen.value = false
    }
  }

  const handleDeleteAddress = async (id: string) => {
    if (typeof window !== 'undefined') {
      const confirmed = window.confirm('آیا از حذف این نشانی از حساب خود اطمینان دارید؟')
      if (!confirmed) return
    }
    await authStore.deleteAddress(id)
  }

  // محاسبه آمار پیشخوان
  const activeOrdersCount = computed(() => {
    return authStore.orders.filter(
      (o: UserOrderSummary) =>
        o.status === 'pending' ||
        o.status === 'processing' ||
        o.status === 'shipped' ||
        o.status === 'handed_over',
    ).length
  })
  const recentOrder = computed(() => authStore.orders[0] || null)

  return {
    authStore,
    activeTab,
    switchTab,
    activeTabTitle,
    activeTabDescription,
    profileForm,
    handleSaveProfile,
    isAddressModalOpen,
    newAddressForm,
    addressFormError,
    openNewAddressModal,
    handleCreateAddress,
    handleDeleteAddress,
    activeOrdersCount,
    recentOrder,
  }
}
