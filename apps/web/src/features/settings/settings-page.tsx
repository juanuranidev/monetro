import { Outlet, useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MailImportTab } from './mail-import-tab';
import { PreferencesTab } from './preferences-card';
import { ProfileTab } from './profile-tab';
import { useMailSyncs } from './use-mail-syncs';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function SettingsPage() {
  const navigate = useNavigate();
  const { tab: searchTab } = useSearch({ strict: false });
  const tab = searchTab ?? 'perfil';
  // Integraciones vive en su propia ruta (/settings/integrations y su detalle): el Outlet la muestra
  // en lugar de las tabs, y la pestaña queda marcada igual.
  const onIntegrations = useRouterState({
    select: (s) => s.location.pathname.startsWith('/settings/integrations'),
  });
  const changeTab = (value: string) => {
    if (value === 'integraciones') {
      navigate({ to: '/settings/integrations' });
      return;
    }
    navigate({
      to: '/settings',
      search: { tab: value === 'preferencias' || value === 'importacion' ? value : undefined },
    });
  };
  const mail = useMailSyncs();

  return (
    <>
      <PageTutorial tutorial="configuracion" />
      <PageHeader
        title="Configuración"
        description="Tu perfil, tus preferencias y cómo Monetro carga tus movimientos"
      />
      <Tabs
        value={onIntegrations ? 'integraciones' : tab}
        onValueChange={changeTab}
        className="max-w-4xl gap-6"
      >
        <TabsList data-tutorial="settings-tabs">
          <TabsTrigger value="perfil">Perfil</TabsTrigger>
          <TabsTrigger value="preferencias">Preferencias</TabsTrigger>
          <TabsTrigger value="integraciones">Integraciones</TabsTrigger>
          <TabsTrigger value="importacion">Importación por mail</TabsTrigger>
        </TabsList>
        {onIntegrations ? (
          <Outlet />
        ) : (
          <>
            <TabsContent value="perfil">
              <div className="grid gap-6">
                <ProfileTab />
              </div>
            </TabsContent>
            <TabsContent value="preferencias">
              <PreferencesTab />
            </TabsContent>
            <TabsContent value="importacion">
              <MailImportTab
                mailboxes={mail.mailboxes}
                isPending={mail.isPending}
                accounts={mail.accounts}
                imports={mail.imports}
                syncs={mail.syncs}
                onStartSync={mail.startSync}
                onDropSync={mail.dropSync}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </>
  );
}
