import { type MercadoPagoConnection } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { BankLogo } from '@/components/bank-logo';
import { Mail } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAgo } from '@/lib/format';
import { mailboxesQuery, mercadopagoQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { MercadoPagoDialog } from './mercadopago-dialog';

type Tone = 'positive' | 'warning' | 'negative' | 'neutral';

const TONE: Record<Tone, string> = {
  positive: 'border-positive/40 text-positive',
  warning: 'border-warning/50 text-warning',
  negative: 'border-negative/40 text-negative',
  neutral: 'text-muted-foreground',
};

function IntegrationCard({
  logo,
  name,
  description,
  badge,
  detail,
  action,
}: {
  logo: ReactNode;
  name: string;
  description: string;
  badge: { label: string; tone: Tone };
  detail: ReactNode;
  action: ReactNode;
}) {
  return (
    <Card className="gap-4">
      <CardHeader className="flex-row items-start gap-3">
        {logo}
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{name}</CardTitle>
            <Badge variant="outline" className={cn(TONE[badge.tone])}>
              {badge.label}
            </Badge>
          </div>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="mt-auto flex items-center justify-between gap-3">
        <span className="min-w-0 flex-1 text-xs text-muted-foreground">{detail}</span>
        {action}
      </CardContent>
    </Card>
  );
}

const LOGO_TILE = 'size-9 rounded-lg text-base';

export function IntegrationsTab({ onOpenMail }: { onOpenMail: () => void }) {
  const { data: mailboxes = [], isPending: mailPending } = useQuery(mailboxesQuery);
  const { data: connection = null, isPending: mpPending } = useQuery(mercadopagoQuery);
  const [mpOpen, setMpOpen] = useState(false);
  const mail = mailboxes[0];

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h2 className="text-base font-semibold">Integraciones y flujos</h2>
        <p className="text-sm text-muted-foreground">
          Fuentes que cargan movimientos solas. Lo que no tiene conexión se carga a mano.
        </p>
      </div>

      {mailPending || mpPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <IntegrationCard
            logo={
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
                <Mail className="size-4" />
              </span>
            }
            name="Gmail"
            description="Avisos de consumos y transferencias de Santander, leídos de tu casilla."
            badge={
              mail
                ? { label: 'Conectado', tone: 'positive' }
                : { label: 'Sin conectar', tone: 'neutral' }
            }
            detail={
              mail
                ? mail.lastError
                  ? `Error: ${mail.lastError}`
                  : mail.lastSyncAt
                    ? `Revisado ${formatAgo(mail.lastSyncAt)}`
                    : 'Esperando la primera revisión'
                : 'Necesita una contraseña de aplicación'
            }
            action={
              <Button variant="outline" size="sm" onClick={onOpenMail}>
                {mail ? 'Administrar' : 'Conectar'}
              </Button>
            }
          />

          <IntegrationCard
            logo={<BankLogo slug="mercadopago" name="Mercado Pago" className={LOGO_TILE} />}
            name="Mercado Pago"
            description="Pagos y cobros de tu cuenta, traídos con el Access Token de tu propia app."
            badge={mpBadge(connection)}
            detail={mpDetail(connection)}
            action={
              <Button variant="outline" size="sm" onClick={() => setMpOpen(true)}>
                {connection ? 'Administrar' : 'Conectar'}
              </Button>
            }
          />

          <IntegrationCard
            logo={<BankLogo slug="galicia" name="Banco Galicia" className={LOGO_TILE} />}
            name="Banco Galicia"
            description="Avisos y resúmenes de Galicia. Todavía no está disponible."
            badge={{ label: 'Próximamente', tone: 'warning' }}
            detail="Cargá sus movimientos a mano por ahora"
            action={
              <Button variant="outline" size="sm" disabled>
                Próximamente
              </Button>
            }
          />
        </div>
      )}

      <MercadoPagoDialog open={mpOpen} onOpenChange={setMpOpen} connection={connection} />
    </div>
  );
}

function mpBadge(connection: MercadoPagoConnection | null): { label: string; tone: Tone } {
  if (!connection) return { label: 'Sin conectar', tone: 'neutral' };
  if (!connection.enabled) return { label: 'Requiere atención', tone: 'warning' };
  return { label: 'Conectado', tone: 'positive' };
}

function mpDetail(connection: MercadoPagoConnection | null): ReactNode {
  if (!connection) return 'Trae los últimos 90 días';
  if (connection.lastError) return `Error: ${connection.lastError}`;
  return connection.lastSyncAt
    ? `Revisado ${formatAgo(connection.lastSyncAt)}`
    : 'Esperando la primera revisión';
}
