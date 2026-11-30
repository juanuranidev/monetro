import { type CreditCard, LABELS } from '@monetro/shared';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { formatMoney } from '@/lib/format';

/** Tarjeta dentro de la lista de una cuenta: abre su página, donde se edita y se borra. */
export function CardRow({ card }: { card: CreditCard }) {
  return (
    <Link
      to="/cuentas/$accountId/tarjetas/$cardId"
      params={{ accountId: card.accountId, cardId: card.id }}
      className="relative z-10 flex items-center gap-3 rounded-lg px-1 py-1 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
    >
      <CardChip card={card} />
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-sm font-medium">{card.name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {LABELS.cardLevel[card.level]}
          {card.lastFour && ` terminada en ${card.lastFour}`}
          {card.limit && ` · Límite ${formatMoney(card.limit, 'ARS')}`}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function CardChip({ card }: { card: CreditCard }) {
  return (
    <span
      aria-hidden
      className="grid h-7 w-10 shrink-0 place-items-center rounded-md bg-gradient-to-br from-zinc-700 to-zinc-900 text-[9px] font-bold tracking-wide text-white uppercase"
    >
      {card.brand === 'mastercard' ? 'MC' : card.brand.slice(0, 4)}
    </span>
  );
}
