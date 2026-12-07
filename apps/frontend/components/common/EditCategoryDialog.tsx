'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { usePendingAction } from '@/hooks/usePendingAction';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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

interface EditCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: Category | null;
  onSave: (id: string, name: string, emoji: string) => Promise<void>;
  isLoading?: boolean;
}

const emojiOptions = [
  '🍽️', // Food & Dining
  '🚗', // Transportation
  '💡', // Bills & Utilities
  '🛍️', // Shopping
  '🎬', // Entertainment
  '🏥', // Healthcare
  '📚', // Education
  '💰', // Finance
  '🏠', // Home
  '✈️', // Travel
  '🎯', // Goals
  '📂', // Other
  '💳', // Credit Card
  '⛽', // Gas
  '📱', // Technology
  '🎮', // Gaming
  '🏋️', // Fitness
  '🐕', // Pets
  '🎵', // Music
  '👕', // Clothing
  '🚌', // Public Transport
  '🍕', // Fast Food
  '☕', // Coffee
  '📊', // Business
];

export function EditCategoryDialog({
  open,
  onOpenChange,
  category,
  onSave,
  isLoading = false,
}: EditCategoryDialogProps) {
  const [categoryName, setCategoryName] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState(emojiOptions[0]);

  // Load the category's values into the form each time the dialog opens
  // for a (new) category, without overwriting what the user types.
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const syncKey = open && category ? category.id : null;
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (category && syncKey) {
      setCategoryName(category.name);
      setSelectedEmoji(category.emoji || emojiOptions[0]);
    }
  }

  const [handleSave, saving] = usePendingAction(async () => {
    if (!category || !categoryName.trim()) return;
    try {
      await onSave(category.id, categoryName.trim(), selectedEmoji);
      onOpenChange(false);
    } catch {
      // The page reports the error; keep the dialog open to retry
    }
  });
  const busy = saving || isLoading;

  const handleOpenChange = (next: boolean) => {
    if (!busy) onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent key={category?.id} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">
            Edit Category
          </DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Update your category details
          </p>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Category Name */}
          <div className="space-y-2">
            <Label htmlFor="categoryName" className="text-sm font-medium">
              Category Name
            </Label>
            <Input
              id="categoryName"
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              placeholder="Enter category name"
              className="w-full"
            />
          </div>

          {/* Emoji Selection */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Emoji</Label>
            <div className="grid grid-cols-6 gap-3">
              {emojiOptions.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setSelectedEmoji(emoji)}
                  className={`w-10 h-10 rounded-lg border transition-all flex items-center justify-center text-lg ${
                    selectedEmoji === emoji
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-border hover:border-muted-foreground hover:bg-accent'
                  }`}
                  aria-label={`Select emoji ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={busy}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            loading={busy}
            disabled={!categoryName.trim()}
            className="flex-1"
          >
            {busy ? 'Updating…' : 'Update Category'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
