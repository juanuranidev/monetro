import { INTEGRATIONS } from '@monetro/shared';
import { Link, useParams } from '@tanstack/react-router';
import { BankLogo } from '@/components/bank-logo';
import { ArrowLeft } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BANK_LOGO_SLUG, LOGO_TILE, METHOD_LABEL } from './integration-meta';
import { MercadoPagoDetail } from './mercadopago-detail';
import { SantanderDetail } from './santander-detail';

/** Detalle de una integración. Mercado Pago y Santander tienen su pantalla; las demás siguen provisorias. */
export function IntegrationDetail() {
  const { slug } = useParams({ strict: false });
  const info = INTEGRATIONS.find((item) => item.slug === slug);
  // El router ya redirige los slugs que no están en el catálogo.
  if (!info) return null;

  return (
    <div className="grid gap-6">
      <div>
        <Button variant="outline" size="sm" asChild>
          <Link to="/settings/integrations">
            <ArrowLeft /> Volver a Integraciones
          </Link>
        </Button>
      </div>
      {info.slug === 'mercado-pago' ? (
        <MercadoPagoDetail info={info} />
      ) : info.slug === 'santander' ? (
        <SantanderDetail info={info} />
      ) : (
        <div className="flex items-center gap-3">
          <BankLogo slug={BANK_LOGO_SLUG[info.slug]} name={info.name} className={LOGO_TILE} />
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">{info.name}</h2>
            <div>
              <Badge variant="outline" className="text-muted-foreground">
                {METHOD_LABEL[info.method]}
              </Badge>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
