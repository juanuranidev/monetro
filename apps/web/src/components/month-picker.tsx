import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { currentMonth, formatMonth, shiftMonth } from '@/lib/format';

/** Selector de mes: una píldora con el mes en el centro, flechas a los costados y un atajo a hoy. */
export function MonthPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (month: string) => void;
}) {
  const current = currentMonth();
  const isCurrent = value === current;

  return (
    <div className="inline-flex items-center gap-0.5 rounded-full bg-card p-1 shadow-xs ring-1 ring-foreground/[0.08]">
      <Button
        variant="ghost"
        size="icon"
        className="size-8 rounded-full text-muted-foreground hover:text-foreground"
        aria-label="Mes anterior"
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <span
        className="min-w-44 px-2 text-center text-sm font-semibold tracking-tight tabular-nums select-none"
        aria-live="polite"
      >
        {formatMonth(value)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-8 rounded-full text-muted-foreground hover:text-foreground"
        aria-label="Mes siguiente"
        onClick={() => onChange(shiftMonth(value, 1))}
        disabled={value >= current}
      >
        <ChevronRight />
      </Button>
      {!isCurrent && (
        <Button
          variant="secondary"
          size="sm"
          className="ml-1 h-8 rounded-full px-3 text-xs"
          onClick={() => onChange(current)}
        >
          Hoy
        </Button>
      )}
    </div>
  );
}
