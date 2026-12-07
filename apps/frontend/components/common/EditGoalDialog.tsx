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

interface Goal {
  id: string;
  name: string;
  type:
    | 'Daily Spending Limit'
    | 'Weekly Budget'
    | 'Monthly Budget'
    | 'Savings Goal';
  currentAmount: number;
  limitAmount: number;
  period: 'Daily' | 'Weekly' | 'Monthly';
  telegramAlertsEnabled: boolean;
  alertThresholds: number[];
  status: 'Over Budget' | 'On Track' | 'Under Budget';
  exceeded?: boolean;
  goalType: 'Daily Goal' | 'Weekly Goal' | 'Monthly Goal';
}

interface EditGoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  goal: Goal | null;
  onSave: (
    id: string,
    name: string,
    limitAmount: number,
    period: string
  ) => Promise<void>;
}

export function EditGoalDialog({
  open,
  onOpenChange,
  goal,
  onSave,
}: EditGoalDialogProps) {
  const [goalName, setGoalName] = useState<string>('');
  const [limitAmount, setLimitAmount] = useState<string>('');
  const [selectedPeriod, setSelectedPeriod] = useState<string>('Daily');

  const periods = ['Daily', 'Weekly', 'Monthly'];

  // Load the goal's values into the form each time the dialog opens for a
  // (new) goal, without overwriting what the user types.
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const syncKey = open && goal ? goal.id : null;
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (goal && syncKey) {
      setGoalName(goal.name);
      setLimitAmount(goal.limitAmount.toString());
      setSelectedPeriod(goal.period);
    }
  }

  const [handleSave, saving] = usePendingAction(async () => {
    if (!goal || !goalName.trim() || !limitAmount || !selectedPeriod) return;
    try {
      await onSave(
        goal.id,
        goalName.trim(),
        parseFloat(limitAmount),
        selectedPeriod
      );
      onOpenChange(false);
    } catch {
      // The page reports the error; keep the dialog open to retry
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Edit Goal</DialogTitle>
          <DialogDescription>Update your goal details below.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="goalName">Goal Name</Label>
            <Input
              id="goalName"
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              placeholder="Enter goal name"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="limitAmount">Limit Amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="limitAmount"
                type="number"
                inputMode="decimal"
                value={limitAmount}
                onChange={(e) => setLimitAmount(e.target.value)}
                placeholder="0.00"
                className="pl-8"
                step="0.01"
                min="0"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label>Period</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between">
                  {selectedPeriod}
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-full">
                {periods.map((period) => (
                  <DropdownMenuItem
                    key={period}
                    onClick={() => setSelectedPeriod(period)}
                  >
                    {period}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            loading={saving}
            disabled={!goalName.trim() || !limitAmount || !selectedPeriod}
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
