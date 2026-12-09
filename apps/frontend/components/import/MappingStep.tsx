'use client';

import { SELECT_CLASS } from '@/components/recurring/format';
import type {
  AmountMode,
  ColumnMapping,
  DateFormat,
  ParsedFile,
} from '@/lib/csv-import';

interface MappingStepProps {
  file: ParsedFile;
  mapping: ColumnMapping;
  onChange: (mapping: ColumnMapping) => void;
  /** The file has numeric dates like 03/04/2026. */
  numericDates: boolean;
  /** No numeric date in the file tells day-first from month-first. */
  ambiguousDates: boolean;
  /** The mapping came from an earlier import with the same header. */
  savedMappingUsed: boolean;
}

const DATE_FORMAT_LABELS: Partial<Record<DateFormat, string>> = {
  dmy: 'Day first (31/12/2026)',
  mdy: 'Month first (12/31/2026)',
};

const SAMPLE_ROWS = 3;

function ColumnSelect({
  id,
  label,
  value,
  header,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  header: string[];
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={SELECT_CLASS}
      >
        <option value={-1}>Choose a column</option>
        {header.map((h, i) => (
          <option key={i} value={i}>
            {h}
          </option>
        ))}
      </select>
    </div>
  );
}

export function MappingStep({
  file,
  mapping,
  onChange,
  numericDates,
  ambiguousDates,
  savedMappingUsed,
}: MappingStepProps) {
  const set = (patch: Partial<ColumnMapping>) =>
    onChange({ ...mapping, ...patch });
  const sample = file.rows.slice(0, SAMPLE_ROWS);
  const used = (
    mapping.amountMode === 'signed'
      ? [mapping.date, mapping.description, mapping.amount]
      : [mapping.date, mapping.description, mapping.debit, mapping.credit]
  ).filter((c) => c >= 0);
  const reused = new Set(used).size !== used.length;

  return (
    <div className="min-w-0 space-y-4">
      {savedMappingUsed && (
        <p className="rounded-md bg-muted px-3 py-2 text-sm">
          Using the columns you chose last time for this bank. Check them below.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ColumnSelect
          id="import-date"
          label="Date column"
          value={mapping.date}
          header={file.header}
          onChange={(date) => set({ date })}
        />
        <ColumnSelect
          id="import-description"
          label="Description column"
          value={mapping.description}
          header={file.header}
          onChange={(description) => set({ description })}
        />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Amounts</legend>
        <div className="flex flex-col gap-1.5 sm:flex-row sm:gap-4">
          {(
            [
              ['signed', 'One amount column'],
              ['debit-credit', 'Separate money out / money in columns'],
            ] as [AmountMode, string][]
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="import-amount-mode"
                value={value}
                checked={mapping.amountMode === value}
                onChange={() => set({ amountMode: value })}
                className="h-4 w-4"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {mapping.amountMode === 'signed' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ColumnSelect
            id="import-amount"
            label="Amount column"
            value={mapping.amount}
            header={file.header}
            onChange={(amount) => set({ amount })}
          />
          <label className="flex items-center gap-2 text-sm sm:mt-7">
            <input
              type="checkbox"
              checked={mapping.expensesPositive}
              onChange={(e) => set({ expensesPositive: e.target.checked })}
              className="h-4 w-4"
            />
            Expenses are positive numbers in this file
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ColumnSelect
            id="import-debit"
            label="Money out (debit) column"
            value={mapping.debit}
            header={file.header}
            onChange={(debit) => set({ debit })}
          />
          <ColumnSelect
            id="import-credit"
            label="Money in (credit) column"
            value={mapping.credit}
            header={file.header}
            onChange={(credit) => set({ credit })}
          />
        </div>
      )}

      {reused && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          Each column can be used only once. Pick a different column where two
          are the same.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {numericDates && (
          <div className="space-y-1.5">
            <label htmlFor="import-date-format" className="text-sm font-medium">
              Date format
            </label>
            <select
              id="import-date-format"
              value={mapping.dateFormat}
              onChange={(e) =>
                set({ dateFormat: e.target.value as DateFormat })
              }
              className={SELECT_CLASS}
              aria-describedby={
                ambiguousDates ? 'import-date-format-hint' : undefined
              }
            >
              {(['dmy', 'mdy'] as DateFormat[]).map((f) => (
                <option key={f} value={f}>
                  {DATE_FORMAT_LABELS[f]}
                </option>
              ))}
            </select>
            {ambiguousDates && (
              <p
                id="import-date-format-hint"
                className="text-xs text-amber-700 dark:text-amber-400"
              >
                Every date in this file could be either way. Check this.
              </p>
            )}
          </div>
        )}
        <label className="flex items-center gap-2 text-sm sm:mt-7">
          <input
            type="checkbox"
            checked={mapping.decimalComma}
            onChange={(e) => set({ decimalComma: e.target.checked })}
            className="h-4 w-4"
          />
          Decimal comma (1.234,56)
        </label>
      </div>

      {sample.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">First rows of the file</p>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50">
                <tr>
                  {file.header.map((h, i) => (
                    <th
                      key={i}
                      scope="col"
                      className="whitespace-nowrap px-2 py-1.5 text-left font-medium"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sample.map((row, r) => (
                  <tr key={r} className="border-t">
                    {row.map((cell, c) => (
                      <td
                        key={c}
                        className="max-w-48 truncate whitespace-nowrap px-2 py-1.5"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
