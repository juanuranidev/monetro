import { zodResolver } from '@hookform/resolvers/zod';
import { type Category, type CategoryInput, categoryInputSchema } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ConfirmDelete } from '@/components/confirm-delete';
import { FormDialog } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { categoriesQuery, useApiMutation } from '@/lib/queries';

function CategoryForm({ category, onDone }: { category?: Category; onDone: () => void }) {
  const form = useForm<CategoryInput>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: { name: category?.name ?? '' },
  });
  const save = useApiMutation(
    (body: CategoryInput) =>
      category
        ? api(`/categories/${category.id}`, { method: 'PATCH', body })
        : api('/categories', { method: 'POST', body }),
    [['categories']],
  );

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <FormField
        label="Nombre"
        autoFocus
        error={form.formState.errors.name?.message}
        {...form.register('name')}
      />
      <FormError error={save.error} />
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  );
}

export function CategoriesPage() {
  const { data: categories = [] } = useQuery(categoriesQuery);
  const [editing, setEditing] = useState<{ category?: Category } | null>(null);
  const remove = useApiMutation(
    (id: string) => api(`/categories/${id}`, { method: 'DELETE' }),
    [['categories']],
  );

  return (
    <>
      <PageHeader
        title="Categorías"
        actions={
          <Button onClick={() => setEditing({})}>
            <Plus /> Nueva categoría
          </Button>
        }
      />
      <Card className="max-w-2xl gap-0 py-0">
        <ul className="divide-y">
          {categories.map((category) => (
            <li key={category.id} className="flex items-center justify-between gap-2 px-4 py-2">
              <span>{category.name}</span>
              <span className="flex">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Renombrar ${category.name}`}
                  onClick={() => setEditing({ category })}
                >
                  <Pencil />
                </Button>
                <ConfirmDelete
                  label={`Borrar ${category.name}`}
                  title={`¿Borrar ${category.name}?`}
                  description="Los movimientos con esta categoría quedan sin categoría."
                  onConfirm={() => remove.mutateAsync(category.id)}
                />
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <FormDialog
        title={editing?.category ? 'Renombrar categoría' : 'Nueva categoría'}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        {editing && <CategoryForm category={editing.category} onDone={() => setEditing(null)} />}
      </FormDialog>
    </>
  );
}
