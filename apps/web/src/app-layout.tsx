import { Outlet } from '@tanstack/react-router';
import { AppSidebar } from './app-sidebar';
import { CommandMenuProvider } from './components/command-menu';
import { SidebarInset, SidebarProvider, SidebarTrigger } from './components/ui/sidebar';
import { DialogsProvider } from './features/dialogs/dialogs';

export function AppLayout() {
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
            <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
              <Outlet />
            </main>
          </SidebarInset>
        </SidebarProvider>
      </CommandMenuProvider>
    </DialogsProvider>
  );
}
