import {
  IMPORT_MODES,
  type ImportedEmail,
  MAIL_BANKS,
  type Mailbox,
  type UpdateUserSettingsInput,
  type UserSettings,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Mail, Plus } from '@/components/icons';
import { api } from '@/lib/api';
import { useState } from 'react';
import { FormDialog } from '@/components/form-dialog';
import { EmptyState } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { settingsQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { ConnectMailboxForm } from './connect-mailbox-form';
import { bankOf } from './bank-mail';
import { ImportRow, MailboxRow } from './mail-rows';
import type { SyncBaseline } from './use-mail-syncs';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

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
