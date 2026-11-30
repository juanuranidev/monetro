import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate } from '@tanstack/react-router';
import {
  ChevronDown,
  ChevronsUpDown,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Tags,
  Upload,
  WalletCards,
  Workflow,
} from 'lucide-react';
import { Fragment, useState } from 'react';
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
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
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
      { to: '/cuentas', label: 'Cuentas', icon: WalletCards, exact: false },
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
        <AccountsGroup onNavigate={closeMobile} />
      </SidebarContent>

      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/**
 * Cuentas con su saldo, siempre a la vista. Debajo de cada banco aparecen sus plazos fijos
 * vigentes o vencidos sin cobrar; la flecha del encabezado los colapsa todos.
 */
function AccountsGroup({ onNavigate }: { onNavigate: () => void }) {
  const openDialog = useOpenDialog();
  const matchRoute = useMatchRoute();
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const [plazosOpen, setPlazosOpen] = useState(true);
  const active = deposits.filter((d) => d.status !== 'cobrado');

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>Cuentas</SidebarGroupLabel>
      {active.length > 0 && (
        <button
          type="button"
          onClick={() => setPlazosOpen((open) => !open)}
          aria-expanded={plazosOpen}
          title={plazosOpen ? 'Colapsar plazos fijos' : 'Mostrar plazos fijos'}
          className="absolute top-2.5 right-8 grid size-5 place-items-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <ChevronDown
            className={cn('size-4 transition-transform', !plazosOpen && '-rotate-90')}
            aria-hidden
          />
          <span className="sr-only">{plazosOpen ? 'Colapsar plazos fijos' : 'Mostrar plazos fijos'}</span>
        </button>
      )}
      <SidebarGroupAction title="Nueva cuenta" onClick={() => openDialog({ kind: 'account' })}>
        <Plus />
        <span className="sr-only">Nueva cuenta</span>
      </SidebarGroupAction>
      <SidebarGroupContent>
        <SidebarMenu>
          {accounts.map((account) => {
            const balance = balances.find((b) => b.accountId === account.id)?.balance;
            const plazos = active.filter((d) => d.accountId === account.id);
            return (
              <Fragment key={account.id}>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={
                      !!matchRoute({ to: '/cuentas/$accountId', params: { accountId: account.id } })
                    }
                  >
                    <Link
                      to="/cuentas/$accountId"
                      params={{ accountId: account.id }}
                      onClick={onNavigate}
                    >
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
                {plazosOpen &&
                  plazos.map((d) => (
                    <SidebarMenuItem key={d.id}>
                      <SidebarMenuButton
                        className="pl-8 text-muted-foreground"
                        onClick={() => {
                          onNavigate();
                          openDialog({ kind: 'fixed-deposit-detail', deposit: d });
                        }}
                      >
                        <span className="flex-1 truncate text-xs">
                          {Number(d.tna)}% · vence {formatDate(d.maturityDate)}
                        </span>
                        <span className="text-xs tabular-nums">
                          {formatMoney(d.value, d.currency)}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
              </Fragment>
            );
          })}
          {accounts.length === 0 && (
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => openDialog({ kind: 'account' })}
                className="text-muted-foreground"
              >
                <Plus />
                <span>Crear la primera cuenta</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {accounts.length > 0 && (
            <>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => openDialog({ kind: 'fixed-deposit' })}
                  className="text-muted-foreground"
                >
                  <Plus />
                  <span>Nuevo plazo fijo</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => openDialog({ kind: 'fixed-deposit-import' })}
                  className="text-muted-foreground"
                >
                  <Upload />
                  <span>Importar plazos fijos</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </>
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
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
