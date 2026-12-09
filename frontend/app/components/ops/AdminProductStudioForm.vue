<!-- frontend/app/components/ops/AdminProductStudioForm.vue -->
<script setup lang="ts">
import {
  ArrowRight,
  Sparkles,
  Save,
  Plus,
  Palette,
  Ruler,
  FolderTree,
  Award,
  Calendar,
  Loader2,
  X,
  RotateCcw,
  Copy,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'
import { formatToman, toFa } from '~/utils/format'
import {
  PRESET_COLORS,
  calculateUnitProfit,
  isVariantPricingOverridden,
  parseOptionalPrice,
  validateProductPricing,
  type AdminProductVariant,
} from '~/composables/ops/useAdminProducts'
import { DEFAULT_SWATCH_HEX } from '~/data'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '~/components/ui/dialog'

const props = defineProps<{
  mode: 'new' | 'edit'
  productId?: string | number
}>()

const router = useRouter()
const {
  productForm,
  fetchProducts,
  initNewProductForm,
  loadProductForEdit,
  saveProduct,
  addColor,
  updateColorHex,
  removeColor,
  toggleSize,
  applyStandardSizes,
  resetVariantPricingToBase,
  applyVariantPricingToColor,
  resetAllVariantsToBase,
} = useAdminProducts()

const taxonomyStore = useTaxonomyStore()
const isSidebarCollapsed = useState('ops_sidebar_collapsed', () => false)

const dynamicColors = computed(() => {
  if (taxonomyStore.colors && taxonomyStore.colors.length > 0) {
    return taxonomyStore.colors
  }
  return PRESET_COLORS.map((c, idx) => ({ id: idx + 1, name: c.name, hex: c.hex }))
})

const inlineColorName = ref('')
const inlineColorHex = ref(DEFAULT_SWATCH_HEX)

const handleInlineAddColor = () => {
  const name = inlineColorName.value.trim()
  if (!name) {
    toast.error('لطفاً نام فارسی رنگ را وارد کنید.')
    return
  }
  addColor(name, inlineColorHex.value)
  inlineColorName.value = ''
}
const hasAttemptedSubmit = ref(false)

const pricingValidation = computed(() => validateProductPricing(productForm.value))

const productProfitPreview = computed(() =>
  calculateUnitProfit(
    productForm.value.costPrice,
    productForm.value.basePrice,
    productForm.value.salePrice,
  ),
)

const productDiscountPercent = computed(() => {
  const sell = parseOptionalPrice(productForm.value.basePrice)
  const disc = parseOptionalPrice(productForm.value.salePrice)
  if (!sell || !disc || disc >= sell) return 0
  return Math.round(((sell - disc) / sell) * 100)
})

const showProductCostError = computed(
  () => hasAttemptedSubmit.value && Boolean(pricingValidation.value.costPriceError),
)
const showProductSellError = computed(
  () => hasAttemptedSubmit.value && Boolean(pricingValidation.value.basePriceError),
)
const showProductDiscountError = computed(() => {
  if (!pricingValidation.value.salePriceError) return false
  const raw = productForm.value.salePrice as unknown
  return hasAttemptedSubmit.value || (raw !== null && raw !== undefined && String(raw) !== '')
})

const getVariantMargin = (variant: AdminProductVariant) =>
  calculateUnitProfit(variant.costPrice, variant.sellingPrice, variant.discountPrice)

const sanitizeOptionalPriceField = (
  target: { costPrice?: number | null; basePrice?: number | null; salePrice?: number | null; sellingPrice?: number | null; discountPrice?: number | null },
  key: 'costPrice' | 'basePrice' | 'salePrice' | 'sellingPrice' | 'discountPrice',
) => {
  target[key] = parseOptionalPrice(target[key])
}

const sanitizeVariantStock = (variant: { stock: number }) => {
  variant.stock = Math.max(0, Math.round(Number(variant.stock) || 0))
}

const showResetConfirmBanner = ref(false)

const isRowPricingOverridden = (variant: AdminProductVariant) =>
  isVariantPricingOverridden(
    variant,
    productForm.value.costPrice,
    productForm.value.basePrice,
    productForm.value.salePrice,
  )

const anyVariantHasOverride = computed(() =>
  productForm.value.variants.some((v) => isRowPricingOverridden(v)),
)

const hasMultipleVariantsForColor = (colorName: string) =>
  productForm.value.variants.filter((v) => v.color === colorName).length > 1

const sanitizeStaleVariantDiscounts = () => {
  for (const v of productForm.value.variants) {
    const sell = parseOptionalPrice(v.sellingPrice)
    const disc = parseOptionalPrice(v.discountPrice)
    if (disc !== null && sell !== null && disc >= sell) {
      v.discountPrice = null
    }
  }
}

const handleVariantSellingPriceBlur = (variant: AdminProductVariant) => {
  sanitizeOptionalPriceField(variant, 'sellingPrice')
  const sell = parseOptionalPrice(variant.sellingPrice)
  const disc = parseOptionalPrice(variant.discountPrice)
  if (sell !== null && disc !== null && disc >= sell) {
    variant.discountPrice = null
    toast.info(`تخفیف ثبت‌شده برای ${variant.color} (${variant.size}) بیشتر یا مساوی قیمت فروش جدید بود و پاک شد.`)
  }
}

const toggleCustomVariantPricing = () => {
  if (!productForm.value.hasCustomVariantPricing) {
    showResetConfirmBanner.value = false
    sanitizeStaleVariantDiscounts()
    productForm.value.hasCustomVariantPricing = true
    return
  }
  if (anyVariantHasOverride.value) {
    showResetConfirmBanner.value = true
    return
  }
  productForm.value.hasCustomVariantPricing = false
}

const enableCustomPricingForVariant = () => {
  showResetConfirmBanner.value = false
  sanitizeStaleVariantDiscounts()
  productForm.value.hasCustomVariantPricing = true
}

const confirmResetAllVariantsToBase = () => {
  resetAllVariantsToBase()
  showResetConfirmBanner.value = false
}
const dynamicSizes = computed(() => taxonomyStore.sizes)
const dynamicCategories = computed(() => taxonomyStore.categories)
const dynamicBrands = computed(() => taxonomyStore.brands)
const dynamicSeasons = computed(() => taxonomyStore.seasons)

type QuickModalType = 'category' | 'brand' | 'season' | 'color' | 'size'

const quickModal = ref({
  open: false,
  type: 'category' as QuickModalType,
  title: '',
  description: '',
  isSubmitting: false,
  name: '',
  slug: '',
  division: 'apparel' as 'apparel' | 'accessories',
  isFeatured: true,
  isCurrentDrop: false,
  colorHex: DEFAULT_COLOR_HEX,
  sizeGroup: 'alpha' as 'alpha' | 'numeric' | 'accessory' | 'free',
  sizeOrder: 1,
})

const openQuickModal = (type: QuickModalType) => {
  quickModal.value.type = type
  quickModal.value.isSubmitting = false
  quickModal.value.name = ''
  quickModal.value.slug = ''

  if (type === 'category') {
    quickModal.value.title = 'تعریف دسته‌بندی جدید'
    quickModal.value.description = 'افزودن دسته‌بندی جدید به ساختار درختی کاتالوگ و انتخاب خودکار'
    quickModal.value.division = 'apparel'
  } else if (type === 'brand') {
    quickModal.value.title = 'تعریف برند یا لاین همکار'
    quickModal.value.description = 'افزودن برند جدید و اعمال آن روی محصول جاری'
    quickModal.value.isFeatured = true
  } else if (type === 'season') {
    quickModal.value.title = 'تعریف دراپ یا کالکشن فصلی'
    quickModal.value.description = 'تعریف فصل انتشار جدید و تخصیص مستقیم به این محصول'
    quickModal.value.isCurrentDrop = false
  } else if (type === 'color') {
    quickModal.value.title = 'افزودن رنگ جدید به پالت استودیو'
    quickModal.value.description = 'تعریف رنگ با کد هگز و افزودن آن به لیست رنگ‌های انتخابی محصول'
    quickModal.value.colorHex = DEFAULT_COLOR_HEX
  } else if (type === 'size') {
    quickModal.value.title = 'افزودن سایز جدید به سیستم'
    quickModal.value.description = 'تعریف سایز جدید و فعال‌سازی فوری آن در ماتریس تنوع'
    quickModal.value.sizeGroup = 'alpha'
    quickModal.value.sizeOrder = taxonomyStore.sizes.length + 1
  }

  quickModal.value.open = true
}

const autoQuickSlug = () => {
  if (quickModal.value.name && !quickModal.value.slug) {
    quickModal.value.slug = quickModal.value.name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
  }
}

const handleQuickCreate = async () => {
  if (!quickModal.value.name.trim()) {
    toast.error('لطفاً عنوان را وارد کنید.')
    return
  }

  quickModal.value.isSubmitting = true
  try {
    const type = quickModal.value.type
    const name = quickModal.value.name.trim()
    const slug = (quickModal.value.slug.trim() || name).toLowerCase().replace(/\s+/g, '-')

    if (type === 'category') {
      const created = await taxonomyStore.addCategory(name, slug, quickModal.value.division)
      productForm.value.category = created.slug
      productForm.value.division = created.division
      toast.success(`دسته‌بندی «${name}» با موفقیت اضافه و انتخاب شد.`)
    } else if (type === 'brand') {
      const created = await taxonomyStore.addBrand(name, slug, quickModal.value.isFeatured)
      productForm.value.brand = created.slug
      toast.success(`برند «${name}» با موفقیت اضافه و انتخاب شد.`)
    } else if (type === 'season') {
      const created = await taxonomyStore.addSeason(name, slug, quickModal.value.isCurrentDrop)
      productForm.value.season = created.slug as unknown as typeof productForm.value.season
      toast.success(`فصل «${name}» با موفقیت اضافه و انتخاب شد.`)
    } else if (type === 'color') {
      const hex = quickModal.value.colorHex || DEFAULT_COLOR_HEX
      await taxonomyStore.addColor(name, hex, slug)
      addColor(name, hex)
      toast.success(`رنگ «${name}» به پالت اضافه و برای محصول انتخاب شد.`)
    } else if (type === 'size') {
      await taxonomyStore.addSize(name, quickModal.value.sizeGroup, quickModal.value.sizeOrder)
      if (!productForm.value.selectedSizes.includes(name)) {
        toggleSize(name)
      }
      toast.success(`سایز «${name}» به سیستم اضافه و فعال شد.`)
    }

    quickModal.value.open = false
  } catch (err: unknown) {
    toast.error(extractApiErrorMessage(err, 'خطا در ثبت ویژگی جدید'))
  } finally {
    quickModal.value.isSubmitting = false
  }
}

const syncFormForMode = async () => {
  hasAttemptedSubmit.value = false
  showResetConfirmBanner.value = false
  if (props.mode === 'edit' && props.productId) {
    await loadProductForEdit(props.productId)
  } else {
    initNewProductForm()
  }
}

if (props.mode !== 'edit') {
  initNewProductForm()
}

onMounted(async () => {
  if (props.mode === 'edit' && props.productId) {
    await Promise.all([
      taxonomyStore.fetchTaxonomy(),
      fetchProducts(),
    ])
    await syncFormForMode()
  } else {
    hasAttemptedSubmit.value = false
    showResetConfirmBanner.value = false
    await Promise.all([
      taxonomyStore.fetchTaxonomy(),
      fetchProducts(),
    ])
  }
})

watch(
  () => [props.mode, props.productId],
  async ([, nextId], [, prevId]) => {
    if (nextId !== prevId) {
      await syncFormForMode()
    }
  },
)

const isSubmitting = ref(false)

const handleSave = async () => {
  if (isSubmitting.value) return
  if (!productForm.value.slug.trim()) {
    autoGenerateSlug()
  }
  hasAttemptedSubmit.value = true
  isSubmitting.value = true
  try {
    const result = await saveProduct()
    if (result) {
      hasAttemptedSubmit.value = false
      router.push('/internal-ops-nexus/products')
    }
  } finally {
    isSubmitting.value = false
  }
}

const handleSaveDraft = async () => {
  if (isSubmitting.value) return
  if (!productForm.value.slug.trim()) {
    autoGenerateSlug()
  }
  hasAttemptedSubmit.value = true
  isSubmitting.value = true
  try {
    productForm.value.isPublished = false
    const result = await saveProduct()
    if (result) {
      hasAttemptedSubmit.value = false
    }
  } finally {
    isSubmitting.value = false
  }
}

const sanitizeSlugText = (raw: string): string => {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const autoGenerateSlug = (force = false) => {
  if (!productForm.value.title) return
  if (!force && productForm.value.slug.trim()) return
  const nextSlug = sanitizeSlugText(productForm.value.title)
  if (nextSlug) {
    productForm.value.slug = nextSlug
  }
}
</script>

<template>
  <div class="max-w-4xl mx-auto space-y-6 pb-36 font-sans">
    <!-- هدر استودیو -->
    <div class="flex items-center justify-between pb-4 border-b border-slate-200/80">
      <div class="flex items-center gap-3">
        <NuxtLink
          to="/internal-ops-nexus/products"
          class="p-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          title="بازگشت به کاتالوگ محصولات"
        >
          <ArrowRight class="w-4 h-4" />
        </NuxtLink>
        <div>
          <h1 class="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {{ mode === 'edit' ? 'ویرایش محصول کاتالوگ آتلیه' : 'افزودن محصول جدید به کاتالوگ آتلیه' }}
          </h1>
          <p class="text-xs text-slate-500 mt-0.5">
            ثبت اطلاعات پایه، قیمت، گالری، تنوع‌های رنگ و سایز و جدول اندازه‌گیری
          </p>
        </div>
      </div>
    </div>

    <!-- فرم بخش‌های ۶‌گانه در کانتینر مرتب -->
    <div class="space-y-6">
      <!-- ۱. اطلاعات پایه -->
      <section class="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span class="w-2 h-2 rounded-full bg-ink" />
          <span>۱. اطلاعات پایه محصول</span>
        </h2>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <!-- عنوان محصول -->
          <div class="space-y-1.5 sm:col-span-2">
            <label class="block text-xs font-bold text-slate-800">
              عنوان لباس / نام محصول: <span class="text-rose">*</span>
            </label>
            <input
              v-model="productForm.title"
              type="text"
              placeholder="مثال: کت پشمی پاییزه یا پالتو کشمیر لیمیتد"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 bg-slate-50 focus:bg-white outline-hidden focus:border-ink font-medium"
              @blur="autoGenerateSlug()"
            >
          </div>

          <!-- اسلاگ -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-bold text-slate-800">
                اسلاگ پیوند (URL Slug):
              </label>
              <button
                type="button"
                class="text-[11px] text-indigo-600 hover:underline cursor-pointer flex items-center gap-1 font-bold"
                @click="autoGenerateSlug(true)"
              >
                <Sparkles class="w-3 h-3" />
                <span>تولید خودکار</span>
              </button>
            </div>
            <input
              v-model="productForm.slug"
              type="text"
              placeholder="مثال: cashmere-coat-limited"
              dir="ltr"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 placeholder:text-slate-400 bg-slate-50 focus:bg-white outline-hidden focus:border-ink text-start"
            >
          </div>

          <!-- دسته‌بندی -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-bold text-slate-800">
                دسته‌بندی اصلی: <span class="text-rose">*</span>
              </label>
              <button
                type="button"
                class="text-[11px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-bold cursor-pointer"
                @click="openQuickModal('category')"
              >
                <Plus class="w-3 h-3" />
                <span>تعریف جدید</span>
              </button>
            </div>
            <select
              v-model="productForm.category"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50 focus:bg-white outline-hidden cursor-pointer"
              @change="(e) => {
                const target = e.target as HTMLSelectElement
                const found = dynamicCategories.find(c => c.slug === target.value)
                if (found) productForm.division = found.division
              }"
            >
              <option value="" disabled>انتخاب دسته‌بندی اصلی کاتالوگ...</option>
              <option
                v-for="cat in dynamicCategories"
                :key="cat.id"
                :value="cat.slug"
              >
                {{ cat.name }} ({{ cat.division === 'apparel' ? 'پوشاک' : 'اکسسوری' }})
              </option>
            </select>
          </div>

          <!-- برند و لاین کاتالوگ -->
          <div class="space-y-1.5 sm:col-span-2">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-bold text-slate-800">
                برند / آتلیه طراح:
              </label>
              <button
                type="button"
                class="text-[11px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-bold cursor-pointer"
                @click="openQuickModal('brand')"
              >
                <Plus class="w-3 h-3" />
                <span>برند جدید</span>
              </button>
            </div>
            <select
              v-model="productForm.brand"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50 focus:bg-white outline-hidden cursor-pointer"
            >
              <option value="">بدون برند / استودیو مرکزی کراس</option>
              <option
                v-for="b in dynamicBrands"
                :key="b.id"
                :value="b.slug"
              >
                {{ b.name }}
              </option>
            </select>
          </div>
        </div>
      </section>

      <!-- ۲. قیمت‌گذاری -->
      <section class="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div class="space-y-0.5">
            <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-emerald-600" />
              <span>۲. قیمت‌گذاری و فروش (قیمت پایه محصول)</span>
            </h2>
            <p class="text-[11px] text-slate-500">
              این مبالغ به‌عنوان قیمت پیش‌فرض برای تمام رنگ‌ها و سایزها اعمال می‌شوند؛ مگر در بخش تنوع قیمت متفاوتی ثبت شود.
            </p>
          </div>
          <span class="text-[11px] text-slate-500 shrink-0">
            تمامی مبالغ به <strong class="text-slate-700">تومان</strong> ثبت می‌شوند
          </span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <!-- ۱. قیمت خرید (الزامی) -->
          <div class="space-y-1.5">
            <label for="product-cost-price" class="block text-xs font-bold text-slate-800">
              قیمت خرید پایه (تومان): <span class="text-rose">*</span>
            </label>
            <TomanCurrencyInput
              id="product-cost-price"
              v-model="productForm.costPrice"
              required
              placeholder="مثال: 1,850,000"
              :invalid="showProductCostError"
              @blur="sanitizeOptionalPriceField(productForm, 'costPrice')"
            />
            <p v-if="showProductCostError" class="text-[11px] font-medium text-rose">
              {{ pricingValidation.costPriceError }}
            </p>
          </div>

          <!-- ۲. قیمت فروش (الزامی) -->
          <div class="space-y-1.5">
            <label for="product-selling-price" class="block text-xs font-bold text-slate-800">
              قیمت فروش پایه (تومان): <span class="text-rose">*</span>
            </label>
            <TomanCurrencyInput
              id="product-selling-price"
              v-model="productForm.basePrice"
              required
              placeholder="مثال: 2,850,000"
              :invalid="showProductSellError"
              @blur="sanitizeOptionalPriceField(productForm, 'basePrice')"
            />
            <p v-if="showProductSellError" class="text-[11px] font-medium text-rose">
              {{ pricingValidation.basePriceError }}
            </p>
          </div>

          <!-- ۳. قیمت با تخفیف (اختیاری) -->
          <div class="space-y-1.5">
            <label for="product-discount-price" class="block text-xs font-bold text-slate-800">
              قیمت با تخفیف پایه (تومان) <span class="text-slate-400 font-normal">(اختیاری)</span>:
            </label>
            <TomanCurrencyInput
              id="product-discount-price"
              v-model="productForm.salePrice"
              placeholder="خالی = بدون تخفیف"
              :invalid="showProductDiscountError"
              @blur="sanitizeOptionalPriceField(productForm, 'salePrice')"
            />
            <p v-if="showProductDiscountError" class="text-[11px] font-medium text-rose">
              {{ pricingValidation.salePriceError }}
            </p>
          </div>
        </div>

        <!-- نوار خلاصه قیمت موثر و سود واحد پایه -->
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50/90 border border-slate-200/80 px-4 py-2.5 text-xs">
          <div class="flex flex-wrap items-center gap-3 text-slate-600">
            <span>
              قیمت موثر فروش:
              <strong class="font-mono tabular-nums text-slate-900 ms-1">
                {{ productProfitPreview.effectivePrice > 0 ? formatToman(productProfitPreview.effectivePrice) : '—' }}
              </strong>
            </span>
            <span
              v-if="productDiscountPercent > 0"
              class="inline-flex items-center rounded-md bg-rose/10 text-rose px-2 py-0.5 text-[11px] font-bold"
            >
              {{ toFa(productDiscountPercent) }}٪ تخفیف فعال
            </span>
          </div>

          <div class="flex items-center gap-1.5">
            <span class="text-slate-600">سود واحد پایه:</span>
            <span
              v-if="productProfitPreview.hasMarginData"
              class="font-mono tabular-nums font-bold"
              :class="productProfitPreview.margin >= 0 ? 'text-emerald-700' : 'text-rose'"
            >
              {{ productProfitPreview.margin >= 0 ? `+${formatToman(productProfitPreview.margin)}` : formatToman(productProfitPreview.margin) }}
            </span>
            <span v-else class="text-slate-400 font-mono">—</span>
          </div>
        </div>
      </section>

      <!-- ۳. گالری تصاویر -->
      <section class="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span class="w-2 h-2 rounded-full bg-sky-600" />
          <span>۳. گالری تصاویر محصول</span>
        </h2>

        <ProductStudioMedia
          v-model:gallery-images="productForm.galleryImages"
          v-model:main-image="productForm.mainImage"
          v-model:image-colors="productForm.galleryImageColors"
          :selected-colors="productForm.selectedColors"
        />
      </section>

      <!-- ۴. تنوع رنگ و سایز (Variants) -->
      <section class="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs space-y-5">
        <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span class="w-2 h-2 rounded-full bg-purple-600" />
          <span>۴. تنوع رنگ و سایز (Variants Matrix)</span>
        </h2>

        <!-- انتخابگر سریع رنگ -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <label class="block text-xs font-bold text-slate-800">
              انتخاب رنگ‌های موجود:
            </label>
            <button
              type="button"
              class="text-[11px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-bold cursor-pointer"
              @click="openQuickModal('color')"
            >
              <Plus class="w-3 h-3" />
              <span>رنگ جدید</span>
            </button>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="color in dynamicColors"
              :key="color.id || color.name"
              type="button"
              class="h-8 px-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-all"
              :class="productForm.selectedColors.some(c => c.name === color.name)
                ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'"
              @click="productForm.selectedColors.some(c => c.name === color.name)
                ? removeColor(color.name)
                : addColor(color.name, color.hex)"
            >
              <span
                class="w-3.5 h-3.5 rounded-full border border-white/50 shrink-0"
                :style="{ backgroundColor: color.hex }"
              />
              <span>{{ color.name }}</span>
            </button>
          </div>

          <!-- افزودن سریع رنگ دلخواه به همراه انتخابگر کد هگز -->
          <div class="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              v-model="inlineColorName"
              type="text"
              placeholder="نام رنگ جدید (مثال: سبز زیتونی یا کرم)..."
              class="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-medium text-slate-900 outline-hidden focus:border-slate-800"
              @keydown.enter.prevent="handleInlineAddColor"
            >
            <div class="flex items-center gap-2">
              <label class="h-9 px-2.5 rounded-xl border border-slate-200 bg-white flex items-center gap-2 cursor-pointer">
                <input
                  v-model="inlineColorHex"
                  type="color"
                  aria-label="انتخاب کد رنگ"
                  class="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                >
                <span class="text-[11px] font-mono text-slate-600 dir-ltr uppercase">{{ inlineColorHex }}</span>
              </label>
              <button
                type="button"
                class="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                @click="handleInlineAddColor"
              >
                <Plus class="w-3.5 h-3.5" />
                <span>افزودن رنگ</span>
              </button>
            </div>
          </div>

          <!-- رنگ‌های فعال انتخاب‌شده با قابلیت تنظیم هگز و حذف -->
          <div v-if="productForm.selectedColors.length > 0" class="flex flex-wrap gap-2 pt-1">
            <div
              v-for="selColor in productForm.selectedColors"
              :key="selColor.name"
              class="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
            >
              <input
                :value="selColor.hex"
                type="color"
                :aria-label="`تغییر کد رنگ ${selColor.name}`"
                class="w-4 h-4 rounded-full border border-slate-300 cursor-pointer p-0 bg-transparent shrink-0"
                @input="updateColorHex(selColor.name, ($event.target as HTMLInputElement).value)"
              >
              <span class="font-bold text-slate-800">{{ selColor.name }}</span>
              <span class="text-[10px] font-mono text-slate-400 dir-ltr">{{ selColor.hex }}</span>
              <button
                type="button"
                class="text-slate-400 hover:text-rose cursor-pointer p-0.5"
                :aria-label="`حذف رنگ ${selColor.name}`"
                @click="removeColor(selColor.name)"
              >
                <X class="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <!-- تیک زدن سایزها -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <label class="block text-xs font-bold text-slate-800">
              سایزهای فعال:
            </label>
            <div class="flex items-center gap-3">
              <button
                type="button"
                class="text-[11px] text-slate-600 hover:text-slate-900 font-bold cursor-pointer"
                @click="applyStandardSizes()"
              >
                اعمال سایزهای استاندارد (S–XL)
              </button>
              <button
                type="button"
                class="text-[11px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-bold cursor-pointer"
                @click="openQuickModal('size')"
              >
                <Plus class="w-3 h-3" />
                <span>سایز جدید</span>
              </button>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="size in dynamicSizes"
              :key="size.id || size.name"
              type="button"
              class="h-8 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-all"
              :class="productForm.selectedSizes.includes(size.name)
                ? 'bg-ink text-white border-ink shadow-2xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'"
              @click="toggleSize(size.name)"
            >
              {{ size.name }}
            </button>
          </div>
        </div>

        <!-- جدول خودکار موجودی انبار و قیمت‌گذاری تنوع‌ها -->
        <div class="space-y-3 pt-2">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <label class="block text-xs font-bold text-slate-800">
                جدول موجودی انبار بر اساس رنگ و سایز:
              </label>
              <span
                v-if="productForm.variants.length > 0"
                class="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-mono tabular-nums text-slate-600"
              >
                {{ toFa(productForm.variants.length) }} تنوع
              </span>
            </div>

            <div
              v-if="productForm.variants.length > 0"
              class="flex flex-wrap items-center gap-2"
            >
              <button
                v-if="productForm.hasCustomVariantPricing && anyVariantHasOverride"
                type="button"
                class="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors"
                @click="confirmResetAllVariantsToBase"
              >
                <RotateCcw class="w-3 h-3" />
                <span>بازگشت همه به قیمت پایه</span>
              </button>

              <button
                type="button"
                role="switch"
                :aria-checked="productForm.hasCustomVariantPricing"
                class="inline-flex items-center gap-2.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors"
                :class="productForm.hasCustomVariantPricing ? 'border-ink bg-ink/5 text-ink' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'"
                @click="toggleCustomVariantPricing"
              >
                <span
                  dir="ltr"
                  class="inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors"
                  :class="productForm.hasCustomVariantPricing ? 'justify-end bg-ink' : 'justify-start bg-slate-300'"
                >
                  <span class="inline-block h-3 w-3 rounded-full bg-white shadow-2xs" />
                </span>
                <span>قیمت‌گذاری متفاوت برای رنگ یا سایز خاص</span>
              </button>
            </div>
          </div>

          <div
            v-if="showResetConfirmBanner"
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50/70 px-4 py-2.5 text-xs"
          >
            <p class="font-medium text-amber-900">
              برخی تنوع‌ها دارای قیمت اختصاصی هستند. با خاموش کردن این گزینه، همه ردیف‌ها به قیمت پایه محصول برگردانده می‌شوند.
            </p>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="rounded-lg bg-ink px-3 py-1 text-[11px] font-bold text-white hover:opacity-90 transition-opacity"
                @click="confirmResetAllVariantsToBase"
              >
                اعمال قیمت یکسان
              </button>
              <button
                type="button"
                class="rounded-lg border border-amber-300 bg-white px-3 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100/60 transition-colors"
                @click="showResetConfirmBanner = false"
              >
                انصراف
              </button>
            </div>
          </div>

          <div v-if="productForm.variants.length === 0" class="p-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
            <p class="text-xs text-slate-500 font-medium">با انتخاب حداقل یک رنگ و یک سایز از بخش‌های فوق، جدول موجودی انبار و کدهای تنوع (SKU) به صورت خودکار تشکیل می‌شوند.</p>
          </div>

          <div v-else class="border border-slate-200 rounded-xl overflow-x-auto bg-white">
            <table class="w-full text-start text-xs border-collapse">
              <thead class="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
                <tr>
                  <th class="p-2.5 text-start sticky start-0 z-10 bg-slate-50">
                    رنگ
                  </th>
                  <th class="p-2.5 text-start">سایز</th>
                  <th class="p-2.5 text-start">کد تنوع (SKU)</th>

                  <template v-if="productForm.hasCustomVariantPricing">
                    <th class="p-2.5 text-start min-w-44">
                      قیمت خرید (تومان) <span class="text-rose">*</span>
                    </th>
                    <th class="p-2.5 text-start min-w-44">
                      قیمت فروش (تومان) <span class="text-rose">*</span>
                    </th>
                    <th class="p-2.5 text-start min-w-44">
                      قیمت با تخفیف <span class="text-slate-400 font-normal">(اختیاری)</span>
                    </th>
                    <th class="p-2.5 text-center whitespace-nowrap">تنظیم قیمت</th>
                  </template>
                  <th v-else class="p-2.5 text-start">
                    قیمت اعمال‌شده
                  </th>

                  <th class="p-2.5 text-center whitespace-nowrap">سود واحد</th>
                  <th class="p-2.5 text-center w-24 sticky end-0 z-10 bg-slate-50">
                    موجودی انبار
                  </th>
                </tr>
              </thead>

              <tbody class="divide-y divide-slate-100">
                <tr
                  v-for="(variant, vIdx) in productForm.variants"
                  :key="variant.sku || `${variant.color}-${variant.size}`"
                  class="group hover:bg-slate-50/70 align-top"
                >
                  <td class="p-2.5 sticky start-0 z-10 bg-white group-hover:bg-slate-50/95">
                    <div class="flex items-center gap-1.5 pt-1">
                      <span
                        class="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                        :style="{ backgroundColor: variant.colorHex }"
                      />
                      <span class="font-bold text-slate-800 whitespace-nowrap">{{ variant.color }}</span>
                      <span
                        v-if="productForm.hasCustomVariantPricing && isRowPricingOverridden(variant)"
                        class="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                        title="دارای قیمت متفاوت با قیمت پایه"
                      />
                    </div>
                  </td>

                  <td class="p-2.5 pt-3.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {{ variant.size }}
                  </td>

                  <td class="p-2.5 pt-3.5 font-mono text-slate-500 text-[11px] whitespace-nowrap">
                    {{ variant.sku }}
                  </td>

                  <!-- حالت قیمت‌گذاری سفارشی برای هر تنوع -->
                  <template v-if="productForm.hasCustomVariantPricing">
                    <!-- ۱. قیمت خرید تنوع (الزامی) -->
                    <td class="p-2.5 min-w-44">
                      <TomanCurrencyInput
                        v-model="variant.costPrice"
                        compact
                        required
                        placeholder="قیمت خرید"
                        :aria-label="`قیمت خرید ${variant.color} ${variant.size}`"
                        :invalid="hasAttemptedSubmit && Boolean(pricingValidation.variantErrors[vIdx]?.costPrice)"
                        @blur="sanitizeOptionalPriceField(variant, 'costPrice')"
                      />
                      <p
                        v-if="hasAttemptedSubmit && pricingValidation.variantErrors[vIdx]?.costPrice"
                        class="text-[10px] text-rose font-medium mt-1"
                      >
                        {{ pricingValidation.variantErrors[vIdx]?.costPrice }}
                      </p>
                    </td>

                    <!-- ۲. قیمت فروش تنوع (الزامی) -->
                    <td class="p-2.5 min-w-44">
                      <TomanCurrencyInput
                        v-model="variant.sellingPrice"
                        compact
                        required
                        placeholder="قیمت فروش"
                        :aria-label="`قیمت فروش ${variant.color} ${variant.size}`"
                        :invalid="hasAttemptedSubmit && Boolean(pricingValidation.variantErrors[vIdx]?.sellingPrice)"
                        @blur="handleVariantSellingPriceBlur(variant)"
                      />
                      <p
                        v-if="hasAttemptedSubmit && pricingValidation.variantErrors[vIdx]?.sellingPrice"
                        class="text-[10px] text-rose font-medium mt-1"
                      >
                        {{ pricingValidation.variantErrors[vIdx]?.sellingPrice }}
                      </p>
                    </td>

                    <!-- ۳. قیمت با تخفیف تنوع (اختیاری) -->
                    <td class="p-2.5 min-w-44">
                      <TomanCurrencyInput
                        v-model="variant.discountPrice"
                        compact
                        placeholder="بدون تخفیف"
                        :aria-label="`قیمت با تخفیف ${variant.color} ${variant.size}`"
                        :invalid="Boolean(pricingValidation.variantErrors[vIdx]?.discountPrice && (hasAttemptedSubmit || (variant.discountPrice !== null && String(variant.discountPrice) !== '')))"
                        @blur="sanitizeOptionalPriceField(variant, 'discountPrice')"
                      />
                      <p
                        v-if="pricingValidation.variantErrors[vIdx]?.discountPrice && (hasAttemptedSubmit || (variant.discountPrice !== null && String(variant.discountPrice) !== ''))"
                        class="text-[10px] text-rose font-medium mt-1"
                      >
                        {{ pricingValidation.variantErrors[vIdx]?.discountPrice }}
                      </p>
                    </td>

                    <!-- عملیات سریع قیمت تنوع -->
                    <td class="p-2.5 pt-2.5 text-center whitespace-nowrap">
                      <div v-if="isRowPricingOverridden(variant)" class="inline-flex items-center gap-1">
                        <button
                          type="button"
                          class="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 transition-colors"
                          title="بازگشت این ردیف به قیمت پایه محصول"
                          @click="resetVariantPricingToBase(vIdx)"
                        >
                          <RotateCcw class="w-3 h-3" />
                          <span>پایه</span>
                        </button>
                        <button
                          v-if="hasMultipleVariantsForColor(variant.color)"
                          type="button"
                          class="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:border-ink hover:text-ink transition-colors"
                          title="اعمال این قیمت روی همه سایزهای همین رنگ"
                          @click="applyVariantPricingToColor(variant.color, variant)"
                        >
                          <Copy class="w-3 h-3" />
                          <span>کل رنگ</span>
                        </button>
                      </div>
                      <span v-else class="text-[10px] text-slate-400">مطابق پایه</span>
                    </td>
                  </template>

                  <!-- حالت ساده (پیروی از قیمت پایه محصول) -->
                  <td v-else class="p-2.5 pt-2.5 whitespace-nowrap">
                    <div class="flex flex-wrap items-center gap-2">
                      <span
                        v-if="productProfitPreview.effectivePrice > 0"
                        class="inline-flex items-center gap-1.5 rounded-lg bg-slate-100/90 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                      >
                        <span>قیمت پایه:</span>
                        <strong class="font-mono tabular-nums text-slate-900">
                          {{ formatToman(productProfitPreview.effectivePrice) }}
                        </strong>
                        <span
                          v-if="productDiscountPercent > 0"
                          class="rounded bg-rose/10 px-1.5 py-0.5 text-[10px] font-bold text-rose"
                        >
                          {{ toFa(productDiscountPercent) }}٪ تخفیف
                        </span>
                      </span>
                      <span v-else class="text-[11px] text-slate-400">
                        در انتظار تعیین قیمت پایه
                      </span>

                      <button
                        type="button"
                        class="text-[11px] font-bold text-ink/80 hover:text-ink underline-offset-4 hover:underline transition-colors"
                        @click="enableCustomPricingForVariant"
                      >
                        تغییر قیمت
                      </button>
                    </div>
                  </td>

                  <!-- سود واحد -->
                  <td class="p-2.5 pt-3.5 text-center font-mono tabular-nums whitespace-nowrap">
                    <span
                      v-if="getVariantMargin(variant).hasMarginData"
                      class="font-bold text-[11px]"
                      :class="getVariantMargin(variant).margin >= 0 ? 'text-emerald-700' : 'text-rose'"
                    >
                      {{ getVariantMargin(variant).margin >= 0 ? `+${formatToman(getVariantMargin(variant).margin)}` : formatToman(getVariantMargin(variant).margin) }}
                    </span>
                    <span v-else class="text-slate-400 text-[11px]">—</span>
                  </td>

                  <!-- موجودی انبار -->
                  <td class="p-2.5 text-center sticky end-0 z-10 bg-white group-hover:bg-slate-50/95">
                    <input
                      v-model.number="variant.stock"
                      type="number"
                      min="0"
                      class="w-20 h-8 px-2 text-center rounded-lg border border-slate-200 text-xs font-mono tabular-nums font-bold text-slate-900 bg-white outline-hidden focus:border-ink"
                      @blur="sanitizeVariantStock(variant)"
                    >
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ۵. مشخصات متریال، فرم اندامی و نگهداری -->
      <section class="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span class="w-2 h-2 rounded-full bg-amber-600" />
          <span>۵. مشخصات متریال، فرم اندامی و نگهداری</span>
        </h2>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="space-y-1.5 sm:col-span-2">
            <label class="block text-xs font-bold text-slate-800">
              جنس پارچه و ترکیب الیاف:
            </label>
            <input
              v-model="productForm.fabric"
              type="text"
              placeholder="مثال: ۱۰۰٪ لینن نچرال فرانسوی، بافت پنبه ارگانیک"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink"
            >
          </div>

          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-800">
              برش و فرم اندامی (Silhouette & Fit):
            </label>
            <input
              v-model="productForm.fitNote"
              type="text"
              placeholder="مثال: قواره آزاد و ادیتوریال (Oversized) با آزادی کامل در حرکت"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink"
            >
          </div>

          <div class="space-y-1.5">
            <div class="flex items-center justify-between">
              <label class="block text-xs font-bold text-slate-800">
                فصل انتشار و کالکشن:
              </label>
              <button
                type="button"
                class="text-[11px] text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-bold cursor-pointer"
                @click="openQuickModal('season')"
              >
                <Plus class="w-3 h-3" />
                <span>کالکشن جدید</span>
              </button>
            </div>
            <select
              v-model="productForm.season"
              class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink cursor-pointer font-bold"
            >
              <option :value="undefined" disabled>انتخاب کالکشن یا فصل انتشار...</option>
              <option
                v-for="s in dynamicSeasons"
                :key="s.id || s.slug"
                :value="s.slug"
              >
                {{ s.name }} {{ s.isCurrentDrop ? '(دراپ جاری)' : '' }}
              </option>
            </select>
          </div>

          <div class="space-y-1.5 sm:col-span-2">
            <label class="block text-xs font-bold text-slate-800">
              راهنمای نگهداری و شست‌وشو:
            </label>
            <textarea
              v-model="productForm.careInstructions"
              rows="3"
              placeholder="مثال: شست‌وشوی دستی با آب سرد ۳۰ درجه، از سفیدکننده استفاده نشود، اتوکشی ملایم..."
              class="w-full p-3 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-ink resize-none leading-relaxed"
            />
          </div>
        </div>
      </section>

      <!-- ۶. راهنمای سایز (Size Guide) -->
      <section class="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 class="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <span class="w-2 h-2 rounded-full bg-rose" />
          <span>۶. راهنمای ابعاد و اندازه‌گیری (سانتی‌متر)</span>
        </h2>

        <div v-if="productForm.sizeGuide.length === 0" class="p-6 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
          <p class="text-xs text-slate-500 font-medium">با فعال کردن سایزهای محصول در بخش ۴، ردیف‌های اندازه‌گیری این جدول به طور خودکار فعال می‌شوند.</p>
        </div>
        <div v-else class="border border-slate-200 rounded-xl overflow-x-auto">
          <table class="w-full text-start text-xs border-collapse">
            <thead class="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold text-[11px]">
              <tr>
                <th class="p-2.5 text-start">سایز</th>
                <th class="p-2.5 text-center">دور سینه</th>
                <th class="p-2.5 text-center">دور کمر</th>
                <th class="p-2.5 text-center">دور باسن</th>
                <th class="p-2.5 text-center">قد لباس</th>
                <th class="p-2.5 text-center">قد آستین</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr
                v-for="m in productForm.sizeGuide"
                :key="m.size"
                class="hover:bg-slate-50/50"
              >
                <td class="p-2.5 font-bold font-mono text-slate-900">
                  {{ m.size }}
                </td>
                <td class="p-2.5 text-center">
                  <input
                    v-model.number="m.chest"
                    type="number"
                    class="w-16 h-7 text-center rounded border border-slate-200 text-xs font-mono"
                  >
                </td>
                <td class="p-2.5 text-center">
                  <input
                    v-model.number="m.waist"
                    type="number"
                    class="w-16 h-7 text-center rounded border border-slate-200 text-xs font-mono"
                  >
                </td>
                <td class="p-2.5 text-center">
                  <input
                    v-model.number="m.hip"
                    type="number"
                    class="w-16 h-7 text-center rounded border border-slate-200 text-xs font-mono"
                  >
                </td>
                <td class="p-2.5 text-center">
                  <input
                    v-model.number="m.length"
                    type="number"
                    class="w-16 h-7 text-center rounded border border-slate-200 text-xs font-mono"
                  >
                </td>
                <td class="p-2.5 text-center">
                  <input
                    v-model.number="m.sleeve"
                    type="number"
                    class="w-16 h-7 text-center rounded border border-slate-200 text-xs font-mono"
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- نوار ثابت اکشن پایین صفحه -->
    <div
      class="fixed bottom-14 lg:bottom-0 start-0 end-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-4 sm:px-8 py-3.5 shadow-lg flex items-center justify-between transition-all duration-200"
      :class="isSidebarCollapsed ? 'lg:start-[72px]' : 'lg:start-60'"
    >
      <div class="text-xs text-slate-500 hidden sm:block">
        وضعیت: <strong class="text-slate-900">{{ productForm.isPublished ? 'آماده انتشار در فروشگاه' : 'پیش‌نویس' }}</strong>
      </div>

      <div class="flex items-center gap-2.5 ms-auto">
        <button
          type="button"
          :disabled="isSubmitting"
          class="h-9.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          @click="handleSaveDraft"
        >
          ذخیره پیش‌نویس
        </button>

        <button
          type="button"
          data-testid="save-product-btn"
          :disabled="isSubmitting"
          class="h-9.5 px-6 rounded-xl bg-ink hover:bg-ink/90 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-xs transition-all disabled:opacity-60 disabled:cursor-not-allowed"
          @click="handleSave"
        >
          <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin text-amber-300" />
          <Save v-else class="w-4 h-4 text-amber-300" />
          <span>{{ isSubmitting ? 'در حال ذخیره...' : 'ذخیره و انتشار محصول' }}</span>
        </button>
      </div>
    </div>

    <!-- مدال تعریف سریع ویژگی جدید (Quick Taxonomy Modal) -->
    <Dialog v-model:open="quickModal.open">
      <DialogContent class="sm:max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-0 overflow-hidden">
        <DialogHeader class="p-5 border-b border-slate-100 bg-slate-50/70 text-start">
          <div class="flex items-center gap-2 text-slate-900">
            <component
              :is="quickModal.type === 'category' ? FolderTree : quickModal.type === 'brand' ? Award : quickModal.type === 'season' ? Calendar : quickModal.type === 'color' ? Palette : Ruler"
              class="w-5 h-5 text-indigo-600"
            />
            <DialogTitle class="text-sm font-bold text-slate-900">
              {{ quickModal.title }}
            </DialogTitle>
          </div>
          <DialogDescription class="text-xs text-slate-500 mt-1">
            {{ quickModal.description }}
          </DialogDescription>
        </DialogHeader>

        <form class="p-5 space-y-4" @submit.prevent="handleQuickCreate">
          <!-- فیلد نام / عنوان -->
          <div class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-800">
              {{ quickModal.type === 'color' ? 'نام رنگ (فارسی):' : quickModal.type === 'size' ? 'عنوان سایز (مثال: 46 یا 2XL):' : 'عنوان:' }}
            </label>
            <input
              v-model="quickModal.name"
              type="text"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-slate-800 font-bold"
              placeholder="عنوان مورد نظر را بنویسید..."
              @blur="autoQuickSlug"
            >
          </div>

          <!-- فیلدهای اختصاصی رنگ -->
          <div v-if="quickModal.type === 'color'" class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-800">
              انتخاب کد رنگ هگز:
            </label>
            <div class="flex items-center gap-2">
              <input
                v-model="quickModal.colorHex"
                type="color"
                class="w-10 h-10 p-0.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer shrink-0"
              >
              <input
                v-model="quickModal.colorHex"
                type="text"
                dir="ltr"
                placeholder="کد هگز مثلا 1c1917"
                class="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-slate-800 text-start"
              >
            </div>
          </div>

          <!-- فیلدهای اختصاصی سایز -->
          <div v-if="quickModal.type === 'size'" class="grid grid-cols-2 gap-3">
            <div class="space-y-1.5">
              <label class="block text-xs font-bold text-slate-800">
                گروه سایزبندی:
              </label>
              <select
                v-model="quickModal.sizeGroup"
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden cursor-pointer"
              >
                <option value="alpha">الفبایی (XS, S, M...)</option>
                <option value="numeric">عددی (36, 38, 40...)</option>
                <option value="free">فری‌سایز / تک‌سایز</option>
                <option value="accessory">اکسسوری</option>
              </select>
            </div>
            <div class="space-y-1.5">
              <label class="block text-xs font-bold text-slate-800">
                ترتیب نمایش:
              </label>
              <input
                v-model.number="quickModal.sizeOrder"
                type="number"
                min="1"
                class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white outline-hidden"
              >
            </div>
          </div>

          <!-- فیلدهای اختصاصی دسته‌بندی -->
          <div v-if="quickModal.type === 'category'" class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-800">
              شاخه اصلی کاتالوگ (Division):
            </label>
            <select
              v-model="quickModal.division"
              class="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs text-slate-900 bg-slate-50 focus:bg-white outline-hidden cursor-pointer"
            >
              <option value="apparel">پوشاک (Apparel)</option>
              <option value="accessories">اکسسوری و کیف (Accessories)</option>
            </select>
          </div>

          <!-- فیلد اسلاگ انگلیسی -->
          <div v-if="quickModal.type !== 'size'" class="space-y-1.5">
            <label class="block text-xs font-bold text-slate-800">
              شناسه انگلیسی (URL Slug):
            </label>
            <input
              v-model="quickModal.slug"
              type="text"
              dir="ltr"
              class="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs font-mono text-slate-900 bg-slate-50 focus:bg-white outline-hidden focus:border-slate-800 text-start"
              placeholder="انگلیسی با خط تیره..."
            >
          </div>

          <DialogFooter class="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              class="h-9 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              @click="quickModal.open = false"
            >
              انصراف
            </button>
            <button
              type="submit"
              class="h-9 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              :disabled="quickModal.isSubmitting"
            >
              <Loader2 v-if="quickModal.isSubmitting" class="w-3.5 h-3.5 animate-spin" />
              <span>ثبت و انتخاب در فرم</span>
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
