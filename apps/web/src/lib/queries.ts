import type {
  CashExtra,
  CashProjection,
  Currency,
  TransferSuggestion,
  Account,
  AccountBalance,
  Bank,
  Category,
  CategoryUsage,
  CreditCard,
  DashboardData,
  DashboardLayout,
  DashboardQuery,
  DollarRate,
  FixedDeposit,
  ImportedEmailsPage,
  Mailbox,
  RecurringCandidate,
  RecurringExpense,
  RecurringOccurrence,
  RecurringPaymentSuggestion,
  ListTransactionsQuery,
  MailStatus,
  MercadoPagoConnection,
  MercadoPagoPaymentsPage,
  Rule,
  TransactionPage,
  UserSettings,
  CardSpendingData,
  CardSpendingQuery,
  CategoryInflationData,
  CategoryInflationQuery,
  RealSalaryData,
  RealSalaryQuery,
  YearlyData,
  YearlyQuery,
} from '@monetro/shared';
import {
  keepPreviousData,
  type QueryKey,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from './api';
import { setDateFormat } from './format';
import { closeRefreshAnimation, openRefreshAnimation } from './refresh-animation';

export const accountsQuery = queryOptions({
  queryKey: ['accounts'],
  queryFn: () => api<Account[]>('/accounts'),
});

export const cardsQuery = queryOptions({
  queryKey: ['credit-cards'],
  queryFn: () => api<CreditCard[]>('/credit-cards'),
});

export const categoriesQuery = queryOptions({
  queryKey: ['categories'],
  queryFn: () => api<Category[]>('/categories'),
});

/** Movimientos, último uso y reglas de cada categoría. Se recalcula al cambiar movimientos o reglas. */
export const categoriesUsageQuery = queryOptions({
  queryKey: ['categories-usage'],
  queryFn: () => api<CategoryUsage[]>('/reporting/categories'),
});

export const banksQuery = queryOptions({
  queryKey: ['banks'],
  queryFn: () => api<Bank[]>('/banks'),
});

export const fixedDepositsQuery = queryOptions({
  queryKey: ['fixed-deposits'],
  queryFn: () => api<FixedDeposit[]>('/fixed-deposits'),
});

export const recurringExpensesQuery = queryOptions({
  queryKey: ['recurring-expenses'],
  queryFn: () => api<RecurringExpense[]>('/recurring-expenses'),
});

/** Lo que toca pagar en un mes ("AAAA-MM"). */
export const recurringOccurrencesQuery = (period: string) =>
  queryOptions({
    queryKey: ['recurring-expenses', 'occurrences', period],
    queryFn: () => api<RecurringOccurrence[]>(`/recurring-expenses/occurrences?period=${period}`),
  });

/** Gastos que se vienen repitiendo y todavía no son recurrentes. */
export const recurringCandidatesQuery = queryOptions({
  queryKey: ['recurring-expenses', 'candidates'],
  queryFn: () => api<RecurringCandidate[]>('/recurring-expenses/candidates'),
});

/** Movimientos que podrían ser el pago de una ocurrencia. */
export const recurringSuggestionsQuery = (occurrenceId: string) =>
  queryOptions({
    queryKey: ['recurring-expenses', 'suggestions', occurrenceId],
    queryFn: () =>
      api<RecurringPaymentSuggestion[]>(
        `/recurring-expenses/occurrences/${occurrenceId}/suggestions`,
      ),
  });

/** Vencimientos futuros de un gasto que todavía no se pagaron. */
export const recurringFutureCountQuery = (expenseId: string) =>
  queryOptions({
    queryKey: ['recurring-expenses', 'future-count', expenseId],
    queryFn: () => api<{ count: number }>(`/recurring-expenses/${expenseId}/future-count`),
  });

export const balancesQuery = queryOptions({
  queryKey: ['balances'],
  queryFn: () => api<AccountBalance[]>('/reporting/account-balances'),
});

export const transactionsQuery = (filters: ListTransactionsQuery) =>
  queryOptions({
    queryKey: ['transactions', filters],
    // Al cambiar de página se muestra la anterior mientras llega la nueva, sin parpadear.
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<TransactionPage>(
        `/transactions?${new URLSearchParams(
          Object.entries(filters)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => [k, String(v)]),
        )}`,
      ),
  });

/** Mutación que al terminar bien refresca las queries indicadas y, si se pasa, muestra un toast. */
export function useApiMutation<V, R = unknown>(
  fn: (vars: V) => Promise<R>,
  refresh: QueryKey[],
  successMessage?: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      openRefreshAnimation();
      try {
        await Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      } finally {
        // TanStack Query avisa a React en un lote con un timer propio: la ventana tiene que seguir
        // abierta hasta que los componentes con datos nuevos se pintan, si no los totales de arriba
        // (que se redibujan después que la barra lateral) ya no se animan.
        setTimeout(closeRefreshAnimation, 300);
      }
      if (successMessage) toast.success(successMessage);
    },
  });
}

/** Pares de movimientos que parecen una transferencia entre cuentas propias (vacío si está apagado). */
export const transferSuggestionsQuery = queryOptions({
  queryKey: ['transfer-suggestions'],
  queryFn: () => api<TransferSuggestion[]>('/transactions/transfer-suggestions'),
});

export const settingsQuery = queryOptions({
  queryKey: ['settings'],
  queryFn: async () => {
    const settings = await api<UserSettings>('/users/me/settings');
    setDateFormat(settings.dateFormat);
    return settings;
  },
});

export const mailboxesQuery = queryOptions({
  queryKey: ['mailboxes'],
  queryFn: () => api<Mailbox[]>('/mail/mailboxes'),
  // Mientras se sincroniza, el estado cambia solo: se refresca seguido.
  refetchInterval: 15_000,
});

export const mercadopagoQuery = queryOptions({
  queryKey: ['mercadopago'],
  // Sin conexión la API responde sin cuerpo (api() lo devuelve undefined): se guarda como null.
  queryFn: async () =>
    (await api<MercadoPagoConnection | undefined>('/mercadopago/connection')) ?? null,
  refetchInterval: 15_000,
});

export const mercadopagoPaymentsQuery = (limit: number, offset: number) =>
  queryOptions({
    queryKey: ['mercadopago', 'payments', limit, offset],
    queryFn: () =>
      api<MercadoPagoPaymentsPage>(`/mercadopago/payments?limit=${limit}&offset=${offset}`),
  });

export const mailStatusQuery = queryOptions({
  queryKey: ['mail-status'],
  queryFn: () => api<MailStatus>('/mail/status'),
  refetchInterval: 15_000,
});

/** Una página del historial de avisos; `from` filtra por remitente. */
export const mailImportsQuery = (limit: number, offset: number, from?: string) =>
  queryOptions({
    queryKey: ['imports', { limit, offset, from: from ?? null }],
    queryFn: () => {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (from) params.set('from', from);
      return api<ImportedEmailsPage>(`/mail/imports?${params}`);
    },
    refetchInterval: 15_000,
  });

export const rulesQuery = queryOptions({
  queryKey: ['rules'],
  queryFn: () => api<Rule[]>('/rules'),
});

export const dashboardLayoutQuery = queryOptions({
  queryKey: ['dashboard-layout'],
  queryFn: () => api<DashboardLayout>('/users/me/dashboard'),
});

/** Cotización del dólar Nación (venta, Ámbito). Cambia una vez por día, así que no se refresca seguido. */
export const dollarRateQuery = queryOptions({
  queryKey: ['dollar-rate'],
  queryFn: () => api<DollarRate | null>('/currencies/dollar'),
  staleTime: 60 * 60 * 1000,
});

export const dashboardDataQuery = (query: DashboardQuery) =>
  queryOptions({
    queryKey: ['dashboard', query],
    queryFn: () => api<DashboardData>(`/reporting/dashboard?${new URLSearchParams(query)}`),
    // Muestra el período anterior mientras llega el nuevo, sin parpadear a esqueleto.
    placeholderData: (previous) => previous,
  });

export const cardSpendingQuery = (query: CardSpendingQuery) =>
  queryOptions({
    queryKey: ['card-spending', query],
    queryFn: () => api<CardSpendingData>(`/reporting/card-spending?${new URLSearchParams(query)}`),
    placeholderData: (previous) => previous,
  });

export const yearlyDataQuery = (query: YearlyQuery) =>
  queryOptions({
    queryKey: ['yearly', query],
    queryFn: () =>
      api<YearlyData>(
        `/reporting/yearly?${new URLSearchParams(
          Object.entries(query)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        )}`,
      ),
    placeholderData: (previous) => previous,
  });

export const categoryInflationQuery = (query: CategoryInflationQuery) =>
  queryOptions({
    queryKey: ['category-inflation', query],
    queryFn: () =>
      api<CategoryInflationData>(
        `/reporting/category-inflation?${new URLSearchParams(
          Object.entries(query)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        )}`,
      ),
    placeholderData: (previous) => previous,
  });

export const realSalaryQuery = (query: RealSalaryQuery) =>
  queryOptions({
    queryKey: ['real-salary', query],
    queryFn: () =>
      api<RealSalaryData>(
        `/reporting/real-salary?${new URLSearchParams(
          Object.entries(query)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, String(v)]),
        )}`,
      ),
    placeholderData: (previous) => previous,
  });

export interface CashProjectionParams {
  currency: Currency;
  months: number;
  /** Vacío: el promedio de los sueldos del año. */
  salary: string;
  otherExpenses: string;
  extras: CashExtra[];
  /** Gastos recurrentes que no se descuentan. */
  skipRecurring: string[];
}

export const cashProjectionQuery = (p: CashProjectionParams) =>
  queryOptions({
    queryKey: ['cash-projection', p],
    queryFn: () => {
      const params = new URLSearchParams({
        currency: p.currency,
        months: String(p.months),
        otherExpenses: p.otherExpenses || '0',
        extras: JSON.stringify(p.extras),
        skipRecurring: p.skipRecurring.join(','),
      });
      if (p.salary) params.set('salary', p.salary);
      return api<CashProjection>(`/reporting/cash-projection?${params}`);
    },
    placeholderData: (previous) => previous,
  });
