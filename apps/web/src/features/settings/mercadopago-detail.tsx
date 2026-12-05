import { zodResolver } from '@hookform/resolvers/zod';
import {
  type IntegrationInfo,
  type MercadoPagoConnection,
  type MercadoPagoPayment,
  type MercadoPagoPaymentsPage,
  connectMercadoPagoSchema,
} from '@monetro/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { BankLogo } from '@/components/bank-logo';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PendingLabel } from '@/components/pending-label';
import { FormField } from '@/components/form-field';
import { AlertTriangle, Copy, ExternalLink, Inbox, RefreshCw, Trash2 } from '@/components/icons';
import { EmptyState } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { formatAgo, formatDateInList } from '@/lib/format';
import { mercadopagoPaymentsQuery, mercadopagoQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { BANK_LOGO_SLUG, LOGO_TILE, METHOD_LABEL } from './integration-meta';
import { ReadList, Section, StepList } from './integration-parts';

type Values = z.input<typeof connectMercadoPagoSchema>;
type Output = z.output<typeof connectMercadoPagoSchema>;

const REFRESH = [['mercadopago'], ['accounts'], ['balances'], ['transactions']];
const PAYMENTS_PAGE_SIZE = 20;
const TIME_ZONE = 'America/Argentina/Buenos_Aires';

const MANUAL_STEPS = [
  <>
    Entrá a{' '}
    <a
      href="https://www.mercadopago.com.ar/developers/panel/app"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
    >
      mercadopago.com.ar/developers <ExternalLink className="size-3" />
    </a>
    , tocá <strong>Crear aplicación</strong>. Nombre: «Monetro». Elegí pagos online, desarrollo
    propio y <strong>Checkout Pro</strong>.
  </>,
  <>
    Abrí la aplicación, entrá a <strong>Credenciales de producción</strong> y copiá el{' '}
    <strong>Access Token</strong> (empieza con <code>APP_USR-</code>). Mercado Pago puede pedirte
    confirmar tu identidad con el celular.
  </>,
  <>
    Pegalo acá y escribí tu <strong>saldo actual</strong> de Mercado Pago (lo ves en la app). Se usa
    para dejar el saldo de Monetro igual al real.
  </>,
];

const CLAUDE_STEPS = [
  <>
    Conectá el MCP oficial de Mercado Pago a Claude con la dirección{' '}
    <code>https://mcp.mercadopago.com/mcp</code> e iniciá sesión con tu cuenta.
  </>,
  <>Copiá el mensaje de abajo y pegalo en Claude.</>,
  <>
    Claude crea la aplicación por vos y te dice dónde copiar el token. Ese token lo pegás vos acá:
    Claude no tiene que verlo ni mostrarlo.
  </>,
];

const CLAUDE_MESSAGE =
  'Con el MCP de Mercado Pago, creá una aplicación llamada Monetro para pagos online con Checkout Pro y decime paso a paso dónde copiar el Access Token de producción. No me pidas el token ni lo muestres en el chat: lo copio yo y lo pego en Monetro.';

const TONE = {
  positive: 'border-positive/40 text-positive',
  warning: 'border-warning/50 text-warning',
  negative: 'border-negative/40 text-negative',
  neutral: 'text-muted-foreground',
} as const;

const PAYMENT_STATUS: Record<
  MercadoPagoPayment['status'],
  { label: string; tone: keyof typeof TONE }
> = {
  imported: { label: 'Importado', tone: 'positive' },
  ignored: { label: 'Ignorado', tone: 'neutral' },
  failed: { label: 'Error', tone: 'negative' },
};

function connectionStatus(connection: MercadoPagoConnection | null) {
  if (!connection) return { label: 'Sin conectar', tone: 'neutral' as const };
  if (!connection.enabled) return { label: 'Requiere atención', tone: 'warning' as const };
  return { label: 'Conectado', tone: 'positive' as const };
}

/** Fecha y hora exactas, para el tooltip de la última sincronización. */
function formatExact(iso: string) {
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

/** Fecha y hora de un pago: la fecha en el formato elegido (sin año si es el actual) y la hora en 24 h. */
function formatWhen(iso: string) {
  const time = new Intl.DateTimeFormat('es-AR', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
  return `${formatDateInList(iso)}, ${time}`;
}

function ConnectForm({ onDone }: { onDone: () => void }) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(connectMercadoPagoSchema),
    defaultValues: { accessToken: '', currentBalance: '' },
  });
  const connect = useApiMutation(
    (body: Output) => api('/mercadopago/connection', { method: 'POST', body }),
    REFRESH,
    'Mercado Pago conectado. Ya está trayendo los últimos 90 días.',
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => connect.mutate(v, { onSuccess: onDone }))}
    >
      <FormField
        label="Access Token de producción"
        autoComplete="off"
        spellCheck={false}
        placeholder="APP_USR-…"
        className="font-mono"
        error={errors.accessToken?.message}
        {...form.register('accessToken')}
      />
      <FormField
        label="Saldo actual de Mercado Pago"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0"
        className="tabular-nums"
        error={errors.currentBalance?.message}
        {...form.register('currentBalance')}
      />
      <FormError error={connect.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={connect.isPending}>
          <PendingLabel pending={connect.isPending} idle="Conectar" busy="Conectando…" />
        </Button>
      </div>
    </form>
  );
}

function ClaudeSetup({ onHaveToken }: { onHaveToken: () => void }) {
  const copy = () =>
    navigator.clipboard
      .writeText(CLAUDE_MESSAGE)
      .then(() => toast.success('Mensaje copiado'))
      .catch(() => toast.error('No se pudo copiar. Seleccionalo y copialo a mano.'));
  return (
    <div className="grid gap-5">
      <StepList steps={CLAUDE_STEPS} />
      <div className="flex items-start justify-between gap-3 rounded-lg border p-4 text-sm">
        <p className="leading-relaxed">{CLAUDE_MESSAGE}</p>
        <Button variant="outline" size="sm" onClick={copy} className="shrink-0">
          <Copy /> Copiar
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Claude te guía, pero el token siempre lo copiás vos.
      </p>
      <div className="flex justify-end">
        <Button onClick={onHaveToken}>Ya tengo el token</Button>
      </div>
    </div>
  );
}

function SetupView({ onDone }: { onDone: () => void }) {
  const [tab, setTab] = useState('yo');
  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-5">
      <TabsList className="w-full">
        <TabsTrigger value="yo" className="flex-1">
          Lo hago yo
        </TabsTrigger>
        <TabsTrigger value="claude" className="flex-1">
          Que lo haga Claude
        </TabsTrigger>
      </TabsList>
      <TabsContent value="yo" className="grid gap-5">
        <StepList steps={MANUAL_STEPS} />
        <ConnectForm onDone={onDone} />
      </TabsContent>
      <TabsContent value="claude">
        <ClaudeSetup onHaveToken={() => setTab('yo')} />
      </TabsContent>
    </Tabs>
  );
}

/** Lista de lo que lee o ignora: sin tabla, con un punto o un check por línea. */
function PaymentsSkeleton() {
  return (
    <div className="grid gap-1" aria-hidden>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-11 rounded-lg" />
      ))}
    </div>
  );
}

function PaymentsHistory({
  payments,
  page,
  onPageChange,
  connected,
  onSync,
  syncing,
  onConnect,
}: {
  payments: MercadoPagoPaymentsPage | undefined;
  page: number;
  onPageChange: (page: number) => void;
  connected: boolean;
  onSync: () => void;
  syncing: boolean;
  onConnect: () => void;
}) {
  if (!payments || payments.total === 0) {
    return (
      <EmptyState
        icon={<Inbox />}
        title="Todavía no se importó ningún pago"
        description={
          connected
            ? 'Los pagos y cobros nuevos aparecen acá apenas se revisan.'
            : 'Conectá Mercado Pago para empezar a traer tus pagos.'
        }
        action={
          connected ? (
            <Button variant="outline" size="sm" onClick={onSync} disabled={syncing}>
              <RefreshCw /> Revisar ahora
            </Button>
          ) : (
            <Button size="sm" onClick={onConnect}>
              Conectar
            </Button>
          )
        }
      />
    );
  }

  return (
    <>
      {/* Celular: dos líneas por pago, sin tabla con scroll horizontal. */}
      <ul className="grid divide-y rounded-xl border md:hidden">
        {payments.items.map((payment) => (
          <li key={payment.id} className="grid gap-1 px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="tabular-nums">{formatWhen(payment.createdAt)}</span>
              <PaymentBadge status={payment.status} />
            </div>
            <div className="flex items-center justify-between gap-3 text-muted-foreground">
              <span className="min-w-0 truncate">{payment.detail ?? '—'}</span>
              {payment.transactionId && <MovementLink />}
            </div>
          </li>
        ))}
      </ul>

      {/* Escritorio: tabla. */}
      <div className="hidden overflow-hidden rounded-xl border md:block">
        <Table>
          <TableHeader>
            <TableRow className="h-10 hover:bg-transparent">
              <TableHead className="text-label">Fecha</TableHead>
              <TableHead className="text-label">Estado</TableHead>
              <TableHead className="text-label">Motivo</TableHead>
              <TableHead className="text-label">Movimiento</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.items.map((payment) => (
              <TableRow key={payment.id} className="h-11">
                <TableCell className="tabular-nums">{formatWhen(payment.createdAt)}</TableCell>
                <TableCell>
                  <PaymentBadge status={payment.status} />
                </TableCell>
                <TableCell className="text-muted-foreground">{payment.detail ?? '—'}</TableCell>
                <TableCell>{payment.transactionId ? <MovementLink /> : '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {payments.total > PAYMENTS_PAGE_SIZE && (
        <PaymentsPager page={page} total={payments.total} onPageChange={onPageChange} />
      )}
    </>
  );
}

/** Paginado del historial: cuenta las líneas y pasa entre páginas de 20. */
function PaymentsPager({
  page,
  total,
  onPageChange,
}: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const lastPage = Math.ceil(total / PAYMENTS_PAGE_SIZE) - 1;
  const from = page * PAYMENTS_PAGE_SIZE + 1;
  const to = Math.min(total, (page + 1) * PAYMENTS_PAGE_SIZE);
  return (
    <nav
      aria-label="Paginado del historial de pagos"
      className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"
    >
      <span className="tabular-nums">
        Mostrando {from}–{to} de {total}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page === 0}
        >
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= lastPage}
        >
          Siguiente
        </Button>
      </div>
    </nav>
  );
}

function PaymentBadge({ status }: { status: MercadoPagoPayment['status'] }) {
  const { label, tone } = PAYMENT_STATUS[status];
  return (
    <Badge variant="outline" className={cn('w-20 justify-center', TONE[tone])}>
      {label}
    </Badge>
  );
}

function MovementLink() {
  return (
    <Link
      to="/transactions"
      className="inline-flex shrink-0 items-center gap-1 text-primary underline-offset-2 hover:underline"
    >
      Ver en movimientos <ExternalLink className="size-3" />
    </Link>
  );
}

export function MercadoPagoDetail({ info }: { info: IntegrationInfo }) {
  const { data: connection = null, isPending } = useQuery(mercadopagoQuery);
  const [paymentsPage, setPaymentsPage] = useState(0);
  const { data: payments, isPending: paymentsPending } = useQuery({
    ...mercadopagoPaymentsQuery(PAYMENTS_PAGE_SIZE, paymentsPage * PAYMENTS_PAGE_SIZE),
    // Al pasar de página se mantiene la anterior hasta que llega la nueva: no salta el layout.
    placeholderData: keepPreviousData,
  });
  const [reconnecting, setReconnecting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const status = connectionStatus(connection);
  const showSetup = !connection || reconnecting;

  const sync = useApiMutation(
    () => api('/mercadopago/connection/sync', { method: 'POST' }),
    REFRESH,
    'Revisión en curso. Los movimientos nuevos aparecen en unos segundos.',
  );
  const disconnect = useApiMutation(
    (deleteAccount: boolean) =>
      api(`/mercadopago/connection?deleteAccount=${deleteAccount}`, { method: 'DELETE' }),
    REFRESH,
    'Mercado Pago desconectado',
  );

  const onSync = () =>
    sync.mutate(undefined, {
      onError: () => toast.error('No se pudo revisar Mercado Pago. Probá de nuevo en un rato.'),
    });

  const onDisconnect = async (deleteAccount: boolean) => {
    try {
      await disconnect.mutateAsync(deleteAccount);
      setConfirming(false);
    } catch {
      toast.error('No se pudo desconectar Mercado Pago. Probá de nuevo.');
    }
  };

  const goToSetup = () =>
    document
      .getElementById('como-se-conecta')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-start gap-4">
        <BankLogo slug={BANK_LOGO_SLUG[info.slug]} name={info.name} className={LOGO_TILE} />
        <div className="grid min-w-0 flex-1 gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-title">{info.name}</h2>
            <Badge variant="outline" className="text-muted-foreground">
              {METHOD_LABEL[info.method]}
            </Badge>
            {!isPending && (
              <Badge variant="outline" className={TONE[status.tone]}>
                {status.label}
              </Badge>
            )}
          </div>
          <div className="text-sm text-muted-foreground">
            {isPending ? (
              <Skeleton className="inline-block h-5 w-56 align-middle" />
            ) : connection?.lastSyncAt ? (
              <>
                Última sincronización{' '}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <time
                      dateTime={connection.lastSyncAt}
                      className="cursor-default text-foreground underline decoration-dotted underline-offset-4"
                    >
                      {formatAgo(connection.lastSyncAt)}
                    </time>
                  </TooltipTrigger>
                  <TooltipContent>{formatExact(connection.lastSyncAt)}</TooltipContent>
                </Tooltip>
              </>
            ) : connection ? (
              'Todavía no se revisó: se trae en unos minutos.'
            ) : (
              'Sin sincronizaciones todavía.'
            )}
          </div>
        </div>
      </header>

      {connection?.lastError && (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-negative/40 bg-negative/10 p-4 text-sm"
        >
          <div className="flex min-w-0 gap-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-negative" />
            <div className="grid min-w-0 gap-1">
              <span className="font-medium">No se pudo revisar la cuenta</span>
              <span className="break-words text-secondary-foreground">{connection.lastError}</span>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setReconnecting(true)}>
            Reconectar
          </Button>
        </div>
      )}

      {connection && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={onSync}
            disabled={sync.isPending || !connection.enabled}
          >
            <RefreshCw className={cn(sync.isPending && 'animate-spin')} /> Revisar ahora
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirming(true)}
            disabled={disconnect.isPending}
          >
            <Trash2 /> Desconectar
          </Button>
        </div>
      )}

      <Section id="como-se-conecta" title="Cómo se conecta">
        {isPending ? (
          <Skeleton className="h-48 rounded-xl" />
        ) : showSetup ? (
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              El token se guarda cifrado en tu propia instalación y solo se usa para leer tus
              movimientos.
            </p>
            {reconnecting && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>Pegá un token nuevo para reconectar.</span>
                <Button variant="ghost" size="sm" onClick={() => setReconnecting(false)}>
                  Cancelar
                </Button>
              </div>
            )}
            <SetupView onDone={() => setReconnecting(false)} />
          </div>
        ) : (
          <div className="grid gap-1 rounded-xl border p-5 text-sm">
            <span className="font-medium">Cuenta «Mercado Pago» creada en Monetro</span>
            <span className="text-muted-foreground">
              La cuenta se sincroniza sola cada 15 minutos.
            </span>
            <Link
              to="/accounts/$accountId"
              params={{ accountId: connection.accountId }}
              className="mt-1 inline-flex w-fit items-center gap-1 text-primary underline-offset-2 hover:underline"
            >
              Ver la cuenta <ExternalLink className="size-3" />
            </Link>
          </div>
        )}
      </Section>

      <Section title="Qué lee">
        <div className="grid gap-4 md:grid-cols-2">
          <ReadList title="Lee" items={info.reads} reads />
          <ReadList title="Ignora" items={info.ignores} reads={false} />
        </div>
      </Section>

      <Section title="Historial de pagos">
        {paymentsPending ? (
          <PaymentsSkeleton />
        ) : (
          <PaymentsHistory
            payments={payments}
            page={paymentsPage}
            onPageChange={setPaymentsPage}
            connected={connection !== null}
            onSync={onSync}
            syncing={sync.isPending}
            onConnect={goToSetup}
          />
        )}
      </Section>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desconectar Mercado Pago?</AlertDialogTitle>
            <AlertDialogDescription>
              Se deja de sincronizar y se borra el historial de pagos. Tus movimientos ya importados
              se conservan. Al reconectar, se crea una cuenta nueva y los pagos se importan como
              movimientos nuevos, sin vincularse con los de antes. Si además borrás la cuenta, esa
              cuenta también se quita (sus movimientos quedan sin cuenta).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-between">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={disconnect.isPending}
                onClick={() => onDisconnect(true)}
                className="text-negative hover:text-negative"
              >
                Desconectar y borrar cuenta
              </Button>
              <Button disabled={disconnect.isPending} onClick={() => onDisconnect(false)}>
                Desconectar
              </Button>
            </div>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
