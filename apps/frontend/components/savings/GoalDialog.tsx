'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePendingAction } from '@/hooks/usePendingAction';
import { isDuplicateNameError } from '@/lib/savings-service';
import type { SavingsGoal } from '@/types/savings';
import { parseAmount } from './format';

export interface GoalFormValues {
  name: string;
  emoji: string;
  target_amount: number;
  /** '' when there is no target date. */
  target_date: string;
}

interface GoalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The pot to edit, or null to create one. */
  goal: SavingsGoal | null;
  /**
   * Saves the pot. Throw to keep the dialog open; a duplicate-name 409 is
   * shown on the name field, anything else is the caller's to report.
   */
  onSave: (values: GoalFormValues) => Promise<void>;
}

export function GoalDialog({
  open,
  onOpenChange,
  goal,
  onSave,
}: GoalDialogProps) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [target, setTarget] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  // Load the pot's values each time the dialog opens, without overwriting
  // what the user types afterwards.
  const syncKey = open ? (goal?.id ?? 'new') : null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (syncKey) {
      setName(goal?.name ?? '');
      setEmoji(goal?.emoji ?? '');
      setTarget(goal ? String(goal.target_amount) : '');
      setTargetDate(goal?.target_date ?? '');
      setNameError(null);
    }
  }

  const amount = parseAmount(target);
  const valid = name.trim().length > 0 && amount !== null;

  const [handleSave, saving] = usePendingAction(async () => {
    if (!valid || amount === null) return;
    setNameError(null);
    try {
      await onSave({
        name: name.trim(),
        emoji: emoji.trim(),
        target_amount: amount,
        target_date: targetDate,
      });
      onOpenChange(false);
    } catch (err) {
      if (isDuplicateNameError(err)) {
        setNameError((err as Error).message);
      }
      // Anything else is reported by the caller; keep the dialog open.
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{goal ? 'Edit pot' : 'New savings pot'}</DialogTitle>
          <DialogDescription>
            Set aside money for something specific.
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          <div className="grid grid-cols-[4.5rem_1fr] gap-3">
            <div className="grid gap-2">
              <Label htmlFor="pot-emoji">Emoji</Label>
              <Input
                id="pot-emoji"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                placeholder="🏖️"
                maxLength={16}
                className="text-center"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pot-name">Name</Label>
              <Input
                id="pot-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(null);
                }}
                placeholder="e.g., Holiday"
                maxLength={100}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? 'pot-name-error' : undefined}
              />
            </div>
          </div>
          {nameError && (
            <p
              id="pot-name-error"
              role="alert"
              className="-mt-2 text-sm text-red-600 dark:text-red-400"
            >
              {nameError}
            </p>
          )}

          <div className="grid gap-2">
            <Label htmlFor="pot-target">Target amount</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                $
              </span>
              <Input
                id="pot-target"
                type="number"
                inputMode="decimal"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="0.00"
                className="pl-8"
                step="0.01"
                min="0.01"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="pot-date">Target date (optional)</Label>
            <div className="flex gap-2">
              <Input
                id="pot-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
              {targetDate && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTargetDate('')}
                >
                  Clear
                </Button>
              )}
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
            <Button type="submit" loading={saving} disabled={!valid}>
              {saving ? 'Saving…' : goal ? 'Save changes' : 'Create pot'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
