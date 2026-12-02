import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { AppLayout } from './app-layout';
import { AccountDetailPage } from './features/accounts/account-detail-page';
import { CardDetailPage } from './features/accounts/card-detail-page';
import { AccountsPage } from './features/accounts/accounts-page';
import { FixedDepositsPage } from './features/fixed-deposits/fixed-deposits-page';
import { RecurringExpensesPage } from './features/recurring-expenses/recurring-expenses-page';
import { CategoriesPage } from './features/categories/categories-page';
import { DashboardPage } from './features/dashboard/dashboard-page';
import { RulesPage } from './features/rules/rules-page';
import { SettingsPage } from './features/settings/settings-page';
import { TransactionsPage } from './features/transactions/transactions-page';
import { CompoundInterestPage } from './features/tools/compound-interest-page';
import { ToolsPage } from './features/tools/tools-page';
import { LoginPage } from './features/auth/login-page';
import { RegisterPage } from './features/auth/register-page';
import { sessionQuery } from './features/auth/session';

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
});

const loggedOutOnly = async ({ context }: { context: { queryClient: QueryClient } }) => {
  if (await context.queryClient.ensureQueryData(sessionQuery)) throw redirect({ to: '/' });
};

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: loggedOutOnly,
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/registro',
  beforeLoad: loggedOutOnly,
  component: RegisterPage,
});

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context }) => {
    if (!(await context.queryClient.ensureQueryData(sessionQuery)))
      throw redirect({ to: '/login' });
  },
  component: AppLayout,
});

const dashboardRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: DashboardPage,
});

const accountDetailRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/cuentas/$accountId',
  component: AccountDetailPage,
});

const cardDetailRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/cuentas/$accountId/tarjetas/$cardId',
  component: CardDetailPage,
});

const transactionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/movimientos',
  component: TransactionsPage,
});

const accountsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/cuentas',
  component: AccountsPage,
});

const fixedDepositsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/plazos-fijos',
  component: FixedDepositsPage,
});

const recurringExpensesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/gastos-recurrentes',
  component: RecurringExpensesPage,
});

const toolsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/herramientas',
  component: ToolsPage,
});

const compoundInterestRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/herramientas/interes-compuesto',
  component: CompoundInterestPage,
});

const rulesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/reglas',
  component: RulesPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/configuracion',
  component: SettingsPage,
});

const categoriesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/categorias',
  component: CategoriesPage,
});

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree: rootRoute.addChildren([
      loginRoute,
      registerRoute,
      appRoute.addChildren([
        dashboardRoute,
        transactionsRoute,
        accountsRoute,
        accountDetailRoute,
        cardDetailRoute,
        fixedDepositsRoute,
        recurringExpensesRoute,
        toolsRoute,
        compoundInterestRoute,
        categoriesRoute,
        rulesRoute,
        settingsRoute,
      ]),
    ]),
    context: { queryClient },
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
