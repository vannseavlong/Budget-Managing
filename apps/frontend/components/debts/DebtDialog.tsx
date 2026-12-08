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
import { isDuplicateDebtNameError } from '@/lib/debts-service';
import { parseAmount } from '@/lib/money-format';
import type { Debt, DebtKind } from '@/types/debts';
import { KIND_LABELS, parseApr, parseBalance, parseDueDay } from './format';

export interface DebtFormValues {
  name: string;
  kind: DebtKind;
  original_amount: number;
  /**
   * What is owed now. Creating: null means "same as the original amount".
   * Editing: null means unchanged; a number is a new statement balance.
   */
  balance: number | null;
  apr: number | null;
  min_payment: number | null;
  due_day: number | null;
}

interface DebtDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The debt to edit, or null to add one. */
  debt: Debt | null;
  /**
   * Saves the debt. Throw to keep the dialog open; a duplicate-name 409 is
   * shown on the name field, anything else is the caller's to report.
   */
  onSave: (values: DebtFormValues) => Promise<void>;
}

const KINDS = Object.entries(KIND_LABELS) as [DebtKind, string][];

const text = (n: number | null | undefined) => (n == null ? '' : String(n));

/** Parses an optional field: '' is null; anything else must parse. */
function optional<T>(value: string, parse: (v: string) => T | null) {
  if (value.trim() === '') return { value: null, ok: true };
  const parsed = parse(value);
  return { value: parsed, ok: parsed !== null };
}

export function DebtDialog({
  open,
  onOpenChange,
  debt,
  onSave,
}: DebtDialogProps) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DebtKind>('other');
  const [original, setOriginal] = useState('');
  const [balance, setBalance] = useState('');
  const [apr, setApr] = useState('');
  const [minPayment, setMinPayment] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  // Load the debt's values each time the dialog opens, without overwriting
  // what the user types afterwards.
  const syncKey = open ? (debt?.id ?? 'new') : null;
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  if (syncKey !== syncedFor) {
    setSyncedFor(syncKey);
    if (syncKey) {
      setName(debt?.name ?? '');
      setKind(debt?.kind ?? 'other');
      setOriginal(text(debt?.original_amount));
      setBalance(text(debt?.balance));
      setApr(text(debt?.apr));
      setMinPayment(text(debt?.min_payment));
      setDueDay(text(debt?.due_day));
      setNameError(null);
    }
  }

  const editing = debt !== null;
  const originalAmount = parseAmount(original);
  const balanceField = optional(balance, parseBalance);
  const aprField = optional(apr, parseApr);
  const minField = optional(minPayment, parseAmount);
  const dueField = optional(dueDay, parseDueDay);
  // Editing needs a balance; a changed one is sent as a new statement.
  const balanceOk =
    balanceField.ok && (!editing || balanceField.value !== null);
  const balanceChanged =
    editing &&
    balanceField.value !== null &&
    balanceField.value !== debt.balance;

  const valid =
    name.trim().length > 0 &&
    originalAmount !== null &&
    balanceOk &&
    aprField.ok &&
    minField.ok &&
    dueField.ok;

  const [handleSave, saving] = usePendingAction(async () => {
    if (!valid || originalAmount === null) return;
    setNameError(null);
    try {
      await onSave({
        name: name.trim(),
        kind,
        original_amount: originalAmount,
        balance: editing
          ? balanceChanged
            ? balanceField.value
            : null
          : balanceField.value,
        apr: aprField.value,
        min_payment: minField.value,
        due_day: dueField.value,
      });
      onOpenChange(false);
    } catch (err) {
      if (isDuplicateDebtNameError(err)) {
        setNameError((err as Error).message);
      }
      // Anything else is reported by the caller; keep the dialog open.
    }
  });

  const handleOpenChange = (next: boolean) => {
    if (!saving) onOpenChange(next);
  };

  const invalid = (ok: boolean) => (ok ? undefined : true);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit debt' : 'Add a debt'}</DialogTitle>
          <DialogDescription>
            Track what you owe and pay it down.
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
            <Label htmlFor="debt-name">Name</Label>
            <Input
              id="debt-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(null);
              }}
              placeholder="e.g., Car loan"
              maxLength={100}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? 'debt-name-error' : undefined}
            />
            {nameError && (
              <p
                id="debt-name-error"
                role="alert"
                className="text-sm text-red-600 dark:text-red-400"
              >
                {nameError}
              </p>
            )}
          </div>

          <div className="grid gap-2">
            <span className="text-sm font-medium" id="debt-kind-label">
              Kind
            </span>
            <div
              role="group"
              aria-labelledby="debt-kind-label"
              className="grid grid-cols-2 gap-2"
            >
              {KINDS.map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  aria-pressed={kind === value}
                  variant={kind === value ? 'default' : 'outline'}
                  onClick={() => setKind(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyField
              id="debt-original"
              label="Original amount"
              value={original}
              onChange={setOriginal}
              min="0.01"
              invalid={invalid(
                original.trim() === '' || originalAmount !== null
              )}
            />
            <MoneyField
              id="debt-balance"
              label="Current balance"
              value={balance}
              onChange={setBalance}
              min="0"
              placeholder={editing ? '0.00' : original || '0.00'}
              invalid={invalid(balanceOk)}
              describedBy="debt-balance-hint"
            />
          </div>
          <p
            id="debt-balance-hint"
            className="-mt-2 text-xs text-muted-foreground"
          >
            {editing
              ? 'For a new statement: enter what you owe now. Payments you recorded are kept.'
              : 'What you owe today. Leave it empty if it is the original amount.'}
          </p>

          <div className="grid gap-4 sm:grid-cols-3 sm:gap-3">
            <div className="grid gap-2">
              <Label htmlFor="debt-apr">APR %</Label>
              <Input
                id="debt-apr"
                type="number"
                inputMode="decimal"
                value={apr}
                onChange={(e) => setApr(e.target.value)}
                placeholder="Optional"
                step="0.01"
                min="0"
                max="1000"
                aria-invalid={invalid(aprField.ok)}
              />
            </div>
            <MoneyField
              id="debt-min-payment"
              label="Min. payment"
              value={minPayment}
              onChange={setMinPayment}
              min="0.01"
              placeholder="Optional"
              invalid={invalid(minField.ok)}
            />
            <div className="grid gap-2">
              <Label htmlFor="debt-due-day">Due day</Label>
              <Input
                id="debt-due-day"
                type="number"
                inputMode="numeric"
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="1–31"
                step="1"
                min="1"
                max="31"
                aria-invalid={invalid(dueField.ok)}
              />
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
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add debt'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MoneyField({
  id,
  label,
  value,
  onChange,
  min,
  placeholder = '0.00',
  invalid,
  describedBy,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: string;
  placeholder?: string;
  invalid?: true;
  describedBy?: string;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          $
        </span>
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="pl-7"
          step="0.01"
          min={min}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
      </div>
    </div>
  );
}
