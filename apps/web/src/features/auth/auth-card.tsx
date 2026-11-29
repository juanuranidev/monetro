import { Mail, ServerCog, WalletCards } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme-toggle';

const FEATURES = [
  {
    icon: Mail,
    title: 'Tus gastos se cargan solos',
    text: 'Monetro lee los avisos de tu banco en tu mail y crea cada movimiento.',
  },
  {
    icon: WalletCards,
    title: 'Pesos y dólares en un lugar',
    text: 'Cuentas, tarjetas y categorías, con el saldo siempre al día.',
  },
  {
    icon: ServerCog,
    title: 'Tus datos quedan con vos',
    text: 'Se instala en tu computadora o tu servidor. Es código abierto.',
  },
];

/** Layout de login y registro: panel de marca a la izquierda (desde lg) y el formulario. */
export function AuthCard({
  title,
  description,
  footer,
  children,
}: {
  title: string;
  description: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-[28rem] rounded-full bg-white/10 blur-3xl"
        />
        <div className="flex items-center gap-2 text-lg font-semibold">
          <span className="grid size-9 place-items-center rounded-lg bg-white/15 font-bold">M</span>
          Monetro
        </div>
        <div className="relative grid gap-10">
          <p className="max-w-md text-4xl leading-tight font-semibold tracking-tight">
            Tus finanzas, ordenadas sin cargar cada gasto a mano.
          </p>
          <ul className="grid max-w-md gap-6">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/15">
                  <Icon className="size-5" />
                </span>
                <span className="grid gap-0.5">
                  <span className="font-medium">{title}</span>
                  <span className="text-sm text-primary-foreground/80">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-primary-foreground/70">Código abierto, licencia MIT.</p>
      </aside>

      <main className="relative flex flex-col items-center justify-center p-6">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="grid w-full max-w-sm gap-8">
          <div className="flex items-center gap-2 font-semibold lg:hidden">
            <span className="grid size-8 place-items-center rounded-lg bg-primary font-bold text-primary-foreground">
              M
            </span>
            Monetro
          </div>
          <div className="grid gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
          {children}
          <p className="text-center text-sm text-muted-foreground">{footer}</p>
        </div>
      </main>
    </div>
  );
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {error.message}
    </p>
  );
}
