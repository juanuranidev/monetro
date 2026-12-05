import { zodResolver } from '@hookform/resolvers/zod';
import { type MercadoPagoConnection, connectMercadoPagoSchema } from '@monetro/shared';
import { Link } from '@tanstack/react-router';
import { type ReactNode, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Copy, ExternalLink, RefreshCw, Trash2 } from '@/components/icons';
import { FormActions, FormDialog } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { formatAgo } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

type Values = z.input<typeof connectMercadoPagoSchema>;
type Output = z.output<typeof connectMercadoPagoSchema>;

const REFRESH = [['mercadopago'], ['accounts'], ['balances'], ['transactions']];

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
    Pegalo acá y escribí tu <strong>saldo actual</strong> de Mercado Pago (lo ves en la app). Se
    usa para dejar el saldo de Monetro igual al real.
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

function StepList({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="grid gap-2 rounded-lg border bg-muted/40 p-4 text-sm">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {i + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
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
      <p className="text-xs text-muted-foreground">
        El token se guarda cifrado en tu propia instalación y solo se usa para leer tus movimientos.
      </p>
      <FormError error={connect.error} />
      <FormActions pending={connect.isPending} submitLabel="Conectar" />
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
      <div className="grid gap-2">
        <div className="flex items-start justify-between gap-3 rounded-lg border p-4 text-sm">
          <p className="leading-relaxed">{CLAUDE_MESSAGE}</p>
          <Button variant="outline" size="sm" onClick={copy} className="shrink-0">
            <Copy /> Copiar
          </Button>
        </div>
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

function ConnectedView({
  connection,
  onDone,
}: {
  connection: MercadoPagoConnection;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const sync = useApiMutation(
    () => api('/mercadopago/connection/sync', { method: 'POST' }),
    REFRESH,
    'Revisión en curso. Los movimientos nuevos aparecen en unos segundos.',
  );
  const disconnect = useApiMutation(
    () => api('/mercadopago/connection', { method: 'DELETE' }),
    REFRESH,
    'Mercado Pago desconectado',
  );

  return (
    <div className="grid gap-5">
      <div className="grid gap-1 rounded-lg border p-4 text-sm">
        <span className="font-medium">Cuenta «Mercado Pago» creada en Monetro</span>
        <span className="text-muted-foreground">
          {connection.lastSyncAt
            ? `Revisado ${formatAgo(connection.lastSyncAt)}`
            : 'Todavía no se revisó: se trae en unos minutos.'}
        </span>
        {connection.lastError && (
          <span className="text-negative" role="alert">
            {connection.lastError}
          </span>
        )}
        <Link
          to="/accounts/$accountId"
          params={{ accountId: connection.accountId }}
          onClick={onDone}
          className="mt-1 inline-flex w-fit items-center gap-1 text-primary underline-offset-2 hover:underline"
        >
          Ver la cuenta <ExternalLink className="size-3" />
        </Link>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="destructive"
          onClick={() => setConfirming(true)}
          disabled={disconnect.isPending}
        >
          <Trash2 /> Desconectar
        </Button>
        <Button
          variant="outline"
          onClick={() => sync.mutate(undefined)}
          disabled={sync.isPending || !connection.enabled}
        >
          <RefreshCw className={sync.isPending ? 'animate-spin' : undefined} /> Revisar ahora
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="¿Desconectar Mercado Pago?"
        description="Se deja de sincronizar. Tu cuenta y sus movimientos se conservan."
        confirmLabel="Desconectar"
        onConfirm={() => disconnect.mutateAsync(undefined).then(onDone)}
      />
    </div>
  );
}

export function MercadoPagoDialog({
  open,
  onOpenChange,
  connection,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connection: MercadoPagoConnection | null;
}) {
  const onDone = () => onOpenChange(false);
  return (
    <FormDialog
      title="Mercado Pago"
      description={
        connection
          ? 'Tu cuenta de Mercado Pago está conectada a Monetro.'
          : 'Traé tus pagos y cobros de Mercado Pago a Monetro. Lleva unos minutos.'
      }
      open={open}
      onOpenChange={onOpenChange}
    >
      {connection ? (
        <ConnectedView connection={connection} onDone={onDone} />
      ) : (
        <SetupView onDone={onDone} />
      )}
    </FormDialog>
  );
}
