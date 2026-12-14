import { INTEGRATIONS } from '@monetro/shared';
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
import { IntegrationsTab } from './features/settings/integrations-tab';
import { IntegrationDetail } from './features/settings/integration-detail';
import { TransactionsPage } from './features/transactions/transactions-page';
import { CompoundInterestPage } from './features/tools/compound-interest-page';
import { CashProjectionPage } from './features/tools/cash-projection-page';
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
  path: '/register',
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
  path: '/accounts/$accountId',
  component: AccountDetailPage,
});

const cardDetailRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/accounts/$accountId/cards/$cardId',
  component: CardDetailPage,
});

const transactionsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/transactions',
  component: TransactionsPage,
});

const accountsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/accounts',
  component: AccountsPage,
});

const fixedDepositsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/fixed-deposits',
  component: FixedDepositsPage,
});

const recurringExpensesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/recurring-expenses',
  component: RecurringExpensesPage,
});

const toolsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tools',
  component: ToolsPage,
});

const compoundInterestRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tools/compound-interest',
  component: CompoundInterestPage,
});

const cashProjectionRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tools/cash-projection',
  component: CashProjectionPage,
});

const rulesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/rules',
  component: RulesPage,
});

/**
 * La tab de Configuración vive en la URL (?tab=). Al pasar a una ruta hija (Integraciones) el padre se
 * remonta, así que el estado local se perdería; en la URL sobrevive y se puede compartir.
 */
// 'importacion' era la pestaña que se quitó: su URL vieja va al detalle de Santander (beforeLoad).
const SETTINGS_TAB_SEARCH = ['preferencias', 'importacion'] as const;

const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings',
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: (typeof SETTINGS_TAB_SEARCH)[number] } => ({
    tab: SETTINGS_TAB_SEARCH.find((tab) => tab === search.tab),
  }),
  beforeLoad: ({ search }) => {
    if (search.tab === 'importacion')
      throw redirect({
        to: '/settings/integrations/$slug',
        params: { slug: 'santander' },
        replace: true,
      });
  },
  component: SettingsPage,
});

const integrationsRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/integrations',
  component: IntegrationsTab,
});

const integrationDetailRoute = createRoute({
  getParentRoute: () => settingsRoute,
  path: '/integrations/$slug',
  // Un slug que no está en el catálogo vuelve a la lista.
  beforeLoad: ({ params }) => {
    if (!INTEGRATIONS.some((info) => info.slug === params.slug))
      throw redirect({ to: '/settings/integrations', replace: true });
  },
  component: IntegrationDetail,
});

const categoriesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/categories',
  component: CategoriesPage,
});

/**
 * URLs viejas en español: redirigen a la nueva para que los marcadores y links guardados sigan
 * funcionando. Sin componente: solo redirigen.
 */
const legacyRedirects = [
  { from: '/registro', to: '/register' },
  { from: '/movimientos', to: '/transactions' },
  { from: '/cuentas', to: '/accounts' },
  { from: '/plazos-fijos', to: '/fixed-deposits' },
  { from: '/gastos-recurrentes', to: '/recurring-expenses' },
  { from: '/herramientas', to: '/tools' },
  { from: '/herramientas/interes-compuesto', to: '/tools/compound-interest' },
  { from: '/herramientas/proyeccion-de-caja', to: '/tools/cash-projection' },
  { from: '/reglas', to: '/rules' },
  { from: '/configuracion', to: '/settings' },
  { from: '/categorias', to: '/categories' },
] as const;

const legacyRoutes = legacyRedirects.map(({ from, to }) =>
  createRoute({
    getParentRoute: () => rootRoute,
    path: from,
    beforeLoad: () => {
      throw redirect({ to, replace: true });
    },
  }),
);

const legacyAccountRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cuentas/$accountId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/accounts/$accountId', params, replace: true });
  },
});

const legacyCardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cuentas/$accountId/tarjetas/$cardId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/accounts/$accountId/cards/$cardId', params, replace: true });
  },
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
        cashProjectionRoute,
        categoriesRoute,
        rulesRoute,
        settingsRoute.addChildren([integrationsRoute, integrationDetailRoute]),
      ]),
      ...legacyRoutes,
      legacyAccountRoute,
      legacyCardRoute,
    ]),
    context: { queryClient },
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
