/**
 * Categories Hook - Comprehensive state management for category operations
 * Provides clean interface for components to interact with categories
 */

import { useCallback, useEffect, useState } from 'react';
import useSWR from 'swr';
import { CategoriesService } from '../lib/categories-service';
import type {
  Category,
  CreateCategoryRequest,
  UpdateCategoryRequest,
  CategoryFilters,
} from '../types/categories';

// Hook interface
export interface UseCategoriesReturn {
  // State
  categories: Category[];
  loading: boolean;
  error: string | null;
  /** Set only when the first load failed (there is no data to show) */
  loadError: string | null;
  isCreating: boolean;
  isUpdating: boolean;
  isDeleting: boolean;

  // Actions
  fetchCategories: (filters?: CategoryFilters) => Promise<void>;
  createCategory: (payload: CreateCategoryRequest) => Promise<Category>;
  updateCategory: (
    id: string,
    payload: UpdateCategoryRequest
  ) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  refreshCategories: () => Promise<void>;
  resetError: () => void;

  // Utilities
  getCategoryById: (id: string) => Category | undefined;
  isCategoryNameUnique: (name: string, excludeId?: string) => boolean;
}

// Stable "no data yet" value, so effects depending on it don't re-fire.
const NO_CATEGORIES: Category[] = [];

/**
 * Main categories hook
 */
export function useCategories(autoFetch: boolean = true): UseCategoriesReturn {
  const {
    data,
    error: fetchError,
    isLoading: swrLoading,
    mutate,
  } = useSWR<Category[]>(
    'categories',
    () => CategoriesService.getCategories(),
    // Only force-disable the mount fetch when autoFetch is off. Leaving
    // this `undefined` (rather than `true`) when autoFetch is on lets SWR
    // apply its normal dedupingInterval check instead of unconditionally
    // refetching on every remount.
    autoFetch ? undefined : { revalidateOnMount: false }
  );
  const categories = data ?? NO_CATEGORIES;
  // "Loading" means "no data to show yet", not "a request is running": a
  // background revalidation must not swap real data back to a skeleton.
  const isLoading = autoFetch
    ? data === undefined && !fetchError
    : swrLoading;

  // Mirrors the old reducer's `error` field: cleared whenever a fetch
  // starts, set from whichever action (auto-fetch or a mutation) most
  // recently failed. Kept as local state (rather than deriving directly
  // from SWR's `error`) so resetError() can dismiss it without needing an
  // actual revalidation to happen first.
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (isLoading) {
      setError(null);
    } else {
      setError(
        fetchError
          ? fetchError instanceof Error
            ? fetchError.message
            : 'Failed to fetch categories'
          : null
      );
    }
  }, [isLoading, fetchError]);

  const fetchCategories = useCallback(
    async (filters?: CategoryFilters) => {
      try {
        const result = await CategoriesService.getCategories(filters);
        await mutate(result, { revalidate: false });
        setError(null);
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to fetch categories';
        setError(errorMessage);
      }
    },
    [mutate]
  );

  const createCategory = useCallback(
    async (payload: CreateCategoryRequest): Promise<Category> => {
      setIsCreating(true);
      setError(null);
      try {
        const newCategory = await CategoriesService.createCategory(payload);
        await mutate((prev = []) => [...prev, newCategory], {
          revalidate: false,
        });
        return newCategory;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to create category';
        setError(errorMessage);
        throw err;
      } finally {
        setIsCreating(false);
      }
    },
    [mutate]
  );

  const updateCategory = useCallback(
    async (id: string, payload: UpdateCategoryRequest): Promise<Category> => {
      setIsUpdating(true);
      setError(null);
      try {
        const updatedCategory = await CategoriesService.updateCategory(
          id,
          payload
        );
        await mutate(
          (prev = []) =>
            prev.map((category) =>
              category.id === updatedCategory.id ? updatedCategory : category
            ),
          { revalidate: false }
        );
        return updatedCategory;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to update category';
        setError(errorMessage);
        throw err;
      } finally {
        setIsUpdating(false);
      }
    },
    [mutate]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<void> => {
      setIsDeleting(true);
      setError(null);
      try {
        await CategoriesService.deleteCategory(id);
        await mutate((prev = []) => prev.filter((category) => category.id !== id), {
          revalidate: false,
        });
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to delete category';
        setError(errorMessage);
        throw err;
      } finally {
        setIsDeleting(false);
      }
    },
    [mutate]
  );

  const refreshCategories = useCallback(async () => {
    await mutate();
  }, [mutate]);

  const resetError = useCallback(() => {
    setError(null);
  }, []);

  const getCategoryById = useCallback(
    (id: string): Category | undefined => {
      return categories.find((category) => category.id === id);
    },
    [categories]
  );

  const isCategoryNameUnique = useCallback(
    (name: string, excludeId?: string): boolean => {
      return CategoriesService.isNameUnique(name, categories, excludeId);
    },
    [categories]
  );

  return {
    // State
    categories,
    loading: isLoading,
    error,
    loadError:
      data === undefined && fetchError
        ? fetchError instanceof Error
          ? fetchError.message
          : 'Failed to fetch categories'
        : null,
    isCreating,
    isUpdating,
    isDeleting,

    // Actions
    fetchCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    refreshCategories,
    resetError,

    // Utilities
    getCategoryById,
    isCategoryNameUnique,
  };
}

/**
 * Hook for single category operations
 */
export function useCategory(id: string) {
  const [category, setCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCategory = useCallback(async () => {
    if (!id) return;

    setLoading(true);
    setError(null);

    try {
      const fetchedCategory = await CategoriesService.getCategory(id);
      setCategory(fetchedCategory);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to fetch category';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchCategory();
  }, [fetchCategory]);

  return {
    category,
    loading,
    error,
    refetch: fetchCategory,
  };
}
