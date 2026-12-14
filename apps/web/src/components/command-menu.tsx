import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  Timeline,
  CalendarClock,
  CreditCard,
  FolderPlus,
  LayoutDashboard,
  ListOrdered,
  Moon,
  PiggyBank,
  RefreshCw,
  Settings,
  Sun,
  Tags,
  TrendingUp,
  Upload,
  Wallet,
  WalletCards,
  Workflow,
} from '@/components/icons';
import { createContext, type ReactNode, use, useEffect, useState } from 'react';
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { setTheme, useTheme } from '@/components/theme-toggle';
import { type DialogRequest, useOpenDialog } from '@/features/dialogs/dialogs';
import { accountsQuery } from '@/lib/queries';

const OpenCommandContext = createContext<() => void>(() => {});
export const useOpenCommandMenu = () => use(OpenCommandContext);

const CREATE: { label: string; icon: ReactNode; request: DialogRequest; keywords: string[] }[] = [
  {
    label: 'Nuevo gasto',
    icon: <ArrowUpRight />,
    request: { kind: 'transaction', type: 'expense' },
    keywords: ['transaccion', 'movimiento', 'compra'],
  },
  {
    label: 'Nuevo ingreso',
    icon: <ArrowDownLeft />,
    request: { kind: 'transaction', type: 'income' },
    keywords: ['transaccion', 'movimiento', 'salario'],
  },
  {
    label: 'Nueva cuenta',
    icon: <Wallet />,
    request: { kind: 'account' },
    keywords: ['banco', 'billetera'],
  },
  {
    label: 'Nueva tarjeta',
    icon: <CreditCard />,
    request: { kind: 'card' },
    keywords: ['credito', 'visa', 'mastercard'],
  },
  {
    label: 'Nueva categoría',
    icon: <FolderPlus />,
    request: { kind: 'category' },
    keywords: ['etiqueta'],
  },
  {
    label: 'Nueva regla',
    icon: <Workflow />,
    request: { kind: 'rule' },
    keywords: ['automatizar', 'categorizar'],
  },
  {
    label: 'Nuevo plazo fijo',
    icon: <PiggyBank />,
    request: { kind: 'fixed-deposit' },
    keywords: ['deposito', 'interes', 'tna'],
  },
  {
    label: 'Importar plazos fijos',
    icon: <Upload />,
    request: { kind: 'fixed-deposit-import' },
    keywords: ['resumen', 'pdf', 'santander', 'tenencia'],
  },
  {
    label: 'Nuevo gasto recurrente',
    icon: <CalendarClock />,
    request: { kind: 'recurring-expense' },
    keywords: ['suscripcion', 'mensual', 'servicio', 'alquiler', 'expensas'],
  },
  {
    label: 'Gasto recurrente desde mis gastos',
    icon: <CalendarClock />,
    request: { kind: 'recurring-from-expense' },
    keywords: ['repetido', 'convertir', 'suscripcion'],
  },
  {
    label: 'Nueva suscripción',
    icon: <RefreshCw />,
    request: { kind: 'recurring-subscription' },
    keywords: ['netflix', 'spotify', 'streaming', 'recurrente'],
  },
];

const PAGES = [
  { label: 'Dashboard', to: '/', icon: <LayoutDashboard /> },
  { label: 'Movimientos', to: '/transactions', icon: <ListOrdered /> },
  { label: 'Cuentas', to: '/accounts', icon: <WalletCards /> },
  { label: 'Plazos fijos', to: '/fixed-deposits', icon: <PiggyBank /> },
  { label: 'Gastos recurrentes', to: '/recurring-expenses', icon: <CalendarClock /> },
  { label: 'Herramientas', to: '/tools', icon: <Calculator /> },
  {
    label: 'Calculadora de interés compuesto',
    to: '/tools/compound-interest',
    icon: <TrendingUp />,
  },
  { label: 'Proyección de caja', to: '/tools/cash-projection', icon: <Timeline /> },
  { label: 'Categorías', to: '/categories', icon: <Tags /> },
  { label: 'Reglas', to: '/rules', icon: <Workflow /> },
  { label: 'Integraciones bancarias', to: '/settings/integrations', icon: <Settings /> },
] as const;

/** Buscador global (Ctrl/⌘ + K): navegar, crear cosas y cambiar el tema. */
export function CommandMenuProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const openDialog = useOpenDialog();
  const { dark } = useTheme();
  const { data: accounts = [] } = useQuery(accountsQuery);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const run = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <OpenCommandContext value={() => setOpen(true)}>
      {children}
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Buscá una página, una cuenta o qué querés crear…" />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            <CommandGroup heading="Crear">
              {CREATE.map((item) => (
                <CommandItem
                  key={item.label}
                  keywords={item.keywords}
                  onSelect={() => run(() => openDialog(item.request))}
                >
                  {item.icon}
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Ir a">
              {PAGES.map((page) => (
                <CommandItem key={page.to} onSelect={() => run(() => navigate({ to: page.to }))}>
                  {page.icon}
                  {page.label}
                </CommandItem>
              ))}
            </CommandGroup>
            {accounts.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Cuentas">
                  {accounts.map((account) => (
                    <CommandItem
                      key={account.id}
                      value={`cuenta ${account.name}`}
                      onSelect={() =>
                        run(() =>
                          navigate({
                            to: '/accounts/$accountId',
                            params: { accountId: account.id },
                          }),
                        )
                      }
                    >
                      <span aria-hidden className="text-base">
                        {account.emoji}
                      </span>
                      {account.name}
                      <CommandShortcut>{account.currency}</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
            <CommandSeparator />
            <CommandGroup heading="Preferencias">
              <CommandItem
                keywords={['tema', 'modo']}
                onSelect={() => run(() => setTheme(dark ? 'light' : 'dark'))}
              >
                {dark ? <Sun /> : <Moon />}
                {dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </OpenCommandContext>
  );
}
