import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { TooltipProvider } from './components/ui/tooltip';
import { getDateFormatVersion, subscribeDateFormat } from './lib/format';
import { createAppRouter } from './router';
import './index.css';

const queryClient = new QueryClient();
const router = createAppRouter(queryClient);

/** Al cambiar el formato de fecha se remonta la app, así todas las fechas se vuelven a pintar. */
function App() {
  const version = useSyncExternalStore(subscribeDateFormat, getDateFormatVersion);
  return <RouterProvider key={version} router={router} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <App />
      </TooltipProvider>
      <Toaster position="bottom-right" theme="system" richColors closeButton />
    </QueryClientProvider>
  </StrictMode>,
);
