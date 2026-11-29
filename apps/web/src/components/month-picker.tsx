import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { currentMonth, formatMonth, shiftMonth } from '@/lib/format';

export function MonthPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (month: string) => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon"
        aria-label="Mes anterior"
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-40 text-center font-medium" aria-live="polite">
        {formatMonth(value)}
      </span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Mes siguiente"
        onClick={() => onChange(shiftMonth(value, 1))}
        disabled={value >= currentMonth()}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
