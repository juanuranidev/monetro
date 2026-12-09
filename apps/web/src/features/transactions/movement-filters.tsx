import { listTransactionsQuerySchema, type ListTransactionsQuery } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CategoryList } from '@/components/category-combobox';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  CircleSelected,
  Filter,
  Plus,
  Search,
  XIcon,
} from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { categoriesQuery } from '@/lib/queries';

const filtersSchema = listTransactionsQuerySchema.pick({
  q: true,
  type: true,
  status: true,
  stats: true,
  categoryId: true,
  transfer: true,
  accountId: true,
});
export type MovementFilters = Pick<
  ListTransactionsQuery,
  'q' | 'type' | 'status' | 'stats' | 'categoryId' | 'transfer' | 'accountId'
>;

export const hasFilters = (filters: MovementFilters) => Object.values(filters).some(Boolean);

/** Lo que va a la API: la búsqueda sin espacios en las puntas. */
export const toQueryFilters = (filters: MovementFilters) => ({
  ...filters,
  q: filters.q?.trim() || undefined,
});

/** Filtros recordados en `localStorage`. Lo guardado se valida: si no sirve, se arranca sin filtros. */
export function useStoredFilters(key: string) {
  const [filters, setFilters] = useState<MovementFilters>(() => {
    try {
      return filtersSchema.parse(JSON.parse(localStorage.getItem(key) ?? '{}'));
    } catch {
      return {};
    }
  });
  useEffect(() => {
    if (hasFilters(filters)) localStorage.setItem(key, JSON.stringify(filters));
    else localStorage.removeItem(key);
  }, [key, filters]);
  return [filters, setFilters] as const;
}

type FilterKey = Exclude<keyof MovementFilters, 'q'>;

interface Field {
  key: FilterKey;
  label: string;
  options: { value: string; label: string }[];
}

const FIXED_FIELDS: Field[] = [
  {
    key: 'type',
    label: 'Tipo',
    options: [
      { value: 'expense', label: 'Gasto' },
      { value: 'income', label: 'Ingreso' },
    ],
  },
  {
    key: 'stats',
    label: 'Estadísticas',
    options: [
      { value: 'counted', label: 'Incluidos' },
      { value: 'excluded', label: 'Excluidos' },
    ],
  },
  {
    key: 'transfer',
    label: 'Transferencia propia',
    options: [
      { value: 'only', label: 'Sí' },
      { value: 'none', label: 'No' },
    ],
  },
  {
    key: 'status',
    label: 'Estado',
    options: [
      { value: 'confirmed', label: 'Confirmado' },
      { value: 'pending_review', label: 'Pendiente' },
    ],
  },
];

/**
 * Menú de filtros en un solo nivel (los submenús no entran en un celular): primero el campo y
 * después su valor. Con `field`, abre directo en los valores de ese campo.
 */
function FilterMenu({
  fields,
  field,
  value,
  onPick,
  children,
}: {
  fields: Field[];
  field?: Field;
  value?: string;
  onPick: (key: FilterKey, value: string) => void;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<Field>();
  const [open, setOpen] = useState(false);
  const current = field ?? picked;
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setPicked(undefined);
      }}
    >
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent className={current?.key === 'categoryId' ? 'w-64 p-0' : 'max-h-80'}>
        {current?.key === 'categoryId' ? (
          // El menú no tiene que leer las teclas: son del buscador.
          <div onKeyDown={(e) => e.stopPropagation()}>
            {!field && (
              <Button
                variant="ghost"
                size="sm"
                className="m-1 mb-0"
                onClick={() => setPicked(undefined)}
              >
                <ChevronLeft /> Volver
              </Button>
            )}
            <CategoryList
              value={value === 'none' ? null : value}
              emptyLabel="Sin categoría"
              onSelect={(id) => {
                onPick('categoryId', id ?? 'none');
                setOpen(false);
              }}
            />
          </div>
        ) : current ? (
          <>
            {/* Desde el chip no hay a dónde volver: se está cambiando ese filtro. */}
            {!field && (
              <>
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setPicked(undefined);
                  }}
                >
                  <ChevronLeft /> Volver
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuLabel>{current.label}</DropdownMenuLabel>
            {current.options.map((o) => (
              <DropdownMenuItem key={o.value} onSelect={() => onPick(current.key, o.value)}>
                {o.label}
                {o.value === value ? (
                  <CircleSelected className="ml-auto text-primary!" />
                ) : (
                  <Circle className="ml-auto text-muted-foreground/60" />
                )}
              </DropdownMenuItem>
            ))}
          </>
        ) : (
          <>
            <DropdownMenuLabel>Filtrar por</DropdownMenuLabel>
            {fields.map((f) => (
              <DropdownMenuItem
                key={f.key}
                onSelect={(e) => {
                  e.preventDefault();
                  setPicked(f);
                }}
              >
                {f.label}
                <ChevronRight className="ml-auto text-muted-foreground" />
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Fila de filtros arriba de la tabla: cada filtro es un chip que se cambia o se saca. Mide siempre
 * lo mismo (los chips no bajan de línea: se desplazan), así agregar o sacar no mueve la tabla.
 */
export function MovementFiltersBar({
  filters,
  onChange,
  accounts,
  pendingCount = 0,
}: {
  filters: MovementFilters;
  onChange: (filters: MovementFilters) => void;
  /** Listado de todas las cuentas: suma el filtro por cuenta. */
  accounts?: { id: string; emoji: string; name: string }[];
  /** Con pendientes en el mes, un acceso directo a verlos. */
  pendingCount?: number;
}) {
  const { data: categories } = useQuery(categoriesQuery);
  const set = (change: Partial<MovementFilters>) => onChange({ ...filters, ...change });
  const pick = (key: FilterKey, value: string) => set({ [key]: value });

  const fields: Field[] = [
    ...FIXED_FIELDS,
    {
      key: 'categoryId',
      label: 'Categoría',
      options: [
        { value: 'none', label: 'Sin categoría' },
        ...(categories ?? []).map((c) => ({ value: c.id, label: c.name })),
      ],
    },
    ...(accounts
      ? [
          {
            key: 'accountId' as const,
            label: 'Cuenta',
            options: accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` })),
          },
        ]
      : []),
  ];
  // En el orden en que se fueron agregando. La cuenta no es un filtro en la pantalla de una cuenta.
  const applied = Object.keys(filters).flatMap((key) => {
    const field = fields.find((f) => f.key === key);
    const value = field && filters[field.key];
    return field && value ? [{ field, value }] : [];
  });
  const free = fields.filter((f) => !filters[f.key]);

  // En una pantalla angosta el chip recién agregado puede quedar fuera de la vista.
  const scroller = useRef<HTMLDivElement>(null);
  const count = useRef(applied.length);
  useEffect(() => {
    if (applied.length > count.current) {
      scroller.current?.scrollTo({ left: scroller.current.scrollWidth });
    }
    count.current = applied.length;
  }, [applied.length]);

  return (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
      <div className="flex h-9 min-w-0 flex-1 items-center gap-2">
        <FilterMenu fields={free} onPick={pick}>
          <Button
            variant="ghost"
            size="icon-sm"
            className="bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary"
            aria-label="Filtrar"
            disabled={free.length === 0}
          >
            <Filter />
          </Button>
        </FilterMenu>
        <div
          ref={scroller}
          className="flex h-9 min-w-0 flex-1 items-center gap-2 overflow-x-auto px-0.5 whitespace-nowrap [scrollbar-width:none]"
        >
          {applied.map(({ field, value }) => {
            // El nombre de una categoría o cuenta llega después: hasta entonces, puntos.
            const label =
              field.options.find((o) => o.value === value)?.label ??
              (field.key === 'categoryId' && !categories ? '…' : 'Borrada');
            return (
              <span
                key={field.key}
                className="flex h-7 shrink-0 items-center rounded-lg bg-primary/10 text-sm text-primary"
              >
                <FilterMenu fields={fields} field={field} value={value} onPick={pick}>
                  <button
                    type="button"
                    className="flex h-full items-center gap-1 rounded-l-lg pr-1 pl-2.5 hover:bg-primary/10"
                  >
                    {field.label} <em className="opacity-70">es</em> {label}
                    <ChevronDown className="size-3.5" />
                  </button>
                </FilterMenu>
                <button
                  type="button"
                  aria-label={`Quitar filtro ${field.label}`}
                  className="flex h-full items-center rounded-r-lg px-1.5 hover:bg-primary/10"
                  onClick={() => set({ [field.key]: undefined })}
                >
                  <XIcon className="size-3.5" />
                </button>
              </span>
            );
          })}
          {hasFilters(filters) && (
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 text-muted-foreground"
              onClick={() => onChange({})}
            >
              Limpiar
            </Button>
          )}
          {free.length > 0 && (
            <FilterMenu fields={free} onPick={pick}>
              <Button
                variant="ghost"
                size="icon-sm"
                className="shrink-0 text-muted-foreground"
                aria-label="Agregar filtro"
              >
                <Plus />
              </Button>
            </FilterMenu>
          )}
          {/* Va al final: aparece cuando llega el dato y así no corre nada. */}
          {pendingCount > 0 && filters.status !== 'pending_review' && (
            <Toggle
              variant="outline"
              size="sm"
              pressed={false}
              onPressedChange={() => pick('status', 'pending_review')}
              className="shrink-0 rounded-full border-dashed text-warning"
            >
              Pendientes ({pendingCount})
            </Toggle>
          )}
        </div>
      </div>
      <div className="relative sm:w-52">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          aria-label="Buscar por descripción"
          placeholder="Buscar"
          maxLength={200}
          value={filters.q ?? ''}
          onChange={(e) => set({ q: e.target.value || undefined })}
          className="w-full pl-8"
        />
      </div>
    </div>
  );
}
