import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate } from '@tanstack/react-router';
import {
  Calculator,
  ChevronDown,
  ChevronsUpDown,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Moon,
  CalendarClock,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Sun,
  Tags,
  WalletCards,
  Workflow,
} from '@/components/icons';
import { Fragment, useEffect, useState } from 'react';
import { useOpenCommandMenu } from '@/components/command-menu';
import { useTheme } from '@/components/theme-toggle';
import { TOOLS } from '@/features/tools/catalog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar';
import { logout, sessionQuery } from '@/features/auth/session';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { SlidingIndicator } from '@/components/ui/active-indicator';
import { useLastCount } from '@/lib/last-count';
import { Money } from '@/components/money';
import { AccountAvatar } from '@/components/account-avatar';
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BankLogo } from '@/components/bank-logo';
import { accountsQuery, balancesQuery, banksQuery, dollarRateQuery } from '@/lib/queries';

const DASHBOARD = { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true } as const;
const MOVEMENTS = {
  to: '/transactions',
  label: 'Movimientos',
  icon: ListOrdered,
  exact: false,
} as const;
const MORE = [
  { to: '/categories', label: 'Categorías', icon: Tags, exact: false },
  { to: '/rules', label: 'Reglas', icon: Workflow, exact: false },
  { to: '/settings', label: 'Configuración', icon: Settings, exact: false },
] as const;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

export function AppSidebar() {
  const openCommand = useOpenCommandMenu();
  const { isMobile, setOpenMobile } = useSidebar();
  const closeMobile = () => isMobile && setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="pb-0">
        <SidebarMenu className="gap-2">
          <SidebarMenuItem className="flex items-center gap-1">
            <SidebarMenuButton size="lg" asChild className="group-data-[collapsible=icon]:hidden">
              <Link to="/" onClick={closeMobile}>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-base font-bold text-primary-foreground">
                  M
                </span>
                <span className="text-base font-semibold tracking-tight">Monetro</span>
              </Link>
            </SidebarMenuButton>
            {/* Colapsar o mostrar el menú, a la derecha del logo. Colapsado, es lo único que queda en esta fila. */}
            <SidebarTrigger className="shrink-0 text-muted-foreground" />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Buscar (Ctrl K)"
              onClick={openCommand}
              className="border bg-background text-muted-foreground shadow-xs"
            >
              <Search />
              <span>Buscar o crear…</span>
              <kbd className="ml-auto rounded border bg-muted px-1.5 font-mono text-xs group-data-[collapsible=icon]:hidden">
                Ctrl K
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="pt-4">
          <SidebarGroupContent>
            <SidebarMenu>
              <NavLink item={DASHBOARD} onNavigate={closeMobile} />
              <AccountsMenu onNavigate={closeMobile} />
              <NavLink item={MOVEMENTS} onNavigate={closeMobile} />
              <FixedDepositsMenu onNavigate={closeMobile} />
              <RecurringExpensesMenu onNavigate={closeMobile} />
              <ToolsMenu onNavigate={closeMobile} />
              {MORE.map((item) => (
                <NavLink key={item.to} item={item} onNavigate={closeMobile} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <DollarRate />
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Marca de la pantalla actual: un fondo elevado que se desliza hasta el ítem activo. */
function NavIndicator({ active }: { active: boolean }) {
  return active ? <SlidingIndicator layoutId="sidebar-active" className="rounded-md" /> : null;
}

/** Un item simple del menú: ícono y nombre, marcado cuando es la pantalla actual. */
function NavLink({
  item,
  onNavigate,
}: {
  item: { to: string; label: string; icon: typeof LayoutDashboard; exact: boolean };
  onNavigate: () => void;
}) {
  const matchRoute = useMatchRoute();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={!!matchRoute({ to: item.to, fuzzy: !item.exact })}
        tooltip={item.label}
      >
        <Link to={item.to} onClick={onNavigate}>
          <NavIndicator active={!!matchRoute({ to: item.to, fuzzy: !item.exact })} />
          <item.icon />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Estado abierto/colapsado de un grupo del sidebar, recordado entre sesiones (abierto por defecto). */
function useStoredOpen(key: string) {
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== 'false');
  useEffect(() => {
    localStorage.setItem(key, String(open));
  }, [key, open]);
  return [open, setOpen] as const;
}

/** Cuentas, con cada cuenta: cada cuenta es un subitem con su saldo. La flecha las colapsa. */
function AccountsMenu({ onNavigate }: { onNavigate: () => void }) {
  const openDialog = useOpenDialog();
  const matchRoute = useMatchRoute();
  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const [open, setOpen] = useStoredOpen('monetro.sidebar.cuentas');
  const skeletonCount = useLastCount('monetro.accounts.count', loadingAccounts, accounts.length);

  // Un banco con 2+ cuentas se agrupa bajo su nombre; con una sola, la cuenta queda suelta como siempre.
  const { data: banks = [] } = useQuery(banksQuery);
  const bankCount = new Map<string, number>();
  for (const a of accounts) bankCount.set(a.bankId ?? '', (bankCount.get(a.bankId ?? '') ?? 0) + 1);
  const isGrouped = (bankId: string | null) => !!bankId && (bankCount.get(bankId) ?? 0) >= 2;
  const position = (a: (typeof accounts)[number]) =>
    isGrouped(a.bankId) ? accounts.findIndex((x) => x.bankId === a.bankId) : accounts.indexOf(a);
  const ordered = [...accounts].sort((a, b) => position(a) - position(b));

  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={!!matchRoute({ to: '/accounts' })} tooltip="Cuentas">
          <Link to="/accounts" onClick={onNavigate}>
            <NavIndicator active={!!matchRoute({ to: '/accounts' })} />
            <WalletCards />
            <span className="flex-1">Cuentas</span>
          </Link>
        </SidebarMenuButton>
        {accounts.length > 0 && (
          <SidebarMenuAction
            showOnHover={false}
            aria-expanded={open}
            title={open ? 'Colapsar cuentas' : 'Mostrar cuentas'}
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronDown className={cn('transition-transform', !open && '-rotate-90')} />
            <span className="sr-only">{open ? 'Colapsar cuentas' : 'Mostrar cuentas'}</span>
          </SidebarMenuAction>
        )}
      </SidebarMenuItem>
      {/* Mientras cargan, filas del mismo alto que una cuenta (49,5 px): el resto del menú no baja. */}
      {open &&
        loadingAccounts &&
        Array.from({ length: skeletonCount }, (_, i) => (
          <SidebarMenuItem key={i}>
            <div className="flex h-[49.5px] items-center gap-2 py-1.5 pr-2 pl-8">
              <Skeleton className="size-4 rounded-md" />
              <div className="grid flex-1 gap-1.5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-2.5 w-16" />
              </div>
            </div>
          </SidebarMenuItem>
        ))}
      {open &&
        ordered.map((account, index) => {
          const balance = balances.find((b) => b.accountId === account.id)?.balance;
          const startsGroup =
            isGrouped(account.bankId) && ordered[index - 1]?.bankId !== account.bankId;
          const bank = startsGroup ? banks.find((b) => b.id === account.bankId) : undefined;
          const grouped = isGrouped(account.bankId);
          return (
            <Fragment key={account.id}>
              {bank && (
                <SidebarMenuItem>
                  <div className="mt-1 flex items-center gap-2 pt-2 pr-2 pl-8 text-xs font-medium text-muted-foreground">
                    <BankLogo slug={bank.slug} name={bank.name} className="size-4" />
                    <span className="truncate">{bank.name}</span>
                  </div>
                </SidebarMenuItem>
              )}
              <SidebarMenuItem
                className={cn(
                  grouped &&
                    'relative before:absolute before:inset-y-0 before:left-[2.375rem] before:w-px before:bg-border',
                )}
              >
                <SidebarMenuButton
                  asChild
                  className={cn('h-auto py-1.5', grouped ? 'pl-12' : 'pl-8')}
                  isActive={
                    !!matchRoute({ to: '/accounts/$accountId', params: { accountId: account.id } })
                  }
                >
                  <Link
                    to="/accounts/$accountId"
                    params={{ accountId: account.id }}
                    onClick={onNavigate}
                  >
                    <NavIndicator
                      active={
                        !!matchRoute({
                          to: '/accounts/$accountId',
                          params: { accountId: account.id },
                        })
                      }
                    />
                    {!grouped && (
                      <AccountAvatar
                        account={account}
                        className="size-5 rounded-md bg-transparent text-sm"
                        logoClassName="size-4"
                      />
                    )}
                    {/* Nombre y saldo en dos líneas: el nombre completo se ve sin cortarse. */}
                    <span className="grid min-w-0 flex-1 leading-tight">
                      <span className="truncate">{account.name}</span>
                      <span className="h-5 text-xs text-muted-foreground tabular-nums">
                        {balance === undefined ? (
                          '—'
                        ) : (
                          <Money amount={balance} currency={account.currency} />
                        )}
                      </span>
                    </span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </Fragment>
          );
        })}
      {open && !loadingAccounts && accounts.length === 0 && (
        <SidebarMenuItem>
          <SidebarMenuButton
            className="pl-8 text-muted-foreground"
            onClick={() => openDialog({ kind: 'account' })}
          >
            <Plus />
            <span>Crear la primera cuenta</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
    </>
  );
}

/** Plazos fijos: un item simple. La lista y las altas viven en su página. */
function FixedDepositsMenu({ onNavigate }: { onNavigate: () => void }) {
  const matchRoute = useMatchRoute();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={!!matchRoute({ to: '/fixed-deposits' })}
        tooltip="Plazos fijos"
      >
        <Link to="/fixed-deposits" onClick={onNavigate}>
          <NavIndicator active={!!matchRoute({ to: '/fixed-deposits' })} />
          <PiggyBank />
          <span className="flex-1">Plazos fijos</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Gastos recurrentes: un item simple. La lista del mes vive en su página. */
function RecurringExpensesMenu({ onNavigate }: { onNavigate: () => void }) {
  const matchRoute = useMatchRoute();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={!!matchRoute({ to: '/recurring-expenses' })}
        tooltip="Gastos recurrentes"
      >
        <Link to="/recurring-expenses" onClick={onNavigate}>
          <NavIndicator active={!!matchRoute({ to: '/recurring-expenses' })} />
          <CalendarClock />
          <span className="flex-1">Gastos recurrentes</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Herramientas: el ítem lleva a la lista; debajo, un subitem por herramienta. La flecha las colapsa. */
function ToolsMenu({ onNavigate }: { onNavigate: () => void }) {
  const matchRoute = useMatchRoute();
  const [open, setOpen] = useStoredOpen('monetro.sidebar.herramientas');

  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton asChild isActive={!!matchRoute({ to: '/tools' })} tooltip="Herramientas">
          <Link to="/tools" onClick={onNavigate}>
            <NavIndicator active={!!matchRoute({ to: '/tools' })} />
            <Calculator />
            <span className="flex-1">Herramientas</span>
          </Link>
        </SidebarMenuButton>
        <SidebarMenuAction
          showOnHover={false}
          aria-expanded={open}
          title={open ? 'Colapsar herramientas' : 'Mostrar herramientas'}
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown className={cn('transition-transform', !open && '-rotate-90')} />
          <span className="sr-only">{open ? 'Colapsar herramientas' : 'Mostrar herramientas'}</span>
        </SidebarMenuAction>
      </SidebarMenuItem>
      {open &&
        TOOLS.map((tool) => (
          <SidebarMenuItem key={tool.to}>
            <SidebarMenuButton
              asChild
              className="h-auto py-1.5 pl-8"
              isActive={!!matchRoute({ to: tool.to })}
            >
              <Link to={tool.to} onClick={onNavigate}>
                <NavIndicator active={!!matchRoute({ to: tool.to })} />
                <span className="truncate">{tool.label}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
    </>
  );
}

/** Cotización del dólar encima del usuario. Si no hay dato, se avisa en vez de ocultarla. */
function DollarRate() {
  const { data: rate, isPending } = useQuery(dollarRateQuery);
  return (
    <div className="px-2 pb-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
      {isPending ? (
        '—'
      ) : rate ? (
        <span className="tabular-nums">Dólar Nación: {formatMoney(rate.sell, 'ARS')}</span>
      ) : (
        <span className="text-warning">Sin cotización del dólar</span>
      )}
    </div>
  );
}

function UserMenu() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: session } = useQuery(sessionQuery);
  const { dark, toggle } = useTheme();
  const { isMobile } = useSidebar();
  const user = session?.user;
  if (!user) return null;

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent">
              <Avatar className="size-8">
                {user.avatar && <AvatarImage src={user.avatar} alt="" />}
                <AvatarFallback className="bg-primary/15 text-primary">
                  {initials(user.name)}
                </AvatarFallback>
              </Avatar>
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">{user.email}</span>
              </span>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={isMobile ? 'bottom' : 'right'}
            align="end"
            sideOffset={4}
            className="w-56"
          >
            <DropdownMenuLabel className="font-normal">
              <span className="block font-medium">{user.name}</span>
              <span className="block text-xs text-muted-foreground">{user.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={toggle}>
              {dark ? <Sun /> : <Moon />}
              {dark ? 'Modo claro' : 'Modo oscuro'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={async () => {
                await logout(queryClient);
                await navigate({ to: '/login' });
              }}
            >
              <LogOut />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
