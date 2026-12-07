<!-- frontend/app/components/home/StoreJournalGrid.vue -->
<script setup lang="ts">
import {
  BookOpen,
  Clock,
  Calendar,
  ArrowLeft,
  Sparkles,
} from '@lucide/vue'
import type { JournalArticle } from '~/types/domain'
import { homeContent } from '~/data'

const { publishedArticles, fetchArticles } = useJournalArticles()

const { data: homeArticles } = await useAsyncData(
  'home-journal-articles',
  async () => {
    await fetchArticles(true)
    return publishedArticles.value.slice(0, 3)
  },
)

const articles = computed<JournalArticle[]>(() => {
  if (homeArticles.value) {
    return homeArticles.value
  }
  return publishedArticles.value.slice(0, 3)
})

const getCategoryColor = (category: string) => {
  switch (category) {
    case 'style-guide':
      return 'bg-rose/10 text-rose'
    case 'fabric-care':
      return 'bg-sage/10 text-sage'
    case 'drop-story':
      return 'bg-sand/80 text-ink'
    default:
      return 'bg-sand/70 text-ink'
  }
}
</script>

<template>
  <section class="container mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14">
    <div class="space-y-8 sm:space-y-10">
      <!-- هدر بخش ژورنال ادیتوریال با تیتر و پیوند آرشیو -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-sand/70 pb-5">
        <div class="space-y-1.5 text-start">
          <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose/10 text-rose text-xs font-bold">
            <BookOpen class="w-3.5 h-3.5" />
            <span>{{ homeContent.journalSection.badge }}</span>
          </div>
          <h2 class="text-2xl sm:text-3xl font-bold text-ink tracking-tight">
            {{ homeContent.journalSection.title }}
          </h2>
          <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-2xl">
            {{ homeContent.journalSection.description }}
          </p>
        </div>

        <NuxtLink
          to="/journal"
          class="text-xs sm:text-sm font-bold text-rose hover:text-ink transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <span>{{ homeContent.journalSection.viewAllLabel }}</span>
          <ArrowLeft class="w-4 h-4" />
        </NuxtLink>
      </div>

      <!-- شبکه ۳ ستونه کارت‌های ژورنال با طراحی ادیتوریال -->
      <div v-if="articles.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
        <article
          v-for="article in articles"
          :key="article.id"
          class="group rounded-3xl border border-sand/70 bg-white p-4 sm:p-5 shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col justify-between"
        >
          <div>
            <!-- تصویر شاخص مقاله با زوم روان هاور -->
            <NuxtLink :to="`/journal/${encodeURIComponent(article.slug)}`" class="block relative overflow-hidden rounded-2xl aspect-[16/10] bg-sand/30 mb-4">
              <img
                :src="article.coverImage"
                :alt="article.title"
                width="640"
                height="400"
                class="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                loading="lazy"
                decoding="async"
              >

              <!-- برچسب دسته‌بندی روی تصویر -->
              <span
                class="absolute top-3 end-3 px-3 py-1 rounded-full text-[11px] font-bold backdrop-blur-md shadow-2xs"
                :class="getCategoryColor(article.category)"
              >
                {{ article.categoryLabel }}
              </span>
            </NuxtLink>

            <!-- متادیتای تاریخ و زمان مطالعه -->
            <div class="flex items-center gap-3 text-[11px] text-muted-foreground mb-2.5">
              <div class="flex items-center gap-1">
                <Calendar class="w-3.5 h-3.5" />
                <span>{{ article.date }}</span>
              </div>
              <span class="w-1 h-1 rounded-full bg-sand" />
              <div class="flex items-center gap-1">
                <Clock class="w-3.5 h-3.5" />
                <span>{{ article.readTime }} مطالعه</span>
              </div>
            </div>

            <!-- عنوان مقاله -->
            <h3 class="text-base sm:text-lg font-bold text-ink group-hover:text-rose transition-colors leading-snug mb-2 text-start">
              <NuxtLink :to="`/journal/${encodeURIComponent(article.slug)}`">
                {{ article.title }}
              </NuxtLink>
            </h3>

            <!-- چکیده متن -->
            <p class="text-xs sm:text-sm text-muted-foreground leading-relaxed line-clamp-3 text-start">
              {{ article.excerpt }}
            </p>
          </div>

          <!-- دکمه ادامه مطالعه در انتهای کارت -->
          <div class="pt-4 mt-4 border-t border-sand/50 flex items-center justify-between">
            <span class="text-[11px] text-muted-foreground/80 flex items-center gap-1">
              <Sparkles class="w-3 h-3 text-rose" />
              <span>ادیتوریال کراس</span>
            </span>

            <NuxtLink
              :to="`/journal/${encodeURIComponent(article.slug)}`"
              class="text-xs font-bold text-ink group-hover:text-rose transition-colors inline-flex items-center gap-1"
            >
              <span>ادامه مطالعه</span>
              <ArrowLeft class="w-3.5 h-3.5 transition-transform duration-300 group-hover:-translate-x-1" />
            </NuxtLink>
          </div>
        </article>
      </div>

      <!-- وضعیت خالی در صورت نبود مقاله منتشرشده -->
      <div
        v-else
        class="rounded-3xl border border-sand/70 bg-white/70 p-10 text-center space-y-2.5"
        data-testid="home-journal-empty-state"
      >
        <div class="w-11 h-11 rounded-full bg-sand/50 text-ink/60 mx-auto flex items-center justify-center">
          <BookOpen class="w-5 h-5" />
        </div>
        <p class="text-sm font-bold text-ink">
          هنوز مقاله‌ای منتشر نشده است
        </p>
      </div>
    </div>
  </section>
</template>
