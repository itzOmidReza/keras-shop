<!-- frontend/app/pages/faq.vue -->
<script setup lang="ts">
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '~/components/ui/accordion'
import {
  HelpCircle,
  Truck,
  Ruler,
  RotateCcw,
  Sparkles,
  Search,
  MessageCircle,
  ArrowLeft,
} from '@lucide/vue'
import { faqPageContent, siteConfig } from '~/data'

useHead({
  link: [
    {
      rel: 'canonical',
      href: `${siteConfig.url}/faq`,
    },
  ],
})

useSeoMeta({
  title: faqPageContent.seo.title,
  description: faqPageContent.seo.description,
  ogTitle: faqPageContent.seo.title,
  ogDescription: faqPageContent.seo.description,
  ogLocale: 'fa_IR',
  ogSiteName: siteConfig.seo.siteName,
})

type FaqCategory = 'all' | 'shipping' | 'sizing' | 'returns' | 'care'

const activeCategory = ref<FaqCategory>('all')
const searchQuery = ref('')

const categories = [
  { id: 'all' as FaqCategory, label: 'همه پرسش‌ها', icon: Sparkles },
  { id: 'shipping' as FaqCategory, label: 'ارسال و تحویل', icon: Truck },
  { id: 'sizing' as FaqCategory, label: 'سایزبندی و تناسب', icon: Ruler },
  { id: 'returns' as FaqCategory, label: 'تعویض و مرجوعی', icon: RotateCcw },
  { id: 'care' as FaqCategory, label: 'شست‌وشو و نگهداری', icon: HelpCircle },
]

const faqs = faqPageContent.faqs

const filteredFaqs = computed(() => {
  return faqs.filter((item) => {
    const matchCategory = activeCategory.value === 'all' || item.category === activeCategory.value
    const matchSearch =
      !searchQuery.value.trim() ||
      item.question.includes(searchQuery.value.trim()) ||
      item.answer.includes(searchQuery.value.trim())
    return matchCategory && matchSearch
  })
})
</script>

<template>
  <div class="min-h-screen bg-paper text-ink pb-20">
    <!-- هدر صفحه -->
    <section class="border-b border-sand/60 bg-sand/20 py-16 sm:py-20">
      <div class="container mx-auto px-4 max-w-4xl text-center space-y-4">
        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold">
          <HelpCircle class="w-3.5 h-3.5" />
          <span>{{ faqPageContent.hero.badge }}</span>
        </div>

        <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-ink">
          {{ faqPageContent.hero.title }}
        </h1>

        <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-xl mx-auto">
          {{ faqPageContent.hero.subtitle }}
        </p>

        <!-- باکس جست‌وجو در سوالات -->
        <div class="pt-4 max-w-md mx-auto">
          <div class="relative">
            <div class="absolute inset-s-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
              <Search class="w-4 h-4" />
            </div>
            <input
              v-model="searchQuery"
              type="text"
              placeholder="جست‌وجو در سوالات متداول..."
              class="w-full h-12 rounded-2xl border border-sand bg-white ps-10 pe-4 text-xs text-ink placeholder:text-muted-foreground focus:border-rose focus:ring-1 focus:ring-rose focus:outline-none shadow-2xs transition-all"
            >
          </div>
        </div>
      </div>
    </section>

    <!-- تب‌های دسته‌بندی موضوعی -->
    <section class="container mx-auto px-4 max-w-4xl pt-8 pb-4">
      <div class="flex items-center gap-2 overflow-x-auto pb-2 justify-start sm:justify-center">
        <button
          v-for="cat in categories"
          :key="cat.id"
          type="button"
          class="h-10 px-4 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer"
          :class="activeCategory === cat.id ? 'bg-rose text-white shadow-xs' : 'bg-white border border-sand text-muted-foreground hover:text-ink'"
          @click="activeCategory = cat.id"
        >
          <component :is="cat.icon" class="w-3.5 h-3.5" />
          <span>{{ cat.label }}</span>
        </button>
      </div>
    </section>

    <!-- بدنه آکاردئون پرسش‌ها -->
    <section class="container mx-auto px-4 max-w-3xl py-6">
      <div v-if="filteredFaqs.length > 0">
        <Accordion type="single" collapsible class="w-full space-y-3">
          <AccordionItem
            v-for="faq in filteredFaqs"
            :key="faq.id"
            :value="faq.id"
            class="rounded-2xl border border-sand bg-white px-5 shadow-2xs"
          >
            <AccordionTrigger class="text-xs sm:text-sm font-bold text-ink hover:text-rose py-4 hover:no-underline text-start">
              {{ faq.question }}
            </AccordionTrigger>
            <AccordionContent class="text-xs text-muted-foreground leading-relaxed pb-4 pt-1 border-t border-sand/40">
              {{ faq.answer }}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>

      <div v-else class="rounded-3xl border border-sand bg-white p-12 text-center space-y-3">
        <HelpCircle class="w-10 h-10 text-sand mx-auto" />
        <h3 class="text-sm font-bold text-ink">{{ faqPageContent.emptyState.title }}</h3>
        <p class="text-xs text-muted-foreground">{{ faqPageContent.emptyState.description }}</p>
        <button
          type="button"
          class="text-xs font-bold text-rose hover:underline pt-1 cursor-pointer"
          @click="searchQuery = ''; activeCategory = 'all'"
        >
          مشاهده تمام پرسش‌ها
        </button>
      </div>
    </section>

    <!-- کارت تماس کانسیرژ در صورت نیافتن پاسخ -->
    <section class="container mx-auto px-4 max-w-3xl pt-8">
      <div class="rounded-3xl border border-sand bg-sand/30 p-8 sm:p-10 flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-start">
        <div class="space-y-1.5">
          <div class="flex items-center gap-2 justify-center sm:justify-start text-ink">
            <MessageCircle class="w-5 h-5 text-rose" />
            <h3 class="text-base font-bold">{{ faqPageContent.supportCta.heading }}</h3>
          </div>
          <p class="text-xs text-muted-foreground leading-relaxed max-w-md">
            {{ faqPageContent.supportCta.description }}
          </p>
        </div>

        <NuxtLink
          to="/contact"
          class="shrink-0 inline-flex items-center gap-2 rounded-xl bg-rose px-6 py-3 text-xs font-bold text-white hover:bg-rose/90 shadow-xs transition-colors cursor-pointer"
        >
          <span>{{ faqPageContent.supportCta.buttonLabel }}</span>
          <ArrowLeft class="w-3.5 h-3.5" />
        </NuxtLink>
      </div>
    </section>
  </div>
</template>
