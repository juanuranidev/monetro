import { useQuery } from '@tanstack/react-query';
import { Outlet, useRouterState } from '@tanstack/react-router';
import { AppSidebar } from './app-sidebar';
import { CommandMenuProvider } from './components/command-menu';
import { SidebarInset, SidebarProvider, SidebarTrigger } from './components/ui/sidebar';
import { DialogsProvider } from './features/dialogs/dialogs';
import { settingsQuery } from './lib/queries';

export function AppLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // El formato de fecha elegido llega con las preferencias: hasta entonces no se pinta ninguna pantalla,
  // así todas las fechas salen con el formato correcto desde el primer render.
  const { isPending: loadingSettings } = useQuery(settingsQuery);
  return (
    <DialogsProvider>
      <CommandMenuProvider>
        <SidebarProvider>
          <AppSidebar />
          <SidebarInset>
            <header className="flex h-12 items-center gap-2 border-b px-4 md:hidden">
              <SidebarTrigger />
              <span className="font-semibold">Monetro</span>
            </header>
            <main className="mx-auto w-full max-w-[1440px] flex-1 p-6 md:p-8">
              {/* key por ruta: la entrada de página (fade + 8 px) corre una vez en cada cambio de página. */}
              {!loadingSettings && (
                <div key={pathname} className="page-enter">
                  <Outlet />
                </div>
              )}
            </main>
          </SidebarInset>
        </SidebarProvider>
      </CommandMenuProvider>
    </DialogsProvider>
  );
}
