import { Link } from '@tanstack/react-router';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { PageTutorial } from '@/features/tutorial/page-tutorial';
import { TOOLS } from './catalog';

/** Lista de herramientas: ícono, nombre y qué hace cada una. Cada tarjeta lleva a su pantalla. */
export function ToolsPage() {
  return (
    <>
      <PageTutorial tutorial="herramientas" />
      <PageHeader
        title="Herramientas"
        description="Cálculos sueltos para decidir. No guardan nada."
      />
      <div data-tutorial="tools-list" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map((tool) => (
          <Link key={tool.to} to={tool.to} className="group block">
            <Card className="h-full transition-colors group-hover:border-primary/40">
              <CardContent className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <tool.icon className="size-5" />
                </span>
                <span className="grid gap-1">
                  <span className="font-medium">{tool.label}</span>
                  <span className="text-sm text-muted-foreground">{tool.description}</span>
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
