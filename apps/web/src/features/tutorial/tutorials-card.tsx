import { GraduationCap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useResetTutorials } from './tutorial-queries';

/** Sección de Perfil para volver a mostrar los tutoriales de cada pantalla. */
export function TutorialsCard() {
  const reset = useResetTutorials();
  return (
    <Card data-tutorial="settings-tutorials">
      <CardHeader>
        <CardTitle>Tutoriales</CardTitle>
        <CardDescription>
          Cada pantalla tiene una guía corta que se muestra la primera vez que entras.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={() => reset.mutate()} disabled={reset.isPending}>
          <GraduationCap /> Volver a ver los tutoriales
        </Button>
      </CardContent>
    </Card>
  );
}
