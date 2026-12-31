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

  // ۳. استایل و پیکربندی Vite (فقط CSS جهانی؛ استایل Swiper در کامپوننت‌های اسلایدر بارگذاری می‌شود)
  css: [
    '~/assets/css/tailwind.css',
  ],

  features: {
    inlineStyles: true,
  },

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
    indexable: process.env.NUXT_SITE_INDEXABLE !== 'false',
  },

  image: {
    domains: ['dl.kerass.ir', '3264450144.cloudydl.com'],
    provider: 'none',
  },
  // خاموش کردن چک آنلاین فونت یا رندرهای خارجی سئو در محیط لوکال و حذف تگ‌های منسوخ توییتر
  seo: {
    redirectToCanonicalSiteUrl: false,
    automaticTwitterTags: false,
  },
  robots: {
    disallow: ['/internal-ops-nexus', '/checkout', '/cart', '/account', '/dev', '/api'],
    sitemap: ['/sitemap.xml'],
  },

  // ۶. متغیرهای محیطی و پیکربندی زمان اجرا (Runtime Config)
  runtimeConfig: {
    backendUrl: process.env.BACKEND_URL || 'http://127.0.0.1:8000',
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || siteConfig.url,
      cdnUrl: process.env.NUXT_PUBLIC_CDN_URL || 'https://dl.kerass.ir',
      apiBase: '/api',
      enableDevGateway: process.env.NUXT_PUBLIC_ENABLE_DEV_GATEWAY === 'true',
      postalWebserviceEnabled: process.env.NUXT_PUBLIC_POSTAL_WEBSERVICE_ENABLED === 'true',
    },
  },

  // ۷. فشرده‌سازی دارایی‌های استاتیک توسط Nitro و قوانین کش مسیرها (SWR / CSR)
  nitro: {
    compressPublicAssets: {
      gzip: true,
      brotli: true,
    },
  },

  routeRules: {
    // مسیرهای پویا و کاتالوگ فروشگاه بدون کش سروری SWR تا تغییرات پنل ادمین و سورت‌ها فوراً بازتاب یابند
    '/': { headers: { 'Cache-Control': 'no-cache, must-revalidate' } },
    '/shop': { headers: { 'Cache-Control': 'no-cache, must-revalidate' } },
    '/shop/**': { headers: { 'Cache-Control': 'no-cache, must-revalidate' } },
    '/products/**': { headers: { 'Cache-Control': 'no-cache, must-revalidate' } },
    '/products': { redirect: { to: '/shop', statusCode: 301 } },
    '/blog': { redirect: { to: '/journal', statusCode: 301 } },
    '/blog/**': { redirect: { to: '/journal', statusCode: 301 } },
    '/favicon.ico': { redirect: { to: '/favicon/favicon.ico', statusCode: 301 } },

    // صفحات عمومی با محتوای نسبتاً ایستا
    '/about': { swr: 3600 },
    '/faq': { swr: 3600 },
    '/returns': { swr: 3600 },
    '/terms': { swr: 3600 },
    '/privacy': { swr: 3600 },
    '/size-guide': { swr: 3600 },
    '/fabric-standards': { swr: 3600 },
    '/careers': { swr: 1800 },
    '/journal': { swr: 600 },
    '/journal/**': { swr: 600 },

    // کش طولانی‌مدت بدون تغییر برای باندل‌ها و فونت‌های میزبانی‌شده
    '/_nuxt/**': { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
    '/fonts/**': { headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } },
    '/favicon/**': { headers: { 'Cache-Control': 'public, max-age=604800, stale-while-revalidate=86400' } },
    '/logo.jpg': { headers: { 'Cache-Control': 'public, max-age=2592000, stale-while-revalidate=86400' } },
    '/images/**': { headers: { 'Cache-Control': 'public, max-age=2592000, stale-while-revalidate=86400' } },
    '/uploads/**': { headers: { 'Cache-Control': 'public, max-age=2592000, stale-while-revalidate=86400' } },

    // مسیرهای خصوصی و تراکنشی بدون کش سروری یا مرورگر
    '/cart': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/checkout': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/checkout/**': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/account': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/account/**': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/dev/**': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/internal-ops-nexus': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    '/internal-ops-nexus/**': { ssr: false, robots: false, headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
  },

  // ۸. تگ‌های Head سند HTML (پیش‌بارگذاری وزن‌های اصلی فونت، متادیتا و RTL)
  app: {
    head: {
      htmlAttrs: { lang: 'fa', dir: 'rtl' },
      meta: [{ name: 'theme-color', content: '#FBF6F1' }],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon/favicon.ico' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon/favicon-16x16.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/favicon/apple-touch-icon.png' },
        { rel: 'manifest', href: '/favicon/site.webmanifest' },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/Vazirmatn-Regular.woff2',
          crossorigin: 'anonymous',
        },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/Vazirmatn-Medium.woff2',
          crossorigin: 'anonymous',
        },
        {
          rel: 'preload',
          as: 'font',
          type: 'font/woff2',
          href: '/fonts/Vazirmatn-Bold.woff2',
          crossorigin: 'anonymous',
        },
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
