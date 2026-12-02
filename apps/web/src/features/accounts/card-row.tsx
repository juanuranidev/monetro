import { type CreditCard, LABELS } from '@monetro/shared';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/format';

/**
 * Tarjeta dentro de la lista de una cuenta: una "cara" chica con la marca, el nombre, los últimos
 * cuatro dígitos y el límite. Abre su página, donde se edita y se borra.
 */
export function CardRow({ card }: { card: CreditCard }) {
  return (
    <Link
      to="/cuentas/$accountId/tarjetas/$cardId"
      params={{ accountId: card.accountId, cardId: card.id }}
      className="group relative z-10 flex items-center gap-3 rounded-xl bg-muted/40 p-3 ring-1 ring-foreground/[0.06] transition-all hover:bg-muted/70 hover:ring-foreground/[0.12] focus-visible:bg-muted/70 focus-visible:outline-none"
    >
      <CardFace card={card} />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{card.name}</span>
          <Badge variant="outline" className="shrink-0 px-1.5 py-0 text-[10px] font-medium">
            {LABELS.cardLevel[card.level]}
          </Badge>
        </span>
        <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground tabular-nums">
          <span className="shrink-0 tracking-[0.12em]">•••• {card.lastFour ?? '····'}</span>
          {card.limit && (
            <span className="truncate">· Límite {formatMoney(card.limit, 'ARS')}</span>
          )}
        </span>
      </span>
      <ChevronRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/** Cara de tarjeta en miniatura: franja de color neutro con la marca. */
function CardFace({ card }: { card: CreditCard }) {
  return (
    <span
      aria-hidden
      className="relative grid h-9 w-14 shrink-0 place-items-center overflow-hidden rounded-md bg-gradient-to-br from-foreground/[0.14] to-foreground/[0.04] ring-1 ring-foreground/[0.1]"
    >
      <span className="absolute inset-x-0 top-0 h-1.5 bg-foreground/[0.08]" />
      <span className="text-[10px] font-semibold tracking-wide text-foreground/70">
        {brandLabel(card.brand)}
      </span>
    </span>
  );
}

const brandLabel = (brand: CreditCard['brand']) =>
  brand === 'mastercard' ? 'MC' : brand.slice(0, 4).toUpperCase();

export function CardChip({ card }: { card: CreditCard }) {
  return (
    <span
      aria-hidden
      className="grid h-7 w-10 shrink-0 place-items-center rounded-md border bg-muted text-[10px] font-semibold text-muted-foreground"
    >
      {card.brand === 'mastercard' ? 'MC' : card.brand.slice(0, 4)}
    </span>
  );
}
