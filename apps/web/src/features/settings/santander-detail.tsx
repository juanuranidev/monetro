import { api } from '@/lib/api';
import {
  IMPORT_MODES,
  type IntegrationInfo,
  type UpdateUserSettingsInput,
  type UserSettings,
} from '@monetro/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BankLogo } from '@/components/bank-logo';
import { Pagination } from '@/components/pagination';
import { FormDialog } from '@/components/form-dialog';
import { Mail, Plus } from '@/components/icons';
import { EmptyState } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatAgo } from '@/lib/format';
import { mailImportsQuery, mailStatusQuery, settingsQuery, useApiMutation } from '@/lib/queries';
import { SANTANDER_SENDER } from './bank-mail';
import { ConnectMailboxForm } from './connect-mailbox-form';
import { BANK_LOGO_SLUG, LOGO_TILE, METHOD_LABEL } from './integration-meta';
import { ReadList, Section, StepList } from './integration-parts';
import { ImportRow, MailboxRow } from './mail-rows';
import { useMailSyncs } from './use-mail-syncs';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

type Tone = 'positive' | 'warning' | 'neutral';

/** Avisos por página en el historial de mails. */
const HISTORY_PAGE_SIZE = 15;

const TONE: Record<Tone, string> = {
  positive: 'border-positive/40 text-positive',
  warning: 'border-warning/50 text-warning',
  neutral: 'text-muted-foreground',
};

const MODE_LABEL: Record<UserSettings['importMode'], string> = {
  pending_review: 'Dejarlos pendientes de revisar',
  confirmed: 'Crearlos confirmados',
};

/** Detalle de Santander: se conecta por mail. Las casillas son el medio y se administran acá. */
export function SantanderDetail({ info }: { info: IntegrationInfo }) {
  const mail = useMailSyncs();
  const { data: status, isPending: statusPending } = useQuery(mailStatusQuery);
  const { data: settings } = useQuery(settingsQuery);
  const saveSettings = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );
  const [connecting, setConnecting] = useState(false);

  const connected = mail.mailboxes.length > 0;
  const allDisabled = connected && mail.mailboxes.every((m) => !m.enabled);
  const statusLabel = !connected
    ? { label: 'Sin conectar', tone: 'neutral' as const }
    : allDisabled
      ? { label: 'Desactivada', tone: 'warning' as const }
      : { label: 'Conectado', tone: 'positive' as const };
  const [historyPage, setHistoryPage] = useState(0);
  const { data: history } = useQuery({
    ...mailImportsQuery(HISTORY_PAGE_SIZE, historyPage * HISTORY_PAGE_SIZE, SANTANDER_SENDER),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="grid gap-4">
      <PageTutorial tutorial="santander" />
      <header className="flex flex-wrap items-start gap-4">
        <BankLogo slug={BANK_LOGO_SLUG[info.slug]} name={info.name} className={LOGO_TILE} />
        <div className="grid min-w-0 flex-1 gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-title">{info.name}</h2>
            <Badge variant="outline" className="text-muted-foreground">
              {METHOD_LABEL[info.method]}
            </Badge>
            {!mail.isPending && (
              <Badge variant="outline" className={TONE[statusLabel.tone]}>
                {statusLabel.label}
              </Badge>
            )}
          </div>
          <div className="text-sm text-muted-foreground">
            {statusPending ? (
              <Skeleton className="inline-block h-5 w-56 align-middle" />
            ) : status?.lastEmailAt ? (
              <>Último mail llegado {formatAgo(status.lastEmailAt)}</>
            ) : (
              'Todavía no llegó ningún aviso de este banco.'
            )}
          </div>
        </div>
      </header>

      <Section title="Cómo se conecta">
        <StepList steps={info.steps} />
      </Section>

      <Section title="Qué lee">
        <div className="grid gap-4 md:grid-cols-2">
          <ReadList title="Lee" items={info.reads} reads />
          <ReadList title="No lee" items={info.ignores} reads={false} />
        </div>
      </Section>

      <Section title="Casillas" tutorial="mail-card">
        {mail.isPending ? (
          <Skeleton className="h-16 rounded-xl" />
        ) : !connected ? (
          <EmptyState
            icon={<Mail />}
            title="Conectá una casilla de Gmail"
            description={
              mail.accounts.length
                ? 'Necesitás una contraseña de aplicación de Google: te mostramos cómo crearla en dos minutos.'
                : 'Primero creá la cuenta del banco donde van a ir los movimientos.'
            }
            action={
              <Button onClick={() => setConnecting(true)} disabled={!mail.accounts.length}>
                <Plus /> Conectar casilla
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3">
            {mail.mailboxes.map((m) => (
              <MailboxRow
                key={m.id}
                mailbox={m}
                syncing={!!mail.syncs[m.id]}
                accountName={mail.accounts.find((a) => a.id === m.defaultAccountId)?.name}
                onStartSync={mail.startSync}
                onDropSync={mail.dropSync}
              />
            ))}
            <Button
              variant="outline"
              className="justify-self-start"
              onClick={() => setConnecting(true)}
            >
              <Plus /> Conectar otra casilla
            </Button>
          </div>
        )}

        {connected && (
          <div className="grid gap-2 pt-4">
            <span className="text-sm font-medium">Cuando llega un aviso</span>
            <ToggleGroup
              type="single"
              data-tutorial="mail-mode"
              variant="outline"
              value={settings?.importMode}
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
        )}
      </Section>

      <Section title="Historial de mails" tutorial="santander-history">
        {!history || history.total === 0 ? (
          <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
            Todavía no se procesó ningún aviso de este banco.
          </p>
        ) : (
          <div className="grid gap-3">
            <div className="grid divide-y rounded-xl border px-4">
              {history.items.map((item) => (
                <ImportRow
                  key={item.id}
                  item={item}
                  label={mail.mailboxes.find((m) => m.id === item.mailboxId)?.email}
                />
              ))}
            </div>
            <Pagination
              page={historyPage}
              pageSize={HISTORY_PAGE_SIZE}
              total={history.total}
              onPageChange={setHistoryPage}
            />
          </div>
        )}
      </Section>

      <FormDialog title="Conectar casilla" open={connecting} onOpenChange={setConnecting}>
        {connecting && <ConnectMailboxForm onDone={() => setConnecting(false)} />}
      </FormDialog>
    </div>
  );
}
