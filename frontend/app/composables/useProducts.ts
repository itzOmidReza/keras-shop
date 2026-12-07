// app/composables/useProducts.ts
import type {
  ProductDetail,
  ProductListItem,
  ProductReviewsResponse,
  ProductFilters,
} from '~/types/domain';

export type { ProductFilters };

export function useProducts() {
  const loading = ref(false);
  const error = ref<Error | null>(null);

  /**
   * دریافت لیست محصولات بر اساس فیلترها و مرتب‌سازی از سرویس بک‌اند
   */
  async function getProducts(
    filters?: ProductFilters,
  ): Promise<ProductListItem[]> {
    loading.value = true;
    error.value = null;

    try {
      const data = await $fetch<ProductListItem[]>('/api/products', {
        query: filters,
      });
      return data || [];
    } catch (err) {
      error.value = err instanceof Error ? err : new Error(String(err));
      return [];
    } finally {
      loading.value = false;
    }
  }

  /**
   * دریافت جزئیات کامل یک محصول بر اساس شناسه متنی (slug)
   */
  async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
    loading.value = true;
    error.value = null;

    try {
      const data = await $fetch<ProductDetail>(`/api/products/${encodeURIComponent(slug)}`);
      return data;
    } catch (err: unknown) {
      const fetchError = err as { statusCode?: number };
      if (fetchError?.statusCode === 404) {
        return null;
      }
      error.value = err instanceof Error ? err : new Error(String(err));
      return null;
    } finally {
      loading.value = false;
    }
  }

  /**
   * دریافت دیدگاه‌ها و خلاصه امتیازات محصول
   */
  async function getProductReviews(
    slug: string,
  ): Promise<ProductReviewsResponse | null> {
    try {
      const data = await $fetch<ProductReviewsResponse>(
        `/api/products/${encodeURIComponent(slug)}/reviews`,
      );
      return data;
    } catch (err) {
      error.value = err instanceof Error ? err : new Error(String(err));
      return null;
    }
  }

  /**
   * دریافت محصولات مرتبط و پیشنهادی
   */
  async function getRelatedProducts(slug: string): Promise<ProductListItem[]> {
    try {
      const data = await $fetch<ProductListItem[]>(
        `/api/products/${encodeURIComponent(slug)}/related`,
      );
      return data || [];
    } catch (err) {
      error.value = err instanceof Error ? err : new Error(String(err));
      return [];
    }
  }

  return {
    loading: readonly(loading),
    error: readonly(error),
    getProducts,
    getProductBySlug,
    getProductReviews,
    getRelatedProducts,
  };
}
