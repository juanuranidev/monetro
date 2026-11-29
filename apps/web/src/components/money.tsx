import type { Currency } from '@monetro/shared';
import NumberFlow from '@number-flow/react';
import { cn } from '@/lib/utils';

/**
 * Monto animado. `signed` muestra + / − y colorea según el signo.
 * Convierte a number solo para mostrar; el cálculo real se hace con strings decimales en la API.
 */
export function Money({
  amount,
  currency,
  signed,
  className,
}: {
  amount: string | number;
  currency: Currency;
  signed?: boolean;
  className?: string;
}) {
  const value = Number(amount);
  return (
    <NumberFlow
      value={value}
      locales="es-AR"
      format={{
        style: 'currency',
        currency,
        signDisplay: signed ? 'exceptZero' : 'auto',
        maximumFractionDigits: 2,
      }}
      className={cn(
        'tabular-nums',
        signed && value > 0 && 'text-positive',
        signed && value < 0 && 'text-negative',
        className,
      )}
    />
  );
}
