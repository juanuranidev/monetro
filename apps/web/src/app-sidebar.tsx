import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useMatchRoute, useNavigate } from '@tanstack/react-router';
import {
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
import { Fragment } from 'react';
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
        <FixedDepositsGroup />
      </SidebarContent>

      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** Cuentas con su saldo, siempre a la vista. */
function AccountsGroup({ onNavigate }: { onNavigate: () => void }) {
  const openDialog = useOpenDialog();
  const matchRoute = useMatchRoute();
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>Cuentas</SidebarGroupLabel>
      <SidebarGroupAction title="Nueva cuenta" onClick={() => openDialog({ kind: 'account' })}>
        <Plus />
        <span className="sr-only">Nueva cuenta</span>
      </SidebarGroupAction>
      <SidebarGroupContent>
        <SidebarMenu>
          {accounts.map((account) => {
            const balance = balances.find((b) => b.accountId === account.id)?.balance;
            return (
              <SidebarMenuItem key={account.id}>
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
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

/**
 * Plazos fijos vigentes y vencidos sin cobrar, agrupados por banco (la cuenta de origen).
 * Cada banco que tiene alguno aparece como subsección, con sus plazos debajo.
 */
function FixedDepositsGroup() {
  const openDialog = useOpenDialog();
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const active = deposits.filter((d) => d.status !== 'cobrado');

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>Plazos fijos</SidebarGroupLabel>
      <SidebarGroupAction
        title="Nuevo plazo fijo"
        onClick={() => openDialog({ kind: 'fixed-deposit' })}
      >
        <Plus />
        <span className="sr-only">Nuevo plazo fijo</span>
      </SidebarGroupAction>
      <SidebarGroupContent>
        <SidebarMenu>
          {accounts
            .filter((a) => active.some((d) => d.accountId === a.id))
            .map((account) => (
              <Fragment key={account.id}>
                <SidebarMenuItem>
                  <span className="flex items-center gap-2 px-2 pt-2 text-xs font-medium text-muted-foreground">
                    <span aria-hidden>{account.emoji}</span>
                    {account.name}
                  </span>
                </SidebarMenuItem>
                {active
                  .filter((d) => d.accountId === account.id)
                  .map((d) => (
                    <SidebarMenuItem key={d.id}>
                      <SidebarMenuButton
                        className="pl-6"
                        onClick={() => openDialog({ kind: 'fixed-deposit-detail', deposit: d })}
                      >
                        <span className="flex-1 truncate">
                          {Number(d.tna)}% · vence {formatDate(d.maturityDate)}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatMoney(d.value, d.currency)}
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
              </Fragment>
            ))}
          {active.length === 0 && (
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => openDialog({ kind: 'fixed-deposit' })}
                className="text-muted-foreground"
              >
                <Plus />
                <span>Cargar el primer plazo fijo</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => openDialog({ kind: 'fixed-deposit-import' })}
              className="text-muted-foreground"
            >
              <Upload />
              <span>Importar del banco</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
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
