import { zodResolver } from '@hookform/resolvers/zod';
import { connectMailboxSchema } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink } from '@/components/icons';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { accountsQuery, useApiMutation } from '@/lib/queries';

type Values = z.input<typeof connectMailboxSchema>;
type Output = z.output<typeof connectMailboxSchema>;

const STEPS = [
  <>Activá la verificación en dos pasos en tu cuenta de Google, si todavía no la tenés.</>,
  <>
    Entrá a{' '}
    <a
      href="https://myaccount.google.com/apppasswords"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
    >
      myaccount.google.com/apppasswords <ExternalLink className="size-3" />
    </a>
    , escribí «Monetro» como nombre y tocá Crear.
  </>,
  <>Copiá la contraseña de 16 letras que te muestra Google y pegala acá abajo.</>,
];

export function ConnectMailboxForm({ onDone }: { onDone: () => void }) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(connectMailboxSchema),
    defaultValues: { defaultAccountId: accounts[0]?.id },
  });
  const connect = useApiMutation(
    (body: Output) => api('/mail/mailboxes', { method: 'POST', body }),
    [['mailboxes'], ['imports']],
    'Gmail conectado. Ya está buscando los avisos de los últimos 30 días.',
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => connect.mutate(v, { onSuccess: onDone }))}
    >
      <ol className="grid gap-2 rounded-lg border bg-muted/40 p-4 text-sm">
        {STEPS.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <FormField
        label="Tu Gmail"
        type="email"
        autoComplete="email"
        placeholder="nombre@gmail.com"
        error={errors.email?.message}
        {...form.register('email')}
      />
      <FormField
        label="Contraseña de aplicación"
        autoComplete="off"
        spellCheck={false}
        placeholder="abcd efgh ijkl mnop"
        className="font-mono"
        error={errors.appPassword?.message}
        {...form.register('appPassword')}
      />
      <Controller
        control={form.control}
        name="defaultAccountId"
        render={({ field }) => (
          <SelectField
            label="Cuenta para los avisos sin tarjeta"
            value={field.value}
            onChange={field.onChange}
            placeholder="Elegí una cuenta"
            options={accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }))}
            error={errors.defaultAccountId?.message}
          />
        )}
      />
      <p className="text-xs text-muted-foreground">
        Monetro guarda la contraseña cifrada y solo lee los avisos de tu banco. Podés revocarla
        cuando quieras desde la misma página de Google.
      </p>
      <FormError error={connect.error} />
      <FormActions pending={connect.isPending} submitLabel="Conectar" />
    </form>
  );
}
