import type { AuthResponse } from '@monetro/shared';
import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { api, refreshSession, setAccessToken } from '@/lib/api';

/** La sesión vive en la cache de Query; al cargar la app se restaura con la cookie de refresh. */
export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: refreshSession,
  staleTime: Infinity,
  retry: false,
});

export function setSession(queryClient: QueryClient, session: AuthResponse) {
  setAccessToken(session.accessToken);
  queryClient.setQueryData(sessionQuery.queryKey, session);
}

export async function logout(queryClient: QueryClient) {
  await api('/auth/logout', { method: 'POST' });
  setAccessToken(null);
  queryClient.clear();
  queryClient.setQueryData(sessionQuery.queryKey, null);
}
