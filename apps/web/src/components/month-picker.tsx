import { ChevronLeft, ChevronRight } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { currentMonth, formatMonth, shiftMonth } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Selector de mes con el mismo alto y borde que los filtros de la fila (h-9, borde `input`).
 * El ancho es fijo: el texto del mes y el botón "Hoy" tienen lugar reservado, así que al cambiar de
 * mes o aparecer "Hoy" los botones no se mueven.
 */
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
    <div className="inline-flex h-9 items-center gap-0.5 rounded-lg border border-input bg-transparent px-0.5 dark:bg-input/30">
      <Button
        variant="ghost"
        size="icon"
        className="size-7 rounded-md text-muted-foreground hover:text-foreground"
        aria-label="Mes anterior"
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        <ChevronLeft />
      </Button>
      <span
        className="w-44 text-center text-sm font-medium whitespace-nowrap tabular-nums select-none"
        aria-live="polite"
      >
        {formatMonth(value)}
      </span>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 rounded-md text-muted-foreground hover:text-foreground"
        aria-label="Mes siguiente"
        onClick={() => onChange(shiftMonth(value, 1))}
        disabled={value >= current}
      >
        <ChevronRight />
      </Button>
      {/* Lugar fijo para "Hoy": cuando es el mes actual queda oculto, sin correr los botones. */}
      <div className="ml-0.5 w-14">
        <Button
          variant="secondary"
          size="sm"
          className={cn('h-7 w-full rounded-md px-0 text-xs', isCurrent && 'invisible')}
          onClick={() => onChange(current)}
          disabled={isCurrent}
          aria-hidden={isCurrent}
          tabIndex={isCurrent ? -1 : undefined}
        >
          Hoy
        </Button>
      </div>
    </div>
  );
}
