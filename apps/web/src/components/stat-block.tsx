import type { ReactNode } from 'react';
import type { Currency } from '@monetro/shared';
import { Money } from '@/components/money';
import { cn } from '@/lib/utils';

/**
 * Bloque de total: label gris, cifra con `<Money>` y, debajo, la variación (`Delta` con "vs. nov").
 * `hero` para el saldo principal, `default` para cards y `compact` para franjas.
 */
export function StatBlock({
  label,
  amount,
  currency,
  signed,
  variant = 'default',
  footer,
  className,
  valueClassName,
}: {
  label: string;
  amount: string | number;
  currency: Currency;
  signed?: boolean;
  variant?: 'hero' | 'default' | 'compact';
  footer?: ReactNode;
  className?: string;
  /** Clases extra para la cifra (por ejemplo, tamaños según el ancho de la card). */
  valueClassName?: string;
}) {
  return (
    <div className={cn('grid min-w-0 gap-1', className)}>
      <span className="text-label">{label}</span>
      <span
        className={cn(
          variant === 'hero' && 'text-figure-hero',
          variant === 'default' && 'text-figure',
          variant === 'compact' && 'text-figure-compact',
          valueClassName,
        )}
      >
        <Money amount={amount} currency={currency} signed={signed} />
      </span>
      {footer && <div>{footer}</div>}
    </div>
  );
}
