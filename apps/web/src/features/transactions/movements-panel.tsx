import type { Currency, ListTransactionsQuery } from '@monetro/shared';
import { TRANSACTION_PAGE_SIZES } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Pagination } from '@/components/pagination';
import { transactionsQuery } from '@/lib/queries';
import { toTotals } from './summary';
import { TotalsStrip } from './totals-strip';
import { TransactionList } from './transaction-list';

type Filters = Omit<ListTransactionsQuery, 'limit' | 'offset'>;

/**
 * Listado paginado de movimientos con sus totales y el pie de paginación. Cuando cambia el
 * filtro vuelve a la primera página.
 */
export function MovementsPanel({
  filters,
  empty,
  currency,
  withUsd = true,
  toolbar,
}: {
  filters: Filters;
  empty: ReactNode;
  /** Muestra los totales solo en esta moneda (la de la cuenta). */
  currency?: Currency;
  /** Línea extra con los totales en USD. Cuentas y tarjetas la apagan. */
  withUsd?: boolean;
  /** Controles del filtro (p. ej. el selector de mes): van en la misma fila que los totales. */
  toolbar?: ReactNode;
}) {
  const key = JSON.stringify(filters);
  const [pageSize, setPageSize] = useState<number>(TRANSACTION_PAGE_SIZES[1]);
  const [pageState, setPageState] = useState({ key, page: 0 });
  const page = pageState.key === key ? pageState.page : 0;

  const { data, isPending } = useQuery(
    transactionsQuery({ ...filters, limit: pageSize, offset: page * pageSize }),
  );

  return (
    <div className="grid gap-4">
      {(data || toolbar) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {data && (
            <TotalsStrip
              className="min-w-0 flex-1 basis-full sm:basis-auto"
              totals={toTotals(data.totals).filter((t) => !currency || t.currency === currency)}
              usd={withUsd ? data.totalsUsd : null}
            />
          )}
          {toolbar && <div className="ml-auto">{toolbar}</div>}
        </div>
      )}
      <TransactionList transactions={data?.items ?? []} loading={isPending} empty={empty} />
      {data && data.total > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={data.total}
          onPageChange={(next) => setPageState({ key, page: next })}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPageState({ key, page: 0 });
          }}
        />
      )}
    </div>
  );
}
