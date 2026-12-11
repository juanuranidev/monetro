import { type ReactNode, useId } from 'react';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const NONE = '__none__';

/** Select con label y error. `value` null se muestra como la opción vacía (`emptyLabel`). */
export function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  emptyLabel,
  error,
  disabled,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  options: { value: string; label: ReactNode; disabled?: boolean }[];
  placeholder?: string;
  emptyLabel?: string;
  error?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value ?? (emptyLabel ? NONE : '')}
        onValueChange={(v) => onChange(v === NONE ? null : v)}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          className="w-full min-w-0"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {emptyLabel && <SelectItem value={NONE}>{emptyLabel}</SelectItem>}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-sm leading-snug text-destructive [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
