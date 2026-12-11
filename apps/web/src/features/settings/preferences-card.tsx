import {
  AlignLeft,
  ArrowsLeftRight,
  CalendarClock,
  Coins,
  GraduationCap,
  PiggyBank,
} from '@/components/icons';
import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { TutorialsPreference } from '@/features/tutorial/tutorials-card';
import { MontosPreference } from './preferences/amounts';
import { DatePreference } from './preferences/dates';
import { DescriptionPreference } from './preferences/descriptions';
import { FixedDepositsPreference } from './preferences/fixed-deposits';
import { TransferPreference } from './preferences/transfers';

/** Opciones de preferencias: el menú de la izquierda. Para agregar una, sumá una entrada acá. */
const SECTIONS = [
  { key: 'montos', label: 'Montos', icon: Coins },
  { key: 'plazos', label: 'Plazos fijos', icon: PiggyBank },
  { key: 'fechas', label: 'Fechas', icon: CalendarClock },
  { key: 'descripciones', label: 'Descripciones', icon: AlignLeft },
  { key: 'transferencias', label: 'Transferencias', icon: ArrowsLeftRight },
  { key: 'tutoriales', label: 'Tutoriales', icon: GraduationCap },
] as const;

/**
 * Preferencias en dos paneles, como el menú de configuración de macOS: a la izquierda las opciones,
 * a la derecha la opción elegida con su control y una vista previa.
 */
export function PreferencesTab() {
  const [selected, setSelected] = useState<(typeof SECTIONS)[number]['key']>('montos');
  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Opciones de preferencias" className="grid content-start gap-1">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-current={selected === s.key ? 'true' : undefined}
              onClick={() => setSelected(s.key)}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                selected === s.key
                  ? 'bg-muted font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <s.icon className="size-4" />
              {s.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {selected === 'montos' && <MontosPreference />}
          {selected === 'plazos' && <FixedDepositsPreference />}
          {selected === 'fechas' && <DatePreference />}
          {selected === 'descripciones' && <DescriptionPreference />}
          {selected === 'transferencias' && <TransferPreference />}
          {selected === 'tutoriales' && <TutorialsPreference />}
        </div>
      </CardContent>
    </Card>
  );
}
