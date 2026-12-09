<!-- frontend/app/components/product/ProductCard.vue -->
<script setup lang="ts">
import type { ProductListItem } from '~/types/domain'
import { Heart } from '@lucide/vue'
import { DEFAULT_SWATCH_HEX, productContent, productLines } from '~/data'
import { toFa } from '~/utils/format'

interface Props {
  product: ProductListItem
  priority?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  priority: false,
})

const wishlistStore = useWishlistStore()
const cartStore = useCartStore()
const isFavorite = computed(() => wishlistStore.isInWishlist(props.product.id))
const productUrl = computed(() => `/products/${encodeURIComponent(props.product.slug)}`)

const availableSizes = computed(() => {
  if (props.product.sizes && props.product.sizes.length > 0) {
    return props.product.sizes
  }
  if (props.product.available_sizes && props.product.available_sizes.length > 0) {
    return props.product.available_sizes
  }
  return ['Free']
})

const colorOptions = computed(() => {
  const map = new Map<string, { name: string; hex: string }>()
  for (const v of props.product.variants || []) {
    if (v.is_active === false) continue
    if (v.color && !map.has(v.color)) {
      map.set(v.color, { name: v.color, hex: v.color_hex || DEFAULT_SWATCH_HEX })
    }
  }
  for (const c of props.product.colors || []) {
    if (c.name && !map.has(c.name)) {
      map.set(c.name, { name: c.name, hex: c.hex || DEFAULT_SWATCH_HEX })
    }
  }
  return Array.from(map.values())
})

const activeColorName = ref<string | null>(null)
watch(
  [() => props.product.id, () => props.product.slug],
  () => {
    activeColorName.value = colorOptions.value[0]?.name ?? null
  },
)
watch(
  colorOptions,
  (opts) => {
    if (!activeColorName.value || !opts.some((c) => c.name === activeColorName.value)) {
      activeColorName.value = opts[0]?.name ?? null
    }
  },
  { immediate: true },
)

const activeColorObj = computed(() =>
  colorOptions.value.find((c) => c.name === activeColorName.value) || colorOptions.value[0],
)

const activeColorVariant = computed(() => {
  const variants = (props.product.variants || []).filter((v) => v.is_active !== false)
  if (variants.length === 0) return undefined
  const colorName = activeColorObj.value?.name
  const colorMatches = colorName ? variants.filter((v) => v.color === colorName) : variants
  return colorMatches.find((v) => v.stock - v.reserved > 0) ?? colorMatches[0]
})

const cardDisplayPrice = computed(
  () => activeColorVariant.value?.price_override ?? props.product.price ?? props.product.base_price,
)

const cardCompareAtPrice = computed(() => {
  const v = activeColorVariant.value
  const prodPrice = props.product.price ?? props.product.base_price
  if (!v) return props.product.compare_at_price
  if (v.compare_at_price !== undefined) return v.compare_at_price
  if (v.price_override === undefined || v.price_override === prodPrice) {
    return props.product.compare_at_price
  }
  return undefined
})

const isSizeInStock = (size: string): boolean => {
  const activeVariants = (props.product.variants || []).filter((v) => v.is_active !== false)
  if (activeVariants.length === 0) return props.product.inStock !== false
  const chosenColor = activeColorObj.value?.name
  const match = activeVariants.find((v) => v.size === size && (!chosenColor || v.color === chosenColor))
  return Boolean(match && match.stock - match.reserved > 0)
}

const quickAddSize = (size: string, event: Event) => {
  event.stopPropagation()
  event.preventDefault()
  const chosenColor = activeColorObj.value?.name
  const chosenColorHex = activeColorObj.value?.hex
  const activeVariants = (props.product.variants || []).filter((v) => v.is_active !== false)
  const hasVariants = activeVariants.length > 0
  const matchingVariant = hasVariants
    ? activeVariants.find((v) => v.size === size && (!chosenColor || v.color === chosenColor))
    : undefined

  const maxStock = matchingVariant
    ? Math.max(0, matchingVariant.stock - matchingVariant.reserved)
    : (hasVariants ? 0 : 10)
  const price = matchingVariant?.price_override ?? props.product.price ?? props.product.base_price
  const compareAtPrice = matchingVariant?.compare_at_price !== undefined
    ? matchingVariant.compare_at_price
    : (!matchingVariant?.price_override || matchingVariant.price_override === (props.product.price ?? props.product.base_price)
        ? props.product.compare_at_price
        : undefined)

  cartStore.addItem({
    productId: props.product.id,
    variantId: matchingVariant?.id,
    title: props.product.title,
    price,
    compareAtPrice,
    size,
    color: chosenColor || 'پیش‌فرض',
    colorHex: chosenColorHex,
    image: primaryImage.value,
    slug: props.product.slug,
    maxStock,
  }, 1)
}

// استخراج تصویر اول و دوم برای هاور موشن مینیمال + تصویر اختصاصی رنگ منتخب
const getImageUrl = (img: unknown): string => {
  if (!img) return ''
  if (typeof img === 'string') return img
  if (typeof img === 'object' && img !== null && 'url' in img) {
    return String((img as { url: unknown }).url || '')
  }
  return ''
}

const primaryImage = computed(() => {
  if (activeColorName.value && props.product.product_images?.length) {
    const colorImg = props.product.product_images.find(
      (img) => img.color_slug === activeColorName.value && img.url,
    )
    if (colorImg?.url) return colorImg.url
  }
  return getImageUrl(props.product.images?.[0]) || '/placeholder.jpg'
})

const hoverImage = computed(() => {
  if (activeColorName.value && props.product.product_images?.length) {
    const colorImgs = props.product.product_images.filter(
      (img) => img.color_slug === activeColorName.value && img.url,
    )
    if (colorImgs.length > 1 && colorImgs[1]?.url) return colorImgs[1].url
  }
  return getImageUrl(props.product.images?.[1]) || primaryImage.value
})

const productBadge = computed(() => {
  if (props.product.badge) return props.product.badge
  if (props.product.season === 'fall-1405') return 'پاییز ۱۴۰۵'
  if (props.product.season === 'spring-1406') return 'بهار ۱۴۰۶'
  if (props.product.season === 'winter-1405') return 'زمستان ۱۴۰۵'
  if (props.product.season === 'summer-1405') return 'تابستان ۱۴۰۵'
  if (props.product.line && productLines[props.product.line as keyof typeof productLines]) {
    return productLines[props.product.line as keyof typeof productLines].badge
  }
  return null
})

const productBadgeClass = computed(() => {
  if (props.product.badge === 'حراج' || props.product.badge === 'sale') {
    return 'bg-rose text-white'
  }
  if (props.product.season === 'fall-1405') {
    return 'bg-rose text-white'
  }
  if (props.product.season === 'spring-1406') {
    return 'bg-sage text-white'
  }
  return 'bg-paper/85 text-ink border border-sand'
})

const handleImageError = (event: Event | string) => {
  fallbackProductImage(event)
}
</script>

<template>
  <div class="group relative flex flex-col overflow-hidden" data-testid="product-card">
    <!-- ظرف تصویر با نسبت ۴:۵ -->
    <NuxtLink
      :to="productUrl"
      class="relative aspect-4/5 w-full overflow-hidden rounded-2xl bg-sand/30"
    >
      <!-- تصویر اصلی -->
      <NuxtImg
        :key="`${product.id}-${primaryImage}`"
        :src="primaryImage"
        :alt="product.title"
        width="400"
        height="500"
        :loading="priority ? 'eager' : 'lazy'"
        :fetchpriority="priority ? 'high' : undefined"
        decoding="async"
        class="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
        @error="handleImageError"
      />

      <!-- تصویر ثانویه برای هاور -->
      <NuxtImg
        v-if="hoverImage !== primaryImage"
        :key="`${product.id}-hover-${hoverImage}`"
        :src="hoverImage"
        :alt="product.title"
        width="400"
        height="500"
        loading="lazy"
        decoding="async"
        class="absolute inset-0 h-full w-full object-cover object-center opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        @error="handleImageError"
      />

      <!-- بج فصل یا کالکشن کالا -->
      <div v-if="productBadge" class="absolute inset-s-3 top-3">
        <span
          class="rounded-full px-2.5 py-1 text-[10px] font-bold shadow-xs backdrop-blur-md"
          :class="productBadgeClass"
        >
          {{ productBadge }}
        </span>
      </div>

      <!-- دکمه علاقه‌مندی شناور روی تصویر -->
      <button
        type="button"
        data-testid="wishlist-toggle-btn"
        class="absolute inset-e-3 top-3 z-10 w-8 h-8 rounded-full bg-white/85 backdrop-blur-xs flex items-center justify-center text-ink hover:text-rose hover:bg-white shadow-2xs transition-all active:scale-90 cursor-pointer"
        :aria-label="isFavorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'"
        @click.stop.prevent="wishlistStore.toggleWishlist(product)"
      >
        <Heart
          class="w-4 h-4 transition-colors"
          :class="isFavorite ? 'fill-rose text-rose' : 'text-ink/80'"
        />
      </button>

      <!-- پیل‌های انتخاب سریع سایز در هاور کارت دسکتاپ -->
      <div
        class="absolute inset-x-2 bottom-2 z-10 translate-y-3 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 hidden sm:flex flex-col items-center gap-1 p-2 rounded-xl bg-white/95 backdrop-blur-md shadow-xs border border-sand/60"
        @click.stop.prevent
      >
        <span class="text-[9px] font-bold text-muted-foreground">{{ productContent.variants.quickAddSizeLabel }}</span>
        <div class="flex flex-wrap items-center justify-center gap-1">
          <button
            v-for="s in availableSizes"
            :key="s"
            type="button"
            :disabled="!isSizeInStock(s)"
            class="px-2 py-0.5 text-[10px] font-bold rounded-md border border-sand transition-colors"
            :class="
              isSizeInStock(s)
                ? 'bg-paper hover:bg-ink hover:text-paper hover:border-ink text-ink cursor-pointer active:scale-95'
                : 'bg-sand/30 text-muted-foreground/60 line-through cursor-not-allowed opacity-60'
            "
            @click.stop.prevent="isSizeInStock(s) && quickAddSize(s, $event)"
          >
            {{ s }}
          </button>
        </div>
      </div>
    </NuxtLink>

    <!-- اطلاعات متنی محصول -->
    <div class="mt-3 flex flex-col gap-1 px-1">
      <NuxtLink
        :to="productUrl"
        class="text-xs sm:text-sm font-bold text-ink transition-colors hover:text-rose line-clamp-1"
      >
        {{ product.title }}
      </NuxtLink>

      <div class="flex items-center justify-between pt-1">
        <PriceTag :price="cardDisplayPrice" :compare-at-price="cardCompareAtPrice" size="sm" />

        <!-- نقاط تنوع رنگی تعاملی (خارج از NuxtLink) -->
        <div
          v-if="colorOptions.length > 0"
          class="flex items-center gap-1"
        >
          <button
            v-for="color in colorOptions.slice(0, 4)"
            :key="color.name"
            type="button"
            class="h-3.5 w-3.5 rounded-full border border-ink/15 shadow-2xs transition-transform cursor-pointer"
            :class="activeColorName === color.name ? 'ring-1 ring-ink ring-offset-1 scale-110' : 'hover:scale-110'"
            :style="{ backgroundColor: color.hex }"
            :title="color.name"
            :aria-label="color.name"
            @mouseenter="activeColorName = color.name"
            @click="activeColorName = color.name"
          />
          <span v-if="colorOptions.length > 4" class="text-[10px] font-mono text-muted-foreground ps-0.5">
            {{ productContent.variants.moreColorsPrefix }}{{ toFa(colorOptions.length - 4) }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
