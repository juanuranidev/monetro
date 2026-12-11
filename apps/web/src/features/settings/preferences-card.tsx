import { Coins, ListOrdered, PiggyBank, Settings } from '@/components/icons';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { TutorialsPreference } from '@/features/tutorial/tutorials-card';
import { MontosPreference } from './preferences/amounts';
import { DatePreference } from './preferences/dates';
import { DescriptionPreference } from './preferences/descriptions';
import { FixedDepositsPreference } from './preferences/fixed-deposits';
import { TransferMatchPreference } from './preferences/transfer-matching';
import { TotalsPreference } from './preferences/totals';
import { TransferPreference } from './preferences/transfers';

/**
 * El menú de la izquierda, en grupos con título. Para agregar una opción, sumá un ítem al grupo que
 * corresponda y su panel en `PANELS`.
 */
const GROUPS = [
  {
    label: 'Movimientos',
    icon: ListOrdered,
    items: [
      { key: 'descripciones', label: 'Descripciones' },
      { key: 'fechas', label: 'Fechas' },
      { key: 'transferencias', label: 'Transferencias' },
      { key: 'deteccion', label: 'Detectar transferencias' },
    ],
  },
  {
    label: 'Montos y cuentas',
    icon: Coins,
    items: [
      { key: 'montos', label: 'Montos' },
      { key: 'totales', label: 'Totales de cuentas' },
    ],
  },
  {
    label: 'Inversiones',
    icon: PiggyBank,
    items: [{ key: 'plazos', label: 'Plazos fijos' }],
  },
  {
    label: 'General',
    icon: Settings,
    items: [{ key: 'tutoriales', label: 'Tutoriales' }],
  },
] as const;

type SectionKey = (typeof GROUPS)[number]['items'][number]['key'];

const PANELS: Record<SectionKey, () => React.JSX.Element> = {
  descripciones: DescriptionPreference,
  fechas: DatePreference,
  transferencias: TransferPreference,
  deteccion: TransferMatchPreference,
  montos: MontosPreference,
  totales: TotalsPreference,
  plazos: FixedDepositsPreference,
  tutoriales: TutorialsPreference,
};

/**
 * Preferencias en dos paneles, como el menú de configuración de macOS: a la izquierda las opciones
 * agrupadas, a la derecha la opción elegida con su control y una vista previa.
 */
export function PreferencesTab() {
  const [selected, setSelected] = useState<SectionKey>('descripciones');
  const Panel = PANELS[selected];
  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Opciones de preferencias" className="grid content-start gap-4">
          {GROUPS.map((group) => (
            <div key={group.label} className="grid gap-1">
              <p className="flex items-center gap-2 px-3 py-1 text-sm font-medium">
                <group.icon className="size-4 text-muted-foreground" />
                {group.label}
              </p>
              <div className="ml-5 grid gap-0.5 border-l pl-2">
                {group.items.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={selected === item.key ? 'true' : undefined}
                    onClick={() => setSelected(item.key)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-left text-sm transition-colors',
                      selected === item.key
                        ? 'bg-muted font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="min-w-0">
          <Panel />
        </div>
      </CardContent>
    </Card>
  );
}
