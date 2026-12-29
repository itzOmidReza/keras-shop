<!-- frontend/app/components/layout/AppHeader.vue -->
<script setup lang="ts">
import {
  Search,
  ShoppingBag,
  Heart,
  User,
  Menu,
  Package,
  LogOut,
  ChevronDown,
} from '@lucide/vue'
import { headerNav, announcementBar, siteConfig } from '~/data'
import { formatToman, toFa } from '~/utils/format'

defineEmits<{
  openMobileMenu: []
}>()

const isScrolled = ref(false)
const isSearchOpen = ref(false)
const isUserMenuOpen = ref(false)
const openDropdownHref = ref<string | null>(null)
const userMenuRef = ref<HTMLElement | null>(null)
const navRef = ref<HTMLElement | null>(null)

const route = useRoute()
const cartStore = useCartStore()
const wishlistStore = useWishlistStore()
const authStore = useAuthStore()
const { settings, brandNameFa, freeShippingEnabled, freeShippingThreshold } = useSiteSettings()

const announcementMessage = computed(() => {
  const custom = (settings.value.shipping.announcementBarText || '').trim()
  const isLegacyFreeShippingCopy = custom.includes('ارسال رایگان برای تمام سفارش‌های بالای')
  if (custom && (!isLegacyFreeShippingCopy || freeShippingEnabled.value)) {
    return custom
  }
  if (freeShippingEnabled.value && freeShippingThreshold.value > 0) {
    return `ارسال رایگان برای تمام سفارش‌های بالای ${formatToman(freeShippingThreshold.value)}`
  }
  return announcementBar.text
})

const isLinkActive = (href: string) => {
  if (href.includes('?')) {
    return route.fullPath === href
  }
  return route.path === href
}

const isDropdownActive = (href: string, children?: readonly { href: string }[]) => {
  if (isLinkActive(href)) return true
  return Boolean(children?.some((child) => isLinkActive(child.href)))
}

let hoverOpenedAt = 0

const openDropdown = (href: string) => {
  if (openDropdownHref.value !== href) {
    hoverOpenedAt = Date.now()
    openDropdownHref.value = href
  }
}

const toggleDropdown = (href: string) => {
  if (openDropdownHref.value === href && Date.now() - hoverOpenedAt < 300) {
    return
  }
  openDropdownHref.value = openDropdownHref.value === href ? null : href
}

const handleScroll = () => {
  if (import.meta.client && typeof window !== 'undefined') {
    isScrolled.value = window.scrollY > 16
  }
}

const handleDocumentClick = (e: MouseEvent) => {
  const target = e.target as Node
  if (userMenuRef.value && !userMenuRef.value.contains(target)) {
    isUserMenuOpen.value = false
  }
  if (navRef.value && !navRef.value.contains(target)) {
    openDropdownHref.value = null
  }
}

const handleKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    isUserMenuOpen.value = false
    openDropdownHref.value = null
    isSearchOpen.value = false
  }
}

watch(() => route.fullPath, () => {
  openDropdownHref.value = null
  isUserMenuOpen.value = false
  isSearchOpen.value = false
})

onMounted(() => {
  if (typeof window !== 'undefined') {
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    document.addEventListener('click', handleDocumentClick)
    document.addEventListener('keydown', handleKeydown)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('scroll', handleScroll)
    document.removeEventListener('click', handleDocumentClick)
    document.removeEventListener('keydown', handleKeydown)
  }
})
</script>

<template>
  <header
    class="sticky top-0 z-40 w-full transition-all duration-300"
    :class="
      isScrolled
        ? 'bg-paper/90 backdrop-blur-md shadow-xs border-b border-sand/80'
        : 'bg-paper/95 backdrop-blur-xs border-b border-sand/50'
    "
  >
    <!-- ۱. نوار اعلان بالایی -->
    <div
      v-if="settings.shipping.announcementBarVisible"
      class="bg-sand/55 border-b border-sand/50 py-1.5 px-4 text-center"
    >
      <div class="container mx-auto flex items-center justify-center gap-2 text-[11px] font-medium text-ink/80">
        <span>
          {{ announcementMessage }}
        </span>
        <template v-if="settings.shipping.announcementBarHighlight || announcementBar.highlight">
          <span class="inline-block w-1 h-1 rounded-full bg-rose shrink-0" />
          <span class="hidden sm:inline text-muted-foreground">
            {{ settings.shipping.announcementBarHighlight || announcementBar.highlight }}
          </span>
        </template>
      </div>
    </div>

    <!-- بنر اطلاع‌رسانی تعطیلات -->
    <div
      v-if="settings.checkoutRules.holidayModeEnabled"
      class="bg-clay/15 border-b border-clay/30 py-1.5 px-4 text-center text-xs text-clay font-bold"
    >
      {{ settings.checkoutRules.holidayNoticeText }}
    </div>

    <!-- ۲. نوار اصلی ناوبری و برند -->
    <div class="container mx-auto px-4 lg:px-8">
      <div class="flex h-16 sm:h-20 items-center justify-between gap-4">
        <!-- بخش آغازین (راست در RTL): همبرگر موبایل + لوگوی فروشگاه -->
        <div class="flex items-center gap-3 sm:gap-4 shrink-0">
          <button
            type="button"
            class="flex h-10 w-10 items-center justify-center rounded-full lg:hidden text-ink hover:bg-sand/50 hover:text-rose transition-colors cursor-pointer"
            aria-label="باز کردن منوی فروشگاه"
            @click="$emit('openMobileMenu')"
          >
            <Menu class="w-5 h-5" />
          </button>

          <NuxtLink
            to="/"
            :aria-label="`صفحه اصلی ${siteConfig.fullName}`"
            class="flex items-center gap-2.5 sm:gap-3 group rounded-xl py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose/50"
          >
            <span
              class="relative flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-white border border-sand/90 shadow-2xs overflow-hidden transition-transform duration-300 group-hover:scale-105"
            >
              <img
                :src="siteConfig.logo"
                :alt="siteConfig.logoAlt"
                width="48"
                height="48"
                decoding="async"
                class="h-full w-full object-contain scale-125 mix-blend-multiply"
              >
            </span>

            <span class="flex flex-col leading-tight">
              <span class="font-bold text-lg sm:text-xl tracking-tight text-ink transition-colors group-hover:text-rose">
                {{ brandNameFa || siteConfig.name }}
              </span>
              <span class="hidden sm:inline-block text-[10px] font-medium text-muted-foreground">
                {{ siteConfig.storeSubtitle }}
              </span>
            </span>
          </NuxtLink>
        </div>

        <!-- بخش میانی: منوی دسته‌بندی فروشگاه دسکتاپ -->
        <nav
          ref="navRef"
          aria-label="ناوبری اصلی فروشگاه"
          class="hidden lg:flex items-center justify-center gap-1 xl:gap-2"
        >
          <div
            v-for="link in headerNav"
            :key="link.href"
            class="relative"
            @mouseenter="link.children?.length ? openDropdown(link.href) : undefined"
            @mouseleave="link.children?.length ? (openDropdownHref = null) : undefined"
          >
            <!-- لینک ساده -->
            <NuxtLink
              v-if="!link.children?.length"
              :to="link.href"
              class="relative inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors group"
              :class="
                isLinkActive(link.href)
                  ? 'text-ink font-bold bg-sand/45'
                  : 'text-ink/80 hover:text-ink hover:bg-sand/30'
              "
            >
              <span>{{ link.label }}</span>
              <span
                v-if="link.badge"
                class="rounded-full bg-rose/10 px-1.5 py-0.5 text-[10px] font-bold text-rose"
              >
                {{ link.badge }}
              </span>
              <span
                class="absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-rose transition-transform duration-200 origin-center"
                :class="isLinkActive(link.href) ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'"
              />
            </NuxtLink>

            <!-- دسته‌بندی دارای زیرمنو -->
            <template v-else>
              <button
                type="button"
                class="relative inline-flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-medium transition-colors cursor-pointer group"
                :class="
                  isDropdownActive(link.href, link.children) || openDropdownHref === link.href
                    ? 'text-ink font-bold bg-sand/45'
                    : 'text-ink/80 hover:text-ink hover:bg-sand/30'
                "
                :aria-expanded="openDropdownHref === link.href"
                @click="toggleDropdown(link.href)"
              >
                <span>{{ link.label }}</span>
                <ChevronDown
                  class="w-3.5 h-3.5 text-muted-foreground transition-transform duration-200"
                  :class="openDropdownHref === link.href ? 'rotate-180 text-rose' : ''"
                />
                <span
                  class="absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-rose transition-transform duration-200 origin-center"
                  :class="isDropdownActive(link.href, link.children) ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'"
                />
              </button>

              <div
                v-if="openDropdownHref === link.href"
                class="absolute start-0 top-full pt-2 z-50"
              >
                <div class="w-52 rounded-2xl border border-sand bg-white p-2 shadow-lg space-y-0.5">
                  <NuxtLink
                    v-for="child in link.children"
                    :key="child.href"
                    :to="child.href"
                    class="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors"
                    :class="
                      isLinkActive(child.href)
                        ? 'bg-sand/50 text-rose font-bold'
                        : 'text-ink/85 hover:bg-sand/35 hover:text-rose'
                    "
                    @click="openDropdownHref = null"
                  >
                    <span>{{ child.label }}</span>
                  </NuxtLink>
                </div>
              </div>
            </template>
          </div>
        </nav>

        <!-- بخش پایانی (چپ در RTL): جست‌وجو، علاقه‌مندی، حساب کاربری، سبد خرید -->
        <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            class="w-10 h-10 flex items-center justify-center rounded-full text-ink/80 hover:text-rose hover:bg-sand/40 transition-colors cursor-pointer"
            aria-label="جست‌وجوی محصولات"
            :aria-expanded="isSearchOpen"
            @click="isSearchOpen = !isSearchOpen"
          >
            <Search class="w-5 h-5" />
          </button>

          <NuxtLink
            to="/wishlist"
            class="relative w-10 h-10 hidden sm:flex items-center justify-center rounded-full text-ink/80 hover:text-rose hover:bg-sand/40 transition-colors"
            aria-label="علاقه‌مندی‌ها"
          >
            <Heart class="w-5 h-5" />
            <ClientOnly>
              <span
                v-if="(wishlistStore?.itemCount ?? 0) > 0"
                class="absolute top-1 inset-e-1 min-w-4 h-4 px-1 rounded-full bg-rose text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-xs"
              >
                {{ toFa(wishlistStore?.itemCount ?? 0) }}
              </span>
            </ClientOnly>
          </NuxtLink>

          <!-- منوی کاربر فقط در کلاینت تا خروجی کش‌شده SWR ناشناس بماند -->
          <ClientOnly>
            <div ref="userMenuRef" class="relative">
              <button
                v-if="!authStore.isAuthenticated"
                type="button"
                class="w-10 h-10 flex items-center justify-center rounded-full text-ink/80 hover:text-rose hover:bg-sand/40 transition-colors cursor-pointer"
                aria-label="ورود به حساب کاربری"
                title="ورود یا ثبت‌نام"
                @click="authStore.openAuthModal()"
              >
                <User class="w-5 h-5" />
              </button>

              <div v-else class="relative">
                <button
                  type="button"
                  class="w-10 h-10 flex items-center justify-center rounded-full text-ink hover:text-rose hover:bg-sand/40 transition-colors cursor-pointer relative"
                  aria-label="حساب کاربری"
                  :title="authStore.user?.fullName || 'حساب کاربری'"
                  @click="isUserMenuOpen = !isUserMenuOpen"
                >
                  <User class="w-5 h-5 text-rose" />
                  <span class="absolute bottom-1.5 inset-e-1.5 w-2 h-2 rounded-full bg-sage ring-2 ring-paper" />
                </button>

                <div
                  v-if="isUserMenuOpen"
                  class="absolute inset-e-0 top-full mt-2 w-56 rounded-2xl border border-sand bg-white p-2 shadow-lg z-50 space-y-1"
                  dir="rtl"
                >
                  <div class="px-3 py-2 border-b border-sand/60">
                    <p class="text-xs font-bold text-ink truncate">
                      {{ authStore.user?.fullName || 'کاربر گرامی کراس' }}
                    </p>
                    <p class="text-[10px] text-muted-foreground font-mono mt-0.5 text-end" dir="ltr">
                      {{ toFa(authStore.user?.phoneNumber || '') }}
                    </p>
                  </div>

                  <NuxtLink
                    to="/account"
                    class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-sand/30 hover:text-rose transition-colors"
                    @click="isUserMenuOpen = false"
                  >
                    <User class="w-4 h-4 text-muted-foreground" />
                    <span>پیشخوان کاربری</span>
                  </NuxtLink>

                  <NuxtLink
                    to="/account?tab=orders"
                    class="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-ink hover:bg-sand/30 hover:text-rose transition-colors"
                    @click="isUserMenuOpen = false"
                  >
                    <Package class="w-4 h-4 text-muted-foreground" />
                    <span>سفارش‌های من</span>
                  </NuxtLink>

                  <button
                    type="button"
                    class="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors cursor-pointer text-start"
                    @click="isUserMenuOpen = false; authStore.logout()"
                  >
                    <LogOut class="w-4 h-4" />
                    <span>خروج از حساب</span>
                  </button>
                </div>
              </div>
            </div>

            <template #fallback>
              <div class="relative">
                <button
                  type="button"
                  class="w-10 h-10 flex items-center justify-center rounded-full text-ink/80 hover:text-rose hover:bg-sand/40 transition-colors cursor-pointer"
                  aria-label="ورود به حساب کاربری"
                  title="ورود یا ثبت‌نام"
                >
                  <User class="w-5 h-5" />
                </button>
              </div>
            </template>
          </ClientOnly>

          <button
            type="button"
            class="relative w-10 h-10 flex items-center justify-center rounded-full text-ink hover:text-rose hover:bg-sand/40 transition-colors cursor-pointer"
            aria-label="سبد خرید"
            @click="cartStore.openCart()"
          >
            <ShoppingBag class="w-5 h-5" />
            <ClientOnly>
              <span
                v-if="(cartStore?.itemCount ?? 0) > 0"
                class="absolute top-1 inset-e-1 min-w-4 h-4 px-1 rounded-full bg-rose text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center shadow-xs"
              >
                {{ toFa(cartStore?.itemCount ?? 0) }}
              </span>
            </ClientOnly>
          </button>
        </div>
      </div>
    </div>

    <!-- ۳. کشوی جست‌وجوی زنده -->
    <div v-if="isSearchOpen" class="border-t border-sand/60 bg-paper/95 backdrop-blur-md px-4 py-3 shadow-inner">
      <div class="container mx-auto max-w-2xl">
        <LazySearchAutocomplete
          :auto-focus="true"
          :show-close-button="true"
          @close="isSearchOpen = false"
          @select="isSearchOpen = false"
        />
      </div>
    </div>
  </header>
</template>
