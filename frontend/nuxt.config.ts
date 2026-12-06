// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite';
import { siteConfig } from './app/data/site';

export default defineNuxtConfig({
  // ۱. تنظیمات پایه پروژه و Nuxt
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  telemetry: false,

  typescript: {
    typeCheck: false,
    shim: true,
    tsConfig: {
      compilerOptions: {
        libReplacement: undefined,
      },
    },
  },

  // ۲. ماژول‌ها
  modules: [
    '@nuxt/eslint',
    'shadcn-nuxt',
    '@pinia/nuxt',
    '@nuxt/image',
    '@nuxtjs/seo',
  ],

  pinia: {
    storesDirs: ['~/stores/**', './app/stores/**'],
  },

  // ۳. استایل و پیکربندی Vite
  css: [
    '~/assets/css/tailwind.css',
    'swiper/css/bundle',
  ],

  vite: {
    plugins: [tailwindcss()],
  },

  // ۴. کانفیگ کامپوننت‌ها و UI
  components: [
    { path: '~/components/layout', pathPrefix: false },
    { path: '~/components/product', pathPrefix: false },
    { path: '~/components/cart', pathPrefix: false },
    { path: '~/components/checkout', pathPrefix: false },
    { path: '~/components/catalog', pathPrefix: false },
    { path: '~/components/catalog/filters', pathPrefix: false },
    { path: '~/components/ops', pathPrefix: false },
    { path: '~/components/account', pathPrefix: false },
    { path: '~/components/gateway', pathPrefix: false },
    { path: '~/components/careers', pathPrefix: false },
    { path: '~/components/journal', pathPrefix: false },
    { path: '~/components/tracking', pathPrefix: false },
    { path: '~/components/home', pathPrefix: false },
    { path: '~/components/search', pathPrefix: false },
    { path: '~/components/auth', pathPrefix: false },
    '~/components',
  ],

  imports: {
    dirs: ['composables/**', 'utils/**', 'stores/**'],
  },

  shadcn: {
    prefix: '',
    componentDir: './app/components/ui',
  },

  // ۵. سئو و سورس تصاویر
  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || siteConfig.url,
    name: siteConfig.name,
    defaultLocale: 'fa',
    indexable: false,
  },

  image: {
    domains: ['images.unsplash.com', 'dl.kerass.ir', '3264450144.cloudydl.com'],
    provider: 'none',
  },
  // خاموش کردن چک آنلاین فونت یا رندرهای خارجی سئو در محیط لوکال و حذف تگ‌های منسوخ توییتر
  seo: {
    redirectToCanonicalSiteUrl: false,
    automaticTwitterTags: false,
  },

  // ۶. متغیرهای محیطی و پیکربندی زمان اجرا (Runtime Config)
  runtimeConfig: {
    backendUrl: process.env.BACKEND_URL || 'http://127.0.0.1:8000',
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || siteConfig.url,
      cdnUrl: process.env.NUXT_PUBLIC_CDN_URL || 'https://dl.kerass.ir',
      apiBase: '/api',
      enableDevGateway: process.env.NUXT_PUBLIC_ENABLE_DEV_GATEWAY === 'true',
    },
  },

  // ۷. قوانین رندرینگ و کش صفحات (SWR / CSR)
  routeRules: {
    '/': { swr: 300 },
    '/shop/**': { swr: 300 },
    '/products/**': { swr: 300 }, // تغییر از /p/** به مسیر جدید سئو
    '/products': { redirect: { to: '/shop', statusCode: 301 } },
    '/blog': { redirect: { to: '/journal', statusCode: 301 } },
    '/blog/**': { redirect: { to: '/journal', statusCode: 301 } },

    '/cart': { ssr: false, robots: false },
    '/checkout': { ssr: false, robots: false },
    '/checkout/**': { ssr: false, robots: false },
    '/account': { ssr: false, robots: false },
    '/account/**': { ssr: false, robots: false },
    '/dev/**': { ssr: false, robots: false },
    '/internal-ops-nexus/**': { ssr: false, robots: false },
  },

  // ۷. تگ‌های Head سند HTML (فونت، متادیتا و RTL)
  app: {
    head: {
      htmlAttrs: { lang: 'fa', dir: 'rtl' },
      meta: [{ name: 'theme-color', content: '#FBF6F1' }],
      link: [
        { rel: 'icon', href: '/favicon.ico' },
      ],
    },
  },

  hooks: {
    'prepare:types'({ tsConfig }) {
      if (
        tsConfig.compilerOptions &&
        'libReplacement' in tsConfig.compilerOptions
      ) {
        delete (tsConfig.compilerOptions as Record<string, unknown>)
          .libReplacement;
      }
    },
  },
});
