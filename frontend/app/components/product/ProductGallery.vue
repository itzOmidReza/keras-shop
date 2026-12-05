<!-- frontend/app/components/product/ProductGallery.vue -->
<script setup lang="ts">
import type { ProductImage } from '~/types/domain'
import { Eye } from '@lucide/vue'

const props = defineProps<{
  images: ProductImage[]
  title: string
  line?: string
  season?: string
  badge?: string
}>()

const activeIndex = ref(0)
const isImageLoading = ref(true)
const failedIndices = ref<Set<number>>(new Set())
const mainImgRef = ref<{ $el?: Element } | HTMLImageElement | null>(null)

const syncCachedImageState = () => {
  const instance = mainImgRef.value
  const el =
    instance instanceof HTMLImageElement
      ? instance
      : instance?.$el instanceof HTMLImageElement
        ? instance.$el
        : instance?.$el?.querySelector?.('img')

  if (el?.complete && el.naturalWidth > 0) {
    isImageLoading.value = false
  }
}

onMounted(() => {
  syncCachedImageState()
})

watch(activeIndex, async () => {
  isImageLoading.value = true
  await nextTick()
  syncCachedImageState()
})

watch(
  () => props.images,
  async () => {
    activeIndex.value = 0
    failedIndices.value = new Set()
    isImageLoading.value = true
    await nextTick()
    syncCachedImageState()
  },
)

const getImageUrl = (img: unknown): string => {
  if (!img) return ''
  if (typeof img === 'string') return img
  if (typeof img === 'object' && img !== null && 'url' in img) {
    return String((img as { url: unknown }).url || '')
  }
  return ''
}

const currentImage = computed(() => {
  if (failedIndices.value.has(activeIndex.value)) {
    return '/placeholder.jpg'
  }
  const candidate = getImageUrl(props.images[activeIndex.value]) || getImageUrl(props.images[0])
  return candidate || '/placeholder.jpg'
})

const onMainImageLoad = () => {
  isImageLoading.value = false
}

const handleMainImageError = (event: Event | string) => {
  isImageLoading.value = false
  failedIndices.value.add(activeIndex.value)
  if (typeof event === 'object' && event !== null && 'target' in event) {
    const target = event.target as HTMLImageElement
    if (target && target.src !== '/placeholder.jpg') {
      target.srcset = ''
      target.src = '/placeholder.jpg'
    }
  }
}

const handleThumbError = (idx: number, event: Event | string) => {
  failedIndices.value.add(idx)
  if (typeof event === 'object' && event !== null && 'target' in event) {
    const target = event.target as HTMLImageElement
    if (target && target.src !== '/placeholder.jpg') {
      target.srcset = ''
      target.src = '/placeholder.jpg'
    }
  }
}

const displayBadge = computed(() => {
  if (props.badge) return props.badge
  if (props.season === 'fall-1405') return 'پاییز ۱۴۰۵'
  if (props.season === 'winter-1405') return 'زمستان ۱۴۰۵'
  if (props.season === 'spring-1406') return 'بهار ۱۴۰۶'
  if (props.season === 'summer-1405') return 'تابستان ۱۴۰۵'
  if (props.line) return `لاین ${props.line.toUpperCase()}`
  return null
})
</script>

<template>
  <div class="flex flex-col-reverse md:flex-row gap-4">
    <!-- تامب‌نیل‌های عمودی دسکتاپ و افقی موبایل -->
    <div
      v-if="images.length > 1"
      class="flex md:flex-col gap-3 overflow-x-auto md:overflow-visible shrink-0 pb-2 md:pb-0 scrollbar-none"
    >
      <button
        v-for="(img, idx) in images"
        :key="img.id || idx"
        type="button"
        class="relative w-16 h-20 md:w-20 md:h-24 rounded-xl overflow-hidden border-2 transition-all cursor-pointer bg-sand/30 shrink-0"
        :class="activeIndex === idx ? 'border-rose ring-2 ring-rose/20' : 'border-transparent opacity-70 hover:opacity-100'"
        @click="activeIndex = idx"
      >
        <NuxtImg
          :src="failedIndices.has(idx) ? '/placeholder.jpg' : (getImageUrl(img) || '/placeholder.jpg')"
          :alt="img.alt || title"
          class="w-full h-full object-cover"
          loading="lazy"
          @error="handleThumbError(idx, $event)"
        />
        <span
          v-if="img.kind === 'transparency_test'"
          class="absolute top-1.5 inset-s-1.5 h-2 w-2 rounded-full bg-rose"
        />
      </button>
    </div>

    <!-- تصویر اصلی بزرگ ادیتوریال -->
    <div class="relative flex-1 aspect-3/4 md:aspect-4/5 rounded-2xl overflow-hidden bg-sand/20 border border-sand/60">
      <!-- شیمر لودینگ و اسکلتون زمینه -->
      <div
        v-show="isImageLoading"
        class="absolute inset-0 z-0 bg-sand/30 animate-pulse flex items-center justify-center pointer-events-none"
        aria-hidden="true"
      >
        <div class="w-8 h-8 rounded-full border-2 border-sand border-t-rose/70 animate-spin opacity-40" />
      </div>

      <NuxtImg
        ref="mainImgRef"
        :src="currentImage"
        :alt="title"
        priority
        class="w-full h-full object-cover object-center transition-all duration-300 relative z-1"
        @load="onMainImageLoad"
        @error="handleMainImageError"
      />

      <!-- بج کالکشن / فصل -->
      <span
        v-if="displayBadge"
        class="absolute top-4 inset-s-4 z-2 bg-paper/90 backdrop-blur-md px-3 py-1 rounded-full text-xs font-bold text-ink shadow-xs border border-sand/50"
      >
        {{ displayBadge }}
      </span>

      <!-- برچسب تست شفافیت -->
      <div
        v-if="images[activeIndex]?.kind === 'transparency_test'"
        class="absolute bottom-4 inset-s-4 z-2 inline-flex items-center gap-2 rounded-full bg-ink/85 px-3 py-1.5 text-xs font-medium text-paper shadow-md backdrop-blur-sm"
      >
        <Eye class="h-4 w-4 text-rose" />
        <span>تست عدم عبور نور (Squat-Proof)</span>
      </div>
    </div>
  </div>
</template>
