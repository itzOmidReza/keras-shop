<!-- frontend/app/components/layout/MobileNav.vue -->
<script setup lang="ts">
import {
  X,
  ChevronLeft,
  ShoppingBag,
  Heart,
  User,
  Sparkles,
  Phone,
} from '@lucide/vue'
import { mobileNavItems, siteConfig } from '~/data'
import { toFa } from '~/utils/format'

const props = defineProps<{
  isOpen: boolean
}>()

const emit = defineEmits<{
  close: []
}>()

const route = useRoute()
const wishlistStore = useWishlistStore()
const authStore = useAuthStore()
const cartStore = useCartStore()
const { settings, brandNameFa } = useSiteSettings()

watch(() => route.fullPath, () => {
  if (props.isOpen) {
    emit('close')
  }
})

defineOptions({
  inheritAttrs: false,
})

const handleAccountClick = () => {
  emit('close')
  if (!authStore.isAuthenticated) {
    authStore.openAuthModal()
  } else {
    navigateTo('/account')
  }
}

const handleKeydown = (e: KeyboardEvent) => {
  if (props.isOpen && e.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    document.addEventListener('keydown', handleKeydown)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    document.removeEventListener('keydown', handleKeydown)
  }
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      :class="['fixed inset-0 z-50 lg:hidden print:hidden', $attrs.class]"
      role="dialog"
      aria-modal="true"
      aria-label="منوی ناوبری فروشگاه"
    >
      <div
        class="fixed inset-0 bg-ink/40 backdrop-blur-xs transition-opacity duration-300"
        @click="emit('close')"
      />

      <aside
        class="fixed inset-y-0 inset-s-0 flex w-full max-w-xs flex-col justify-between bg-paper p-5 shadow-2xl overflow-y-auto"
        dir="rtl"
      >
        <div class="space-y-5">
          <!-- هدر دراور: لوگوی فروشگاه و دکمه بستن -->
          <div class="flex items-center justify-between border-b border-sand pb-4">
            <NuxtLink
              to="/"
              class="flex items-center gap-2.5"
              @click="emit('close')"
            >
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white border border-sand/90 shadow-2xs overflow-hidden">
                <img
                  :src="siteConfig.logo"
                  :alt="siteConfig.logoAlt"
                  width="40"
                  height="40"
                  loading="lazy"
                  decoding="async"
                  class="h-full w-full object-contain scale-125 mix-blend-multiply"
                >
              </span>
              <span class="flex flex-col leading-tight">
                <span class="text-lg font-bold tracking-tight text-ink">
                  {{ brandNameFa || siteConfig.name }}
                </span>
                <span class="text-[10px] font-medium text-muted-foreground">
                  {{ siteConfig.storeSubtitle }}
                </span>
              </span>
            </NuxtLink>

            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center rounded-full text-ink transition-colors hover:bg-sand/50 cursor-pointer"
              aria-label="بستن منو"
              @click="emit('close')"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <!-- جست‌وجوی زنده محصولات -->
          <div class="relative">
            <LazySearchAutocomplete
              placeholder="جست‌وجوی پوشاک و اکسسوری..."
              @close="emit('close')"
              @select="emit('close')"
            />
          </div>

          <!-- لینک‌های دسته‌بندی فروشگاه -->
          <nav class="flex flex-col gap-1" aria-label="دسته‌بندی‌های فروشگاه">
            <NuxtLink
              v-for="item in mobileNavItems"
              :key="item.href"
              :to="item.href"
              class="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-sand/40 hover:text-rose"
              @click="emit('close')"
            >
              <div class="flex items-center gap-2">
                <span>{{ item.label }}</span>
                <span
                  v-if="item.badge"
                  class="rounded-full bg-rose/10 px-2 py-0.5 text-[10px] font-bold text-rose"
                >
                  {{ item.badge }}
                </span>
              </div>
              <ChevronLeft class="h-4 w-4 text-muted-foreground" />
            </NuxtLink>
          </nav>

          <div class="rounded-2xl border border-sand bg-white/70 p-3.5">
            <div class="flex items-center gap-2 text-rose">
              <Sparkles class="h-4 w-4" />
              <span class="text-xs font-bold text-ink">خبرنامه و تخفیف اولین خرید</span>
            </div>
            <p class="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              با عضویت در خبرنامه فروشگاه {{ brandNameFa || siteConfig.name }}، از حراج‌ها و مدل‌های جدید مطلع شوید.
            </p>
          </div>
        </div>

        <div class="space-y-3 border-t border-sand pt-4 mt-4">
          <div class="grid grid-cols-3 gap-2 text-center">
            <!-- علاقه‌مندی‌ها -->
            <NuxtLink
              to="/wishlist"
              class="relative flex flex-col items-center gap-1 rounded-xl p-2 text-[11px] font-bold text-ink transition-colors hover:bg-sand/40"
              @click="emit('close')"
            >
              <div class="relative">
                <Heart class="h-4 w-4 text-rose" />
                <span
                  v-if="(wishlistStore?.itemCount ?? 0) > 0"
                  class="absolute -top-1.5 -end-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-rose text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center"
                >
                  {{ toFa(wishlistStore?.itemCount ?? 0) }}
                </span>
              </div>
              <span>علاقه‌مندی‌ها</span>
            </NuxtLink>

            <!-- حساب کاربری -->
            <button
              type="button"
              class="relative flex flex-col items-center gap-1 rounded-xl p-2 text-[11px] font-bold text-ink transition-colors hover:bg-sand/40 cursor-pointer"
              @click="handleAccountClick"
            >
              <div class="relative">
                <User class="h-4 w-4 text-rose" />
                <span
                  v-if="authStore.isAuthenticated"
                  class="absolute -top-1 -end-1 w-2 h-2 rounded-full bg-sage ring-2 ring-paper"
                />
              </div>
              <span>{{ authStore.isAuthenticated ? 'حساب من' : 'ورود / عضویت' }}</span>
            </button>

            <!-- سبد خرید -->
            <NuxtLink
              to="/cart"
              class="relative flex flex-col items-center gap-1 rounded-xl p-2 text-[11px] font-bold text-ink transition-colors hover:bg-sand/40"
              @click="emit('close')"
            >
              <div class="relative">
                <ShoppingBag class="h-4 w-4 text-rose" />
                <span
                  v-if="(cartStore?.itemCount ?? 0) > 0"
                  class="absolute -top-1.5 -end-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-rose text-white text-[9px] font-bold font-mono tabular-nums flex items-center justify-center"
                >
                  {{ toFa(cartStore?.itemCount ?? 0) }}
                </span>
              </div>
              <span>سبد خرید</span>
            </NuxtLink>
          </div>

          <div class="flex items-center justify-between rounded-xl bg-sand/35 px-3 py-2 text-xs text-muted-foreground">
            <div class="flex items-center gap-1.5">
              <Phone class="h-3.5 w-3.5 text-sage" />
              <span>پشتیبانی فروشگاه:</span>
            </div>
            <a
              :href="`tel:${settings.contact.supportPhoneRaw || siteConfig.contact.phoneRaw}`"
              class="font-bold text-ink hover:text-rose transition-colors font-mono tabular-nums"
              dir="ltr"
            >
              {{ settings.contact.supportPhone || siteConfig.contact.phone }}
            </a>
          </div>
        </div>
      </aside>
    </div>
  </Teleport>
</template>
