import {
  flagAmbiguous,
  hasTransferKeyword,
  type TransferMatchMode,
  type UserSettings,
} from '@monetro/shared';
import { ArrowRight } from '@/components/icons';
import { formatDateInList, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

interface Leg {
  id: string;
  account: string;
  type: 'income' | 'expense';
  amount: string;
  description: string;
  date: string;
}

const leg = (
  id: string,
  account: string,
  type: Leg['type'],
  amount: string,
  description: string,
  date: string,
): Leg => ({ id, account, type, amount, description, date });

/** Dos cuentas de ejemplo: cada fila prueba una condición distinta. */
const SAMPLE: { out: Leg; ins: Leg[] }[] = [
  {
    out: leg(
      'o1',
      'Santander',
      'expense',
      '25720.50',
      'Debito debin id debin wgrxje2765',
      '2026-12-02',
    ),
    ins: [
      leg(
        'i1',
        'Mercado Pago',
        'income',
        '25720.50',
        'Movimiento por transferencia bancaria',
        '2026-12-02',
      ),
    ],
  },
  {
    out: leg('o2', 'Santander', 'expense', '8000', 'Pago de alquiler', '2026-12-03'),
    ins: [leg('i2', 'Mercado Pago', 'income', '8000', 'Cobro', '2026-12-03')],
  },
  {
    out: leg('o3', 'Santander', 'expense', '12000', 'Transferencia a Ana', '2026-12-04'),
    ins: [leg('i3', 'Mercado Pago', 'income', '12000', 'Transferencia recibida', '2026-12-05')],
  },
  {
    out: leg('o4', 'Santander', 'expense', '5000', 'Envio de dinero', '2026-12-06'),
    ins: [
      leg('i4', 'Mercado Pago', 'income', '5000', 'Transferencia recibida', '2026-12-06'),
      leg('i5', 'Mercado Pago', 'income', '5000', 'Transferencia recibida', '2026-12-06'),
    ],
  },
];

const dayGap = (a: string, b: string) =>
  Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;

type Verdict = { tone: 'ok' | 'maybe' | 'no'; text: string };

/** Lo que haría Monetro con cada fila, con las mismas reglas que el servidor. */
function judge(settings: UserSettings, mode: TransferMatchMode) {
  const needsWords = settings.transferMatchDescription;
  const words = settings.transferMatchKeywords;
  const wordsOk = (a: Leg, b: Leg) =>
    !needsWords ||
    (hasTransferKeyword(a.description, words) && hasTransferKeyword(b.description, words));
  const pairs = SAMPLE.flatMap(({ out, ins }) =>
    ins
      .filter((i) => dayGap(out.date, i.date) <= settings.transferMatchDays && wordsOk(out, i))
      .map((i) => ({ income: i, expense: out })),
  );
  const flagged = flagAmbiguous(pairs, (l) => l.id);
  return (row: (typeof SAMPLE)[number]): Verdict => {
    if (mode === 'off') return { tone: 'no', text: 'No se busca' };
    const mine = flagged.filter((p) => p.expense.id === row.out.id);
    if (mine.length === 0) {
      const gap = dayGap(row.out.date, row.ins[0].date);
      return gap > settings.transferMatchDays
        ? { tone: 'no', text: `No coincide: ${gap} día de diferencia` }
        : { tone: 'no', text: 'No coincide: sin palabras de transferencia' };
    }
    if (mine.some((p) => p.ambiguous)) return { tone: 'maybe', text: 'Probable: se sugiere' };
    return mode === 'auto'
      ? { tone: 'ok', text: 'Se vincula solo' }
      : { tone: 'ok', text: 'Se sugiere' };
  };
}

function LegView({ l }: { l: Leg }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="truncate text-xs text-muted-foreground">{l.account}</span>
      <span className="truncate text-sm font-medium" title={l.description}>
        {l.description}
      </span>
      <span
        className={cn(
          'text-xs tabular-nums',
          l.type === 'income' ? 'text-positive' : 'text-negative',
        )}
      >
        {formatDateInList(`${l.date}T12:00:00-03:00`)} · {l.type === 'income' ? '+' : '−'}
        {formatMoney(l.amount, 'ARS')}
      </span>
    </div>
  );
}

/** Vista previa del emparejado: dos cuentas de ejemplo y qué pares se detectan con la configuración actual. */
export function TransferMatchingPreview({ settings }: { settings: UserSettings }) {
  const verdictOf = judge(settings, settings.transferMatchMode);
  return (
    <section className="grid gap-3 border-t pt-6">
      <div className="grid gap-1">
        <h4 className="text-sm font-medium">Vista previa</h4>
        <p className="text-xs text-muted-foreground">
          Cada fila es un gasto de Santander y su posible ingreso en Mercado Pago. Cambia con lo que
          elijas arriba.
        </p>
      </div>
      <ul className="grid gap-2">
        {SAMPLE.map((row) => {
          const v = verdictOf(row);
          return (
            <li
              key={row.out.id}
              className="grid items-center gap-3 rounded-lg bg-muted/40 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
            >
              <LegView l={row.out} />
              <ArrowRight className="hidden size-4 text-muted-foreground md:block" />
              <div className="grid gap-2">
                {row.ins.map((i) => (
                  <LegView key={i.id} l={i} />
                ))}
              </div>
              <span
                className={cn(
                  'col-span-full justify-self-start rounded-md px-2 py-1 text-xs font-medium',
                  v.tone === 'ok' && 'bg-positive/10 text-positive',
                  v.tone === 'maybe' && 'bg-warning/10 text-warning',
                  v.tone === 'no' && 'bg-muted text-muted-foreground',
                )}
              >
                {v.text}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
