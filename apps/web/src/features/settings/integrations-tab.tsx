import { INTEGRATIONS, type IntegrationInfo, type MercadoPagoConnection } from '@monetro/shared';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { BankLogo } from '@/components/bank-logo';
import { ArrowRight } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAgo } from '@/lib/format';
import { mailboxesQuery, mailStatusQuery, mercadopagoQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { BANK_LOGO_SLUG, LOGO_TILE, METHOD_LABEL } from './integration-meta';

type Tone = 'positive' | 'warning' | 'negative' | 'neutral';

const TONE: Record<Tone, string> = {
  positive: 'border-positive/40 text-positive',
  warning: 'border-warning/50 text-warning',
  negative: 'border-negative/40 text-negative',
  neutral: 'text-muted-foreground',
};

function mpStatus(connection: MercadoPagoConnection | null): { label: string; tone: Tone } {
  if (!connection) return { label: 'Sin conectar', tone: 'neutral' };
  if (!connection.enabled) return { label: 'Requiere atención', tone: 'warning' };
  return { label: 'Conectado', tone: 'positive' };
}

function mpActivity(connection: MercadoPagoConnection | null): string {
  if (!connection) return 'Trae los últimos 90 días';
  if (connection.lastError) return `Error: ${connection.lastError}`;
  return connection.lastSyncAt
    ? `Última sincronización ${formatAgo(connection.lastSyncAt)}`
    : 'Esperando la primera sincronización';
}

function IntegrationCard({
  info,
  status,
  activity,
}: {
  info: IntegrationInfo;
  status: { label: string; tone: Tone };
  activity: string;
}) {
  return (
    <Link
      to="/settings/integrations/$slug"
      params={{ slug: info.slug }}
      className="group flex rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex-1 gap-4 transition-colors group-hover:border-foreground/25">
        <CardHeader className="flex-row items-start gap-3">
          <BankLogo slug={BANK_LOGO_SLUG[info.slug]} name={info.name} className={LOGO_TILE} />
          <div className="grid min-w-0 flex-1 gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{info.name}</CardTitle>
              <Badge variant="outline" className={cn(TONE[status.tone])}>
                {status.label}
              </Badge>
            </div>
            <CardDescription>{METHOD_LABEL[info.method]}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="mt-auto flex items-center justify-between gap-3">
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">{activity}</span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        </CardContent>
      </Card>
    </Link>
  );
}

export function IntegrationsTab() {
  const { data: mailboxes = [], isPending: mailPending } = useQuery(mailboxesQuery);
  const { data: mailStatus, isPending: mailStatusPending } = useQuery(mailStatusQuery);
  const { data: connection = null, isPending: mpPending } = useQuery(mercadopagoQuery);
  const mail = mailboxes[0];

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-base font-semibold">Integraciones y flujos</h2>
        <p className="text-sm text-muted-foreground">
          Fuentes que cargan movimientos solas. Lo que no tiene conexión se carga a mano.
        </p>
      </div>

      {mailPending || mailStatusPending || mpPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INTEGRATIONS.map((info) => (
            <Skeleton key={info.slug} className="h-40" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INTEGRATIONS.map((info) => {
            if (info.slug === 'mercado-pago')
              return (
                <IntegrationCard
                  key={info.slug}
                  info={info}
                  status={mpStatus(connection)}
                  activity={mpActivity(connection)}
                />
              );
            if (info.slug === 'santander')
              return (
                <IntegrationCard
                  key={info.slug}
                  info={info}
                  status={
                    mail
                      ? { label: 'Conectado', tone: 'positive' }
                      : { label: 'Sin conectar', tone: 'neutral' }
                  }
                  activity={
                    mail?.lastError
                      ? `Error: ${mail.lastError}`
                      : mailStatus?.lastEmailAt
                        ? `Último aviso ${formatAgo(mailStatus.lastEmailAt)}`
                        : mail?.lastSyncAt
                          ? `Revisado ${formatAgo(mail.lastSyncAt)}`
                          : mail
                            ? 'Sin avisos todavía'
                            : 'Necesita una contraseña de aplicación'
                  }
                />
              );
            return (
              <IntegrationCard
                key={info.slug}
                info={info}
                status={{ label: 'Próximamente', tone: 'warning' }}
                activity="Todavía no está disponible"
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
