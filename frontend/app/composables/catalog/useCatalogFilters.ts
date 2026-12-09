import type { ProductDivision, ProductCategory, ProductSeason } from '~/types/domain'
import { toast } from 'vue-sonner'

export interface FilterState {
  division: ProductDivision | null
  categories: ProductCategory[]
  sizes: string[]
  colors: string[]
  priceRange: [number, number]
  line?: 'move' | 'calm' | null
  brand?: string | null
  season?: ProductSeason | null
}

export interface DivisionOption {
  id: ProductDivision
  label: string
  count: number
}

export interface CategoryOption {
  slug: ProductCategory
  label: string
}

export interface ColorOption {
  name: string
  hex: string
  bgClass: string
  checkClass: string
}

export const AVAILABLE_DIVISIONS: DivisionOption[] = [
  { id: 'apparel', label: 'پوشاک', count: 16 },
  { id: 'accessories', label: 'اکسسوری', count: 8 },
]

export const APPAREL_CATEGORIES: CategoryOption[] = [
  { slug: 'shirts-blouses', label: 'پیراهن و شومیز' },
  { slug: 'knitwear', label: 'بافت و پلیور' },
  { slug: 'coats-jackets', label: 'پالتو و کاپشن' },
  { slug: 'pants', label: 'شلوار' },
  { slug: 'tops', label: 'تیشرت و تاپ' },
]

export const ACCESSORY_CATEGORIES: CategoryOption[] = [
  { slug: 'hair-accessories', label: 'اکسسوری مو (اسکرانچی و گیره)' },
  { slug: 'bandanas', label: 'دستمال سر' },
  { slug: 'scarves', label: 'اسکارف و شال' },
]

export const AVAILABLE_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'Free Size']

export const AVAILABLE_COLORS: ColorOption[] = [
  { name: 'مشکی موکا', hex: '#1C1917', bgClass: 'bg-ink', checkClass: 'text-white' },
  { name: 'سبز مریم‌گلی', hex: '#8DA399', bgClass: 'bg-sage', checkClass: 'text-ink' },
  { name: 'خاک رس', hex: '#C87D55', bgClass: 'bg-clay', checkClass: 'text-white' },
  { name: 'رز کراس', hex: '#B76E79', bgClass: 'bg-rose', checkClass: 'text-white' },
  { name: 'شنی نچرال', hex: '#D8CBB9', bgClass: 'bg-sand', checkClass: 'text-ink' },
  { name: 'عاجی روشن', hex: '#F5F2EB', bgClass: 'bg-paper border border-sand/80', checkClass: 'text-ink' },
]

export function getCategoryLabel(slug: string): string {
  try {
    const store = useTaxonomyStore()
    const foundInStore = store.categories.find(c => c.slug === slug)
    if (foundInStore) return foundInStore.name
  } catch {
    // Pinia not yet initialized or outside component setup
  }
  const all = [...APPAREL_CATEGORIES, ...ACCESSORY_CATEGORIES]
  const found = all.find(c => c.slug === slug)
  return found ? found.label : slug
}

export function countActiveFilters(
  state: FilterState,
  minPrice: number,
  maxPrice: number,
): number {
  let count = 0
  if (state.division) count++
  if (state.brand) count++
  if (state.season) count++
  if (state.line) count++
  count += state.categories.length
  count += state.sizes.length
  count += state.colors.length
  if (state.priceRange[0] > minPrice || state.priceRange[1] < maxPrice) {
    count++
  }
  return count
}

export function cloneFilterState(state: FilterState): FilterState {
  return {
    division: state.division,
    line: state.line,
    brand: state.brand,
    season: state.season ?? null,
    categories: [...state.categories],
    sizes: [...state.sizes],
    colors: [...state.colors],
    priceRange: [state.priceRange[0], state.priceRange[1]],
  }
}

export function areFiltersEqual(a: FilterState, b: FilterState): boolean {
  if (a.division !== b.division) return false
  if (a.line !== b.line) return false
  if (a.brand !== b.brand) return false
  if ((a.season ?? null) !== (b.season ?? null)) return false
  if (a.categories.length !== b.categories.length) return false
  if (!a.categories.every((c, i) => c === b.categories[i])) return false
  if (a.sizes.length !== b.sizes.length) return false
  if (!a.sizes.every((s, i) => s === b.sizes[i])) return false
  if (a.colors.length !== b.colors.length) return false
  if (!a.colors.every((c, i) => c === b.colors[i])) return false
  if (a.priceRange[0] !== b.priceRange[0] || a.priceRange[1] !== b.priceRange[1]) return false
  return true
}

export interface UseCatalogFiltersOptions {
  modelValue: Ref<FilterState>
  minPrice?: number
  maxPrice?: number
  onApply?: (filters: FilterState) => void
  onReset?: () => void
}

export function useCatalogFilters(options: UseCatalogFiltersOptions) {
  const {
    modelValue,
    minPrice = 300000,
    maxPrice = 5500000,
    onApply,
    onReset,
  } = options

  // حالت پیش‌نویس موقت فیلترها قبل از اعمال قطعی
  const draftFilters = ref<FilterState>(cloneFilterState(modelValue.value))

  // همگام‌سازی پیش‌نویس با تغییرات خارجی
  watch(
    modelValue,
    (newVal) => {
      if (!areFiltersEqual(draftFilters.value, newVal)) {
        draftFilters.value = cloneFilterState(newVal)
      }
    },
    { deep: true },
  )

  // تعداد فیلترهای فعال در حالت پیش‌نویس
  const draftActiveCount = computed(() =>
    countActiveFilters(draftFilters.value, minPrice, maxPrice),
  )

  // بررسی وجود تغییرات اعمال‌نشده بین پیش‌نویس و حالت فعال فعلی
  const hasUnappliedChanges = computed(() =>
    !areFiltersEqual(draftFilters.value, modelValue.value),
  )

  // ویرایشگرهای فیلدها در پیش‌نویس
  const setDivision = (val: ProductDivision | null) => {
    draftFilters.value.division = val
    if (val === 'apparel') {
      const accessorySlugs = new Set<string>(ACCESSORY_CATEGORIES.map(c => c.slug))
      draftFilters.value.categories = draftFilters.value.categories.filter(c => !accessorySlugs.has(c))
    } else if (val === 'accessories') {
      const apparelSlugs = new Set<string>(APPAREL_CATEGORIES.map(c => c.slug))
      draftFilters.value.categories = draftFilters.value.categories.filter(c => !apparelSlugs.has(c))
    }
  }

  const setCategories = (val: ProductCategory[]) => {
    draftFilters.value.categories = [...val]
  }

  const setSizes = (val: string[]) => {
    draftFilters.value.sizes = [...val]
  }

  const setColors = (val: string[]) => {
    draftFilters.value.colors = [...val]
  }

  const setPriceRange = (val: [number, number]) => {
    draftFilters.value.priceRange = [val[0], val[1]]
  }

  // متدهای حذف آیتم‌های تکی در پیش‌نویس
  const removeDivision = () => {
    draftFilters.value.division = null
  }

  const removeCategory = (slug: ProductCategory) => {
    draftFilters.value.categories = draftFilters.value.categories.filter(c => c !== slug)
  }

  const removeSize = (size: string) => {
    draftFilters.value.sizes = draftFilters.value.sizes.filter(s => s !== size)
  }

  const removeColor = (color: string) => {
    draftFilters.value.colors = draftFilters.value.colors.filter(c => c !== color)
  }

  const resetPrice = () => {
    draftFilters.value.priceRange = [minPrice, maxPrice]
  }

  // اعمال پیش‌نویس فیلترها (Commit Draft to Active)
  const applyFilters = () => {
    const committed = cloneFilterState(draftFilters.value)

    if (onApply) {
      onApply(committed)
    }

    if (import.meta.client) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const count = draftActiveCount.value
    if (count > 0) {
      toast.success(`${toFa(count)} فیلتر با موفقیت اعمال شد`)
    } else {
      toast.info('تمامی فیلترها پاک شدند')
    }
  }

  // بازنشانی کامل (Reset All)
  const resetAllFilters = () => {
    const emptyState: FilterState = {
      division: null,
      line: null,
      brand: null,
      season: null,
      categories: [],
      sizes: [],
      colors: [],
      priceRange: [minPrice, maxPrice],
    }
    draftFilters.value = cloneFilterState(emptyState)

    if (onReset) {
      onReset()
    } else if (onApply) {
      onApply(emptyState)
    }

    if (import.meta.client) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    toast.info('تمامی فیلترها بازنشانی شدند')
  }

  return {
    draftFilters,
    draftActiveCount,
    hasUnappliedChanges,
    setDivision,
    setCategories,
    setSizes,
    setColors,
    setPriceRange,
    removeDivision,
    removeCategory,
    removeSize,
    removeColor,
    resetPrice,
    applyFilters,
    resetAllFilters,
  }
}
