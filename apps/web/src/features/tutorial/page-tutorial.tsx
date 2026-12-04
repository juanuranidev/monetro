import { TUTORIAL_KEYS, type TutorialKey } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Lightbulb, X } from '@/components/icons';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { TUTORIAL_INTROS, TUTORIALS, type TutorialStep } from './tutorial-content';
import { tutorialsQuery, useMarkTutorialsSeen } from './tutorial-queries';

const GAP = 12;
const EDGE = 12;

/**
 * Tutorial de una pantalla: un globo anclado sobre el elemento que explica, sin bloquear
 * la pantalla. Se abre solo la primera vez que el usuario entra a la pantalla.
 * Cerrarlo (X, Escape) marca esa pantalla como vista; "Saltar tutorial" marca todas.
 */
export function PageTutorial({ tutorial }: { tutorial: TutorialKey }) {
  const { data } = useQuery(tutorialsQuery);
  const markSeen = useMarkTutorialsSeen();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  // Se decide una sola vez por montaje: al cerrar, la caché ya tiene la clave y no se reabre.
  const decided = useRef(false);

  useEffect(() => {
    if (!data || decided.current) return;
    decided.current = true;
    if (!data.seen.includes(tutorial)) setOpen(true);
  }, [data, tutorial]);

  const finish = (keys: TutorialKey[]) => {
    setOpen(false);
    markSeen.mutate(keys);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && finish([tutorial]);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tutorial]);

  if (!open) return null;

  const { screen, steps: content } = TUTORIALS[tutorial];
  // La primera vista de cada pantalla es su introducción; después vienen los pasos con su elemento.
  const steps: TutorialStep[] = [
    { title: 'Para qué sirve esta pantalla', body: TUTORIAL_INTROS[tutorial] },
    ...content,
  ];
  return (
    <TutorialCallout
      screen={screen}
      steps={steps}
      step={step}
      onStep={setStep}
      onClose={() => finish([tutorial])}
      onSkipAll={() => finish([...TUTORIAL_KEYS])}
    />
  );
}

function findTarget(name?: string) {
  if (!name) return null;
  return document.querySelector<HTMLElement>(`[data-tutorial="${name}"]`);
}

function TutorialCallout({
  screen,
  steps,
  step,
  onStep,
  onClose,
  onSkipAll,
}: {
  screen: string;
  steps: TutorialStep[];
  step: number;
  onStep: (n: number) => void;
  onClose: () => void;
  onSkipAll: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; arrow?: number; below?: boolean }>();
  const current = steps[step];
  const isLast = step === steps.length - 1;

  // Marca el elemento que se explica, con el mismo contorno de foco de la app.
  // El globo puede abrirse antes de que la pantalla termine de cargar sus datos: el elemento se
  // busca de nuevo hasta encontrarlo.
  useEffect(() => {
    let marked: HTMLElement | null = null;
    let prev = '';
    let prevOffset = '';
    const restore = () => {
      if (!marked) return;
      marked.style.outline = prev;
      marked.style.outlineOffset = prevOffset;
      marked = null;
    };
    const mark = () => {
      const el = findTarget(current.target);
      if (el === marked) return;
      restore();
      if (!el) return;
      marked = el;
      prev = el.style.outline;
      prevOffset = el.style.outlineOffset;
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      el.style.outline = '2px solid var(--primary)';
      el.style.outlineOffset = '4px';
    };
    mark();
    const id = window.setInterval(mark, 300);
    return () => {
      window.clearInterval(id);
      restore();
    };
  }, [current.target]);

  // Ubica el globo arriba del elemento (o debajo si no hay lugar) y lo vuelve a ubicar al
  // scrollear, redimensionar o cuando el elemento aparece después de cargar los datos.
  useLayoutEffect(() => {
    const place = () => {
      const box = card.current;
      if (!box) return;
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const el = findTarget(current.target);
      if (!el) {
        // Sin elemento: el globo queda arriba y centrado, sin tapar el contenido de abajo.
        setPos({ top: EDGE, left: Math.max(EDGE, (vw - w) / 2) });
        return;
      }
      const r = el.getBoundingClientRect();
      const left = Math.min(Math.max(EDGE, r.left + r.width / 2 - w / 2), vw - w - EDGE);
      const roomAbove = r.top - EDGE;
      const below = roomAbove < h + GAP && vh - r.bottom > roomAbove;
      const top = below ? r.bottom + GAP : r.top - h - GAP;
      const arrow = Math.min(Math.max(16, r.left + r.width / 2 - left), w - 16);
      setPos({ top: Math.min(Math.max(EDGE, top), vh - h - EDGE), left, arrow, below });
    };
    place();
    const id = window.setInterval(place, 400);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [current.target, step]);

  return (
    <>
      {/* Fondo oscuro que bloquea los clics fuera del globo: el tutorial se cierra con X, Escape o "Saltar". */}
      <div aria-hidden className="fixed inset-0 z-40 bg-black/50" />
      <div
        ref={card}
        role="dialog"
        aria-label={`Tutorial: ${screen}`}
        className="fixed z-50 grid w-[min(22rem,calc(100vw-2rem))] gap-3 rounded-lg bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10"
        style={{
          top: pos?.top ?? 0,
          left: pos?.left ?? 0,
          visibility: pos ? 'visible' : 'hidden',
        }}
      >
        {pos?.arrow !== undefined && (
          <span
            aria-hidden
            className="absolute size-3 rotate-45 bg-popover"
            style={{ left: pos.arrow - 6, ...(pos.below ? { top: -6 } : { bottom: -6 }) }}
          />
        )}

        <Progress value={((step + 1) / steps.length) * 100} />

        <div className="flex items-start gap-2">
          <div className="grid min-w-0 flex-1 gap-1">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lightbulb className="size-3.5" />
              {screen} · Paso {step + 1} de {steps.length}
            </span>
            <span className="text-base leading-snug font-medium">{current.title}</span>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Cerrar tutorial">
            <X />
          </Button>
        </div>

        <p className="leading-relaxed text-muted-foreground">{current.body}</p>

        {current.example && (
          <div className="grid gap-0.5 rounded-lg border bg-muted/40 p-2.5">
            <span className="text-xs font-medium text-muted-foreground">Ejemplo</span>
            <span>{current.example}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onSkipAll}>
            Saltar tutorial
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStep(Math.max(0, step - 1))}
              disabled={step === 0}
            >
              <ChevronLeft /> Atrás
            </Button>
            {isLast ? (
              <Button size="sm" onClick={onClose}>
                <Check /> Listo
              </Button>
            ) : (
              <Button size="sm" onClick={() => onStep(step + 1)}>
                Siguiente <ChevronRight />
              </Button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
