import { KNOWN_SUBSCRIPTIONS } from '@monetro/shared';
import { Button } from '@/components/ui/button';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { SubscriptionLogo } from './subscription-logo';

/** Elegís una suscripción conocida: el formulario sale con nombre y moneda de cobro cargados. */
export function SubscriptionPicker() {
  const openDialog = useOpenDialog();
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Elegí la suscripción. Después cargás el monto que te cobran.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {KNOWN_SUBSCRIPTIONS.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => openDialog({ kind: 'recurring-expense', preset: s })}
            className="flex items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/50"
          >
            <SubscriptionLogo subscription={s} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{s.name}</span>
            </span>
          </button>
        ))}
      </div>
      <Button
        variant="outline"
        onClick={() => openDialog({ kind: 'recurring-expense' })}
        className="justify-self-start"
      >
        Otra suscripción o gasto
      </Button>
    </div>
  );
}
