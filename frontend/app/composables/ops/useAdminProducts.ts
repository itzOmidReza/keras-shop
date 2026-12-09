// frontend/app/composables/ops/useAdminProducts.ts
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'
import { normalizeMediaUrl } from '~/utils/image'
import type { ProductDetail, ProductSeason, Variant } from '~/types/domain'

export interface AdminProductVariant {
  adminVariantId?: string
  color: string
  colorHex: string
  size: string
  stock: number
  costPrice: number | null
  sellingPrice: number | null
  discountPrice: number | null
  sku: string
}

export const parseOptionalPrice = (val: unknown): number | null => {
  if (val === '' || val === null || val === undefined) return null
  const num = Number(val)
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.round(num)
}

export const calculateUnitProfit = (
  costPrice: number | null | undefined,
  sellingPrice: number | null | undefined,
  discountPrice: number | null | undefined,
) => {
  const cost = Number(costPrice)
  const sell = Number(sellingPrice)
  const disc = Number(discountPrice)
  const hasValidCost = Number.isFinite(cost) && cost > 0
  const hasValidSell = Number.isFinite(sell) && sell > 0
  const hasValidDiscount = Number.isFinite(disc) && disc > 0 && hasValidSell && disc < sell
  const effectivePrice = hasValidDiscount ? disc : (hasValidSell ? sell : 0)

  return {
    hasMarginData: hasValidCost && hasValidSell,
    hasValidDiscount,
    effectivePrice,
    margin: effectivePrice - (hasValidCost ? cost : 0),
  }
}

export interface ProductPricingValidationResult {
  valid: boolean
  costPriceError: string | null
  basePriceError: string | null
  salePriceError: string | null
  variantErrors: Record<number, { costPrice?: string; sellingPrice?: string; discountPrice?: string }>
  firstError: string | null
}

const isEnteredNegative = (val: unknown): boolean => {
  if (val === '' || val === null || val === undefined) return false
  const n = Number(val)
  return Number.isFinite(n) && n < 0
}

export const validateProductPricing = (
  form: Pick<AdminProductForm, 'costPrice' | 'basePrice' | 'salePrice' | 'variants'> & {
    hasCustomVariantPricing?: boolean
  },
): ProductPricingValidationResult => {
  const safeCost = parseOptionalPrice(form.costPrice)
  const safeSell = parseOptionalPrice(form.basePrice)
  const safeDiscount = parseOptionalPrice(form.salePrice)

  const costPriceError = !safeCost ? 'وارد کردن قیمت خرید الزامی است' : null
  const basePriceError = !safeSell ? 'وارد کردن قیمت فروش الزامی است' : null

  let salePriceError: string | null = null
  if (isEnteredNegative(form.salePrice)) {
    salePriceError = 'قیمت با تخفیف باید کمتر از قیمت فروش باشد'
  } else if (safeDiscount !== null && safeSell !== null && safeDiscount >= safeSell) {
    salePriceError = 'قیمت با تخفیف باید کمتر از قیمت فروش باشد'
  }

  const variantErrors: ProductPricingValidationResult['variantErrors'] = {}
  if (form.hasCustomVariantPricing !== false) {
    form.variants.forEach((v, idx) => {
      const vCost = parseOptionalPrice(v.costPrice)
      const vSell = parseOptionalPrice(v.sellingPrice)
      const vDisc = parseOptionalPrice(v.discountPrice)
      const rowErr: { costPrice?: string; sellingPrice?: string; discountPrice?: string } = {}

      if (!vCost) {
        rowErr.costPrice = 'وارد کردن قیمت خرید الزامی است'
      }
      if (!vSell) {
        rowErr.sellingPrice = 'وارد کردن قیمت فروش الزامی است'
      }
      if (isEnteredNegative(v.discountPrice) || (vDisc !== null && vSell !== null && vDisc >= vSell)) {
        rowErr.discountPrice = 'قیمت با تخفیف باید کمتر از قیمت فروش باشد'
      }

      if (rowErr.costPrice || rowErr.sellingPrice || rowErr.discountPrice) {
        variantErrors[idx] = rowErr
      }
    })
  }

  let firstError = costPriceError || basePriceError || salePriceError
  if (!firstError) {
    const firstRowKey = Object.keys(variantErrors)[0]
    if (firstRowKey !== undefined) {
      const row = variantErrors[Number(firstRowKey)]
      firstError = row?.costPrice || row?.sellingPrice || row?.discountPrice || null
    }
  }

  return {
    valid: !firstError,
    costPriceError,
    basePriceError,
    salePriceError,
    variantErrors,
    firstError,
  }
}

const resolveVariantCostPrice = (v: unknown, adminVariant?: AdminVariantMeta): number => {
  const raw = v as {
    costPrice?: number | null
    cost_price?: number | null
    cost_price_rial?: number | null
  }
  if (raw.costPrice != null && Number(raw.costPrice) > 0) return Math.round(Number(raw.costPrice))
  if (raw.cost_price != null && Number(raw.cost_price) > 0) return Math.round(Number(raw.cost_price))
  if (raw.cost_price_rial != null && Number(raw.cost_price_rial) > 0) {
    return Math.round(Number(raw.cost_price_rial) / 10)
  }
  if (adminVariant?.costPriceRial != null && Number(adminVariant.costPriceRial) > 0) {
    return Math.round(Number(adminVariant.costPriceRial) / 10)
  }
  return 0
}

export interface AdminVariantMeta {
  id: string
  sku: string
  color: string
  colorHex: string
  size: string
  stockQty: number
  reserved: number
  priceOverrideToman: number | null
  costPriceRial: number | null
}

interface AdminApiVariant {
  id: string
  sku: string
  attributes?: Record<string, string>
  color?: string | null
  color_hex?: string | null
  size?: string | null
  stock_qty?: number
  reserved?: number
  price_override_toman?: number | null
  cost_price_rial?: number | null
}

interface AdminApiProduct {
  id: string
  slug: string
  variants?: AdminApiVariant[]
}

export interface AdminProductMeta {
  adminId: string
  variantIdsBySku: Record<string, string>
  variantIdsByColorSize: Record<string, string>
  variantMetaBySku: Record<string, AdminVariantMeta>
  variantMetaByColorSize: Record<string, AdminVariantMeta>
  variants: AdminVariantMeta[]
}

const buildAdminProductMeta = (item: AdminApiProduct): AdminProductMeta => {
  const variantIdsBySku: Record<string, string> = {}
  const variantIdsByColorSize: Record<string, string> = {}
  const variantMetaBySku: Record<string, AdminVariantMeta> = {}
  const variantMetaByColorSize: Record<string, AdminVariantMeta> = {}
  const variants: AdminVariantMeta[] = []

  for (const av of item.variants || []) {
    const color = av.color || av.attributes?.color || ''
    const colorHex = av.color_hex || av.attributes?.color_hex || '#1C1917'
    const size = av.size || av.attributes?.size || ''
    const meta: AdminVariantMeta = {
      id: av.id,
      sku: av.sku,
      color,
      colorHex,
      size,
      stockQty: av.stock_qty ?? 0,
      reserved: av.reserved ?? 0,
      priceOverrideToman: av.price_override_toman ?? null,
      costPriceRial: av.cost_price_rial ?? null,
    }
    variants.push(meta)

    if (av.sku) {
      if (av.id) variantIdsBySku[av.sku] = av.id
      variantMetaBySku[av.sku] = meta
    }
    if (color || size) {
      const key = `${color}__${size}`
      if (av.id) variantIdsByColorSize[key] = av.id
      variantMetaByColorSize[key] = meta
    }
  }

  return {
    adminId: item.id,
    variantIdsBySku,
    variantIdsByColorSize,
    variantMetaBySku,
    variantMetaByColorSize,
    variants,
  }
}

export const PRESET_COLORS = [
  { name: 'مشکی زغالی', hex: '#1C1917' },
  { name: 'کرم شنی', hex: '#E7E2D7' },
  { name: 'سرمه‌ای عمیق', hex: '#1E293B' },
  { name: 'شتری اعلا', hex: '#C2A68C' },
  { name: 'سبز زیتونی', hex: '#4D5D53' },
  { name: 'طوسی ملانژ', hex: '#94A3B8' },
  { name: 'سفید عاجی', hex: '#F8FAFC' },
]

export const PRESET_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'Free Size']

export interface AdminProductForm {
  id?: number
  adminId?: string
  title: string
  slug: string
  division: 'apparel' | 'accessories'
  category: string
  brand?: string
  season?: ProductSeason | (string & {})
  costPrice: number | null
  basePrice: number | null
  salePrice: number | null
  hasCustomVariantPricing: boolean
  mainImage: string
  galleryImages: string[]
  galleryImageColors: Record<string, string>
  selectedColors: { name: string; hex: string }[]
  selectedSizes: string[]
  variants: AdminProductVariant[]
  fabric: string
  fitNote?: string
  careInstructions: string
  sizeGuide: {
    size: string
    chest: number
    waist: number
    hip: number
    length: number
    sleeve: number
  }[]
  isPublished: boolean
}

export const isVariantPricingOverridden = (
  v: Pick<AdminProductVariant, 'costPrice' | 'sellingPrice' | 'discountPrice'>,
  baseCost: number | null | undefined,
  baseSell: number | null | undefined,
  baseDisc: number | null | undefined,
): boolean => {
  return (
    parseOptionalPrice(v.costPrice) !== parseOptionalPrice(baseCost) ||
    parseOptionalPrice(v.sellingPrice) !== parseOptionalPrice(baseSell) ||
    parseOptionalPrice(v.discountPrice) !== parseOptionalPrice(baseDisc)
  )
}

const pendingProductsFetchMap = new WeakMap<object, Promise<void>>()
const productsFetchSeqMap = new WeakMap<object, number>()

export function useAdminProducts() {
  const nuxtApp = useNuxtApp()
  const authStore = useAuthStore()

  // پاک‌سازی کش کلاینت فروشگاه و صفحه اصلی پس از ایجاد، ویرایش یا حذف محصول در پنل مدیریت
  const invalidateStorefrontProductCaches = (productSlug?: string) => {
    clearNuxtData(
      (key) =>
        key.startsWith('catalog-products') ||
        key === 'home-featured-products' ||
        (Boolean(productSlug) && key.includes(productSlug!)),
    )
  }

  // لیست مشترک محصولات و متادیتا در سطح نشست Nuxt (بدون نشت بین درخواست‌های SSR)
  const productsList = useState<ProductDetail[]>('admin_products_list', () => [])
  const adminProductMetaBySlug = useState<Record<string, AdminProductMeta>>(
    'admin_products_meta_by_slug',
    () => ({}),
  )

  const searchQuery = useState<string>('admin_products_search', () => '')
  const selectedCategory = useState<string>('admin_products_category', () => 'all')
  const isDeletingId = useState<number | null>('admin_products_deleting_id', () => null)

  const enrichAdminMeta = async () => {
    try {
      const headers = authStore.getAuthHeaders()
      const firstPage = await $fetch<{
        items?: AdminApiProduct[]
        total_pages?: number
      }>('/api/admin/products', {
        params: { page: 1, limit: 100 },
        headers,
      })

      const allItems: AdminApiProduct[] = [...(firstPage?.items || [])]
      const totalPages = Math.max(1, Number(firstPage?.total_pages) || 1)
      if (totalPages > 1) {
        const extraPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            $fetch<{ items?: AdminApiProduct[] }>('/api/admin/products', {
              params: { page: i + 2, limit: 100 },
              headers,
            }).catch(() => ({ items: [] })),
          ),
        )
        for (const pg of extraPages) {
          if (pg?.items?.length) allItems.push(...pg.items)
        }
      }

      const adminBySlug = new Map(allItems.map((item) => [item.slug, item]))
      const updatedMeta: Record<string, AdminProductMeta> = { ...adminProductMetaBySlug.value }
      for (const [slug, item] of adminBySlug.entries()) {
        updatedMeta[slug] = buildAdminProductMeta(item)
      }
      adminProductMetaBySlug.value = updatedMeta

      return adminBySlug
    } catch (err) {
      console.error('Failed to fetch admin products metadata:', err)
      return new Map<string, AdminApiProduct>()
    }
  }

  const mergeAdminMetaIntoProductVariants = (prod: ProductDetail, adminMeta?: AdminProductMeta) => {
    if (!adminMeta) return
    if (!prod.variants || prod.variants.length === 0) {
      if (adminMeta.variants.length > 0) {
        prod.variants = adminMeta.variants.map((av) => ({
          id: av.id,
          sku: av.sku,
          color: av.color || 'پیش‌فرض',
          color_hex: av.colorHex || '#1C1917',
          size: av.size || 'Free',
          price_override: av.priceOverrideToman ?? undefined,
          cost_price_rial: av.costPriceRial ?? undefined,
          cost_price: av.costPriceRial != null ? Math.round(av.costPriceRial / 10) : undefined,
          stock: av.stockQty ?? 0,
          reserved: av.reserved ?? 0,
        }))
      }
      return
    }

    for (const v of prod.variants) {
      const av =
        adminMeta.variantMetaBySku[v.sku] ||
        adminMeta.variantMetaByColorSize[`${v.color || ''}__${v.size}`]
      if (av && av.costPriceRial != null && v.cost_price_rial == null) {
        v.cost_price_rial = av.costPriceRial
        v.cost_price = Math.round(av.costPriceRial / 10)
      }
    }
  }

  const fetchProducts = async (force = false) => {
    const needsVariantHydration = productsList.value.some(
      (p) => !p.variants || p.variants.length === 0,
    )
    if (productsList.value.length > 0 && !needsVariantHydration && !force) return
    const existingFetch = pendingProductsFetchMap.get(nuxtApp)
    if (existingFetch && !force) return existingFetch

    const fetchSeq = (productsFetchSeqMap.get(nuxtApp) ?? 0) + 1
    productsFetchSeqMap.set(nuxtApp, fetchSeq)

    const fetchPromise = (async () => {
      try {
        const headers = authStore.getAuthHeaders()
        const [data, adminBySlug] = await Promise.all([
          $fetch<ProductDetail[]>('/api/products', {
            params: { include_inactive: true },
            headers,
          }),
          enrichAdminMeta(),
        ])

        if (Array.isArray(data)) {
          const missingDetailProducts: ProductDetail[] = []

          for (const prod of data) {
            const adminMeta = adminProductMetaBySlug.value[prod.slug]
            const adminMatch = adminBySlug.get(prod.slug)
            if (adminMeta && adminMeta.variants.length > 0) {
              mergeAdminMetaIntoProductVariants(prod, adminMeta)
            } else if (!adminMatch && prod.is_active !== false && (!prod.variants || prod.variants.length === 0)) {
              missingDetailProducts.push(prod)
            }
          }

          // Fallback: فقط برای محصولات فعالی که از اندپوینت ادمین پر نشدند
          if (missingDetailProducts.length > 0) {
            const detailResults = await Promise.allSettled(
              missingDetailProducts.map((p) =>
                $fetch<ProductDetail>(`/api/products/${encodeURIComponent(p.slug)}`, { headers }),
              ),
            )
            detailResults.forEach((res, idx) => {
              if (res.status === 'fulfilled' && res.value?.variants) {
                missingDetailProducts[idx]!.variants = res.value.variants
                mergeAdminMetaIntoProductVariants(
                  missingDetailProducts[idx]!,
                  adminProductMetaBySlug.value[missingDetailProducts[idx]!.slug],
                )
              }
            })
          }

          if (fetchSeq !== productsFetchSeqMap.get(nuxtApp)) return
          productsList.value = data
        }
      } catch (err) {
        console.error('Failed to fetch products from API:', err)
        toast.error(extractApiErrorMessage(err, 'خطا در دریافت لیست محصولات.'))
      }
    })()

    pendingProductsFetchMap.set(nuxtApp, fetchPromise)
    return fetchPromise.finally(() => {
      if (pendingProductsFetchMap.get(nuxtApp) === fetchPromise) {
        pendingProductsFetchMap.delete(nuxtApp)
      }
    })
  }

  if (import.meta.client) {
    onMounted(() => {
      fetchProducts()
    })
  }

  const currentPage = ref(1)
  const pageSize = ref(10)

  watch([searchQuery, selectedCategory], () => {
    currentPage.value = 1
  })

  const filteredProducts = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()
    return productsList.value.filter((p) => {
      const matchesSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.variants?.some((v) => v.sku.toLowerCase().includes(q))

      const matchesCat =
        selectedCategory.value === 'all' ||
        p.division === selectedCategory.value ||
        p.category === selectedCategory.value

      return matchesSearch && matchesCat
    })
  })

  const totalFilteredCount = computed(() => filteredProducts.value.length)
  const paginatedProducts = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value
    return filteredProducts.value.slice(start, start + pageSize.value)
  })

  const createBlankProductForm = (): AdminProductForm => ({
    title: '',
    slug: '',
    division: 'apparel',
    category: '',
    brand: '',
    season: undefined,
    costPrice: null,
    basePrice: null,
    salePrice: null,
    hasCustomVariantPricing: false,
    mainImage: '',
    galleryImages: [],
    galleryImageColors: {},
    selectedColors: [],
    selectedSizes: [],
    variants: [],
    fabric: '',
    fitNote: '',
    careInstructions: '',
    sizeGuide: [],
    isPublished: true,
  })

  // فرم فعال استودیوی محصول
  const productForm = ref<AdminProductForm>(createBlankProductForm())
  let isHydratingForm = false

  // همگام‌سازی خودکار ردیف‌های هم‌تراز در ماتریس واریانت‌ها هنگام تغییر قیمت‌های پایه محصول
  const cascadeProductPriceToVariants = (
    variantKey: 'costPrice' | 'sellingPrice' | 'discountPrice',
    newVal: number | null,
    oldVal: number | null,
  ) => {
    if (isHydratingForm) return
    const nextNorm = parseOptionalPrice(newVal)
    const prevNorm = parseOptionalPrice(oldVal)
    const enforceUniform = !productForm.value.hasCustomVariantPricing
    for (const v of productForm.value.variants) {
      const curr = parseOptionalPrice(v[variantKey])
      if (enforceUniform || curr === prevNorm || (curr === null && variantKey !== 'discountPrice')) {
        v[variantKey] = nextNorm
        if (
          variantKey === 'sellingPrice' &&
          nextNorm !== null &&
          v.discountPrice !== null &&
          v.discountPrice >= nextNorm
        ) {
          v.discountPrice = null
        }
      }
    }
  }

  const resetVariantPricingToBase = (vIdx: number) => {
    const variant = productForm.value.variants[vIdx]
    if (!variant) return
    variant.costPrice = parseOptionalPrice(productForm.value.costPrice)
    variant.sellingPrice = parseOptionalPrice(productForm.value.basePrice)
    variant.discountPrice = parseOptionalPrice(productForm.value.salePrice)
  }

  const applyVariantPricingToColor = (colorName: string, sourceVariant: AdminProductVariant) => {
    const cost = parseOptionalPrice(sourceVariant.costPrice)
    const selling = parseOptionalPrice(sourceVariant.sellingPrice)
    const discount = parseOptionalPrice(sourceVariant.discountPrice)
    for (const v of productForm.value.variants) {
      if (v.color === colorName) {
        v.costPrice = cost
        v.sellingPrice = selling
        v.discountPrice = discount
      }
    }
  }

  const resetAllVariantsToBase = () => {
    const baseCost = parseOptionalPrice(productForm.value.costPrice)
    const baseSell = parseOptionalPrice(productForm.value.basePrice)
    const baseDisc = parseOptionalPrice(productForm.value.salePrice)
    for (const v of productForm.value.variants) {
      v.costPrice = baseCost
      v.sellingPrice = baseSell
      v.discountPrice = baseDisc
    }
    productForm.value.hasCustomVariantPricing = false
  }

  watch(() => productForm.value.costPrice, (n, o) => cascadeProductPriceToVariants('costPrice', n, o))
  watch(() => productForm.value.basePrice, (n, o) => cascadeProductPriceToVariants('sellingPrice', n, o))
  watch(() => productForm.value.salePrice, (n, o) => cascadeProductPriceToVariants('discountPrice', n, o))

  const buildSafeVariantSku = (rawSlug: string, size: string, colorIdx: number): string => {
    const asciiSlug = rawSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20)
    const fallbackTag = import.meta.client ? Date.now().toString(36).slice(-4).toUpperCase() : 'NEW'
    const slugPart = asciiSlug || `PRD-${fallbackTag}`
    const sizePart = size.replace(/[^a-zA-Z0-9]+/g, '').toUpperCase().slice(0, 8) || 'STD'
    return `KRS-${slugPart}-${sizePart}-C${colorIdx + 1}`.slice(0, 48)
  }

  // تولید خودکار جدول تنوع‌ها
  const regenerateVariants = () => {
    const colors = productForm.value.selectedColors
    const sizes = productForm.value.selectedSizes

    if (colors.length === 0 || sizes.length === 0) {
      productForm.value.variants = []
      return
    }

    const defaultCost = parseOptionalPrice(productForm.value.costPrice)
    const defaultSell = parseOptionalPrice(productForm.value.basePrice)
    const defaultDisc = parseOptionalPrice(productForm.value.salePrice)

    const rawSlug = productForm.value.slug.trim()
    const newVariants: AdminProductVariant[] = []
    colors.forEach((color, colorIdx) => {
      for (const size of sizes) {
        // جستجوی موجودی و قیمت قبلی در صورت وجود
        const existing = productForm.value.variants.find(
          (v) => v.color === color.name && v.size === size,
        )
        newVariants.push({
          adminVariantId: existing?.adminVariantId,
          color: color.name,
          colorHex: color.hex,
          size,
          stock: existing ? existing.stock : 0,
          costPrice: existing ? existing.costPrice : defaultCost,
          sellingPrice: existing ? existing.sellingPrice : defaultSell,
          discountPrice: existing ? existing.discountPrice : defaultDisc,
          sku: existing?.sku || buildSafeVariantSku(rawSlug, size, colorIdx),
        })
      }
    })
    productForm.value.variants = newVariants
  }

  // آماده‌سازی فرم جدید (Clean State)
  const initNewProductForm = () => {
    isHydratingForm = true
    productForm.value = createBlankProductForm()
    nextTick(() => {
      isHydratingForm = false
    })
  }

  const hydrateFormVariants = (
    rawVariants: Variant[],
    adminMeta: AdminProductMeta | undefined,
    productId: number | string,
    resolvedSellingPrice: number | null,
    resolvedDiscountPrice: number | null,
    fallbackCostPrice: number | null = null,
  ): AdminProductVariant[] => {
    return rawVariants.map((v) => {
      const av =
        adminMeta?.variantMetaBySku[v.sku] ||
        adminMeta?.variantMetaByColorSize[`${v.color || ''}__${v.size}`]
      const vWithPrice = v as Variant & { price?: number }
      const vActive = Number(v.price_override ?? vWithPrice.price ?? av?.priceOverrideToman) || 0
      const vCompare = Number(v.compare_at_price) || 0

      let vSelling: number | null = resolvedSellingPrice
      let vDiscount: number | null = null

      if (vCompare > 0 && vCompare > vActive) {
        vSelling = vCompare
        vDiscount = vActive > 0 ? vActive : null
      } else if (
        resolvedDiscountPrice !== null &&
        resolvedSellingPrice !== null &&
        resolvedDiscountPrice < resolvedSellingPrice &&
        vActive === resolvedDiscountPrice
      ) {
        vSelling = resolvedSellingPrice
        vDiscount = resolvedDiscountPrice
      } else if (vActive > 0) {
        vSelling = vActive
        vDiscount = null
      } else if (resolvedDiscountPrice !== null && resolvedSellingPrice !== null && resolvedDiscountPrice < resolvedSellingPrice) {
        vDiscount = resolvedDiscountPrice
      }

      if (vDiscount !== null && vSelling !== null && vDiscount >= vSelling) {
        vDiscount = null
      }

      const vCost = resolveVariantCostPrice(v, av)
      return {
        adminVariantId: av?.id,
        color: v.color || av?.color || 'مشکی',
        colorHex: v.color_hex || av?.colorHex || '#1C1917',
        size: v.size || av?.size || 'Free',
        stock: v.stock ?? av?.stockQty ?? 0,
        costPrice: vCost > 0 ? vCost : fallbackCostPrice,
        sellingPrice: vSelling,
        discountPrice: vDiscount,
        sku: v.sku || av?.sku || `SKU-${productId}-${v.size}`,
      }
    })
  }

  // بارگذاری اطلاعات محصول برای ویرایش (همراه با واکشی واریانت‌ها و قیمت خرید واقعی از اندپوینت ادمین)
  const loadProductForEdit = async (id: number | string) => {
    const idStr = String(id).trim()
    if (!idStr) return false

    const findMatchingProduct = () =>
      productsList.value.find(
        (p) =>
          String(p.id) === idStr ||
          String((p as ProductDetail & { numeric_id?: number }).numeric_id ?? '') === idStr ||
          p.slug === idStr ||
          (p.slug && adminProductMetaBySlug.value[p.slug]?.adminId === idStr),
      )

    let product = findMatchingProduct()
    if (!product) {
      await fetchProducts(true)
      product = findMatchingProduct()
    }
    if (!product) return false

    const headers = authStore.getAuthHeaders()

    if (product.slug) {
      await enrichAdminMeta()
      if (product.is_active !== false) {
        try {
          const detailed = await $fetch<ProductDetail>(`/api/products/${encodeURIComponent(product.slug)}`, {
            headers,
          })
          if (detailed) {
            product = detailed
            const idx = productsList.value.findIndex((p) => String(p.id) === String(product!.id))
            if (idx !== -1) {
              productsList.value[idx] = detailed
            }
          }
        } catch {
          // ادامه با داده کش‌شده لیست و متادیتای ادمین در صورت خطا یا غیرفعال بودن کالا
        }
      }
    }

    const adminMeta = product.slug ? adminProductMetaBySlug.value[product.slug] : undefined
    mergeAdminMetaIntoProductVariants(product, adminMeta)

    const colorMap = new Map<string, { name: string; hex: string }>()
    for (const c of product.colors || []) {
      if (c.name && c.name !== 'پیش‌فرض') {
        colorMap.set(c.name, { name: c.name, hex: c.hex || '#1C1917' })
      }
    }
    for (const v of product.variants || []) {
      if (v.color && v.color !== 'پیش‌فرض' && !colorMap.has(v.color)) {
        colorMap.set(v.color, { name: v.color, hex: v.color_hex || '#1C1917' })
      }
    }
    const colors = colorMap.size > 0
      ? Array.from(colorMap.values())
      : (product.colors?.map((c) => ({ name: c.name, hex: c.hex })) || [{ name: 'مشکی زغالی', hex: '#1C1917' }])

    const sizesFromVariants = Array.from(new Set((product.variants || []).map((v) => v.size).filter(Boolean)))
    const sizes = product.sizes && product.sizes.length > 0
      ? product.sizes
      : (sizesFromVariants.length > 0 ? sizesFromVariants : ['S', 'M', 'L'])

    const rawProductImages = product.product_images && product.product_images.length > 0
      ? product.product_images
      : product.images
    const galleryImages = rawProductImages
      .map((img) => normalizeMediaUrl(typeof img === 'string' ? img : img.url))
      .filter(Boolean)
    const variantColorById: Record<string, string> = {}
    for (const v of product.variants || []) {
      variantColorById[String(v.id)] = v.color || ''
      if (adminMeta?.variantIdsBySku[v.sku]) {
        variantColorById[adminMeta.variantIdsBySku[v.sku]!] = v.color || ''
      }
    }
    const galleryImageColors: Record<string, string> = {}
    for (const img of product.product_images || []) {
      const normalizedUrl = normalizeMediaUrl(img.url)
      const resolved = img.color_slug || (img.variant_id ? variantColorById[String(img.variant_id)] : '')
      if (resolved && normalizedUrl) {
        galleryImageColors[normalizedUrl] = resolved
      }
    }

    const rawActivePrice = Number(product.price || product.base_price) || 0
    const rawComparePrice = Number(product.compare_at_price) || 0
    const hasActiveDiscount = rawComparePrice > 0 && rawComparePrice > rawActivePrice
    const resolvedSellingPrice = hasActiveDiscount
      ? rawComparePrice
      : (rawActivePrice > 0 ? rawActivePrice : null)
    const resolvedDiscountPrice = hasActiveDiscount && rawActivePrice > 0
      ? rawActivePrice
      : null

    const mappedFormVariants = hydrateFormVariants(
      product.variants || [],
      adminMeta,
      product.id,
      resolvedSellingPrice,
      resolvedDiscountPrice,
      null,
    )

    const resolvedProductCost =
      mappedFormVariants.find((v) => v.costPrice !== null && v.costPrice > 0)?.costPrice ?? null

    // پر کردن قیمت خرید پیش‌فرض در واریانت‌هایی که فاقد مقدار ثبت‌شده بودند
    for (const mv of mappedFormVariants) {
      if (mv.costPrice === null && resolvedProductCost !== null) {
        mv.costPrice = resolvedProductCost
      }
    }

    const hasCustomPricing = mappedFormVariants.some((v) =>
      isVariantPricingOverridden(v, resolvedProductCost, resolvedSellingPrice, resolvedDiscountPrice),
    )

    isHydratingForm = true
    productForm.value = {
      id: typeof product.id === 'number' ? product.id : Number(product.id) || undefined,
      adminId: adminMeta?.adminId,
      title: product.title,
      slug: product.slug,
      division: product.division || 'apparel',
      category: product.category,
      brand: product.brand || 'keras-atelier',
      season: product.season || 'fall-1405',
      costPrice: resolvedProductCost,
      basePrice: resolvedSellingPrice,
      salePrice: resolvedDiscountPrice,
      hasCustomVariantPricing: hasCustomPricing,
      mainImage: galleryImages[0] || normalizeMediaUrl(product.images[0]?.url) || '',
      galleryImages,
      galleryImageColors,
      selectedColors: colors,
      selectedSizes: sizes,
      variants: mappedFormVariants,
      fabric: product.fabric?.composition || '',
      fitNote: product.fit_note || '',
      careInstructions: product.fabric?.care || '',
      sizeGuide: [],
      isPublished: product.is_active ?? product.inStock,
    }

    if (productForm.value.variants.length === 0) {
      regenerateVariants()
    }
    nextTick(() => {
      isHydratingForm = false
    })
    return true
  }

  // ذخیره فرم (ایجاد یا ویرایش)
  const saveProduct = async (): Promise<ProductDetail | null> => {
    const f = productForm.value
    const headers = authStore.getAuthHeaders()

    if (!f.title.trim()) {
      toast.error('لطفاً عنوان محصول را وارد کنید.')
      return null
    }

    const pricingValidation = validateProductPricing(f)
    if (!pricingValidation.valid) {
      toast.error(pricingValidation.firstError || 'لطفاً مقادیر قیمت‌گذاری را بررسی کنید.')
      return null
    }

    if (!f.category) {
      toast.error('لطفاً دسته‌بندی اصلی محصول را انتخاب کنید.')
      return null
    }

    const safeCostPrice = parseOptionalPrice(f.costPrice)!
    const safeSellingPrice = parseOptionalPrice(f.basePrice)!
    const safeDiscountPrice = parseOptionalPrice(f.salePrice)
    const hasProductDiscount = safeDiscountPrice !== null && safeDiscountPrice < safeSellingPrice
    const effectiveProductPrice = hasProductDiscount ? safeDiscountPrice! : safeSellingPrice

    const mappedImages = f.galleryImages.length > 0
      ? f.galleryImages
      : f.mainImage ? [f.mainImage] : ['/placeholder.jpg']

    const productImagesPayload = mappedImages.map((url, idx) => ({
      url,
      color_slug: f.galleryImageColors[url] || null,
      is_primary: idx === 0,
      sort_order: idx,
    }))

    const mappedVariants = f.variants.map((v, i) => {
      const vCost = f.hasCustomVariantPricing
        ? (parseOptionalPrice(v.costPrice) ?? safeCostPrice)
        : safeCostPrice
      const vSelling = f.hasCustomVariantPricing
        ? (parseOptionalPrice(v.sellingPrice) ?? safeSellingPrice)
        : safeSellingPrice
      const vDiscount = f.hasCustomVariantPricing
        ? parseOptionalPrice(v.discountPrice)
        : safeDiscountPrice
      const vHasDiscount = vDiscount !== null && vDiscount < vSelling
      const vEffective = vHasDiscount ? vDiscount! : vSelling
      const safeStock = Math.max(0, Math.round(Number(v.stock) || 0))
      return {
        id: v.adminVariantId || (9000 + i),
        sku: v.adminVariantId ? v.sku : v.sku.slice(0, 48),
        color: v.color,
        color_hex: v.colorHex,
        size: v.size,
        stock: safeStock,
        reserved: 0,
        price: vEffective,
        price_override: vEffective,
        price_rial: Math.round(vEffective * 10),
        compare_at_price: vHasDiscount ? vSelling : null,
        discount_price_rial: vHasDiscount ? Math.round(vDiscount! * 10) : null,
        sale_price_rial: vHasDiscount ? Math.round(vDiscount! * 10) : null,
        cost_price: vCost,
        cost_price_rial: Math.round(vCost * 10),
      }
    })

    const productPayloadBody = {
      title: f.title.trim(),
      slug: f.slug?.trim() || f.title.trim().toLowerCase().replace(/\s+/g, '-'),
      division: f.division,
      category: f.category,
      brand: f.brand || 'keras-atelier',
      season: f.season || 'fall-1405',
      price: effectiveProductPrice,
      basePrice: safeSellingPrice,
      salePrice: hasProductDiscount ? safeDiscountPrice : null,
      compare_at_price: hasProductDiscount ? safeSellingPrice : null,
      cost_price_rial: Math.round(safeCostPrice * 10),
      price_rial: Math.round(safeSellingPrice * 10),
      discount_price_rial: hasProductDiscount ? Math.round(safeDiscountPrice! * 10) : null,
      sale_price_rial: hasProductDiscount ? Math.round(safeDiscountPrice! * 10) : null,
      isPublished: f.isPublished,
      is_active: f.isPublished,
      images: mappedImages,
      product_images: productImagesPayload,
      sizes: f.selectedSizes,
      available_sizes: f.selectedSizes,
      colors: f.selectedColors,
      variants: mappedVariants,
      fabric: f.fabric,
      careInstructions: f.careInstructions,
      fitNote: f.fitNote,
    }

    if (f.id) {
      // ویرایش محصول در دیتابیس
      const targetSlug = f.slug
      try {
        const updated = await $fetch<ProductDetail>(`/api/products/${f.id}`, {
          method: 'PUT',
          headers,
          body: productPayloadBody,
        })

        // همگام‌سازی موجودی و قیمت واریانت‌ها با اندپوینت ادمین (PATCH /api/admin/products/{adminId})
        let resolvedAdminId = f.adminId
        if (!resolvedAdminId || f.variants.some((v) => !v.adminVariantId)) {
          await enrichAdminMeta()
        }
        const refreshedMeta =
          adminProductMetaBySlug.value[updated.slug || targetSlug] ||
          adminProductMetaBySlug.value[f.slug]
        if (!resolvedAdminId && refreshedMeta) {
          resolvedAdminId = refreshedMeta.adminId
        }

        const variantUpdates = f.variants
          .map((v) => {
            const vid =
              v.adminVariantId ||
              refreshedMeta?.variantIdsBySku[v.sku] ||
              refreshedMeta?.variantIdsByColorSize[`${v.color || ''}__${v.size}`]
            const vCost = f.hasCustomVariantPricing
              ? (parseOptionalPrice(v.costPrice) ?? safeCostPrice)
              : safeCostPrice
            const vSelling = f.hasCustomVariantPricing
              ? (parseOptionalPrice(v.sellingPrice) ?? safeSellingPrice)
              : safeSellingPrice
            const vDiscount = f.hasCustomVariantPricing
              ? parseOptionalPrice(v.discountPrice)
              : safeDiscountPrice
            const vEffective = vDiscount !== null && vDiscount < vSelling ? vDiscount : vSelling
            const safeStock = Math.max(0, Math.round(Number(v.stock) || 0))
            return vid
              ? {
                  variant_id: vid,
                  stock_qty: safeStock,
                  color: v.color,
                  color_hex: v.colorHex,
                  size: v.size,
                  price_override_toman: vEffective,
                  cost_price_rial: Math.round(vCost * 10),
                }
              : null
          })
          .filter(
            (item): item is {
              variant_id: string
              stock_qty: number
              color: string
              color_hex: string
              size: string
              price_override_toman: number
              cost_price_rial: number
            } => item !== null,
          )

        if (f.variants.length > 0 && (!resolvedAdminId || variantUpdates.length === 0)) {
          toast.error('شناسه مدیریتی محصول یا تنوع‌ها یافت نشد. لطفاً مجدداً وارد پنل مدیریت شوید.')
          return null
        }

        const nextSlug = f.slug?.trim() || updated.slug || targetSlug
        let latestAdminItem: AdminApiProduct | null = null
        if (resolvedAdminId && variantUpdates.length > 0) {
          try {
            latestAdminItem = await $fetch<AdminApiProduct>(`/api/admin/products/${resolvedAdminId}`, {
              method: 'PATCH',
              headers,
              body: {
                slug: nextSlug,
                base_price_toman: effectiveProductPrice,
                status: f.isPublished ? 'active' : 'inactive',
                variants: variantUpdates,
              },
            })
          } catch (patchErr: unknown) {
            toast.error(
              extractApiErrorMessage(patchErr, 'خطا در ذخیره‌سازی موجودی واریانت‌ها در سرور.'),
            )
            return null
          }
        }

        if (latestAdminItem) {
          if (targetSlug && targetSlug !== latestAdminItem.slug) {
            const { [targetSlug]: _removed, ...restMeta } = adminProductMetaBySlug.value
            adminProductMetaBySlug.value = restMeta
          }
          adminProductMetaBySlug.value = {
            ...adminProductMetaBySlug.value,
            [latestAdminItem.slug]: buildAdminProductMeta(latestAdminItem),
          }
        } else {
          await enrichAdminMeta()
        }

        const latestMeta =
          adminProductMetaBySlug.value[latestAdminItem?.slug || nextSlug] ||
          adminProductMetaBySlug.value[updated.slug || targetSlug]

        // واکشی مجدد محصول از سرور جهت اطمینان از همگام‌سازی موجودی در فرم و جدول (غیرفعال‌ها در اندپوینت عمومی ۴۰۴ می‌شوند)
        let syncedProduct = updated
        if (f.isPublished) {
          try {
            const fresh = await $fetch<ProductDetail>(`/api/products/${encodeURIComponent(latestAdminItem?.slug || updated.slug || targetSlug)}`, {
              headers,
            })
            if (fresh) {
              syncedProduct = fresh
            }
          } catch {
            // استفاده از پاسخ PUT در صورت خطای واکشی مجدد
          }
        }

        mergeAdminMetaIntoProductVariants(syncedProduct, latestMeta)
        const idx = productsList.value.findIndex((p) => String(p.id) === String(f.id))
        if (idx !== -1) {
          productsList.value[idx] = syncedProduct
        }
        if (syncedProduct.variants) {
          isHydratingForm = true
          productForm.value.adminId = resolvedAdminId
          productForm.value.variants = hydrateFormVariants(
            syncedProduct.variants,
            latestMeta,
            syncedProduct.id,
            safeSellingPrice,
            hasProductDiscount ? safeDiscountPrice : null,
            safeCostPrice,
          )
          nextTick(() => {
            isHydratingForm = false
          })
        }
        toast.success(`محصول «${syncedProduct.title}» با موفقیت به‌روزرسانی شد.`)
        invalidateStorefrontProductCaches(syncedProduct.slug || targetSlug)
        return syncedProduct
      } catch (err: unknown) {
        toast.error(extractApiErrorMessage(err, 'خطا در به‌روزرسانی محصول یا موجودی انبار.'))
        return null
      }
    }

    // ایجاد محصول تازه در دیتابیس
    try {
      const created = await $fetch<ProductDetail>('/api/products', {
        method: 'POST',
        headers,
        body: productPayloadBody,
      })
      await enrichAdminMeta()
      mergeAdminMetaIntoProductVariants(created, adminProductMetaBySlug.value[created.slug])
      productsList.value.unshift(created)
      invalidateStorefrontProductCaches(created.slug)
      toast.success(`محصول «${created.title}» با موفقیت در کاتالوگ ذخیره شد.`)
      return created
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در ثبت محصول در پایگاه داده.'))
      return null
    }
  }

  // حذف محصول
  const deleteProduct = async (id: number | string) => {
    try {
      const existing = productsList.value.find((p) => String(p.id) === String(id))
      const adminId = existing?.slug ? adminProductMetaBySlug.value[existing.slug]?.adminId : undefined
      if (adminId) {
        await $fetch(`/api/admin/products/${adminId}`, {
          method: 'DELETE',
          headers: authStore.getAuthHeaders(),
        })
      } else {
        await $fetch(`/api/products/${encodeURIComponent(String(id))}`, {
          method: 'DELETE',
          headers: authStore.getAuthHeaders(),
        })
      }
      const idx = productsList.value.findIndex((p) => String(p.id) === String(id))
      if (idx !== -1) {
        const removed = productsList.value.splice(idx, 1)[0]
        if (removed?.slug) {
          const { [removed.slug]: _removed, ...restMeta } = adminProductMetaBySlug.value
          adminProductMetaBySlug.value = restMeta
        }
        invalidateStorefrontProductCaches(removed?.slug)
        toast.success(`محصول «${removed?.title}» از کاتالوگ حذف گردید.`)
      } else {
        invalidateStorefrontProductCaches()
      }
      return true
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در حذف محصول.'))
      return false
    }
  }

  // تغییر وضعیت فعال/غیرفعال محصول در فروشگاه
  const toggleProductActive = async (product: ProductDetail) => {
    const currentActive = product.is_active ?? product.inStock
    const nextStatus = !currentActive
    try {
      await $fetch(`/api/products/${product.id}`, {
        method: 'PUT',
        headers: authStore.getAuthHeaders(),
        body: { is_active: nextStatus },
      })
      product.is_active = nextStatus
      product.inStock = nextStatus
        ? ((product.variants || []).length > 0 ? product.variants.some((v) => v.stock > 0) : false)
        : false
      invalidateStorefrontProductCaches(product.slug)
      toast.info(
        nextStatus
          ? `محصول «${product.title}» در فروشگاه فعال شد.`
          : `محصول «${product.title}» موقتاً غیرفعال شد.`,
      )
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در تغییر وضعیت محصول.'))
    }
  }

  // افزودن / حذف / ویرایش رنگ
  const addColor = (name: string, hex: string) => {
    const cleanName = name.trim()
    if (!cleanName) return
    if (!productForm.value.selectedColors.some((c) => c.name === cleanName)) {
      productForm.value.selectedColors.push({ name: cleanName, hex: hex || '#1C1917' })
      regenerateVariants()
    }
  }

  const updateColorHex = (name: string, hex: string) => {
    const target = productForm.value.selectedColors.find((c) => c.name === name)
    if (!target) return
    target.hex = hex
    for (const v of productForm.value.variants) {
      if (v.color === name) {
        v.colorHex = hex
      }
    }
  }

  const removeColor = (name: string) => {
    productForm.value.selectedColors = productForm.value.selectedColors.filter((c) => c.name !== name)
    productForm.value.galleryImageColors = Object.fromEntries(
      Object.entries(productForm.value.galleryImageColors).filter(([, colorName]) => colorName !== name),
    )
    regenerateVariants()
  }

  const applyStandardSizes = (sizes: string[] = ['S', 'M', 'L', 'XL']) => {
    for (const size of sizes) {
      if (!productForm.value.selectedSizes.includes(size)) {
        productForm.value.selectedSizes.push(size)
        if (!productForm.value.sizeGuide.some((m) => m.size === size)) {
          productForm.value.sizeGuide.push({ size, chest: 0, waist: 0, hip: 0, length: 0, sleeve: 0 })
        }
      }
    }
    regenerateVariants()
  }

  // افزودن / حذف سایز و همگام‌سازی ابعاد
  const toggleSize = (size: string) => {
    const idx = productForm.value.selectedSizes.indexOf(size)
    if (idx === -1) {
      productForm.value.selectedSizes.push(size)
      if (!productForm.value.sizeGuide.some((m) => m.size === size)) {
        productForm.value.sizeGuide.push({ size, chest: 0, waist: 0, hip: 0, length: 0, sleeve: 0 })
      }
    } else {
      productForm.value.selectedSizes.splice(idx, 1)
      productForm.value.sizeGuide = productForm.value.sizeGuide.filter((m) => m.size !== size)
    }
    regenerateVariants()
  }

  return {
    productsList,
    adminProductMetaBySlug,
    searchQuery,
    selectedCategory,
    filteredProducts,
    paginatedProducts,
    totalFilteredCount,
    currentPage,
    pageSize,
    isDeletingId,
    productForm,
    fetchProducts,
    enrichAdminMeta,
    initNewProductForm,
    loadProductForEdit,
    saveProduct,
    deleteProduct,
    toggleProductActive,
    regenerateVariants,
    resetVariantPricingToBase,
    applyVariantPricingToColor,
    resetAllVariantsToBase,
    addColor,
    updateColorHex,
    removeColor,
    toggleSize,
    applyStandardSizes,
  }
}
