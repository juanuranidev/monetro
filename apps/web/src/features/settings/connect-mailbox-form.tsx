import { zodResolver } from '@hookform/resolvers/zod';
import { connectMailboxSchema } from '@monetro/shared';
import { ExternalLink } from '@/components/icons';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';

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
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(connectMailboxSchema),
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
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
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
      <p className="text-xs text-muted-foreground">
        Monetro guarda la contraseña cifrada y solo lee los avisos de tu banco. Podés revocarla
        cuando quieras desde la misma página de Google. Los avisos sin tarjeta quedan en el
        historial de mails para asignarles una cuenta.
      </p>
      <FormError error={connect.error} />
      <FormActions pending={connect.isPending} submitLabel="Conectar" />
    </form>
  );
}
