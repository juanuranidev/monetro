import { CURRENCIES, type Currency, type ListTransactionsQuery } from '@monetro/shared';
import { TRANSACTION_PAGE_SIZES } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Pagination } from '@/components/pagination';
import { transactionsQuery } from '@/lib/queries';
import { toTotals, type Totals } from './summary';
import { TotalsStrip } from './totals-strip';
import { TransactionList } from './transaction-list';

type Filters = Omit<ListTransactionsQuery, 'limit' | 'offset'>;

/**
 * Listado paginado de movimientos con sus totales y el pie de paginación. Cuando cambia el
 * filtro vuelve a la primera página.
 *
 * Altura estable: los totales siempre tienen una fila por moneda (en 0 si no hay datos) y el área
 * de la lista tiene altura mínima, así el layout no se mueve al cambiar de mes ni con pocos movimientos.
 */
export function MovementsPanel({
  filters,
  empty,
  currency,
  withUsd = true,
  toolbar,
  filterBar,
  cardView,
  hideAccount,
}: {
  filters: Filters;
  empty: ReactNode;
  /** Muestra los totales solo en esta moneda (la de la cuenta). */
  currency?: Currency;
  /** Línea extra con los totales en USD. Cuentas y tarjetas la apagan. */
  withUsd?: boolean;
  /** Controles del filtro (p. ej. el selector de mes): van en la misma fila que los totales. */
  toolbar?: ReactNode;
  /** Fila de filtros, arriba de la tabla. */
  filterBar?: ReactNode;
  /** Pantalla de tarjeta de crédito: sin neto, con los gastos en USD en su lugar. */
  cardView?: boolean;
  /** Vista de una cuenta: sin la columna Cuenta. */
  hideAccount?: boolean;
}) {
  const key = JSON.stringify(filters);
  const [pageSize, setPageSize] = useState<number>(TRANSACTION_PAGE_SIZES[1]);
  const [pageState, setPageState] = useState({ key, page: 0 });
  const page = pageState.key === key ? pageState.page : 0;

  const { data, isPending } = useQuery(
    transactionsQuery({ ...filters, limit: pageSize, offset: page * pageSize }),
  );

  // Una fila por moneda pedida, con ceros si el filtro no trajo nada de esa moneda.
  const rowCurrencies: Currency[] = currency ? [currency] : [...CURRENCIES];
  const fromApi = data ? toTotals(data.totals) : [];
  const totals: Totals[] = rowCurrencies.map(
    (c) => fromApi.find((t) => t.currency === c) ?? { currency: c, income: 0, expense: 0, net: 0 },
  );
  const usdExpense = Number(fromApi.find((t) => t.currency === 'USD')?.expense ?? 0);
  const usd = withUsd ? (data?.totalsUsd ?? { income: '0', expense: '0' }) : null;

  // Qué suma la franja (la regla vive en la API: ver `TransactionPage.totals`).
  const caption =
    data &&
    `Suman ${data.summed} de ${data.total}: ${
      filters.status === 'pending_review' ? 'pendientes' : 'confirmados'
    } ${filters.stats === 'excluded' ? 'fuera de estadísticas' : 'en estadísticas'}`;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      {(isPending || toolbar) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <TotalsStrip
            className="min-w-0 flex-1 basis-full xl:basis-0"
            loading={isPending}
            totals={totals}
            usd={usd}
            cardView={cardView}
            usdExpense={usdExpense}
            caption={caption}
          />
          {toolbar && <div className="ml-auto">{toolbar}</div>}
        </div>
      )}
      {/* Alto mínimo de casi una pantalla: si el filtro deja pocas filas, la página no se acorta y el
          scroll no salta. */}
      <div className="grid min-h-[calc(100dvh-10rem)] grid-cols-[minmax(0,1fr)] content-start gap-4">
        {filterBar}
        <TransactionList
          transactions={data?.items ?? []}
          loading={isPending}
          empty={empty}
          hideAccount={hideAccount}
        />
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
    </div>
  );
}
