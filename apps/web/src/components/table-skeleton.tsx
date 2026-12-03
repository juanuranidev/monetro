import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface SkeletonColumn {
  label: string;
  /** Ancho de la barra de relleno (clase de Tailwind). */
  width: string;
  right?: boolean;
  /** Oculta la columna en celular, como en la tabla real. */
  desktopOnly?: boolean;
}

/**
 * Tabla en carga: el encabezado real y filas del alto de las reales, tantas como la última vez.
 * Así la tarjeta no cambia de tamaño cuando llegan los datos.
 */
export function TableSkeleton({
  columns,
  rows,
  rowHeight,
}: {
  columns: SkeletonColumn[];
  rows: number;
  /** Alto de una fila real, en píxeles. */
  rowHeight: number;
}) {
  return (
    <Card className="gap-0 overflow-hidden py-0" aria-busy="true">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((c, i) => (
              <TableHead
                key={i}
                className={cn(
                  i === 0 && 'pl-5',
                  c.right && 'text-right',
                  c.desktopOnly && 'max-md:hidden',
                  !c.label && 'w-12',
                )}
              >
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, r) => (
            <TableRow key={r} className="hover:bg-transparent">
              {columns.map((c, i) => (
                <TableCell
                  key={i}
                  style={{ height: rowHeight }}
                  className={cn(i === 0 && 'pl-5', c.desktopOnly && 'max-md:hidden')}
                >
                  {c.label && <Skeleton className={cn('h-4', c.width, c.right && 'ml-auto')} />}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}
