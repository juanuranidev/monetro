import { type CreditCard, LABELS } from '@monetro/shared';
import { useNavigate } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/** Duración de la animación al abrir la tarjeta: corta, para que se sienta como un "tap". */
const OPEN_DELAY_MS = 260;

/**
 * Réplica visual de una tarjeta real: marca, nombre, nivel y últimos cuatro dígitos. Al hacer click
 * se "levanta" y se da vuelta un poco, y después abre su página (donde se edita y se borra).
 */
export function CardRow({ card, mini }: { card: CreditCard; mini?: boolean }) {
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  // Si la tarjeta se desmonta durante la animación, no navega.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const open = () => {
    if (opening) return;
    setOpening(true);
    timer.current = window.setTimeout(() => {
      void navigate({
        to: '/cuentas/$accountId/tarjetas/$cardId',
        params: { accountId: card.accountId, cardId: card.id },
      });
    }, OPEN_DELAY_MS);
  };

  return (
    <motion.button
      type="button"
      onClick={open}
      aria-label={`Abrir ${card.name}`}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      animate={
        opening
          ? { scale: 1.04, y: -8, rotateX: 6, rotateZ: -1 }
          : { scale: 1, y: 0, rotateX: 0, rotateZ: 0 }
      }
      transition={{ duration: OPEN_DELAY_MS / 1000, ease: 'easeOut' }}
      style={{ transformPerspective: 800 }}
      className={cn(
        'relative z-10 max-w-full cursor-pointer rounded-2xl text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        mini ? 'w-20' : 'w-40',
      )}
    >
      <CardFace card={card} compact={!mini} mini={mini} />
    </motion.button>
  );
}

/** Tono por nivel: solo neutros (el color de marca lo tiene el esmeralda y el rosa es para gastos). */
const TONE: Record<CreditCard['level'], { bg: string; text: string }> = {
  classic: { bg: 'from-zinc-300 via-zinc-400 to-zinc-500', text: 'text-zinc-900' },
  gold: { bg: 'from-zinc-200 via-zinc-300 to-zinc-400', text: 'text-zinc-900' },
  platinum: { bg: 'from-zinc-100 via-zinc-300 to-zinc-500', text: 'text-zinc-900' },
  signature: { bg: 'from-zinc-600 via-zinc-700 to-zinc-900', text: 'text-zinc-50' },
  black: { bg: 'from-zinc-700 via-zinc-900 to-black', text: 'text-zinc-50' },
  infinite: { bg: 'from-zinc-800 via-zinc-950 to-black', text: 'text-zinc-50' },
};

/** Cara de la tarjeta, proporción de tarjeta de crédito (85,6 × 54 mm). */
export function CardFace({
  card,
  className,
  compact,
  mini,
}: {
  card: CreditCard;
  className?: string;
  /** Versión chica: número completo y márgenes más chicos. */
  compact?: boolean;
  /** Miniatura para la lista de cuentas: solo los últimos cuatro, sin nivel. */
  mini?: boolean;
}) {
  const tone = TONE[card.level];
  return (
    <span
      className={cn(
        'relative grid aspect-[1.586] w-full overflow-hidden rounded-2xl bg-gradient-to-br p-4 shadow-md ring-1 ring-white/15',
        tone.bg,
        tone.text,
        compact && 'p-2.5 rounded-xl',
        mini && 'p-2 rounded-lg',
        className,
      )}
    >
      {/* Brillo sutil de superficie: da volumen sin usar color. */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-white/15 blur-2xl"
      />
      <span className="relative flex items-start justify-between gap-2">
        <span
          aria-hidden
          className={cn(
            'rounded-sm bg-gradient-to-br from-white/70 to-white/20 ring-1 ring-black/10',
            mini ? 'h-3.5 w-4' : 'h-4.5 w-6',
          )}
        >
          <span className="block h-full w-full bg-[linear-gradient(90deg,transparent_45%,rgba(0,0,0,0.12)_46%,rgba(0,0,0,0.12)_54%,transparent_55%)]" />
        </span>
        <BrandMark brand={card.brand} />
      </span>
      <span className="relative mt-auto grid min-w-0 gap-1">
        <span
          className={cn(
            'font-mono tabular-nums',
            mini && 'text-[9px]',
            !mini && compact && 'text-[10px] tracking-[0.1em]',
            !mini && !compact && 'text-sm tracking-[0.18em]',
          )}
        >
          {mini
            ? `•••• ${card.lastFour ?? '····'}`
            : compact
              ? `•••• •••• •••• ${card.lastFour ?? '····'}`
              : `•••• •••• •••• ${card.lastFour ?? '····'}`}
        </span>
        {!mini && (
          <span className="flex min-w-0 items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium">{card.name}</span>
            <span className="shrink-0 opacity-75">{LABELS.cardLevel[card.level]}</span>
          </span>
        )}
      </span>
    </span>
  );
}

/** Marca de la tarjeta: texto para casi todas, dos círculos superpuestos para Mastercard. */
function BrandMark({ brand }: { brand: CreditCard['brand'] }) {
  if (brand === 'mastercard') {
    return (
      <span aria-hidden className="flex items-center">
        <span className="size-5 rounded-full bg-current opacity-80" />
        <span className="-ml-2 size-5 rounded-full bg-current opacity-50" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className="text-[11px] leading-none font-bold tracking-wider uppercase italic"
    >
      {LABELS.cardBrand[brand]}
    </span>
  );
}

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
