import { zodResolver } from '@hookform/resolvers/zod';
import { type AuthResponse, type LoginInput, loginSchema } from '@monetro/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { PendingLabel } from '@/components/pending-label';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { AuthCard, FormError } from './auth-card';
import { setSession } from './session';

export function LoginPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });
  const login = useMutation({
    mutationFn: (input: LoginInput) =>
      api<AuthResponse>('/auth/login', { method: 'POST', body: input }),
    onSuccess: async (session) => {
      setSession(queryClient, session);
      await navigate({ to: '/' });
    },
  });
  const { errors } = form.formState;

  return (
    <AuthCard
      title="Entrar a Monetro"
      description="Usá el email y la contraseña con los que te registraste."
      footer={
        <>
          ¿No tenés cuenta?&nbsp;
          <Link to="/register" className="text-primary hover:underline">
            Crear cuenta
          </Link>
        </>
      }
    >
      <form className="grid gap-4" onSubmit={form.handleSubmit((v) => login.mutate(v))} noValidate>
        <FormField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="nombre@mail.com"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <FormField
          label="Contraseña"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <FormError error={login.error} />
        <Button type="submit" size="lg" disabled={login.isPending}>
          <PendingLabel pending={login.isPending} idle="Entrar" busy="Entrando…" />
        </Button>
      </form>
    </AuthCard>
  );
}
