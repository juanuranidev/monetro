import {
  IMPORT_MODES,
  type ImportedEmail,
  type ImportStatus,
  MAIL_BANKS,
  type Mailbox,
  type UpdateUserSettingsInput,
  type UserSettings,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Mail, MoreHorizontal, Plus, RefreshCw, RotateCw, Trash2 } from '@/components/icons';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormDialog } from '@/components/form-dialog';
import { EmptyState } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ApiRequestError, api } from '@/lib/api';
import { formatAgo, formatShortDate } from '@/lib/format';
import { settingsQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { ConnectMailboxForm } from './connect-mailbox-form';
import { bankOf } from './bank-mail';
import { AssignImportDialog } from './assign-import-dialog';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export type SyncBaseline = { lastSyncAt: string | null; lastError: string | null; since: number };

type Props = {
  mailboxes: Mailbox[];
  isPending: boolean;
  accounts: { id: string; name: string }[];
  imports: ImportedEmail[];
  syncs: Record<string, SyncBaseline>;
  onStartSync: (mailbox: Mailbox) => void;
  onDropSync: (mailboxId: string) => void;
};

const MODE_LABEL: Record<UserSettings['importMode'], string> = {
  pending_review: 'Dejarlos pendientes de revisar',
  confirmed: 'Crearlos confirmados',
};

const STATUS: Record<ImportStatus, { label: string; className: string }> = {
  imported: { label: 'Importado', className: 'border-positive/40 text-positive' },
  ignored: { label: 'Ignorado', className: 'text-muted-foreground' },
  failed: { label: 'Falló', className: 'border-negative/40 text-negative' },
  pending_assignment: { label: 'Pendiente', className: 'border-warning/50 text-warning' },
};

export function MailImportTab({
  mailboxes,
  isPending,
  accounts,
  imports,
  syncs,
  onStartSync,
  onDropSync,
}: Props) {
  const [connecting, setConnecting] = useState(false);
  const { data: settings } = useQuery(settingsQuery);
  const saveSettings = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );

  return (
    <div className="grid gap-4">
      <PageTutorial tutorial="importacion" />
      <Card data-tutorial="mail-card">
        <CardHeader>
          <CardTitle>Importación por mail</CardTitle>
          <CardDescription>
            Monetro lee los avisos de consumos y transferencias de tu banco en tu Gmail y crea cada
            movimiento. Revisa la casilla cada 5 minutos.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {isPending ? (
            <Skeleton className="h-16" />
          ) : mailboxes.length === 0 ? (
            <EmptyState
              icon={<Mail />}
              title="Conectá tu Gmail"
              description={
                accounts.length
                  ? 'Necesitás una contraseña de aplicación de Google: te mostramos cómo crearla en dos minutos.'
                  : 'Primero creá la cuenta del banco donde van a ir los movimientos.'
              }
              action={
                <Button onClick={() => setConnecting(true)} disabled={!accounts.length}>
                  <Plus /> Conectar Gmail
                </Button>
              }
            />
          ) : (
            <>
              {mailboxes.map((m) => (
                <MailboxRow
                  key={m.id}
                  mailbox={m}
                  syncing={!!syncs[m.id]}
                  accountName={accounts.find((a) => a.id === m.defaultAccountId)?.name}
                  onStartSync={onStartSync}
                  onDropSync={onDropSync}
                />
              ))}
              <Button
                variant="outline"
                className="justify-self-start"
                onClick={() => setConnecting(true)}
              >
                <Plus /> Conectar otra casilla
              </Button>
            </>
          )}

          <div className="grid gap-2 border-t pt-4">
            <span className="text-sm font-medium">Cuando llega un aviso</span>
            <ToggleGroup
              type="single"
              variant="outline"
              value={settings?.importMode}
              data-tutorial="mail-mode"
              onValueChange={(v) =>
                v && saveSettings.mutate({ importMode: v as UserSettings['importMode'] })
              }
              aria-label="Qué hacer con los movimientos importados"
              className="w-full max-w-md"
            >
              {IMPORT_MODES.map((mode) => (
                <ToggleGroupItem
                  key={mode}
                  value={mode}
                  className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
                >
                  {MODE_LABEL[mode]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <p className="text-xs text-muted-foreground">
              Los pendientes no cuentan en los totales hasta que los confirmes.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bancos y avisos</CardTitle>
          <CardDescription>
            Qué mails lee Monetro de cada banco y cuáles procesó. Lo que dice próximamente todavía
            no se importa.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue={MAIL_BANKS[0].name} className="gap-4">
            <TabsList>
              {MAIL_BANKS.map((bank) => (
                <TabsTrigger key={bank.name} value={bank.name}>
                  {bank.name}
                </TabsTrigger>
              ))}
            </TabsList>
            {MAIL_BANKS.map((bank) => {
              const items = imports.filter((i) => bankOf(i.from) === bank.name);
              return (
                <TabsContent key={bank.name} value={bank.name} className="grid gap-5">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className={cn(
                        bank.supported
                          ? 'border-positive/40 text-positive'
                          : 'border-warning/40 text-warning',
                      )}
                    >
                      {bank.supported ? 'Incluido' : 'Próximamente'}
                    </Badge>
                  </div>
                  {bank.notices.length > 0 && (
                    <div className="grid gap-2">
                      <span className="text-sm font-medium">Avisos que lee</span>
                      <div className="grid divide-y rounded-lg border">
                        {bank.notices.map((n) => (
                          <div key={n.kind} className="flex items-center gap-3 px-3 py-2 text-sm">
                            <span className="flex-1">{n.kind}</span>
                            <span
                              className={cn(
                                'text-xs',
                                n.supported ? 'text-positive' : 'text-muted-foreground',
                              )}
                            >
                              {n.supported ? 'Soportado' : 'Próximamente'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {items.length > 0 && (
                    <div className="grid gap-2">
                      <span className="text-sm font-medium">Últimos mails procesados</span>
                      <div className="grid divide-y rounded-lg border px-3">
                        {items.map((i) => {
                          const box = mailboxes.find((m) => m.id === i.mailboxId);
                          return <ImportRow key={i.id} item={i} label={box?.email} />;
                        })}
                      </div>
                    </div>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>
        </CardContent>
      </Card>

      <FormDialog title="Conectar Gmail" open={connecting} onOpenChange={setConnecting}>
        {connecting && <ConnectMailboxForm onDone={() => setConnecting(false)} />}
      </FormDialog>
    </div>
  );
}

/** Un mail procesado. Los ignorados o fallidos se pueden volver a procesar. */
function ImportRow({ item, label }: { item: ImportedEmail; label?: string }) {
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

function MailboxRow({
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
      <span className="grid min-w-0 flex-1 gap-0.5">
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
            {accountName && ` · sin tarjeta van a ${accountName}`}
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
