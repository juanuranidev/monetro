/*
 * Filtros del dashboard en un drawer: moneda, atajos de período y los meses del año actual a un click.
 * Se arma sobre un borrador y recién se aplica al confirmar, que también cierra el panel.
 */
import { useState } from 'react';
import { Check, RotateCcw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { todayInput } from '@/lib/format';
import {
  type DateRange,
  lastDay,
  presetRange,
  RANGE_PRESETS,
  type RangePreset,
  wholeMonths,
} from './range';

export interface DashboardFilterValues {
  preset: RangePreset;
  range: DateRange;
  currency: string;
}

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid gap-2">
    <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
    {children}
  </section>
);

export function DashboardFilters({
  open,
  onOpenChange,
  value,
  currencies,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  value: DashboardFilterValues;
  currencies: string[];
  onApply: (next: DashboardFilterValues) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 data-[side=right]:sm:max-w-sm">
        {/* El contenido se monta al abrir: el borrador arranca siempre desde lo aplicado. */}
        <FiltersBody
          value={value}
          currencies={currencies}
          onApply={(next) => {
            onApply(next);
            onOpenChange(false);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function FiltersBody({
  value,
  currencies,
  onApply,
}: {
  value: DashboardFilterValues;
  currencies: string[];
  onApply: (next: DashboardFilterValues) => void;
}) {
  const [draft, setDraft] = useState(value);
  // Un click elige el mes; un segundo click en otro mes extiende el rango hasta ahí; el tercero vuelve a empezar.
  const [anchor, setAnchor] = useState<string | null>(null);
  const today = todayInput();
  const year = today.slice(0, 4);
  const thisMonth = today.slice(0, 7);
  const whole = wholeMonths(draft.range);

  const pickPreset = (preset: RangePreset) =>
    setDraft((d) => ({
      ...d,
      preset,
      range: preset === 'custom' ? d.range : presetRange(preset),
    }));
  const pickMonth = (month: string) => {
    const extend = anchor !== null && anchor !== month;
    const [a, b] = extend ? [anchor, month].sort() : [month, month];
    setAnchor(extend ? null : month);
    setDraft((d) => ({ ...d, preset: 'custom', range: { from: `${a}-01`, to: lastDay(b!) } }));
  };
  const pickDate = (change: Partial<DateRange>) =>
    setDraft((d) => ({ ...d, preset: 'custom', range: { ...d.range, ...change } }));

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>Filtros</SheetTitle>
        <SheetDescription>Período y moneda de todo el dashboard.</SheetDescription>
      </SheetHeader>
      <div className="grid flex-1 content-start gap-6 overflow-y-auto p-4">
        <Section title="Período">
          <div className="flex flex-wrap gap-2">
            {RANGE_PRESETS.filter((p) => p.value !== 'custom').map((p) => (
              <Button
                key={p.value}
                size="sm"
                variant={draft.preset === p.value ? 'default' : 'outline'}
                aria-pressed={draft.preset === p.value}
                onClick={() => pickPreset(p.value)}
              >
                {p.label}
              </Button>
            ))}
          </div>
        </Section>

        <Section title={`Meses de ${year}`}>
          <div className="grid grid-cols-4 gap-2">
            {MONTHS.map((label, i) => {
              const month = `${year}-${String(i + 1).padStart(2, '0')}`;
              const selected = !!whole && month >= whole.first && month <= whole.last;
              return (
                <Button
                  key={month}
                  size="sm"
                  variant={selected ? 'default' : 'outline'}
                  aria-pressed={selected}
                  disabled={month > thisMonth}
                  onClick={() => pickMonth(month)}
                  className={cn(!selected && 'text-muted-foreground')}
                >
                  {label}
                </Button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            Tocá un mes, o dos para ver todo lo que hay entre ellos.
          </p>
        </Section>

        <Section title="Fechas exactas">
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label="Desde"
              value={draft.range.from}
              max={draft.range.to}
              onChange={(e) => e.target.value && pickDate({ from: e.target.value })}
            />
            <Input
              type="date"
              aria-label="Hasta"
              value={draft.range.to}
              min={draft.range.from}
              onChange={(e) => e.target.value && pickDate({ to: e.target.value })}
            />
          </div>
        </Section>

        {currencies.length > 1 && (
          <Section title="Moneda">
            <Select
              value={draft.currency}
              onValueChange={(currency) => setDraft((d) => ({ ...d, currency }))}
            >
              <SelectTrigger aria-label="Moneda" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {currencies.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Section>
        )}
      </div>
      <SheetFooter className="grid-cols-2 border-t">
        <Button
          variant="outline"
          onClick={() => {
            setAnchor(null);
            setDraft((d) => ({ ...d, preset: 'month', range: presetRange('month') }));
          }}
        >
          <RotateCcw /> Restablecer
        </Button>
        <Button onClick={() => onApply(draft)}>
          <Check /> Confirmar
        </Button>
      </SheetFooter>
    </>
  );
}
