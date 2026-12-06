import { CATEGORY_ICONS, type CategoryIconKey } from '@monetro/shared';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CategoryIcon } from '@/components/category-icon';
import { cn } from '@/lib/utils';

/** Selector de ícono de categoría: una grilla de íconos con su nombre accesible. */
export function CategoryIconPicker({
  value,
  onChange,
  label,
}: {
  value: CategoryIconKey;
  onChange: (key: CategoryIconKey) => void;
  label: string;
}) {
  const current = CATEGORY_ICONS.find((i) => i.key === value);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="size-14 shrink-0 rounded-xl"
          aria-label={`${label}: ${current?.label ?? value}. Cambiar ícono`}
        >
          <CategoryIcon category={{ icon: value }} className="size-6" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <div role="group" aria-label={label} className="grid grid-cols-8 gap-1">
          {CATEGORY_ICONS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-label={item.label}
              aria-pressed={item.key === value}
              title={item.label}
              onClick={() => onChange(item.key)}
              className={cn(
                'grid aspect-square place-items-center rounded-md outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50',
                item.key === value && 'bg-primary/10 text-primary',
              )}
            >
              <CategoryIcon category={{ icon: item.key }} className="size-5" />
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
