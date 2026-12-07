// frontend/app/composables/admin/useAdminArticles.ts
import { toast } from 'vue-sonner'
import { useJournalArticlesState } from '~/composables/journal/useJournalArticles'
import { extractApiErrorMessage } from '~/utils/apiError'
import type { JournalArticle, ArticleCategory, ArticleSection, LinkedGarment } from '~/types/domain'

export const ADMIN_ARTICLE_CATEGORIES: { id: ArticleCategory; label: string }[] = [
  { id: 'style-guide', label: 'راهنمای استایل' },
  { id: 'fabric-care', label: 'نگهداری الیاف لوکس' },
  { id: 'drop-story', label: 'داستان دراپ و کالکشن' },
]

export const PRESET_ARTICLE_COVERS = [
  {
    title: 'استایل ادیتوریال پاییز',
    url: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'بافت لوکس و کشمیر',
    url: 'https://images.unsplash.com/photo-1576566588028-4147f3842f27?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'آتلیه و طراحی لباس',
    url: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'اکسسوری و ابریشم',
    url: 'https://images.unsplash.com/photo-1606760227091-3dd870d97f1d?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'ورزش و ریکاوری آرامش',
    url: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1200&q=80',
  },
  {
    title: 'کمد کپسولی مینیمال',
    url: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=80',
  },
]

const pendingArticlesFetchMap = new WeakMap<object, Promise<void>>()

export function useAdminArticles() {
  const nuxtApp = useNuxtApp()
  const authStore = useAuthStore()
  const sharedJournalArticles = useJournalArticlesState()
  const hasFetchedAdminAll = useState<boolean>('admin_articles_fetched_all', () => false)
  const searchQuery = useState<string>('admin_articles_search', () => '')
  const selectedCategory = useState<string>('admin_articles_category', () => 'all')
  const selectedStatus = useState<'all' | 'published' | 'draft'>('admin_articles_status', () => 'all')

  const fetchArticles = async (force = false) => {
    if (hasFetchedAdminAll.value && sharedJournalArticles.value.length > 0 && !force) return
    const existingFetch = pendingArticlesFetchMap.get(nuxtApp)
    if (existingFetch && !force) return existingFetch

    const fetchPromise = (async () => {
      try {
        const data = await $fetch<JournalArticle[]>('/api/articles', {
          params: { status: 'all' },
          headers: authStore.getAuthHeaders(),
        })
        if (Array.isArray(data)) {
          sharedJournalArticles.value = data
          hasFetchedAdminAll.value = true
        }
      } catch (err) {
        console.error('Failed to fetch admin articles from API:', err)
        toast.error(extractApiErrorMessage(err, 'خطا در دریافت لیست مقالات.'))
      }
    })()

    pendingArticlesFetchMap.set(nuxtApp, fetchPromise)
    return fetchPromise.finally(() => {
      if (pendingArticlesFetchMap.get(nuxtApp) === fetchPromise) {
        pendingArticlesFetchMap.delete(nuxtApp)
      }
    })
  }

  const filteredArticles = computed(() => {
    let result = sharedJournalArticles.value

    if (selectedCategory.value !== 'all') {
      result = result.filter(a => a.category === selectedCategory.value)
    }

    if (selectedStatus.value !== 'all') {
      result = result.filter(a => a.status === selectedStatus.value)
    }

    if (searchQuery.value.trim()) {
      const q = searchQuery.value.trim().toLowerCase()
      result = result.filter(
        a =>
          a.title.toLowerCase().includes(q) ||
          a.excerpt.toLowerCase().includes(q) ||
          a.author.name.toLowerCase().includes(q) ||
          a.categoryLabel.toLowerCase().includes(q),
      )
    }

    return result
  })

  const stats = computed(() => {
    const all = sharedJournalArticles.value
    return {
      total: all.length,
      published: all.filter(a => a.status === 'published').length,
      drafts: all.filter(a => a.status === 'draft').length,
    }
  })

  const getArticleById = (id: number | string): JournalArticle | undefined => {
    return sharedJournalArticles.value.find(a => String(a.id) === String(id))
  }

  const getArticleBySlug = (slug: string): JournalArticle | undefined => {
    return sharedJournalArticles.value.find(a => a.slug === slug)
  }

  const createArticle = async (payload: {
    title: string
    slug?: string
    category: ArticleCategory
    authorName: string
    authorRole?: string
    readTimeMinutes?: number
    coverImage: string
    excerpt: string
    content: string
    pullQuote?: string
    sections?: ArticleSection[]
    status: 'published' | 'draft'
    linkedProducts?: LinkedGarment[]
  }): Promise<JournalArticle> => {
    try {
      const created = await $fetch<JournalArticle>('/api/articles', {
        method: 'POST',
        headers: authStore.getAuthHeaders(),
        body: payload,
      })
      sharedJournalArticles.value.unshift(created)
      refreshNuxtData(['home-journal-articles', 'journal-articles-list'])
      toast.success(
        payload.status === 'published'
          ? 'مقاله با موفقیت در پایگاه داده منتشر شد.'
          : 'پیش‌نویس مقاله با موفقیت ذخیره گردید.',
      )
      return created
    } catch (err) {
      console.error('Failed to create article:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در ثبت مقاله در سرور.'))
      throw err
    }
  }

  const updateArticle = async (
    id: number | string,
    payload: {
      title?: string
      slug?: string
      category?: ArticleCategory
      authorName?: string
      authorRole?: string
      readTimeMinutes?: number
      coverImage?: string
      excerpt?: string
      content?: string
      pullQuote?: string
      sections?: ArticleSection[]
      status?: 'published' | 'draft'
      linkedProducts?: LinkedGarment[]
    },
  ): Promise<boolean> => {
    try {
      const updated = await $fetch<JournalArticle>(`/api/articles/${id}`, {
        method: 'PUT',
        headers: authStore.getAuthHeaders(),
        body: payload,
      })
      const index = sharedJournalArticles.value.findIndex(a => String(a.id) === String(id))
      if (index !== -1) {
        sharedJournalArticles.value[index] = updated
      }
      refreshNuxtData(['home-journal-articles', 'journal-articles-list'])
      toast.success('تغییرات مقاله با موفقیت ذخیره شد.')
      return true
    } catch (err) {
      console.error('Failed to update article:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در ذخیره‌سازی تغییرات مقاله.'))
      return false
    }
  }

  const deleteArticle = async (id: number | string): Promise<boolean> => {
    try {
      await $fetch(`/api/articles/${id}`, {
        method: 'DELETE',
        headers: authStore.getAuthHeaders(),
      })
      const index = sharedJournalArticles.value.findIndex(a => String(a.id) === String(id))
      if (index !== -1) {
        const deleted = sharedJournalArticles.value.splice(index, 1)[0]
        if (deleted) {
          toast.success(`مقاله «${deleted.title}» با موفقیت حذف شد.`)
        }
      }
      refreshNuxtData(['home-journal-articles', 'journal-articles-list'])
      return true
    } catch (err) {
      console.error('Failed to delete article:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در حذف مقاله.'))
      return false
    }
  }

  const togglePublishStatus = async (id: number | string): Promise<boolean> => {
    const article = sharedJournalArticles.value.find(a => String(a.id) === String(id))
    if (!article) return false

    const nextStatus = article.status === 'published' ? 'draft' : 'published'
    try {
      await $fetch(`/api/articles/${id}`, {
        method: 'PUT',
        headers: authStore.getAuthHeaders(),
        body: { status: nextStatus },
      })
      article.status = nextStatus
      refreshNuxtData(['home-journal-articles', 'journal-articles-list'])
      toast.success(
        article.status === 'published'
          ? `مقاله «${article.title}» منتشر شد.`
          : `مقاله «${article.title}» به پیش‌نویس منتقل شد.`,
      )
      return true
    } catch (err) {
      console.error('Failed to toggle article status:', err)
      toast.error(extractApiErrorMessage(err, 'خطا در تغییر وضعیت انتشار مقاله.'))
      return false
    }
  }

  return {
    articles: sharedJournalArticles,
    searchQuery,
    selectedCategory,
    selectedStatus,
    filteredArticles,
    stats,
    fetchArticles,
    getArticleById,
    getArticleBySlug,
    createArticle,
    updateArticle,
    deleteArticle,
    togglePublishStatus,
    presetCovers: PRESET_ARTICLE_COVERS,
  }
}
