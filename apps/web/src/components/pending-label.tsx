import { cn } from '@/lib/utils';

/**
 * Etiqueta de botón que cambia mientras se guarda ("Guardar" → "Guardando…"). Las dos viven en la
 * misma celda de una grilla y la que no se ve queda `invisible`: el botón mide lo de la más larga y no
 * se corre al cambiar el texto.
 */
export function PendingLabel({
  pending,
  idle,
  busy,
}: {
  pending: boolean;
  idle: string;
  busy: string;
}) {
  return (
    <span className="inline-grid justify-items-center">
      <span className={cn('col-start-1 row-start-1', pending && 'invisible')}>{idle}</span>
      <span className={cn('col-start-1 row-start-1', !pending && 'invisible')}>{busy}</span>
    </span>
  );
}
