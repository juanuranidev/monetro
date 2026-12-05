import { INTEGRATIONS } from '@monetro/shared';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { MercadoPagoDetail } from './mercadopago-detail';
import { SantanderDetail } from './santander-detail';
import { SoonDetail } from './soon-detail';

/** Detalle de una integración: Mercado Pago y Santander tienen su pantalla; Galicia figura como próximamente. */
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
        <SoonDetail info={info} />
      )}
    </div>
  );
}
