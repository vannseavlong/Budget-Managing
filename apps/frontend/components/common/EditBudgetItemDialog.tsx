'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChevronDown } from 'lucide-react';
import { usePendingAction } from '@/hooks/usePendingAction';

interface BudgetItem {
  id: string;
  name: string;
  cost: number;
  status: 'Spent' | 'Not Yet';
}

interface EditBudgetItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: BudgetItem | null;
  onSave: (id: string, category: string, cost: number) => Promise<void>;
  categories: string[];
}

export function EditBudgetItemDialog({
  open,
  onOpenChange,
  item,
  onSave,
  categories,
}: EditBudgetItemDialogProps) {
  const [selectedCategory, setSelectedCategory] = useState('');
  const [expectedCost, setExpectedCost] = useState('');

  // Load the item's values into the form each time the dialog opens for a
  // (new) item, without overwriting what the user types.
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const syncKey = open && item ? item.id : null;
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (item && syncKey) {
      setSelectedCategory(item.name);
      setExpectedCost(item.cost.toString());
    }
  }

  const [handleSave, saving] = usePendingAction(async () => {
    if (!item || !selectedCategory || !expectedCost) return;
    try {
      await onSave(item.id, selectedCategory, parseFloat(expectedCost));
      onOpenChange(false);
    } catch {
      // The page reports the error; keep the dialog open to retry
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Edit Budget Item</DialogTitle>
          <DialogDescription>
            Update the category and expected cost for this budget item.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          {/* Category Dropdown */}
          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-between"
                  id="category"
                >
                  {selectedCategory || 'Select category'}
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56">
                {categories.map((category) => (
                  <DropdownMenuItem
                    key={category}
                    onClick={() => setSelectedCategory(category)}
                  >
                    {category}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Expected Cost Input */}
          <div className="space-y-2">
            <Label htmlFor="cost">Expected Cost</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="cost"
                type="number"
                inputMode="decimal"
                value={expectedCost}
                onChange={(e) => setExpectedCost(e.target.value)}
                placeholder="400"
                className="pl-8"
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            loading={saving}
            disabled={!selectedCategory || !expectedCost}
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
