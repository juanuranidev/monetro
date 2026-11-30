import type { Category } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { MoreHorizontal, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { categoriesQuery, useApiMutation } from '@/lib/queries';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function CategoriesPage() {
  const openDialog = useOpenDialog();
  const { data: categories = [], isPending } = useQuery(categoriesQuery);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const remove = useApiMutation(
    (id: string) => api(`/categories/${id}`, { method: 'DELETE' }),
    [['categories']],
    'Categoría borrada',
  );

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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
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
          {categories.map((category) => (
            <div
              key={category.id}
              className="flex items-center gap-3 border-b px-5 py-3 last:border-b-0"
            >
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-base"
              >
                {category.emoji}
              </span>
              <span className="flex-1 truncate font-medium">{category.name}</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label={`Acciones de ${category.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => openDialog({ kind: 'category', category })}>
                    <Pencil /> Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(category)}>
                    <Trash2 /> Borrar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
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
