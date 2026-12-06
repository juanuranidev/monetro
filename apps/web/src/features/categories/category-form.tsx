import { zodResolver } from '@hookform/resolvers/zod';
import { type Category, categoryIconKey, categoryInputSchema } from '@monetro/shared';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { CategoryIconPicker } from '@/components/category-icon-picker';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';

type Values = z.input<typeof categoryInputSchema>;
type Output = z.output<typeof categoryInputSchema>;

export function CategoryForm({ category, onDone }: { category?: Category; onDone: () => void }) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: category
      ? { name: category.name, icon: categoryIconKey(category) ?? 'tag', emoji: category.emoji }
      : { name: '', icon: 'tag' },
  });
  const save = useApiMutation(
    (body: Output) =>
      category
        ? api(`/categories/${category.id}`, { method: 'PATCH', body })
        : api('/categories', { method: 'POST', body }),
    [['categories']],
    category ? 'Categoría actualizada' : 'Categoría creada',
  );

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <div className="flex items-end gap-3">
        <Controller
          control={form.control}
          name="icon"
          render={({ field }) => (
            <CategoryIconPicker
              label="Ícono de la categoría"
              value={field.value ?? 'tag'}
              onChange={field.onChange}
            />
          )}
        />
        <div className="flex-1">
          <FormField
            label="Nombre"
            placeholder="Supermercado"
            autoFocus
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
        </div>
      </div>
      <FormError error={save.error} />
      <FormActions
        pending={save.isPending}
        submitLabel={category ? 'Guardar' : 'Crear categoría'}
      />
    </form>
  );
}
