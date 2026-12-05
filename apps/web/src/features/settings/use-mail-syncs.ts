import type { Mailbox } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { accountsQuery, importsQuery, mailboxesQuery } from '@/lib/queries';

export type SyncBaseline = { lastSyncAt: string | null; lastError: string | null; since: number };

// Una revisión que no termina en dos minutos sigue en cola: se avisa y se libera el botón.
const SYNC_TIMEOUT_MS = 2 * 60_000;

/**
 * Casillas, avisos y cuentas, con las revisiones en curso. La usan Configuración y el detalle de Santander.
 */
export function useMailSyncs() {
  const [syncs, setSyncs] = useState<Record<string, SyncBaseline>>({});
  // Con una revisión en curso, la casilla se refresca cada 2 s para ver el resultado.
  const { data: mailboxes = [], isPending } = useQuery({
    ...mailboxesQuery,
    refetchInterval: Object.keys(syncs).length ? 2_000 : 15_000,
  });
  const { data: imports = [] } = useQuery(importsQuery);
  const { data: accounts = [] } = useQuery(accountsQuery);

  const dropSync = (id: string) =>
    setSyncs((s) => {
      const next = { ...s };
      delete next[id];
      return next;
    });

  const startSync = (m: Mailbox) =>
    setSyncs((s) => ({
      ...s,
      [m.id]: { lastSyncAt: m.lastSyncAt, lastError: m.lastError, since: Date.now() },
    }));

  useEffect(() => {
    for (const [id, base] of Object.entries(syncs)) {
      const m = mailboxes.find((x) => x.id === id);
      if (!m || (m.lastSyncAt === base.lastSyncAt && m.lastError === base.lastError)) continue;
      if (m.lastError) toast.error(`No se pudo revisar ${m.email}: ${m.lastError}`);
      else toast.success(`Revisión terminada: ${m.email}`);
      dropSync(id);
    }
  }, [mailboxes, syncs]);

  useEffect(() => {
    const timers = Object.entries(syncs).map(([id, base]) =>
      setTimeout(
        () => {
          toast.info('La revisión sigue en cola. Los avisos nuevos aparecen en unos minutos.');
          dropSync(id);
        },
        Math.max(0, base.since + SYNC_TIMEOUT_MS - Date.now()),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [syncs]);

  return { mailboxes, isPending, imports, accounts, syncs, startSync, dropSync };
}
