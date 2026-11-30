import type { TutorialKey, TutorialsState } from '@monetro/shared';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';

export const tutorialsQuery = queryOptions({
  queryKey: ['tutorials'],
  queryFn: () => api<TutorialsState>('/users/me/tutorials'),
});

/** Marca tutoriales como vistos. Se aplica al instante en la caché y se revierte si falla. */
export function useMarkTutorialsSeen() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (keys: TutorialKey[]) =>
      api<TutorialsState>('/users/me/tutorials/seen', { method: 'POST', body: { keys } }),
    onMutate: async (keys) => {
      await queryClient.cancelQueries(tutorialsQuery);
      const previous = queryClient.getQueryData(tutorialsQuery.queryKey);
      queryClient.setQueryData<TutorialsState>(tutorialsQuery.queryKey, {
        seen: [...new Set([...(previous?.seen ?? []), ...keys])],
      });
      return { previous };
    },
    onError: (_error, _keys, context) => {
      queryClient.setQueryData(tutorialsQuery.queryKey, context?.previous);
    },
  });
}

export function useResetTutorials() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<TutorialsState>('/users/me/tutorials', { method: 'DELETE' }),
    onSuccess: (state) => {
      queryClient.setQueryData(tutorialsQuery.queryKey, state);
      toast.success('Tutoriales reiniciados. Se muestran otra vez al entrar a cada pantalla.');
    },
    onError: () => toast.error('No se pudieron reiniciar los tutoriales'),
  });
}
