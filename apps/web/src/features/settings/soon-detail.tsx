import type { IntegrationInfo } from '@monetro/shared';
import { BankLogo } from '@/components/bank-logo';
import { Badge } from '@/components/ui/badge';
import { BANK_LOGO_SLUG, LOGO_TILE, METHOD_LABEL } from './integration-meta';
import { ReadList, Section } from './integration-parts';

/** Detalle de una integración que todavía no se conecta (Próximamente). Sin acciones: no hay backend. */
export function SoonDetail({ info }: { info: IntegrationInfo }) {
  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-start gap-4">
        <BankLogo slug={BANK_LOGO_SLUG[info.slug]} name={info.name} className={LOGO_TILE} />
        <div className="grid min-w-0 flex-1 gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-title">{info.name}</h2>
            <Badge variant="outline" className="text-muted-foreground">
              {METHOD_LABEL[info.method]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Todavía no se puede conectar. Cuando esté disponible, va a aparecer acá.
          </p>
        </div>
      </header>

      <Section title="Qué va a leer">
        {info.reads.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <ReadList title="Lee" items={info.reads} reads />
            <ReadList title="No lee" items={info.ignores} reads={false} />
          </div>
        ) : (
          <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
            Todavía no está definido qué va a leer de este banco.
          </p>
        )}
      </Section>
    </div>
  );
}
