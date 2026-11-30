import { TUTORIAL_KEYS, type TutorialKey } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { TUTORIALS } from './tutorial-content';
import { tutorialsQuery, useMarkTutorialsSeen } from './tutorial-queries';

/**
 * Tutorial de una pantalla. Se abre solo la primera vez que el usuario entra a ella.
 * Cerrarlo (X, Escape o clic afuera) la marca como vista; "Saltar tutorial" marca todos.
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

  const { screen, steps } = TUTORIALS[tutorial];
  const current = steps[step];
  const isLast = step === steps.length - 1;

  const finish = (keys: TutorialKey[]) => {
    setOpen(false);
    markSeen.mutate(keys);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish([tutorial])}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="pr-8">
          <DialogDescription className="flex items-center gap-1.5">
            <Lightbulb className="size-3.5" />
            Tutorial · {screen} · Paso {step + 1} de {steps.length}
          </DialogDescription>
          <DialogTitle className="text-lg">{current.title}</DialogTitle>
        </DialogHeader>

        <Progress value={((step + 1) / steps.length) * 100} />

        <p className="text-sm leading-relaxed text-muted-foreground">{current.body}</p>

        {current.example && (
          <div className="grid gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
            <span className="text-xs font-medium text-muted-foreground">Ejemplo</span>
            <span>{current.example}</span>
          </div>
        )}

        <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 sm:justify-between">
          <Button variant="ghost" size="sm" onClick={() => finish(TUTORIAL_KEYS.slice())}>
            Saltar tutorial
          </Button>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
            >
              <ChevronLeft /> Atrás
            </Button>
            {isLast ? (
              <Button onClick={() => finish([tutorial])}>
                <Check /> Listo
              </Button>
            ) : (
              <Button onClick={() => setStep((s) => s + 1)}>
                Siguiente <ChevronRight />
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
