'use client';

import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useCategories } from '@/hooks/useCategories';
import { errorMessage, useToast } from '@/hooks/useToast';
import { usePendingIds } from '@/hooks/usePendingAction';
import { QueryError } from '@/components/common/QueryError';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Plus, MoreHorizontal, Edit, Trash2, Info, Tag } from 'lucide-react';
import { EditCategoryDialog } from '@/components/common/EditCategoryDialog';
import { AddCategoryDialog } from '@/components/common/AddCategoryDialog';

interface Category {
  id: string;
  name: string;
  emoji: string;
  color?: string; // Keep for backward compatibility
  created: string;
  usage: string;
  transactionCount: number;
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

// Emoji to color mapping for backward compatibility
const emojiToColorMap: Record<string, string> = {
  '🍽️': '#FF6B6B', // Food & Dining - Red
  '🚗': '#4ECDC4', // Transportation - Teal
  '💡': '#FFD93D', // Bills & Utilities - Yellow
  '🛍️': '#6BCF7F', // Shopping - Green
  '🎬': '#4D96FF', // Entertainment - Blue
  '🏥': '#FF6B9D', // Healthcare - Pink
  '📚': '#C44569', // Education - Purple
  '💰': '#F8B500', // Finance - Orange
  '🏠': '#54A0FF', // Home - Light Blue
  '✈️': '#5F27CD', // Travel - Dark Purple
  '🎯': '#FF9F43', // Goals - Orange
  '📂': '#8395A7', // Other - Gray
  '💳': '#3867D6', // Credit Card - Blue
  '⛽': '#20BF6B', // Gas - Green
  '📱': '#FF9FF3', // Technology - Pink
};

// Get color from emoji
const getColorFromEmoji = (emoji: string): string => {
  return emojiToColorMap[emoji] || '#3B82F6'; // Default blue
};

// Mapping function to convert API data to UI format
const mapApiCategoryToUI = (apiCategory: any): Category => {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];

    const month = monthNames[date.getMonth()];
    const day = date.getDate().toString().padStart(2, '0');
    const year = date.getFullYear();

    return `${month}-${day}-${year}`;
  };

  return {
    id: apiCategory.id,
    name: apiCategory.name,
    emoji: apiCategory.emoji || '📂', // Use emoji directly from API, fallback to default
    color: apiCategory.color, // Keep color for backward compatibility if needed
    created: formatDate(apiCategory.createdAt || new Date().toISOString()),
    usage: 'Not used', // Will be updated when we have transaction integration
    transactionCount: 0, // Will be updated when we have transaction integration
    userId: apiCategory.userId,
    createdAt: apiCategory.createdAt,
    updatedAt: apiCategory.updatedAt,
  };
};

export default function CategoriesPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  // Use our categories hook for API integration
  const {
    categories: apiCategories,
    loading,
    loadError,
    isCreating,
    isUpdating,
    createCategory,
    updateCategory,
    deleteCategory,
    refreshCategories,
  } = useCategories();
  const rowActions = usePendingIds();

  // Convert API categories to UI format
  const categories = apiCategories.map(mapApiCategoryToUI);

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Pagination logic
  const totalPages = Math.ceil(categories.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const currentCategories = categories.slice(startIndex, endIndex);

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const handleEditCategory = (category: Category) => {
    setEditingCategory(category);
    setIsEditDialogOpen(true);
  };

  const handleDeleteCategory = (categoryId: string) =>
    rowActions.run(categoryId, async () => {
      try {
        await deleteCategory(categoryId);
        toast({ title: 'Category deleted' });
      } catch (err) {
        toast({
          title: 'Failed to delete category',
          description: errorMessage(err, 'Please try again.'),
          variant: 'destructive',
        });
      }
    });

  const handleSaveCategory = async (
    id: string,
    name: string,
    emoji: string
  ) => {
    try {
      await updateCategory(id, {
        name,
        emoji,
        color: getColorFromEmoji(emoji), // Add color for backward compatibility
      });
      toast({ title: 'Category updated' });
    } catch (err) {
      toast({
        title: 'Failed to update category',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
      throw err;
    }
  };

  const handleAddCategory = async (name: string, emoji: string) => {
    try {
      await createCategory({
        name,
        emoji,
        color: getColorFromEmoji(emoji), // Add color for backward compatibility
      });
      toast({ title: 'Category created' });
    } catch (err) {
      toast({
        title: 'Failed to create category',
        description: errorMessage(err, 'Please try again.'),
        variant: 'destructive',
      });
      throw err;
    }
  };

  const ActionDropdown = ({ category }: { category: Category }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={rowActions.isPending(category.id)}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Category actions"
          loading={rowActions.isPending(category.id)}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem
          onClick={() => handleEditCategory(category)}
          className="cursor-pointer"
        >
          <Edit className="h-4 w-4 mr-2" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => handleDeleteCategory(category.id)}
          className="cursor-pointer text-red-600 focus:text-red-600"
          disabled={category.transactionCount > 0}
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="mx-auto w-full max-w-7xl p-4 md:p-6 space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-lg md:text-xl font-semibold text-foreground">
            Hello, {user?.name || 'Demo User'} 👋
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your spending categories
          </p>
        </div>
        <Button
          className="w-full sm:w-auto"
          onClick={() => setIsAddDialogOpen(true)}
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Category
        </Button>
      </div>

      {/* Categories Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Tag className="h-5 w-5" />
            All Categories
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-lg border">
            {/* Table Header */}
            <div className="hidden md:grid grid-cols-12 gap-4 p-4 bg-muted/50 border-b font-medium text-sm">
              <div className="col-span-5">Name</div>
              <div className="col-span-2">Created</div>
              <div className="col-span-3">Usage</div>
              <div className="col-span-2 text-right">Actions</div>
            </div>

            {/* Table Body */}
            <div className="divide-y">
              {loading ? (
                Array.from({ length: 5 }, (_, i) => (
                  <div
                    key={i}
                    aria-busy="true"
                    className="flex items-center gap-3 p-3 md:p-4"
                  >
                    <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-1/3" />
                      <Skeleton className="h-3 w-1/4 md:hidden" />
                    </div>
                    <Skeleton className="h-8 w-8" />
                  </div>
                ))
              ) : loadError ? (
                <div className="p-3 md:p-4">
                  <QueryError message={loadError} onRetry={refreshCategories} />
                </div>
              ) : currentCategories.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-muted-foreground">No categories found</p>
                  <Button
                    onClick={() => setIsAddDialogOpen(true)}
                    className="mt-2"
                    size="sm"
                  >
                    Create your first category
                  </Button>
                </div>
              ) : (
                currentCategories.map((category) => (
                  <div
                    key={category.id}
                    aria-busy={rowActions.isPending(category.id) || undefined}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-3 pl-3 pr-1 items-center hover:bg-accent/50 md:grid-cols-12 md:gap-4 md:p-4 transition-opacity ${rowActions.isPending(category.id) ? 'opacity-60' : ''}`}
                  >
                    {/* Name with Emoji (+ meta line on mobile) */}
                    <div className="flex min-w-0 items-center gap-3 md:col-span-5">
                      <span className="text-lg shrink-0">{category.emoji}</span>
                      <div className="min-w-0">
                        <span className="block truncate font-medium md:whitespace-normal">
                          {category.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground md:hidden">
                          {category.usage} · {category.created}
                        </span>
                      </div>
                    </div>

                    {/* Created Date */}
                    <div className="hidden md:block col-span-2 text-sm text-muted-foreground">
                      {category.created}
                    </div>

                    {/* Usage */}
                    <div className="hidden md:block col-span-3">
                      <span
                        className={`text-sm ${
                          category.transactionCount > 0
                            ? 'text-green-600 font-medium'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {category.usage}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end md:col-span-2">
                      <ActionDropdown category={category} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pagination */}
          {!loading && totalPages > 1 && (
            <div className="flex flex-col gap-3 mt-4 pt-4 border-t sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-muted-foreground text-center sm:text-left">
                Showing {startIndex + 1} to{' '}
                {Math.min(endIndex, categories.length)} of {categories.length}{' '}
                categories
              </div>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToPage(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  Previous
                </Button>
                <span className="text-sm font-medium">
                  Page {currentPage} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => goToPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Information Card */}
      <Card className="bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="h-5 w-5 bg-blue-600 dark:bg-blue-500 rounded-full flex items-center justify-center shrink-0 mt-0.5">
              <Info className="h-3 w-3 text-white" />
            </div>
            <div>
              <h3 className="font-medium text-blue-900 dark:text-blue-300 mb-1">
                About Categories
              </h3>
              <p className="text-sm text-blue-700 dark:text-blue-300/90">
                Categories help you organize and track your spending.
                They&apos;re used in budgets, transactions, and reports. You can
                edit or delete categories at any time.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit Category Dialog */}
      <EditCategoryDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        category={editingCategory}
        onSave={handleSaveCategory}
        isLoading={isUpdating}
      />

      {/* Add Category Dialog */}
      <AddCategoryDialog
        open={isAddDialogOpen}
        onOpenChange={setIsAddDialogOpen}
        onAdd={handleAddCategory}
        isLoading={isCreating}
      />
    </div>
  );
}
