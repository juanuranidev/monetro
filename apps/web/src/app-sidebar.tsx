import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate } from '@tanstack/react-router';
import {
  ChevronDown,
  ChevronsUpDown,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Moon,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Sun,
  Tags,
  Upload,
  WalletCards,
  Workflow,
} from 'lucide-react';
import { useState } from 'react';
import { useOpenCommandMenu } from '@/components/command-menu';
import { useTheme } from '@/components/theme-toggle';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar';
import { logout, sessionQuery } from '@/features/auth/session';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { accountsQuery, balancesQuery, fixedDepositsQuery } from '@/lib/queries';

const NAV = [
  {
    label: 'General',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      { to: '/movimientos', label: 'Movimientos', icon: ListOrdered, exact: false },
    ],
  },
  {
    label: 'Gestión',
    items: [
      { to: '/categorias', label: 'Categorías', icon: Tags, exact: false },
      { to: '/reglas', label: 'Reglas', icon: Workflow, exact: false },
      { to: '/configuracion', label: 'Configuración', icon: Settings, exact: false },
    ],
  },
] as const;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

export function AppSidebar() {
  const openCommand = useOpenCommandMenu();
  const openDialog = useOpenDialog();
  const { isMobile, setOpenMobile } = useSidebar();
  const matchRoute = useMatchRoute();
  const closeMobile = () => isMobile && setOpenMobile(false);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/" onClick={closeMobile}>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-base font-bold text-primary-foreground">
                  M
                </span>
                <span className="text-base font-semibold tracking-tight">Monetro</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Buscar (Ctrl K)"
              onClick={openCommand}
              className="border bg-background text-muted-foreground shadow-xs"
            >
              <Search />
              <span>Buscar o crear…</span>
              <kbd className="ml-auto rounded border bg-muted px-1.5 font-mono text-[10px] group-data-[collapsible=icon]:hidden">
                Ctrl K
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem className="mt-2">
            <SidebarMenuButton
              tooltip="Nuevo movimiento"
              onClick={() => {
                closeMobile();
                openDialog({ kind: 'transaction' });
              }}
              className="bg-primary/15 font-medium text-primary hover:bg-primary/25 hover:text-primary active:bg-primary/25 active:text-primary"
            >
              <Plus />
              <span>Nuevo movimiento</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {NAV.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.label === 'Gestión' && (
                  <>
                    <AccountsMenu onNavigate={closeMobile} />
                    <FixedDepositsMenu onNavigate={closeMobile} />
                  </>
                )}
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      asChild
                      isActive={!!matchRoute({ to: item.to, fuzzy: !item.exact })}
                      tooltip={item.label}
                    >
                      <Link to={item.to} onClick={closeMobile}>
                        <item.icon />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Cuentas dentro de Gestión: cada cuenta es un subitem con su saldo. La flecha las colapsa. */
function AccountsMenu({ onNavigate }: { onNavigate: () => void }) {
  const openDialog = useOpenDialog();
  const matchRoute = useMatchRoute();
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const [open, setOpen] = useState(true);

  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          isActive={!!matchRoute({ to: '/cuentas', fuzzy: true })}
          tooltip="Cuentas"
        >
          <Link to="/cuentas" onClick={onNavigate}>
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
      {open &&
        accounts.map((account) => {
          const balance = balances.find((b) => b.accountId === account.id)?.balance;
          return (
            <SidebarMenuItem key={account.id}>
              <SidebarMenuButton
                asChild
                className="pl-8"
                isActive={
                  !!matchRoute({ to: '/cuentas/$accountId', params: { accountId: account.id } })
                }
              >
                <Link to="/cuentas/$accountId" params={{ accountId: account.id }} onClick={onNavigate}>
                  <span aria-hidden className="text-sm">
                    {account.emoji}
                  </span>
                  <span className="flex-1 truncate">{account.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {balance === undefined ? '—' : formatMoney(balance, account.currency)}
                  </span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      {open && accounts.length === 0 && (
        <SidebarMenuItem>
          <SidebarMenuButton className="pl-8 text-muted-foreground" onClick={() => openDialog({ kind: 'account' })}>
            <Plus />
            <span>Crear la primera cuenta</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
      {open && accounts.length > 0 && (
        <SidebarMenuItem>
          <SidebarMenuButton className="pl-8 text-muted-foreground" onClick={() => openDialog({ kind: 'account' })}>
            <Plus />
            <span>Nueva cuenta</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
    </>
  );
}

/**
 * Plazos fijos: item propio en Gestión, con cada plazo como subitem. Los botones de nuevo o
 * importar solo aparecen cuando no hay ninguno.
 */
function FixedDepositsMenu({ onNavigate }: { onNavigate: () => void }) {
  const openDialog = useOpenDialog();
  const matchRoute = useMatchRoute();
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const [open, setOpen] = useState(true);
  const active = deposits.filter((d) => d.status !== 'cobrado');
  const bankName = (accountId: string) => accounts.find((a) => a.id === accountId)?.name ?? '';

  return (
    <>
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          isActive={!!matchRoute({ to: '/plazos-fijos' })}
          tooltip="Plazos fijos"
        >
          <Link to="/plazos-fijos" onClick={onNavigate}>
            <PiggyBank />
            <span className="flex-1">Plazos fijos</span>
          </Link>
        </SidebarMenuButton>
        {active.length > 0 && (
          <SidebarMenuAction
            showOnHover={false}
            aria-expanded={open}
            title={open ? 'Colapsar plazos fijos' : 'Mostrar plazos fijos'}
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronDown className={cn('transition-transform', !open && '-rotate-90')} />
            <span className="sr-only">{open ? 'Colapsar plazos fijos' : 'Mostrar plazos fijos'}</span>
          </SidebarMenuAction>
        )}
      </SidebarMenuItem>
      {open &&
        active.map((d) => (
          <SidebarMenuItem key={d.id}>
            <SidebarMenuButton
              className="pl-8 text-muted-foreground"
              onClick={() => {
                onNavigate();
                openDialog({ kind: 'fixed-deposit-detail', deposit: d });
              }}
            >
              <span className="flex-1 truncate text-xs">
                {bankName(d.accountId)} · {Number(d.tna)}% · vence {formatDate(d.maturityDate)}
              </span>
              <span className="text-xs tabular-nums">{formatMoney(d.value, d.currency)}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      {open && active.length === 0 && (
        <>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="pl-8 text-muted-foreground"
              onClick={() => openDialog({ kind: 'fixed-deposit' })}
            >
              <Plus />
              <span>Nuevo plazo fijo</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="pl-8 text-muted-foreground"
              onClick={() => openDialog({ kind: 'fixed-deposit-import' })}
            >
              <Upload />
              <span>Importar plazos fijos</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </>
      )}
    </>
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
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="rounded-lg bg-primary/15 text-primary">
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
