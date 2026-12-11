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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePendingAction } from '@/hooks/usePendingAction';
import {
  RecurringServiceError,
  type RecurringFieldErrors,
} from '@/lib/recurring-service';
import { parseAmount, todayDay } from '@/lib/money-format';
import type { RecurringFrequency, RecurringRule } from '@/types/recurring';
import { FREQUENCY_LABELS, isDay } from './format';
import { DatePicker } from '@/components/ui/date-picker';

export interface RecurringRuleFormValues {
  name: string;
  amount: number;
  category_id: string;
  frequency: RecurringFrequency;
  start_date: string;
  /** null: no end. */
  end_date: string | null;
  /** null: none. */
  notes: string | null;
}

interface RecurringRuleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The rule to edit, or null to add one. */
  rule: RecurringRule | null;
  categories: { id: string; name: string }[];
  /** Categories not loaded yet: the rule's category is kept as is. */
  categoriesLoading?: boolean;
  /**
   * Saves the rule. Throw to keep the dialog open; a 400 with field
   * messages is shown on the fields, anything else is the caller's to report.
   */
  onSave: (values: RecurringRuleFormValues) => Promise<void>;
}

const FREQUENCIES = Object.entries(FREQUENCY_LABELS) as [
  RecurringFrequency,
  string,
][];

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-red-600 dark:text-red-400">
      {message}
    </p>
  );
}

export function RecurringRuleDialog({
  open,
  onOpenChange,
  rule,
  categories,
  categoriesLoading = false,
  onSave,
}: RecurringRuleDialogProps) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [serverErrors, setServerErrors] = useState<RecurringFieldErrors>({});

  // Load the rule's values each time the dialog opens, without overwriting
  // what the user types afterwards.
  // Loads again once categories arrive, so a rule's category isn't cleared
  // just because the list was still loading.
  const syncKey = open
    ? `${rule?.id ?? 'new'}:${categoriesLoading ? 'loading' : 'ready'}`
    : null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (syncKey) {
      setName(rule?.name ?? '');
      setAmount(rule ? String(rule.amount) : '');
      // A deleted category isn't offered; the user picks a new one.
      setCategoryId(
        rule && categories.some((c) => c.id === rule.category_id)
          ? rule.category_id
          : ''
      );
      setFrequency(rule?.frequency ?? 'monthly');
      setStartDate(rule?.start_date ?? todayDay());
      setEndDate(rule?.end_date ?? '');
      setNotes(rule?.notes ?? '');
      setServerErrors({});
    }
  }

  const clear = (field: keyof RecurringFieldErrors) =>
    setServerErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });

  const editing = rule !== null;
  const parsedAmount = parseAmount(amount);
  const startOk = isDay(startDate);
  const endOk = endDate === '' || isDay(endDate);
  const endBeforeStart =
    startOk && endOk && endDate !== '' && endDate < startDate;

  const errors: RecurringFieldErrors = {
    ...serverErrors,
    ...(endBeforeStart
      ? { end_date: 'End date must be on or after the start date' }
      : {}),
  };

  const valid =
    name.trim().length > 0 &&
    parsedAmount !== null &&
    categoryId !== '' &&
    startOk &&
    endOk &&
    !endBeforeStart;

  const [handleSave, saving] = usePendingAction(async () => {
    if (!valid || parsedAmount === null) return;
    setServerErrors({});
    try {
      await onSave({
        name: name.trim(),
        amount: parsedAmount,
        category_id: categoryId,
        frequency,
        start_date: startDate,
        end_date: endDate || null,
        notes: notes.trim() || null,
      });
      onOpenChange(false);
    } catch (err) {
      if (err instanceof RecurringServiceError) {
        setServerErrors(err.fieldErrors);
      }
      // Anything else is reported by the caller; keep the dialog open.
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  const invalid = (message?: string, ok = true) =>
    message || !ok ? true : undefined;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>
            {editing
              ? 'Edit recurring transaction'
              : 'New recurring transaction'}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? 'Changes apply to occurrences not added yet; ones already added keep their values.'
              : 'Added to your transactions automatically on each date.'}
          </DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 py-2"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="recurring-name">Name</Label>
            <Input
              id="recurring-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clear('name');
              }}
              placeholder="e.g., Rent"
              maxLength={100}
              aria-invalid={invalid(errors.name)}
              aria-describedby={
                errors.name ? 'recurring-name-error' : undefined
              }
            />
            <FieldError id="recurring-name-error" message={errors.name} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="recurring-amount">Amount</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                  $
                </span>
                <Input
                  id="recurring-amount"
                  type="number"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    clear('amount');
                  }}
                  placeholder="0.00"
                  className="pl-7"
                  step="0.01"
                  min="0.01"
                  aria-invalid={invalid(
                    errors.amount,
                    amount.trim() === '' || parsedAmount !== null
                  )}
                  aria-describedby={
                    errors.amount ? 'recurring-amount-error' : undefined
                  }
                />
              </div>
              <FieldError id="recurring-amount-error" message={errors.amount} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="recurring-category">Category</Label>
              <Select
                value={categoryId}
                disabled={categories.length === 0}
                onValueChange={(next) => {
                  setCategoryId(next);
                  clear('category_id');
                }}
              >
                <SelectTrigger
                  id="recurring-category"
                  aria-invalid={invalid(errors.category_id)}
                  aria-describedby={
                    errors.category_id ? 'recurring-category-error' : undefined
                  }
                >
                  <SelectValue
                    placeholder={
                      categories.length === 0
                        ? 'No categories yet'
                        : 'Choose a category'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError
                id="recurring-category-error"
                message={errors.category_id}
              />
            </div>
          </div>

          <div className="grid gap-2">
            <span
              className="text-sm font-medium"
              id="recurring-frequency-label"
            >
              Repeats
            </span>
            <div
              role="group"
              aria-labelledby="recurring-frequency-label"
              className="grid grid-cols-3 gap-2"
            >
              {FREQUENCIES.map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  aria-pressed={frequency === value}
                  variant={frequency === value ? 'default' : 'outline'}
                  onClick={() => setFrequency(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <FieldError
              id="recurring-frequency-error"
              message={errors.frequency}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="recurring-start">Start date</Label>
              <DatePicker
                id="recurring-start"
                value={startDate}
                onChange={(day) => {
                  setStartDate(day);
                  clear('start_date');
                }}
                aria-invalid={invalid(errors.start_date, startOk)}
                aria-describedby={
                  errors.start_date ? 'recurring-start-error' : undefined
                }
              />
              <FieldError
                id="recurring-start-error"
                message={errors.start_date}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="recurring-end">End date (optional)</Label>
              <DatePicker
                id="recurring-end"
                value={endDate}
                min={startOk ? startDate : undefined}
                clearable
                placeholder="No end date"
                onChange={(day) => {
                  setEndDate(day);
                  clear('end_date');
                }}
                aria-invalid={invalid(errors.end_date, endOk)}
                aria-describedby={
                  errors.end_date ? 'recurring-end-error' : undefined
                }
              />
              <FieldError id="recurring-end-error" message={errors.end_date} />
            </div>
          </div>
          {editing && (
            <p className="-mt-2 text-xs text-muted-foreground">
              A new start date or frequency only affects dates from now on.
            </p>
          )}

          <div className="grid gap-2">
            <Label htmlFor="recurring-notes">Notes (optional)</Label>
            <Input
              id="recurring-notes"
              aria-describedby={
                errors.notes ? 'recurring-notes-error' : undefined
              }
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                clear('notes');
              }}
              maxLength={500}
              aria-invalid={invalid(errors.notes)}
            />
            <FieldError id="recurring-notes-error" message={errors.notes} />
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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default RecurringRuleDialog;
