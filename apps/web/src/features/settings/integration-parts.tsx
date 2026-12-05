import type { ReactNode } from 'react';
import { Check } from '@/components/icons';

export function Section({
  id,
  title,
  tutorial,
  children,
}: {
  id?: string;
  title: string;
  /** `data-tutorial` del bloque, para que el tutorial de la pantalla lo señale. */
  tutorial?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} data-tutorial={tutorial} className="grid scroll-mt-24 gap-2">
      <h3 className="mt-6 text-label">{title}</h3>
      {children}
    </section>
  );
}

export function StepList({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="grid gap-2 rounded-lg border bg-muted/40 p-4 text-sm">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-3">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {i + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export function ReadList({
  title,
  items,
  reads,
}: {
  title: string;
  items: string[];
  reads: boolean;
}) {
  return (
    <div className="grid content-start gap-3 rounded-xl border p-5">
      <h4 className="text-sm font-medium">{title}</h4>
      <ul className="grid gap-2.5 text-sm text-secondary-foreground">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5">
            {reads ? (
              <Check className="mt-0.5 size-4 shrink-0 text-positive" />
            ) : (
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground" />
            )}
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
