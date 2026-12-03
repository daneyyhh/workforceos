'use client';

import type { Option } from '@/lib/options';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
import { cn } from '@/lib/utils';

const NONE = '__none__';

export function EntitySelect({
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  disabled,
  className,
  allowNone,
  allowEmpty,
  noneLabel,
  id,
}: {
  value?: string;
  onValueChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  allowNone?: boolean;
  allowEmpty?: boolean;
  noneLabel?: string;
  id?: string;
}) {
  const canClear = Boolean(allowNone ?? allowEmpty);
  const resolvedEmptyLabel =
    noneLabel ?? (placeholder && placeholder !== 'Select…' ? placeholder : 'All options');
  const selectValue = value ? value : canClear ? NONE : undefined;
  return (
    <Select
      value={selectValue}
      onValueChange={(next) => onValueChange(next === NONE ? '' : next)}
      disabled={disabled}
    >
      <SelectTrigger id={id} className={cn(className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {canClear ? <SelectItem value={NONE}>{resolvedEmptyLabel}</SelectItem> : null}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
