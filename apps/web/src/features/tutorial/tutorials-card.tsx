import { Button } from '@/components/ui/button';
import { useResetTutorials } from './tutorial-queries';

/** Preferencia "Tutoriales": volver a mostrar la guía de cada pantalla. */
export function TutorialsPreference() {
  const reset = useResetTutorials();
  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Tutoriales</h3>
        <p className="text-sm text-muted-foreground">
          Cada pantalla tiene una guía corta que se muestra la primera vez que entrás.
        </p>
      </div>
      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1.5">
          <span className="text-sm font-medium">Volver a ver todos los tutoriales</span>
          <p className="text-sm text-muted-foreground">
            Reinicia las guías: vuelven a aparecer al entrar a cada pantalla.
          </p>
        </div>
        <Button variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending}>
          Volver a ver los tutoriales
        </Button>
      </div>
    </div>
  );
}
