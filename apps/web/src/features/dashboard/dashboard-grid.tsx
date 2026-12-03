import {
  DASHBOARD_CARDS,
  DASHBOARD_COLS,
  dashboardCardMaxH,
  type DashboardCardKey,
  type DashboardCardLayout,
  type DashboardLayout,
} from '@monetro/shared';
import { ArrowDown, ArrowUp, Square, SquareDashed, X } from '@/components/icons';
import { motion, useReducedMotion } from 'motion/react';
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { GridLayout, useContainerWidth } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { type CardContext, DashboardCard } from './cards';

const NARROW = '(max-width: 767px)';
/** Valor correcto desde el primer render: así no hay un destello con la grilla de escritorio. */
const useNarrow = () =>
  useSyncExternalStore(
    (cb) => {
      const mql = matchMedia(NARROW);
      mql.addEventListener('change', cb);
      return () => mql.removeEventListener('change', cb);
    },
    () => matchMedia(NARROW).matches,
  );

const ROW = 44;
const GAP = 12;
const heightOf = (rows: number) => rows * ROW + (rows - 1) * GAP;
const byPosition = (a: { y: number; x: number }, b: { y: number; x: number }) =>
  a.y - b.y || a.x - b.x;

/** Marca de modo edición: la card tiembla un poco y deja ver el botón de quitar. */
function Frame({
  editing,
  index,
  title,
  bare,
  onToggleBare,
  onRemove,
  onFit,
  minRows,
  children,
  extra,
}: {
  editing: boolean;
  index: number;
  title: string;
  /** Recibe las filas que necesita el contenido (solo fuera de edición). */
  onFit?: (rows: number) => void;
  minRows: number;
  /** Sin la card gris: el contenido va directo sobre la página. */
  bare?: boolean;
  onToggleBare: () => void;
  onRemove: () => void;
  children: ReactNode;
  extra?: ReactNode;
}) {
  const still = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  // Se mide una vez, cuando el contenido ya llegó; después no se vuelve a medir, para que las cards
  // no cambien de alto con cada cambio de mes o de filtro (lo que no entra se desplaza dentro).
  const fitted = useRef(false);
  useEffect(() => {
    const root = ref.current;
    if (!root || !onFit) return;
    const measure = () => {
      if (fitted.current) return;
      const list = root.querySelector<HTMLElement>('[data-autofit]');
      const empty = root.querySelector<HTMLElement>('[data-autofit-empty]');
      const header = root.querySelector<HTMLElement>('[data-slot="card-header"]');
      const head = (header?.offsetHeight ?? 0) + 12 + 32;
      if (!list && empty) {
        fitted.current = true;
        onFit(Math.max(minRows, Math.ceil((head + empty.offsetHeight + GAP) / (ROW + GAP))));
        return;
      }
      if (!list) return;
      const chrome = root.clientHeight - list.clientHeight;
      fitted.current = true;
      onFit(Math.max(minRows, Math.ceil((chrome + list.scrollHeight + GAP) / (ROW + GAP))));
    };
    measure();
    // Las listas cargan sus filas con su propia consulta: el cambio no pasa por el render de la card.
    const resize = new ResizeObserver(measure);
    resize.observe(root);
    const mutations = new MutationObserver(measure);
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      mutations.disconnect();
    };
  });
  // Entrada una sola vez al montar: fade + 8 px, escalonada 40 ms (máximo 6 cards).
  const entrance = {
    duration: 0.3,
    ease: [0.25, 0.1, 0.25, 1] as const,
    delay: index < 6 ? index * 0.04 : 0,
  };
  return (
    <motion.div
      ref={ref}
      data-bare={bare ? 'true' : undefined}
      data-editing={editing ? 'true' : undefined}
      className={cn(
        'group/frame relative size-full',
        editing && 'cursor-grab active:cursor-grabbing',
      )}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, rotate: editing && !still ? [0, -0.3, 0.3, 0] : 0 }}
      transition={{
        opacity: entrance,
        y: entrance,
        rotate: editing
          ? { duration: 0.45, repeat: Infinity, delay: (index % 5) * 0.08 }
          : { duration: 0.15 },
      }}
    >
      <div className={cn('size-full', editing && 'pointer-events-none select-none')}>
        {children}
      </div>
      {editing && (
        <div className="no-drag absolute -top-2 -right-2 z-10 flex gap-1">
          {extra}
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={`${bare ? 'Poner fondo a' : 'Quitar fondo de'} ${title}`}
            title={bare ? 'Con fondo' : 'Sin fondo'}
            onClick={onToggleBare}
            className="size-7 rounded-full shadow-sm"
          >
            {bare ? <Square /> : <SquareDashed />}
          </Button>
          <Button
            variant="secondary"
            size="icon-sm"
            aria-label={`Quitar ${title}`}
            onClick={onRemove}
            className="size-7 rounded-full shadow-sm"
          >
            <X />
          </Button>
        </div>
      )}
    </motion.div>
  );
}

export function DashboardGrid({
  layout,
  editing,
  onChange,
  ctx,
}: {
  layout: DashboardLayout;
  editing: boolean;
  onChange: (layout: DashboardLayout) => void;
  ctx: CardContext;
}) {
  const isMobile = useNarrow();
  const { width, containerRef, mounted } = useContainerWidth();
  // Alto que necesita cada card según su contenido (solo escritorio, fuera de edición). No se guarda:
  // es la medida de esta sesión, y la card guardada sigue igual.
  const [fit, setFit] = useState<Partial<Record<DashboardCardKey, number>>>({});
  const setCardFit = (key: DashboardCardKey, rows: number) =>
    setFit((f) => (f[key] === rows ? f : { ...f, [key]: rows }));
  // Alto con el que se dibuja una card: el fijado a mano, o el que pide el contenido (si ya se midió).
  const shownH = (c: DashboardCardLayout) =>
    Math.min(c.fixedH ? c.h : (fit[c.cardKey] ?? c.h), dashboardCardMaxH(c.cardKey));
  const remove = (key: DashboardCardKey) => onChange(layout.filter((c) => c.cardKey !== key));
  // Con fondo es lo normal: el campo `bare` solo existe cuando la card va sin fondo.
  const toggleBare = (key: DashboardCardKey) =>
    onChange(
      layout.map((c) => {
        if (c.cardKey !== key) return c;
        const { bare, ...rest } = c;
        return bare ? rest : { ...rest, bare: true };
      }),
    );

  if (isMobile) {
    // Una sola columna en el orden de la grilla; las flechas intercambian el lugar de dos cards.
    const ordered = [...layout].sort(byPosition);
    const swap = (i: number, j: number) => {
      const a = ordered[i]!;
      const b = ordered[j]!;
      onChange(
        layout.map((c) =>
          c.cardKey === a.cardKey
            ? { ...c, x: b.x, y: b.y }
            : c.cardKey === b.cardKey
              ? { ...c, x: a.x, y: a.y }
              : c,
        ),
      );
    };
    return (
      <div className="grid gap-3">
        {ordered.map((c, i) => {
          const meta = DASHBOARD_CARDS[c.cardKey];
          return (
            <div
              key={c.cardKey}
              style={{
                height: heightOf(
                  Math.max(meta.minH, Math.min(c.h, dashboardCardMaxH(c.cardKey), 9)),
                ),
              }}
            >
              <Frame
                editing={editing}
                index={i}
                title={meta.title}
                minRows={meta.minH}
                bare={c.bare}
                onToggleBare={() => toggleBare(c.cardKey)}
                onRemove={() => remove(c.cardKey)}
                extra={
                  <>
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      aria-label={`Subir ${meta.title}`}
                      disabled={i === 0}
                      onClick={() => swap(i, i - 1)}
                      className="size-7 rounded-full shadow-sm"
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon-sm"
                      aria-label={`Bajar ${meta.title}`}
                      disabled={i === ordered.length - 1}
                      onClick={() => swap(i, i + 1)}
                      className="size-7 rounded-full shadow-sm"
                    >
                      <ArrowDown />
                    </Button>
                  </>
                }
              >
                <DashboardCard cardKey={c.cardKey} ctx={ctx} />
              </Frame>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn(editing && 'dashboard-editing')}>
      {mounted && (
        <GridLayout
          width={width}
          layout={layout.map((c) => ({
            i: c.cardKey,
            x: c.x,
            y: c.y,
            w: c.w,
            // La misma altura en vista y en edición: la que fijó el usuario, o la del contenido.
            h: shownH(c),
            minW: DASHBOARD_CARDS[c.cardKey].minW,
            minH: DASHBOARD_CARDS[c.cardKey].minH,
            maxW: DASHBOARD_COLS,
            maxH: dashboardCardMaxH(c.cardKey),
          }))}
          gridConfig={{
            cols: DASHBOARD_COLS,
            rowHeight: ROW,
            margin: [GAP, GAP],
            containerPadding: [0, 0],
          }}
          dragConfig={{ enabled: editing, cancel: '.no-drag' }}
          resizeConfig={{ enabled: editing }}
          onLayoutChange={(next) => {
            if (!editing) return;
            // Se parte de la card guardada para no perder lo que la grilla no conoce (como `bare`).
            const merged = next.map(({ i, x, y, w, h }) => {
              const current = layout.find((c) => c.cardKey === i)!;
              // Si cambió el alto a mano, queda fijo: ya no se ajusta al contenido.
              const resized = h !== shownH(current);
              return { ...current, x, y, w, h, ...(resized && { fixedH: true }) };
            });
            if (JSON.stringify(merged) !== JSON.stringify(layout)) onChange(merged);
          }}
        >
          {layout.map((c, i) => (
            <div key={c.cardKey}>
              <Frame
                editing={editing}
                index={i}
                title={DASHBOARD_CARDS[c.cardKey].title}
                minRows={DASHBOARD_CARDS[c.cardKey].minH}
                onFit={editing ? undefined : (rows) => setCardFit(c.cardKey, rows)}
                bare={c.bare}
                onToggleBare={() => toggleBare(c.cardKey)}
                onRemove={() => remove(c.cardKey)}
              >
                <DashboardCard cardKey={c.cardKey} ctx={ctx} />
              </Frame>
            </div>
          ))}
        </GridLayout>
      )}
    </div>
  );
}
