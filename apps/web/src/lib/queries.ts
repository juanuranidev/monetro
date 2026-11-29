import type {
  Account,
  AccountBalance,
  Category,
  CreditCard,
  ListTransactionsQuery,
  Transaction,
} from '@monetro/shared';
import {
  type QueryKey,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from './api';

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

export const balancesQuery = queryOptions({
  queryKey: ['balances'],
  queryFn: () => api<AccountBalance[]>('/reporting/account-balances'),
});

export const transactionsQuery = (filters: ListTransactionsQuery) =>
  queryOptions({
    queryKey: ['transactions', filters],
    queryFn: () =>
      api<Transaction[]>(
        `/transactions?${new URLSearchParams(
          Object.entries(filters).filter((e): e is [string, string] => !!e[1]),
        )}`,
      ),
  });

/** Mutación que, al terminar bien, refresca las queries indicadas. */
export function useApiMutation<V, R = unknown>(fn: (vars: V) => Promise<R>, refresh: QueryKey[]) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all(refresh.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
