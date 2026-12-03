import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="grid gap-1.5">
        <h1 className="text-title">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Estado vacío: qué es este lugar y qué hacer para llenarlo. Sin caja ni borde punteado, con el ícono
 * en gris. `size="sm"` para dentro de una card (menos aire).
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  size = 'default',
}: {
  icon: ReactNode;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
  size?: 'sm' | 'default';
}) {
  const compact = size === 'sm';
  return (
    <div
      className={cn(
        'flex flex-col items-center px-6 text-center',
        compact ? 'gap-1 py-4' : 'gap-1.5 py-12',
      )}
    >
      <div
        className={cn(
          'grid place-items-center text-muted-foreground [&_svg]:size-6',
          compact ? 'mb-1' : 'mb-2',
        )}
      >
        {icon}
      </div>
      <p className="font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className={compact ? 'mt-2' : 'mt-4'}>{action}</div>}
    </div>
  );
}
