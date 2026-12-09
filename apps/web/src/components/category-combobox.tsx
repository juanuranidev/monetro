import { foldText } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { CategoryIcon } from '@/components/category-icon';
import { ChevronDown } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { categoriesQuery } from '@/lib/queries';

const NONE = 'none';

interface ListProps {
  /** `null` marca la opción vacía; `undefined`, ninguna. */
  value?: string | null;
  onSelect: (id: string | null) => void;
  /** Suma la opción sin categoría. */
  emptyLabel?: string;
}

/** Categorías con buscador, sin distinguir mayúsculas ni tildes. */
export function CategoryList({ value, onSelect, emptyLabel }: ListProps) {
  const { data: categories = [] } = useQuery(categoriesQuery);
  const input = useRef<HTMLInputElement>(null);
  // Un frame después: dentro de un menú, Radix se lleva el foco al montar.
  useEffect(() => {
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <Command
      defaultValue={value === null ? NONE : value}
      filter={(_, search, keywords) =>
        foldText(keywords?.join(' ') ?? '').includes(foldText(search)) ? 1 : 0
      }
    >
      <CommandInput ref={input} placeholder="Buscar categoría…" aria-label="Buscar categoría" />
      <CommandList className="max-h-56">
        <CommandEmpty>Ninguna categoría coincide</CommandEmpty>
        {emptyLabel && (
          <CommandItem
            value={NONE}
            keywords={[emptyLabel]}
            data-checked={value === null}
            onSelect={() => onSelect(null)}
          >
            {emptyLabel}
          </CommandItem>
        )}
        {categories.map((c) => (
          <CommandItem
            key={c.id}
            value={c.id}
            keywords={[c.name]}
            data-checked={value === c.id}
            onSelect={() => onSelect(c.id)}
          >
            <CategoryIcon category={c} className="size-4" />
            <span className="truncate">{c.name}</span>
          </CommandItem>
        ))}
      </CommandList>
    </Command>
  );
}

/** Abre la lista desde el botón que reciba como hijo. */
export function CategoryCombobox({
  children,
  align = 'start',
  onSelect,
  ...list
}: ListProps & {
  children: ReactNode;
  align?: ComponentProps<typeof PopoverContent>['align'];
}) {
  const [open, setOpen] = useState(false);
  return (
    // `modal`: sin esto, dentro de un diálogo la rueda del mouse no mueve la lista.
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="w-64 min-w-(--radix-popover-trigger-width) p-0">
        <CategoryList
          {...list}
          onSelect={(id) => {
            setOpen(false);
            onSelect(id);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Texto e ícono de la categoría elegida, para el botón que abre la lista. */
export function CategoryValue({ id, placeholder }: { id?: string | null; placeholder: string }) {
  const { data: categories = [] } = useQuery(categoriesQuery);
  const category = categories.find((c) => c.id === id);
  return (
    <>
      <span className="flex min-w-0 items-center gap-1.5">
        {category && <CategoryIcon category={category} className="size-4" />}
        <span className="truncate">{category?.name ?? placeholder}</span>
      </span>
      <ChevronDown className="text-muted-foreground" />
    </>
  );
}

/** El selector con label y error, con la misma caja que `SelectField`. */
export function CategoryField({
  label,
  value,
  onChange,
  emptyLabel,
  placeholder = emptyLabel ?? 'Elegí una categoría',
  error,
}: {
  label: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  emptyLabel?: string;
  placeholder?: string;
  error?: string;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <CategoryCombobox value={value || null} onSelect={onChange} emptyLabel={emptyLabel}>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          className="h-9 w-full min-w-0 justify-between font-normal"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <CategoryValue id={value} placeholder={placeholder} />
        </Button>
      </CategoryCombobox>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-sm leading-snug text-destructive [overflow-wrap:anywhere]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
