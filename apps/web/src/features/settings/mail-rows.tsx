import type { ImportedEmail, ImportStatus, Mailbox } from '@monetro/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Mail, MoreHorizontal, RefreshCw, RotateCw, Trash2 } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ApiRequestError, api } from '@/lib/api';
import { formatAgo, formatShortDate } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { AssignImportDialog } from './assign-import-dialog';

const STATUS: Record<ImportStatus, { label: string; className: string }> = {
  imported: { label: 'Importado', className: 'border-positive/40 text-positive' },
  ignored: { label: 'Ignorado', className: 'text-muted-foreground' },
  failed: { label: 'Falló', className: 'border-negative/40 text-negative' },
  pending_assignment: { label: 'Pendiente', className: 'border-warning/50 text-warning' },
};
/** Un mail procesado. Los ignorados o fallidos se pueden volver a procesar. */
export function ImportRow({ item, label }: { item: ImportedEmail; label?: string }) {
  const retry = useApiMutation(
    () => api(`/mail/imports/${item.id}/retry`, { method: 'POST' }),
    [['imports'], ['mailboxes'], ['transactions'], ['balances']],
    'El aviso se vuelve a revisar en la próxima sincronización',
  );
  const retryable = (item.status === 'ignored' || item.status === 'failed') && !item.transactionId;
  const [assigning, setAssigning] = useState(false);
  return (
    <div className="flex items-center gap-3 py-2.5 text-sm">
      <Badge variant="outline" className={cn('w-20 justify-center', STATUS[item.status].className)}>
        {STATUS[item.status].label}
      </Badge>
      <span className="grid min-w-0 flex-1">
        <span className="truncate">{item.subject || '(sin asunto)'}</span>
        <span className="truncate text-xs text-muted-foreground">
          <span className="font-medium text-foreground/80">{label ?? 'Casilla desconectada'}</span>
          {' · '}
          {item.detail ?? item.from}
        </span>
      </span>
      <span className="text-xs text-muted-foreground">{formatShortDate(item.receivedAt)}</span>
      {retryable && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Reprocesar este aviso"
          title="Reprocesar este aviso"
          disabled={retry.isPending}
          onClick={() => retry.mutate(undefined)}
        >
          <RotateCw className="size-4" />
        </Button>
      )}
      {item.status === 'pending_assignment' && (
        <>
          <Button size="sm" variant="outline" onClick={() => setAssigning(true)}>
            Asignar
          </Button>
          <AssignImportDialog item={item} open={assigning} onOpenChange={setAssigning} />
        </>
      )}
    </div>
  );
}

export function MailboxRow({
  mailbox,
  syncing,
  accountName,
  onStartSync,
  onDropSync,
}: {
  mailbox: Mailbox;
  syncing: boolean;
  accountName?: string;
  onStartSync: (mailbox: Mailbox) => void;
  onDropSync: (mailboxId: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const sync = useApiMutation(
    () => api(`/mail/mailboxes/${mailbox.id}/sync`, { method: 'POST' }),
    [['mailboxes'], ['imports'], ['transactions']],
  );
  const remove = useApiMutation(
    () => api(`/mail/mailboxes/${mailbox.id}`, { method: 'DELETE' }),
    [['mailboxes']],
    'Casilla desconectada',
  );

  const runSync = () => {
    onStartSync(mailbox);
    sync.mutate(undefined, {
      onError: (e) => {
        onDropSync(mailbox.id);
        toast.error(
          e instanceof ApiRequestError ? e.body.error.message : 'No se pudo revisar la casilla',
        );
      },
    });
  };

  const busy = syncing || sync.isPending;

  return (
    <div className="flex items-center gap-3 rounded-lg border px-4 py-3">
      <span className="grid size-9 place-items-center rounded-lg bg-muted">
        <Mail className="size-4" />
      </span>
      <span className="grid min-h-10 min-w-0 flex-1 content-center gap-0.5">
        <span className="truncate font-medium">{mailbox.email}</span>
        {syncing ? (
          <span className="truncate text-xs text-primary" role="status">
            Revisando avisos nuevos…
          </span>
        ) : mailbox.lastError ? (
          <span className="truncate text-xs text-negative" title={mailbox.lastError}>
            Error al sincronizar: {mailbox.lastError}
          </span>
        ) : (
          <span className="truncate text-xs text-muted-foreground">
            {mailbox.lastSyncAt
              ? `Revisado ${formatAgo(mailbox.lastSyncAt)}`
              : 'Esperando la primera revisión'}
            {accountName
              ? ` · sin tarjeta van a ${accountName}`
              : ' · sin tarjeta: quedan pendientes de asignar'}
          </span>
        )}
      </span>
      <Button
        data-tutorial="mail-sync"
        variant="outline"
        size="sm"
        onClick={runSync}
        disabled={busy}
      >
        <RefreshCw className={cn(busy && 'animate-spin')} /> Revisar ahora
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Acciones de ${mailbox.email}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <Trash2 /> Desconectar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`¿Desconectar ${mailbox.email}?`}
        description="Monetro deja de leer esta casilla. Los movimientos importados quedan. Revocá también la contraseña en myaccount.google.com/apppasswords."
        confirmLabel="Desconectar"
        onConfirm={() => remove.mutateAsync(undefined)}
      />
    </div>
  );
}
