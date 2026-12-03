import { Skeleton } from '@/components/ui/skeleton';

type Variant = 'chart' | 'bars' | 'list' | 'donut' | 'grid';

/**
 * Carga de una card del dashboard. Con la card gris alrededor es un bloque gris; sin ella
 * (`data-bare` en el marco, ver `dashboard-grid`) un bloque gris flotando sobre la página parecería una
 * card, así que se dibuja un esbozo del propio gráfico: grilla y línea (líneas y áreas), columnas (barras), filas, anillo o celdas.
 */
export function Loading({ variant = 'chart' }: { variant?: Variant }) {
  return (
    <div className="relative size-full min-h-24">
      <Skeleton className="size-full group-data-[bare=true]/frame:hidden" />
      <div
        aria-hidden
        className="hidden size-full animate-in duration-150 fade-in-0 group-data-[bare=true]/frame:block"
      >
        <Sketch variant={variant} />
      </div>
    </div>
  );
}

function Sketch({ variant }: { variant: Variant }) {
  if (variant === 'list') {
    return (
      <div className="grid content-start gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-8 shrink-0 rounded-lg" />
            <div className="grid min-w-0 flex-1 gap-1.5">
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-2.5 w-1/3" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    );
  }
  if (variant === 'bars') {
    // Grilla y columnas de alturas distintas, apoyadas en la base, como un gráfico de barras.
    const heights = [38, 55, 30, 68, 46, 74, 42, 60, 34, 66, 50, 72];
    return (
      <div className="relative size-full">
        {[12, 37, 62, 87].map((top) => (
          <span key={top} className="absolute inset-x-0 border-t" style={{ top: `${top}%` }} />
        ))}
        <div className="relative flex h-[87%] items-end justify-between px-1">
          {heights.map((h, i) => (
            <span
              key={i}
              className="w-[4.5%] rounded-t-sm bg-muted-foreground/25"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    );
  }
  if (variant === 'donut') {
    return (
      <div className="grid size-full place-items-center">
        <svg viewBox="0 0 100 100" className="size-full max-h-44 max-w-44">
          <circle cx="50" cy="50" r="36" fill="none" stroke="var(--muted)" strokeWidth="12" />
          <circle
            cx="50"
            cy="50"
            r="36"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeOpacity="0.3"
            strokeWidth="12"
            strokeDasharray="70 160"
            transform="rotate(-90 50 50)"
          />
        </svg>
      </div>
    );
  }
  if (variant === 'grid') {
    return (
      <div className="grid size-full grid-cols-[repeat(14,minmax(0,1fr))] content-center gap-1">
        {Array.from({ length: 56 }, (_, i) => (
          <span key={i} className="aspect-square rounded-sm bg-muted/70" />
        ))}
      </div>
    );
  }
  // chart: cuatro líneas de grilla y una curva suave, como un gráfico de líneas o áreas.
  return (
    <svg viewBox="0 0 100 50" preserveAspectRatio="none" className="size-full">
      {[6, 19, 32, 45].map((y) => (
        <line
          key={y}
          x1="0"
          x2="100"
          y1={y}
          y2={y}
          stroke="var(--border)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      <path
        d="M0 38 C10 36 14 24 24 26 S38 40 50 31 S68 12 80 17 S94 9 100 7 L100 45 L0 45 Z"
        fill="var(--muted-foreground)"
        fillOpacity="0.06"
      />
      <path
        d="M0 38 C10 36 14 24 24 26 S38 40 50 31 S68 12 80 17 S94 9 100 7"
        fill="none"
        stroke="var(--muted-foreground)"
        strokeOpacity="0.35"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
