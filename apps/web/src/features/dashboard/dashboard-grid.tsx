import {
  DASHBOARD_CARDS,
  DASHBOARD_COLS,
  dashboardCardMaxH,
  type DashboardCardKey,
  type DashboardLayout,
} from '@monetro/shared';
import { ArrowDown, ArrowUp, X } from '@/components/icons';
import { motion, useReducedMotion } from 'motion/react';
import { type ReactNode, useSyncExternalStore } from 'react';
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
  onRemove,
  children,
  extra,
}: {
  editing: boolean;
  index: number;
  title: string;
  onRemove: () => void;
  children: ReactNode;
  extra?: ReactNode;
}) {
  const still = useReducedMotion();
  return (
    <motion.div
      className={cn('relative size-full', editing && 'cursor-grab active:cursor-grabbing')}
      animate={editing && !still ? { rotate: [0, -0.3, 0.3, 0] } : { rotate: 0 }}
      transition={
        editing
          ? { duration: 0.45, repeat: Infinity, delay: (index % 5) * 0.08 }
          : { duration: 0.15 }
      }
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
  const remove = (key: DashboardCardKey) => onChange(layout.filter((c) => c.cardKey !== key));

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
            // Un layout guardado con más alto se muestra con el tope de la card (sin gráfico).
            h: Math.min(c.h, dashboardCardMaxH(c.cardKey)),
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
            const merged = next.map(({ i, x, y, w, h }) => ({
              cardKey: i as DashboardCardKey,
              x,
              y,
              w,
              h,
            }));
            if (JSON.stringify(merged) !== JSON.stringify(layout)) onChange(merged);
          }}
        >
          {layout.map((c, i) => (
            <div key={c.cardKey}>
              <Frame
                editing={editing}
                index={i}
                title={DASHBOARD_CARDS[c.cardKey].title}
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
