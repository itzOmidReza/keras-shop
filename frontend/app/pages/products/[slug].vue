<!-- frontend/app/pages/products/[slug].vue -->
<script setup lang="ts">
import { ShoppingBag, Heart, Check, Share2, ChevronLeft } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { DEFAULT_SWATCH_HEX, productContent, siteConfig } from '~/data'

const route = useRoute()
const { getProductBySlug, getProductReviews, getRelatedProducts } = useProducts()
const cartStore = useCartStore()

const slug = computed(() => String(route.params.slug))

const { data: product, pending: productPending } = await useAsyncData(
  () => `product-${slug.value}`,
  () => getProductBySlug(slug.value),
  {
    watch: [slug],
    dedupe: 'defer',
    getCachedData: (key, nuxtApp) => (nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined),
  },
)

if (!product.value) {
  throw createError({
    statusCode: 404,
    statusMessage: 'محصول مورد نظر یافت نشد.',
    fatal: true,
  })
}

watch([productPending, product], ([isPend, prod]) => {
  if (import.meta.client && !isPend && !prod) {
    showError({
      statusCode: 404,
      statusMessage: 'محصول مورد نظر یافت نشد.',
    })
  }
})

useHead({
  link: [
    {
      rel: 'canonical',
      href: () => `${siteConfig.url}/products/${encodeURIComponent(slug.value)}`,
    },
  ],
})

useSeoMeta({
  title: () => `${product.value?.title || productContent.seo.titleFallback} | ${siteConfig.name}`,
  description: () => product.value?.description || productContent.seo.fallbackDescription,
  ogTitle: () => product.value?.title || `${productContent.seo.titleFallback} ${siteConfig.name}`,
  ogDescription: () => product.value?.description || productContent.seo.fallbackDescription,
  ogImage: () => product.value?.images?.[0]?.url,
  ogLocale: 'fa_IR',
  ogSiteName: siteConfig.seo.siteName,
})

if (product.value) {
  useSchemaOrg([
    defineBreadcrumb({
      itemListElement: [
        { name: 'صفحه اصلی', item: '/' },
        { name: 'فروشگاه', item: '/shop' },
        { name: product.value.title || '', item: `/products/${slug.value}` },
      ],
    }),
    defineProduct({
      name: product.value.title,
      description: product.value.description,
      image: product.value.images?.map((img) => img.url),
      offers: [
        {
          price: (product.value.base_price ?? 0) * 10,
          priceCurrency: 'IRR',
          availability: product.value.inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
        },
      ],
      brand: {
        name: 'کراس',
      },
      aggregateRating: product.value.rating
        ? {
            ratingValue: product.value.rating,
            reviewCount: product.value.reviewCount || 1,
          }
        : undefined,
    }),
  ])
}

// واکشی موازی دیدگاه‌ها و محصولات مرتبط با جلوگیری از درخواست تکراری
const [{ data: reviewsData }, { data: relatedProducts }] = await Promise.all([
  useAsyncData(
    () => `product-reviews-${slug.value}`,
    () => getProductReviews(slug.value),
    {
      watch: [slug],
      dedupe: 'defer',
      getCachedData: (key, nuxtApp) => (nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined),
    },
  ),
  useAsyncData(
    () => `product-related-${slug.value}`,
    () => getRelatedProducts(slug.value),
    {
      watch: [slug],
      dedupe: 'defer',
      getCachedData: (key, nuxtApp) => (nuxtApp.isHydrating ? nuxtApp.payload.data[key] : undefined),
    },
  ),
])

const selectedColor = ref<string | null>(null)
const selectedSize = ref<string | null>(null)
const wishlistStore = useWishlistStore()

const activeVariants = computed(() =>
  (product.value?.variants ?? []).filter((v) => v.is_active !== false),
)

const colorOptions = computed(() => {
  const prod = product.value
  if (!prod) return []
  const variants = activeVariants.value
  if (variants.length > 0) {
    const grouped = new Map<string, { name: string; hex: string; stock: number }>()
    for (const v of variants) {
      const name = v.color || 'پیش‌فرض'
      const hex = v.color_hex || DEFAULT_SWATCH_HEX
      const avail = Math.max(0, (v.stock ?? 0) - (v.reserved ?? 0))
      const prev = grouped.get(name)
      if (prev) {
        prev.stock += avail
      } else {
        grouped.set(name, { name, hex, stock: avail })
      }
    }
    return Array.from(grouped.values()).map((c) => ({
      name: c.name,
      hex: c.hex,
      inStock: c.stock > 0,
    }))
  }

  return (prod.colors || []).map((c) => ({
    name: c.name,
    hex: c.hex || DEFAULT_SWATCH_HEX,
    inStock: prod.inStock,
  }))
})

watch(
  colorOptions,
  (opts) => {
    if (opts.length === 0) {
      selectedColor.value = null
      return
    }
    if (!selectedColor.value || !opts.some((c) => c.name === selectedColor.value)) {
      const firstAvailable = opts.find((c) => c.inStock) ?? opts[0]
      selectedColor.value = firstAvailable?.name ?? null
    }
  },
  { immediate: true },
)

watch(
  [selectedColor, () => product.value?.id, () => product.value?.variants],
  ([nextColor]) => {
    const variants = activeVariants.value
    if (variants.length === 0) {
      const availSizes = product.value?.available_sizes ?? product.value?.sizes ?? []
      if (!selectedSize.value || !availSizes.includes(selectedSize.value)) {
        selectedSize.value = product.value?.inStock ? (availSizes[0] ?? null) : null
      }
      return
    }
    const colorVariants = nextColor
      ? variants.filter((v) => v.color === nextColor)
      : variants
    if (colorVariants.length === 0) {
      selectedSize.value = null
      return
    }

    const currentStillValid =
      selectedSize.value &&
      colorVariants.some((v) => v.size === selectedSize.value && v.stock - v.reserved > 0)
    if (!currentStillValid) {
      const firstAvailSize = colorVariants.find((v) => v.stock - v.reserved > 0)
      selectedSize.value = firstAvailSize?.size ?? null
    }
  },
  { immediate: true },
)

const galleryImages = computed(() => {
  const prod = product.value
  if (!prod) return []
  const tagged = prod.product_images ?? []
  if (tagged.length > 0) {
    const colorVariantIds = new Set(
      activeVariants.value
        .filter((v) => v.color === selectedColor.value)
        .map((v) => String(v.id)),
    )
    const colorSpecific = selectedColor.value
      ? tagged.filter(
          (img) =>
            img.color_slug === selectedColor.value ||
            (img.variant_id && colorVariantIds.has(String(img.variant_id))),
        )
      : []
    const general = tagged.filter((img) => !img.color_slug && !img.variant_id)
    if (colorSpecific.length > 0) {
      return [...colorSpecific, ...general]
    }
    if (general.length > 0) {
      return general
    }
  }
  return prod.images || []
})

const activeVariant = computed(() => {
  const variants = activeVariants.value
  if (variants.length === 0) return null
  if (selectedColor.value && selectedSize.value) {
    return (
      variants.find((v) => v.color === selectedColor.value && v.size === selectedSize.value) ??
      null
    )
  }
  if (selectedColor.value) {
    return variants.find((v) => v.color === selectedColor.value) ?? null
  }
  if (selectedSize.value) {
    return variants.find((v) => v.size === selectedSize.value) ?? null
  }
  return null
})

const isWishlisted = computed(() => {
  return product.value ? wishlistStore.isInWishlist(product.value.id) : false
})

const selectedColorObj = computed(() =>
  colorOptions.value.find((c) => c.name === selectedColor.value) ?? null,
)

const isSelectedColorInStock = computed(() => {
  if (selectedColorObj.value) {
    return selectedColorObj.value.inStock
  }
  return Boolean(product.value?.inStock)
})

const handleShareProduct = async () => {
  if (!import.meta.client) return
  try {
    if (navigator.share && product.value) {
      await navigator.share({
        title: product.value.title,
        text: product.value.description,
        url: window.location.href,
      })
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('لینک محصول در حافظه کپی شد.')
    }
  } catch {
    // کاربر پنجره اشتراک‌گذاری را بسته است یا دسترسی کلیپ‌بورد مسدود است
  }
}

const handleToggleWishlist = () => {
  if (product.value) {
    wishlistStore.toggleWishlist(product.value)
  }
}

const displayPrice = computed(() => activeVariant.value?.price_override ?? product.value?.base_price ?? 0)
const displayCompareAtPrice = computed(() => {
  const v = activeVariant.value
  const prodBase = product.value?.base_price
  if (!v) return product.value?.compare_at_price
  if (v.compare_at_price != null) return v.compare_at_price
  if (v.price_override == null || v.price_override === prodBase) {
    return product.value?.compare_at_price
  }
  return undefined
})

const fabricData = computed(() => {
  if (!product.value) return undefined
  return {
    stretch: product.value.stretch,
    softness: product.value.softness,
    opacity: product.value.opacity,
    composition: product.value.fabric_composition,
    gsm: product.value.fabric_gsm,
  }
})


const handleAddToCart = () => {
  if (!product.value) return

  if (!selectedSize.value) {
    toast.error('لطفاً ابتدا سایز مورد نظر خود را انتخاب کنید.')
    return
  }

  const variants = activeVariants.value
  const hasVariants = variants.length > 0
  const matchingVariant = hasVariants
    ? (selectedColor.value
        ? variants.find((v) => v.color === selectedColor.value && v.size === selectedSize.value)
        : (variants.find((v) => v.size === selectedSize.value && v.stock - v.reserved > 0) ??
          variants.find((v) => v.size === selectedSize.value)))
    : undefined

  const availableStock = hasVariants
    ? matchingVariant
      ? Math.max(0, matchingVariant.stock - matchingVariant.reserved)
      : 0
    : product.value.inStock
      ? 10
      : 0

  if (availableStock <= 0) {
    toast.error(productContent.variants.sizeOutOfStockToast)
    return
  }

  const chosenColorObj = colorOptions.value.find((c) => c.name === (matchingVariant?.color ?? selectedColor.value))
  const itemPrice = matchingVariant?.price_override ?? product.value.base_price
  const itemCompareAt = matchingVariant?.compare_at_price !== undefined
    ? matchingVariant.compare_at_price
    : (!matchingVariant?.price_override || matchingVariant.price_override === product.value.base_price
        ? product.value.compare_at_price
        : undefined)

  cartStore.addItem({
    productId: product.value.id,
    variantId: matchingVariant?.id,
    title: product.value.title,
    slug: product.value.slug,
    size: selectedSize.value,
    color: matchingVariant?.color ?? selectedColor.value ?? undefined,
    colorHex: matchingVariant?.color_hex ?? chosenColorObj?.hex,
    price: itemPrice,
    compareAtPrice: itemCompareAt,
    maxStock: availableStock,
    image: galleryImages.value[0]?.url || product.value.images?.[0]?.url || '',
  })
}

const isSizeGuideOpen = ref(false)
const hasOpenedSizeGuide = ref(false)

watch(isSizeGuideOpen, (open) => {
  if (open) hasOpenedSizeGuide.value = true
})

const openSizeGuide = () => {
  hasOpenedSizeGuide.value = true
  isSizeGuideOpen.value = true
}

const handleSizeSelectedFromGuide = (size: string) => {
  const variants = activeVariants.value
  if (variants.length > 0) {
    const matchInColor = variants.find(
      (v) =>
        (!selectedColor.value || v.color === selectedColor.value) &&
        v.size === size &&
        v.stock - v.reserved > 0,
    )
    if (!matchInColor) {
      toast.warning(`سایز ${size} در رنگ انتخاب‌شده موجود نیست.`)
      return
    }
  }
  selectedSize.value = size
  toast.success(`سایز ${size} با موفقیت انتخاب شد.`)
}
</script>

<template>
  <div v-if="product" class="container mx-auto px-4 pt-6 pb-24 md:py-10 max-w-7xl overflow-x-clip">
    <!-- مسیر راهنما (Breadcrumb) -->
    <nav aria-label="مسیر راهنما" class="flex items-center gap-1.5 text-xs text-muted-foreground mb-6 overflow-x-auto scrollbar-none whitespace-nowrap">
      <NuxtLink to="/" class="hover:text-ink transition-colors">
        صفحه اصلی
      </NuxtLink>
      <ChevronLeft class="w-3.5 h-3.5 shrink-0" />
      <NuxtLink to="/shop" class="hover:text-ink transition-colors">
        فروشگاه
      </NuxtLink>
      <ChevronLeft class="w-3.5 h-3.5 shrink-0" />
      <span class="font-bold text-ink truncate">{{ product.title }}</span>
    </nav>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
      <!-- ۱. گالری عمودی ادیتوریال -->
      <div class="lg:col-span-7">
        <ProductGallery
          :images="galleryImages"
          :title="product.title"
          :line="product.line"
          :season="product.season"
          :badge="product.badge"
        />
      </div>

      <!-- ۲. ستون خرید و سفارش -->
      <div class="lg:col-span-5 space-y-6">
        <!-- عنوان و وضعیت انبار -->
        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              کالکشن تخصصی کراس
            </span>
            <span
              v-if="isSelectedColorInStock"
              class="text-xs font-medium text-sage bg-sage/10 border border-sage/20 px-2 py-0.5 rounded-full flex items-center gap-1"
            >
              <Check class="w-3 h-3" /> موجود در انبار
            </span>
            <span
              v-else
              class="text-xs font-medium text-rose bg-rose/10 border border-rose/20 px-2 py-0.5 rounded-full"
            >
              ناموجود
            </span>
          </div>

          <h1 class="text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            {{ product.title }}
          </h1>

          <p class="text-sm text-muted-foreground leading-relaxed">
            {{ product.description }}
          </p>
        </div>

        <!-- قیمت -->
        <div class="pt-1 pb-3 border-b border-sand/80">
          <PriceTag :price="displayPrice" :compare-at-price="displayCompareAtPrice" size="lg" />
        </div>

        <!-- کامپوننت انتخاب رنگ -->
        <ColorSelector
          v-if="colorOptions.length > 0"
          v-model="selectedColor"
          :colors="colorOptions"
        />

        <!-- کامپوننت انتخاب سایز -->
        <SizeSelector
          v-model="selectedSize"
          :selected-color="selectedColor"
          :variants="product.variants"
          :sizes="product.available_sizes"
          :in-stock="product.inStock"
          @open-size-guide="openSizeGuide"
        />

        <!-- اکشن اصلی خرید -->
        <div class="flex items-center gap-2 sm:gap-3 pt-2 min-w-0">
          <Button
            size="lg"
            data-testid="pdp-add-to-cart-btn"
            class="flex-1 min-w-0 h-11 sm:h-12 px-3 sm:px-6 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
            :class="[
              selectedSize && isSelectedColorInStock
                ? 'bg-rose hover:bg-rose/90 text-white'
                : 'bg-sand/60 text-muted-foreground hover:bg-sand/80 cursor-not-allowed',
            ]"
            :disabled="!selectedSize || !isSelectedColorInStock"
            @click="handleAddToCart"
          >
            <ShoppingBag class="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span class="truncate">
              {{
                !isSelectedColorInStock
                  ? 'ناموجود در این رنگ'
                  : (selectedSize ? productContent.actions.addToCart : productContent.actions.selectSizePrompt)
              }}
            </span>
          </Button>

          <Button
            variant="outline"
            size="lg"
            data-testid="pdp-wishlist-btn"
            class="h-11 w-11 sm:h-12 sm:w-12 rounded-xl border-sand hover:bg-sand/30 shrink-0 text-ink cursor-pointer transition-all active:scale-90"
            :aria-label="isWishlisted ? productContent.actions.wishlistRemove : productContent.actions.wishlistAdd"
            @click="handleToggleWishlist"
          >
            <Heart class="w-5 h-5 transition-colors" :class="isWishlisted ? 'fill-rose text-rose' : 'text-ink'" />
          </Button>

          <Button
            variant="outline"
            size="lg"
            data-testid="pdp-share-btn"
            class="h-11 w-11 sm:h-12 sm:w-12 rounded-xl border-sand hover:bg-sand/30 shrink-0 text-ink cursor-pointer transition-all active:scale-90"
            aria-label="اشتراک‌گذاری یا کپی لینک محصول"
            @click="handleShareProduct"
          >
            <Share2 class="w-4 h-4 text-ink" />
          </Button>
        </div>

        <!-- بج‌های اعتمادساز متصل به data -->
        <ProductTrustBadges />
      </div>
    </div>

    <!-- ۳. مشخصات کلیدی، بافت و راهنمای استایل -->
    <LazyProductTabs
      :product="product"
      :title="product.title"
      :description="product.description"
      :fabric="fabricData"
      hydrate-on-idle
    />

    <!-- ۴. محصولات مکمل و تکمیل استایل (هدایت به کشف کالاها قبل از نظرات) -->
    <LazyRelatedProducts
      v-if="relatedProducts && relatedProducts.length > 0"
      :products="relatedProducts"
      title="محصولات مکمل برای استایل چهارفصل"
      hydrate-on-visible
    />

    <!-- ۵. دیدگاه‌ها و ارزیابی کیفی خریداران (در انتهای صفحه قبل از فوتر) -->
    <LazyProductReviews
      v-if="reviewsData"
      :reviews="reviewsData.reviews"
      :summary="reviewsData.summary"
      :product-title="product.title"
      :product-slug="product.slug"
      hydrate-on-idle
    />

    <!-- نوار شناور موبایل -->
    <StickyBuyBar
      :price="displayPrice"
      :compare-at-price="displayCompareAtPrice"
      :variants="product.variants"
      :sizes="product.available_sizes"
      :in-stock="product.inStock"
      :selected-color="selectedColor"
      :selected-size="selectedSize"
      @update:selected-size="selectedSize = $event"
      @add-to-cart="handleAddToCart"
    />

    <!-- مدال راهنمای سایز و محاسبه‌گر هوشمند فیت -->
    <LazySizeGuideModal
      v-if="product && hasOpenedSizeGuide"
      v-model:open="isSizeGuideOpen"
      :collection="product.line"
      :current-size="selectedSize"
      :available-sizes="product.available_sizes"
      @select-size="handleSizeSelectedFromGuide"
    />
  </div>
</template>
