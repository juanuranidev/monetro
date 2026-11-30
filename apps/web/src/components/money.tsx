import type { Currency } from '@monetro/shared';
import NumberFlow from '@number-flow/react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * - sin `animate`: monto estático (casi todos los lugares).
 * - `animate="change"`: muestra el valor real al cargar y anima solo cuando cambia en vivo
 *   (saldos que se actualizan al agregar, editar o borrar un movimiento).
 * - `animate="always"`: además anima desde 0 al montarse (solo las cards de totales).
 */
type Animate = 'change' | 'always';

const options = (currency: Currency, signed?: boolean) =>
  ({
    style: 'currency',
    currency,
    signDisplay: signed ? 'exceptZero' : 'auto',
    maximumFractionDigits: 2,
  }) satisfies Intl.NumberFormatOptions;

/**
 * Monto en pesos o dólares, formato es-AR. `signed` muestra + / − y colorea según el signo.
 * Convierte a number solo para mostrar; el cálculo real se hace con strings decimales en la API.
 */
export function Money({
  amount,
  currency,
  signed,
  animate,
  className,
}: {
  amount: string | number;
  currency: Currency;
  signed?: boolean;
  animate?: Animate;
  className?: string;
}) {
  const value = Number(amount);
  const [shown, setShown] = useState(animate === 'always' ? 0 : value);
  useEffect(() => setShown(value), [value]);

  const classes = cn(
    'tabular-nums',
    signed && value > 0 && 'text-positive',
    signed && value < 0 && 'text-negative',
    className,
  );

  if (!animate) {
    return (
      <span className={classes}>
        {new Intl.NumberFormat('es-AR', options(currency, signed)).format(value)}
      </span>
    );
  }
  return (
    <NumberFlow
      value={shown}
      // Se anima aunque el sistema tenga "reducir animaciones": es un conteo corto y es parte de la identidad de la app.
      respectMotionPreference={false}
      locales="es-AR"
      format={options(currency, signed)}
      className={classes}
    />
  );
}
