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

interface AddCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (name: string, emoji: string) => Promise<void>;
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

export function AddCategoryDialog({
  open,
  onOpenChange,
  onAdd,
  isLoading = false,
}: AddCategoryDialogProps) {
  const [categoryName, setCategoryName] = useState<string>('');
  const [selectedEmoji, setSelectedEmoji] = useState<string>(emojiOptions[0]);

  const reset = () => {
    setCategoryName('');
    setSelectedEmoji(emojiOptions[0]);
  };

  const [handleAdd, adding] = usePendingAction(async () => {
    if (!categoryName.trim()) return;
    try {
      await onAdd(categoryName.trim(), selectedEmoji);
      reset();
      onOpenChange(false);
    } catch {
      // The page reports the error; keep the dialog open to retry
    }
  });
  const busy = adding || isLoading;

  const handleOpenChange = (next: boolean) => {
    if (busy) return;
    if (!next) reset();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">
            Add Category
          </DialogTitle>
          <p className="text-sm text-muted-foreground mt-1">
            Create a new spending category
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
                <Button
                  key={emoji}
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setSelectedEmoji(emoji)}
                  aria-pressed={selectedEmoji === emoji}
                  className="rounded-lg text-lg aria-pressed:border-blue-500 aria-pressed:bg-blue-50 aria-pressed:hover:bg-blue-50 aria-pressed:text-blue-700 dark:aria-pressed:bg-blue-950/40 dark:aria-pressed:hover:bg-blue-950/40 dark:aria-pressed:text-blue-300 md:size-10"
                  aria-label={`Select emoji ${emoji}`}
                >
                  {emoji}
                </Button>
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
            onClick={handleAdd}
            loading={busy}
            disabled={!categoryName.trim()}
            className="flex-1"
          >
            {busy ? 'Creating…' : 'Add Category'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
