import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { accountsQuery, importsQuery, mailboxesQuery } from '@/lib/queries';
import { toast } from 'sonner';
import { MailImportTab, type SyncBaseline } from './mail-import-tab';
import { IntegrationsTab } from './integrations-tab';
import { PreferencesTab } from './preferences-card';
import { ProfileTab } from './profile-tab';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

// Una revisión que no termina en dos minutos sigue en cola: se avisa y se libera el botón.
const SYNC_TIMEOUT_MS = 2 * 60_000;

export function SettingsPage() {
  const [syncs, setSyncs] = useState<Record<string, SyncBaseline>>({});
  const [tab, setTab] = useState('perfil');
  // Con una revisión en curso, la casilla se refresca cada 2 s para ver el resultado.
  const { data: mailboxes = [], isPending } = useQuery({
    ...mailboxesQuery,
    refetchInterval: Object.keys(syncs).length ? 2_000 : 15_000,
  });
  const { data: imports = [] } = useQuery(importsQuery);
  const { data: accounts = [] } = useQuery(accountsQuery);

  const dropSync = (id: string) =>
    setSyncs((s) => {
      const next = { ...s };
      delete next[id];
      return next;
    });

  useEffect(() => {
    for (const [id, base] of Object.entries(syncs)) {
      const m = mailboxes.find((x) => x.id === id);
      if (!m || (m.lastSyncAt === base.lastSyncAt && m.lastError === base.lastError)) continue;
      if (m.lastError) toast.error(`No se pudo revisar ${m.email}: ${m.lastError}`);
      else toast.success(`Revisión terminada: ${m.email}`);
      dropSync(id);
    }
  }, [mailboxes, syncs]);

  useEffect(() => {
    const timers = Object.entries(syncs).map(([id, base]) =>
      setTimeout(
        () => {
          toast.info('La revisión sigue en cola. Los avisos nuevos aparecen en unos minutos.');
          dropSync(id);
        },
        Math.max(0, base.since + SYNC_TIMEOUT_MS - Date.now()),
      ),
    );
    return () => timers.forEach(clearTimeout);
  }, [syncs]);

  return (
    <>
      <PageTutorial tutorial="configuracion" />
      <PageHeader
        title="Configuración"
        description="Tu perfil, tus preferencias y cómo Monetro carga tus movimientos"
      />
      <Tabs value={tab} onValueChange={setTab} className="max-w-4xl gap-6">
        <TabsList data-tutorial="settings-tabs">
          <TabsTrigger value="perfil">Perfil</TabsTrigger>
          <TabsTrigger value="preferencias">Preferencias</TabsTrigger>
          <TabsTrigger value="integraciones">Integraciones</TabsTrigger>
          <TabsTrigger value="importacion">Importación por mail</TabsTrigger>
        </TabsList>
        <TabsContent value="perfil">
          <div className="grid gap-6">
            <ProfileTab />
          </div>
        </TabsContent>
        <TabsContent value="preferencias">
          <PreferencesTab />
        </TabsContent>
        <TabsContent value="integraciones">
          <IntegrationsTab onOpenMail={() => setTab('importacion')} />
        </TabsContent>
        <TabsContent value="importacion">
          <MailImportTab
            mailboxes={mailboxes}
            isPending={isPending}
            accounts={accounts}
            imports={imports}
            syncs={syncs}
            onStartSync={(m) =>
              setSyncs((s) => ({
                ...s,
                [m.id]: { lastSyncAt: m.lastSyncAt, lastError: m.lastError, since: Date.now() },
              }))
            }
            onDropSync={dropSync}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
