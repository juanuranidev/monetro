import type { Currency } from '@monetro/shared';
import NumberFlow from '@number-flow/react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Monto animado. Arranca en 0 y sube al valor real al montarse, así se ve la animación también
 * en la primera carga. Después anima cada cambio. `signed` muestra + / − y colorea según el signo.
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
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(value), [value]);
  return (
    <NumberFlow
      value={shown}
      // Se anima aunque el sistema tenga "reducir animaciones": es un conteo corto y es parte de la identidad de la app.
      respectMotionPreference={false}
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
