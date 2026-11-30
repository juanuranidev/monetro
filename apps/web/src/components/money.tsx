import type { Currency } from '@monetro/shared';
import NumberFlow from '@number-flow/react';
import { useAnimateNumbers } from '@/lib/refresh-animation';
import { cn } from '@/lib/utils';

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
 *
 * Anima solo cuando el valor cambia durante un refresco pedido por una acción del usuario
 * (agregar, editar, borrar o nivelar). En cargas, navegación y cambios de filtro muestra el valor directo.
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
  const animated = useAnimateNumbers();

  const classes = cn(
    'tabular-nums',
    signed && value > 0 && 'text-positive',
    signed && value < 0 && 'text-negative',
    className,
  );

  return (
    <NumberFlow
      value={value}
      animated={animated}
      // Se anima aunque el sistema tenga "reducir animaciones": es un conteo corto y es parte de la identidad de la app.
      respectMotionPreference={false}
      locales="es-AR"
      format={options(currency, signed)}
      className={classes}
    />
  );
}
