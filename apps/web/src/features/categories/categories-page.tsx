import { CategoryIcon } from '@/components/category-icon';
import type { Category, CategoryUsage } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { MoreHorizontal, Pencil, Plus, Tags, Trash2 } from '@/components/icons';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { PageTutorial } from '@/features/tutorial/page-tutorial';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useLastCount } from '@/lib/last-count';
import { categoriesQuery, categoriesUsageQuery, useApiMutation } from '@/lib/queries';

export function CategoriesPage() {
  const openDialog = useOpenDialog();
  const { data: categories = [], isPending } = useQuery(categoriesQuery);
  const { data: usage = [], isPending: loadingUsage } = useQuery(categoriesUsageQuery);
  const skeletonCount = useLastCount('monetro.categories.count', isPending, categories.length, 6);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const remove = useApiMutation(
    (id: string) => api(`/categories/${id}`, { method: 'DELETE' }),
    [['categories'], ['categories-usage']],
    'Categoría borrada',
  );
  const usageOf = (id: string): CategoryUsage | undefined => usage.find((u) => u.categoryId === id);

  return (
    <>
      <PageTutorial tutorial="categorias" />
      <PageHeader
        title="Categorías"
        description="Agrupan tus movimientos para ver en qué se va la plata."
        actions={
          <Button data-tutorial="categories-new" onClick={() => openDialog({ kind: 'category' })}>
            <Plus /> Nueva categoría
          </Button>
        }
      />

      {isPending ? (
        <Card className="gap-0 overflow-hidden py-0" aria-busy="true">
          <Table className="md:table-fixed">
            <CategoriesHead />
            <TableBody>
              {Array.from({ length: skeletonCount }, (_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  <TableCell className="py-0 pl-5">
                    <span className="flex items-center gap-3">
                      <Skeleton className="size-9 shrink-0 rounded-lg" />
                      <Skeleton className="h-4 w-32" />
                    </span>
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-16" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="ml-auto h-4 w-6" />
                  </TableCell>
                  <TableCell>
                    <Skeleton className="h-4 w-20" />
                  </TableCell>
                  <TableCell />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<Tags />}
          title="Sin categorías"
          description="Creá categorías como Supermercado o Transporte para ordenar tus gastos."
          action={
            <Button onClick={() => openDialog({ kind: 'category' })}>
              <Plus /> Nueva categoría
            </Button>
          }
        />
      ) : (
        <Card data-tutorial="categories-list" className="gap-0 overflow-hidden py-0">
          <Table className="md:table-fixed">
            <CategoriesHead />
            <TableBody>
              {categories.map((category) => {
                const u = usageOf(category.id);
                return (
                  <TableRow key={category.id}>
                    <TableCell className="py-0 pl-5">
                      <span className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                          <CategoryIcon category={category} className="size-4" />
                        </span>
                        <span className="font-medium">{category.name}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {formatDate(category.createdAt)}
                    </TableCell>
                    <TableCell>
                      {loadingUsage ? (
                        <Skeleton className="h-4 w-16" />
                      ) : u && u.rules.length > 0 ? (
                        <span className="flex flex-wrap gap-1">
                          {u.rules.map((r) => (
                            <Badge key={r.id} variant="secondary" className="font-normal">
                              {r.name}
                            </Badge>
                          ))}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Ninguna</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {loadingUsage ? (
                        <Skeleton className="ml-auto h-4 w-6" />
                      ) : (
                        (u?.movements ?? 0)
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">
                      {loadingUsage ? (
                        <Skeleton className="h-4 w-20" />
                      ) : u?.lastUsedAt ? (
                        formatDate(u.lastUsedAt)
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="pr-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Acciones de ${category.name}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => openDialog({ kind: 'category', category })}
                          >
                            <Pencil /> Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setDeleting(category)}
                          >
                            <Trash2 /> Borrar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`¿Borrar ${deleting?.name}?`}
        description="Los movimientos con esta categoría quedan sin categoría."
        onConfirm={() => remove.mutateAsync(deleting!.id)}
      />
    </>
  );
}

/** Encabezado de la tabla. En escritorio las columnas de fecha y números tienen ancho fijo, así no se corren cuando llegan los datos. */
function CategoriesHead() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead className="pl-5">Categoría</TableHead>
        <TableHead className="md:w-32">Creada</TableHead>
        <TableHead>Reglas que la usan</TableHead>
        <TableHead className="text-right md:w-32">Movimientos</TableHead>
        <TableHead className="md:w-32">Último uso</TableHead>
        <TableHead className="w-12" />
      </TableRow>
    </TableHeader>
  );
}
