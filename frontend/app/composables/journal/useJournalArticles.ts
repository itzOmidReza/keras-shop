// frontend/app/composables/journal/useJournalArticles.ts
import { toast } from 'vue-sonner'
import type { JournalArticle } from '~/types/domain'
import { extractApiErrorMessage } from '~/utils/apiError'
import { journalPageContent } from '~/data'

export const JOURNAL_CATEGORIES = [
  { id: 'all', label: 'همه' },
  { id: 'style-guide', label: 'راهنمای استایل' },
  { id: 'fabric-care', label: 'نگهداری الیاف لوکس' },
  { id: 'drop-story', label: 'داستان دراپ و کالکشن' },
] as const

export type JournalCategoryTab = typeof JOURNAL_CATEGORIES[number]['id']

export const useJournalArticlesState = () =>
  useState<JournalArticle[]>('shared_journal_articles', () => [])

export const useJournalArticlesLoadedState = () =>
  useState<boolean>('shared_journal_articles_loaded', () => false)

export function useJournalArticles() {
  const sharedJournalArticles = useJournalArticlesState()
  const hasLoadedArticles = useJournalArticlesLoadedState()
  const isLoading = ref(false)
  const errorMessage = ref<string | null>(null)
  const activeCategory = ref<JournalCategoryTab>('all')
  const searchQuery = ref('')
  const newsletterEmail = ref('')

  const fetchArticles = async (force = false): Promise<JournalArticle[]> => {
    if (hasLoadedArticles.value && !force) {
      return sharedJournalArticles.value
    }

    isLoading.value = true
    errorMessage.value = null
    try {
      const data = await $fetch<JournalArticle[]>('/api/articles')
      sharedJournalArticles.value = Array.isArray(data) ? data : []
      hasLoadedArticles.value = true
    } catch (err: unknown) {
      errorMessage.value = extractApiErrorMessage(err, 'خطا در دریافت مقالات ژورنال')
    } finally {
      isLoading.value = false
    }

    return sharedJournalArticles.value
  }

  // فقط مقالات منتشر شده برای ویترین
  const publishedArticles = computed(() => {
    return sharedJournalArticles.value.filter(article => article.status === 'published')
  })

  // مقاله ویژه سرتیتر کاور مجله (اولین مقاله با بج featured یا اولین مقاله منتشر شده)
  const featuredArticle = computed(() => {
    return (
      publishedArticles.value.find(article => article.featured) ||
      publishedArticles.value[0] ||
      null
    )
  })

  // لیست مقالات فیلتر شده بر اساس دسته‌بندی و جست‌وجو
  const filteredArticles = computed(() => {
    let result = publishedArticles.value

    if (activeCategory.value !== 'all') {
      result = result.filter(article => article.category === activeCategory.value)
    }

    if (searchQuery.value.trim()) {
      const q = searchQuery.value.trim().toLowerCase()
      result = result.filter(
        article =>
          article.title.toLowerCase().includes(q) ||
          article.excerpt.toLowerCase().includes(q) ||
          article.author.name.toLowerCase().includes(q) ||
          article.categoryLabel.toLowerCase().includes(q),
      )
    }

    return result
  })

  const getArticleBySlug = (slug: string): JournalArticle | undefined => {
    return sharedJournalArticles.value.find(article => article.slug === slug)
  }

  const fetchArticleBySlug = async (slug: string): Promise<JournalArticle | null> => {
    const cached = sharedJournalArticles.value.find(a => a.slug === slug && a.status === 'published')
    if (cached && cached.sections && cached.sections.length > 0 && cached.linkedProducts !== undefined) {
      return cached
    }

    try {
      const article = await $fetch<JournalArticle>(`/api/articles/${encodeURIComponent(slug)}`)
      if (article) {
        const idx = sharedJournalArticles.value.findIndex(
          a => a.slug === slug || String(a.id) === String(article.id),
        )
        if (idx !== -1) {
          sharedJournalArticles.value[idx] = article
        } else {
          sharedJournalArticles.value.push(article)
        }
        return article
      }
    } catch (err) {
      console.error(`Failed to fetch article ${slug} from API:`, err)
    }
    return cached || null
  }

  const handleSubscribe = () => {
    const email = newsletterEmail.value.trim()
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!email) {
      toast.error('لطفاً آدرس ایمیل خود را وارد نمایید.')
      return
    }

    if (!emailRegex.test(email)) {
      toast.error('فرمت آدرس ایمیل وارد شده معتبر نمی‌باشد.')
      return
    }

    toast.success(journalPageContent.digestRibbon.subscribeSuccess)
    newsletterEmail.value = ''
  }

  return {
    articles: sharedJournalArticles,
    publishedArticles,
    featuredArticle,
    isLoading,
    errorMessage,
    activeCategory,
    searchQuery,
    newsletterEmail,
    filteredArticles,
    fetchArticles,
    fetchArticleBySlug,
    getArticleBySlug,
    handleSubscribe,
  }
}
