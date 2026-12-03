import { zodResolver } from '@hookform/resolvers/zod';
import { type AuthResponse, type RegisterInput, registerSchema } from '@monetro/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { PendingLabel } from '@/components/pending-label';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { AuthCard, FormError } from './auth-card';
import { setSession } from './session';

export function RegisterPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const form = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });
  const register = useMutation({
    mutationFn: (input: RegisterInput) =>
      api<AuthResponse>('/auth/register', { method: 'POST', body: input }),
    onSuccess: async (session) => {
      setSession(queryClient, session);
      await navigate({ to: '/' });
    },
  });
  const { errors } = form.formState;

  return (
    <AuthCard
      title="Crear tu cuenta"
      description="Cada persona de la instalación tiene su usuario y ve solo sus datos."
      footer={
        <>
          ¿Ya tenés cuenta?&nbsp;
          <Link to="/login" className="text-primary hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={form.handleSubmit((v) => register.mutate(v))}
        noValidate
      >
        <FormField
          label="Nombre"
          autoComplete="name"
          error={errors.name?.message}
          {...form.register('name')}
        />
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
          autoComplete="new-password"
          placeholder="Al menos 8 caracteres"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <FormError error={register.error} />
        <Button type="submit" size="lg" disabled={register.isPending}>
          <PendingLabel pending={register.isPending} idle="Crear cuenta" busy="Creando cuenta…" />
        </Button>
      </form>
    </AuthCard>
  );
}
