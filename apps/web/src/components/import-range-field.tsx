import { normalizeRange, type ImportRange } from '@monetro/shared';
import { formatDay, formatMonth } from '@/lib/format';

/**
 * Período que se va a importar. En la v1 solo existe "Solo este mes", así que no hay controles:
 * muestra el período que se aplica. Cuando se habiliten otros modos, acá va el selector
 * (ver `importRangeSchema` en `@monetro/shared`).
 */
export function ImportRangeField({ range }: { range: ImportRange }) {
  const month = range.from ? formatMonth(range.from.slice(0, 7)) : null;
  return (
    <div className="rounded-lg border border-border bg-raised px-3 py-2 text-sm">
      <p className="font-medium text-foreground">Período a importar</p>
      <p className="text-secondary-foreground">
        {month ? (
          <>
            Solo {month}
            {range.from && range.to && (
              <>
                {' '}
                (del {formatDay(range.from)} al {formatDay(range.to)})
              </>
            )}
            . Lo que esté fuera de este mes no se importa.
          </>
        ) : (
          'Todo lo que haya en el archivo.'
        )}
      </p>
    </div>
  );
}

/** Rango de la v1 para un mes "AAAA-MM" (atajo de `normalizeRange`). */
export const monthImportRange = (month: string): ImportRange =>
  normalizeRange({ mode: 'month', month });
