// frontend/app/composables/ops/useAdminProducts.ts
import { toast } from 'vue-sonner'
import { extractApiErrorMessage } from '~/utils/apiError'
import type { ProductDetail, ProductSeason, Variant } from '~/types/domain'

export interface AdminProductVariant {
  adminVariantId?: string
  color: string
  colorHex: string
  size: string
  stock: number
  costPrice: number
  sku: string
}

const resolveVariantCostPrice = (v: unknown): number => {
  const raw = v as {
    costPrice?: number | null
    cost_price?: number | null
    cost_price_rial?: number | null
  }
  if (raw.costPrice != null) return Math.max(0, Number(raw.costPrice) || 0)
  if (raw.cost_price != null) return Math.max(0, Number(raw.cost_price) || 0)
  if (raw.cost_price_rial != null) return Math.max(0, Math.round(Number(raw.cost_price_rial) / 10) || 0)
  return 0
}

export interface AdminProductMeta {
  adminId: string
  variantIdsBySku: Record<string, string>
  variantIdsByColorSize: Record<string, string>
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
  season?: ProductSeason
  basePrice: number
  salePrice: number
  mainImage: string
  galleryImages: string[]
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

const pendingProductsFetchMap = new WeakMap<object, Promise<void>>()
const productsFetchSeqMap = new WeakMap<object, number>()

export function useAdminProducts() {
  const nuxtApp = useNuxtApp()
  const authStore = useAuthStore()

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
      const adminRes = await $fetch<{
        items?: Array<{
          id: string
          slug: string
          variants?: Array<{
            id: string
            sku: string
            attributes?: Record<string, string>
            stock_qty?: number
          }>
        }>
      }>('/api/admin/products', {
        params: { limit: 100 },
        headers: authStore.getAuthHeaders(),
      })

      const adminBySlug = new Map(
        (adminRes?.items || []).map((item) => [item.slug, item]),
      )

      const updatedMeta: Record<string, AdminProductMeta> = { ...adminProductMetaBySlug.value }
      for (const [slug, item] of adminBySlug.entries()) {
        const variantIdsBySku: Record<string, string> = {}
        const variantIdsByColorSize: Record<string, string> = {}
        for (const av of item.variants || []) {
          if (av.id) {
            if (av.sku) {
              variantIdsBySku[av.sku] = av.id
            }
            const attrColor = av.attributes?.color || ''
            const attrSize = av.attributes?.size || ''
            if (attrColor || attrSize) {
              variantIdsByColorSize[`${attrColor}__${attrSize}`] = av.id
            }
          }
        }
        updatedMeta[slug] = {
          adminId: item.id,
          variantIdsBySku,
          variantIdsByColorSize,
        }
      }
      adminProductMetaBySlug.value = updatedMeta

      return adminBySlug
    } catch (err) {
      console.error('Failed to fetch admin products metadata:', err)
      return new Map<string, {
        id: string
        slug: string
        variants?: Array<{
          id: string
          sku: string
          attributes?: Record<string, string>
          stock_qty?: number
        }>
      }>()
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
            if (!prod.variants || prod.variants.length === 0) {
              const adminMatch = adminBySlug.get(prod.slug)
              if (adminMatch?.variants && adminMatch.variants.length > 0) {
                prod.variants = adminMatch.variants.map((av, idx) => ({
                  id: Number(av.id) || idx + 1,
                  sku: av.sku,
                  color: av.attributes?.color || '',
                  color_hex: av.attributes?.color_hex || '#1C1917',
                  size: (av.attributes?.size as Variant['size']) || 'Free',
                  stock: av.stock_qty ?? 0,
                  reserved: 0,
                }))
              } else {
                missingDetailProducts.push(prod)
              }
            }
          }

          // Fallback: برای محصولاتی که از اندپوینت ادمین پر نشدند، جزئیات عمومی را موازی واکشی می‌کنیم
          if (missingDetailProducts.length > 0) {
            const detailResults = await Promise.allSettled(
              missingDetailProducts.map((p) =>
                $fetch<ProductDetail>(`/api/products/${p.slug}`, { headers }),
              ),
            )
            detailResults.forEach((res, idx) => {
              if (res.status === 'fulfilled' && res.value?.variants) {
                missingDetailProducts[idx]!.variants = res.value.variants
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
    basePrice: 0,
    salePrice: 0,
    mainImage: '',
    galleryImages: [],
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

  // تولید خودکار جدول تنوع‌ها
  const regenerateVariants = () => {
    const colors = productForm.value.selectedColors
    const sizes = productForm.value.selectedSizes

    if (colors.length === 0 || sizes.length === 0) {
      productForm.value.variants = []
      return
    }

    const newVariants: AdminProductVariant[] = []
    for (const color of colors) {
      for (const size of sizes) {
        // جستجوی موجودی قبلی در صورت وجود
        const existing = productForm.value.variants.find(
          (v) => v.color === color.name && v.size === size,
        )
        newVariants.push({
          adminVariantId: existing?.adminVariantId,
          color: color.name,
          colorHex: color.hex,
          size,
          stock: existing ? existing.stock : 0,
          costPrice: existing ? existing.costPrice : 0,
          sku: existing?.sku || `KRS-${productForm.value.slug || 'ITEM'}-${size}-${color.name.slice(0, 3)}`,
        })
      }
    }
    productForm.value.variants = newVariants
  }

  // آماده‌سازی فرم جدید (Clean State)
  const initNewProductForm = () => {
    productForm.value = createBlankProductForm()
  }

  // بارگذاری اطلاعات محصول برای ویرایش (همراه با واکشی واریانت‌های واقعی در صورت نیاز)
  const loadProductForEdit = async (id: number | string) => {
    const idStr = String(id).trim()
    if (!idStr) return false

    let product = productsList.value.find(
      (p) =>
        String(p.id) === idStr ||
        String((p as ProductDetail & { numeric_id?: number }).numeric_id ?? '') === idStr ||
        p.slug === idStr ||
        (p.slug && adminProductMetaBySlug.value[p.slug]?.adminId === idStr),
    )
    if (!product) return false

    const headers = authStore.getAuthHeaders()

    if (product.slug) {
      try {
        const detailed = await $fetch<ProductDetail>(`/api/products/${product.slug}`, {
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
        // ادامه با داده کش‌شده لیست در صورت خطا
      }
    }

    if (product.slug && !adminProductMetaBySlug.value[product.slug]) {
      await enrichAdminMeta()
    }
    const adminMeta = product.slug ? adminProductMetaBySlug.value[product.slug] : undefined

    const colors: { name: string; hex: string }[] = product.colors?.map((c) => ({
      name: c.name,
      hex: c.hex,
    })) || [{ name: 'مشکی زغالی', hex: '#1C1917' }]

    const sizes = product.sizes || ['S', 'M', 'L']

    productForm.value = {
      id: product.id,
      adminId: adminMeta?.adminId,
      title: product.title,
      slug: product.slug,
      division: product.division || 'apparel',
      category: product.category,
      brand: product.brand || 'keras-atelier',
      season: product.season || 'fall-1405',
      basePrice: product.base_price,
      salePrice: product.price || product.base_price,
      mainImage: product.images[0]?.url || '',
      galleryImages: product.images.map((img) => img.url),
      selectedColors: colors,
      selectedSizes: sizes,
      variants: (product.variants || []).map((v) => ({
        adminVariantId:
          adminMeta?.variantIdsBySku[v.sku] ||
          adminMeta?.variantIdsByColorSize[`${v.color || ''}__${v.size}`],
        color: v.color || 'مشکی',
        colorHex: v.color_hex || '#1C1917',
        size: v.size,
        stock: v.stock ?? 0,
        costPrice: resolveVariantCostPrice(v),
        sku: v.sku || `SKU-${product.id}-${v.size}`,
      })),
      fabric: product.fabric?.composition || '',
      fitNote: product.fit_note || '',
      careInstructions: product.fabric?.care || '',
      sizeGuide: [],
      isPublished: product.is_active ?? product.inStock,
    }

    if (productForm.value.variants.length === 0) {
      regenerateVariants()
    }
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

    if (!f.basePrice || Number(f.basePrice) <= 0) {
      toast.error('لطفاً قیمت اصلی معتبر برای محصول وارد کنید.')
      return null
    }

    if (!f.category) {
      toast.error('لطفاً دسته‌بندی اصلی محصول را انتخاب کنید.')
      return null
    }

    const mappedImages = f.galleryImages.length > 0
      ? f.galleryImages
      : f.mainImage ? [f.mainImage] : ['/placeholder.jpg']

    const mappedVariants = f.variants.map((v, i) => {
      const safeCostPrice = Math.max(0, Math.round(Number(v.costPrice) || 0))
      const safeStock = Math.max(0, Math.round(Number(v.stock) || 0))
      return {
        id: 9000 + i,
        sku: v.sku,
        color: v.color,
        color_hex: v.colorHex,
        size: v.size,
        stock: safeStock,
        reserved: 0,
        price_override: Number(f.salePrice) || Number(f.basePrice),
        compare_at_price: Number(f.basePrice) > Number(f.salePrice) ? Number(f.basePrice) : undefined,
        cost_price: safeCostPrice,
        cost_price_rial: Math.round(safeCostPrice * 10),
      }
    })

    if (f.id) {
      // ویرایش محصول در دیتابیس
      const targetSlug = f.slug
      try {
        const updated = await $fetch<ProductDetail>(`/api/products/${f.id}`, {
          method: 'PUT',
          headers,
          body: {
            title: f.title.trim(),
            slug: f.slug?.trim() || f.title.trim().toLowerCase().replace(/\s+/g, '-'),
            division: f.division,
            category: f.category,
            brand: f.brand || 'keras-atelier',
            season: f.season || 'fall-1405',
            basePrice: Number(f.basePrice),
            salePrice: Number(f.salePrice) || Number(f.basePrice),
            isPublished: f.isPublished,
            is_active: f.isPublished,
            images: mappedImages,
            sizes: f.selectedSizes,
            available_sizes: f.selectedSizes,
            colors: f.selectedColors,
            variants: mappedVariants,
            fabric: f.fabric,
            careInstructions: f.careInstructions,
            fitNote: f.fitNote,
          },
        })

        // همگام‌سازی موجودی واریانت‌ها با اندپوینت ادمین (PATCH /api/admin/products/{adminId})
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
            const safeCostPrice = Math.max(0, Math.round(Number(v.costPrice) || 0))
            const safeStock = Math.max(0, Math.round(Number(v.stock) || 0))
            return vid
              ? {
                  variant_id: vid,
                  stock_qty: safeStock,
                  cost_price_rial: Math.round(safeCostPrice * 10),
                }
              : null
          })
          .filter(
            (item): item is { variant_id: string; stock_qty: number; cost_price_rial: number } =>
              item !== null,
          )

        if (f.variants.length > 0 && (!resolvedAdminId || variantUpdates.length === 0)) {
          toast.error('شناسه مدیریتی محصول یا تنوع‌ها یافت نشد. لطفاً مجدداً وارد پنل مدیریت شوید.')
          return null
        }

        if (resolvedAdminId && variantUpdates.length > 0) {
          try {
            await $fetch(`/api/admin/products/${resolvedAdminId}`, {
              method: 'PATCH',
              headers,
              body: {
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

        // واکشی مجدد محصول از سرور جهت اطمینان از همگام‌سازی موجودی در فرم و جدول
        let syncedProduct = updated
        try {
          const fresh = await $fetch<ProductDetail>(`/api/products/${updated.slug || targetSlug}`, {
            headers,
          })
          if (fresh) {
            syncedProduct = fresh
          }
        } catch {
          // استفاده از پاسخ PUT در صورت خطای واکشی مجدد
        }

        const idx = productsList.value.findIndex((p) => p.id === f.id)
        if (idx !== -1) {
          productsList.value[idx] = syncedProduct
        }
        if (syncedProduct.variants) {
          productForm.value.adminId = resolvedAdminId
          productForm.value.variants = syncedProduct.variants.map((v) => ({
            adminVariantId:
              refreshedMeta?.variantIdsBySku[v.sku] ||
              refreshedMeta?.variantIdsByColorSize[`${v.color || ''}__${v.size}`],
            color: v.color || 'مشکی',
            colorHex: v.color_hex || '#1C1917',
            size: v.size,
            stock: v.stock ?? 0,
            costPrice: resolveVariantCostPrice(v),
            sku: v.sku || `SKU-${syncedProduct.id}-${v.size}`,
          }))
        }
        toast.success(`محصول «${syncedProduct.title}» با موفقیت به‌روزرسانی شد.`)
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
        body: {
          title: f.title.trim(),
          slug: f.slug?.trim() || f.title.trim().toLowerCase().replace(/\s+/g, '-'),
          division: f.division,
          category: f.category,
          brand: f.brand || 'keras-atelier',
          season: f.season || 'fall-1405',
          basePrice: Number(f.basePrice),
          salePrice: Number(f.salePrice) || Number(f.basePrice),
          isPublished: f.isPublished,
          is_active: f.isPublished,
          images: mappedImages,
          sizes: f.selectedSizes,
          available_sizes: f.selectedSizes,
          colors: f.selectedColors,
          variants: mappedVariants,
          fabric: f.fabric,
          careInstructions: f.careInstructions,
          fitNote: f.fitNote,
        },
      })
      productsList.value.unshift(created)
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
      await $fetch(`/api/products/${id}`, {
        method: 'DELETE',
        headers: authStore.getAuthHeaders(),
      })
      const idx = productsList.value.findIndex((p) => p.id === id)
      if (idx !== -1) {
        const removed = productsList.value.splice(idx, 1)[0]
        toast.success(`محصول «${removed?.title}» از کاتالوگ حذف گردید.`)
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
      toast.info(
        nextStatus
          ? `محصول «${product.title}» در فروشگاه فعال شد.`
          : `محصول «${product.title}» موقتاً غیرفعال شد.`,
      )
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, 'خطا در تغییر وضعیت محصول.'))
    }
  }

  // افزودن / حذف رنگ
  const addColor = (name: string, hex: string) => {
    if (!productForm.value.selectedColors.some((c) => c.name === name)) {
      productForm.value.selectedColors.push({ name, hex })
      regenerateVariants()
    }
  }

  const removeColor = (name: string) => {
    productForm.value.selectedColors = productForm.value.selectedColors.filter((c) => c.name !== name)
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
    addColor,
    removeColor,
    toggleSize,
  }
}
