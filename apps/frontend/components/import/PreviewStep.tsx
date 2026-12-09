'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatDay, formatMoney } from '@/lib/money-format';
import { MAX_IMPORT_ROWS } from '@/lib/csv-import';
import type { DuplicateReason, ImportRow } from '@/lib/csv-import';
import { cn } from '@/lib/utils';

export type ExistingCheck = 'ok' | 'incomplete' | 'failed';

interface PreviewStepProps {
  rows: ImportRow[];
  selected: Record<number, boolean>;
  categoryOf: Record<number, string>;
  duplicates: Map<number, DuplicateReason>;
  /** Server messages of a 400, by row id. */
  serverErrors: Record<number, string>;
  categories: { id: string; name: string }[];
  existingCheck: ExistingCheck;
  disabled?: boolean;
  onToggle: (id: number, checked: boolean) => void;
  onCategory: (id: number, categoryId: string) => void;
  onSetUnset: (categoryId: string) => void;
}

function statusOf(
  row: ImportRow,
  duplicate: DuplicateReason | undefined,
  serverError: string | undefined
): { text: string; tone: 'muted' | 'warn' | 'error' } | null {
  if (serverError) return { text: serverError, tone: 'error' };
  if (row.kind === 'error')
    return { text: row.error ?? 'Error', tone: 'error' };
  if (row.kind === 'income') {
    return { text: "Income rows aren't imported yet", tone: 'muted' };
  }
  if (duplicate === 'existing') {
    return { text: 'Looks like a transaction you already have', tone: 'warn' };
  }
  if (duplicate === 'in_file') {
    return { text: 'Same as an earlier row in this file', tone: 'warn' };
  }
  return null;
}

const TONE_CLASS = {
  muted: 'text-muted-foreground',
  warn: 'text-amber-700 dark:text-amber-400',
  error: 'text-red-600 dark:text-red-400',
} as const;

export function PreviewStep({
  rows,
  selected,
  categoryOf,
  duplicates,
  serverErrors,
  categories,
  existingCheck,
  disabled = false,
  onToggle,
  onCategory,
  onSetUnset,
}: PreviewStepProps) {
  const [bulkCategory, setBulkCategory] = useState('');

  const expenses = rows.filter((r) => r.kind === 'expense');
  const income = rows.filter((r) => r.kind === 'income').length;
  const errors = rows.filter((r) => r.kind === 'error').length;
  const dupes = duplicates.size;
  const selectedCount = expenses.filter((r) => selected[r.id]).length;
  const unset = expenses.filter((r) => !categoryOf[r.id]).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {expenses.length} expense{expenses.length === 1 ? '' : 's'},{' '}
        {selectedCount} selected
        {dupes > 0 && ` · ${dupes} possible duplicate${dupes === 1 ? '' : 's'}`}
        {income > 0 &&
          ` · ${income} income row${income === 1 ? '' : 's'} skipped`}
        {errors > 0 && ` · ${errors} row${errors === 1 ? '' : 's'} with errors`}
      </p>

      {existingCheck === 'failed' && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          Couldn&apos;t load your transactions, so duplicates aren&apos;t
          flagged. Rows you imported before are still skipped on import.
        </p>
      )}
      {existingCheck === 'incomplete' && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          You have a lot of transactions in these dates; only the newest were
          checked for duplicates.
        </p>
      )}

      {selectedCount > MAX_IMPORT_ROWS && (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
        >
          Import at most {MAX_IMPORT_ROWS} rows at a time. Unselect some rows or
          split the file.
        </p>
      )}

      {unset > 0 && categories.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="space-y-1.5 sm:w-64">
            <label
              htmlFor="import-bulk-category"
              className="text-sm font-medium"
            >
              Category for all {unset} unset row{unset === 1 ? '' : 's'}
            </label>
            <Select
              value={bulkCategory}
              onValueChange={setBulkCategory}
              disabled={disabled}
            >
              <SelectTrigger id="import-bulk-category">
                <SelectValue placeholder="Choose category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || !bulkCategory}
            onClick={() => onSetUnset(bulkCategory)}
          >
            Set for unset rows
          </Button>
        </div>
      )}
      {categories.length === 0 && (
        <p className="text-sm text-red-600 dark:text-red-400">
          You have no categories yet. Add one on the Categories page first.
        </p>
      )}

      <div className="max-h-[50dvh] overflow-auto rounded-md border">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="sticky top-0 z-10 bg-muted">
            <tr>
              <th scope="col" className="w-10 px-2 py-2">
                <span className="sr-only">Import</span>
              </th>
              <th scope="col" className="px-2 py-2 text-left font-medium">
                Date
              </th>
              <th scope="col" className="px-2 py-2 text-left font-medium">
                Description
              </th>
              <th scope="col" className="px-2 py-2 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="px-2 py-2 text-left font-medium">
                Category
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const isExpense = row.kind === 'expense';
              const status = statusOf(
                row,
                duplicates.get(row.id),
                serverErrors[row.id]
              );
              const label = `row ${row.line}${row.description ? `: ${row.description}` : ''}`;
              return (
                <tr
                  key={row.id}
                  className={cn(
                    'border-t align-top',
                    !isExpense && 'bg-muted/30 text-muted-foreground'
                  )}
                >
                  <td className="px-2 py-2">
                    <Checkbox
                      className="mt-1"
                      checked={isExpense && Boolean(selected[row.id])}
                      disabled={disabled || !isExpense}
                      onCheckedChange={(next) =>
                        onToggle(row.id, next === true)
                      }
                      aria-label={`Import ${label}`}
                    />
                  </td>
                  <td className="whitespace-nowrap px-2 py-2">
                    {row.date ? formatDay(row.date) : '—'}
                  </td>
                  <td className="px-2 py-2">
                    <div className="max-w-64 break-words">
                      {row.description || '—'}
                    </div>
                    {status && (
                      <div className={cn('text-xs', TONE_CLASS[status.tone])}>
                        {status.text}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                    {row.amount !== null ? formatMoney(row.amount) : '—'}
                  </td>
                  <td className="px-2 py-2">
                    {isExpense ? (
                      <Select
                        value={categoryOf[row.id] ?? ''}
                        onValueChange={(next) => onCategory(row.id, next)}
                        disabled={disabled}
                      >
                        <SelectTrigger
                          className="min-w-36"
                          aria-label={`Category for ${label}`}
                          aria-invalid={
                            selected[row.id] && !categoryOf[row.id]
                              ? true
                              : undefined
                          }
                        >
                          <SelectValue placeholder="Choose category" />
                        </SelectTrigger>
                        <SelectContent>
                          {categories.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
