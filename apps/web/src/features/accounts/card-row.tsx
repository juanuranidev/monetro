import { type CreditCard, LABELS } from '@monetro/shared';
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

export function CardRow({ card }: { card: CreditCard }) {
  const openDialog = useOpenDialog();
  const [confirm, setConfirm] = useState(false);
  const remove = useApiMutation(
    () => api(`/credit-cards/${card.id}`, { method: 'DELETE' }),
    [['credit-cards']],
    'Tarjeta borrada',
  );

  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="grid h-7 w-10 shrink-0 place-items-center rounded-md bg-gradient-to-br from-zinc-700 to-zinc-900 text-[9px] font-bold tracking-wide text-white uppercase"
      >
        {card.brand === 'mastercard' ? 'MC' : card.brand.slice(0, 4)}
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate text-sm font-medium">{card.name}</span>
        <span className="truncate text-xs text-muted-foreground">
          {LABELS.cardLevel[card.level]}
          {card.lastFour && ` terminada en ${card.lastFour}`}
          {card.limit && ` · Límite ${formatMoney(card.limit, 'ARS')}`}
        </span>
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Acciones de ${card.name}`}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => openDialog({ kind: 'card', card })}>
            <Pencil /> Editar tarjeta
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <Trash2 /> Borrar tarjeta
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`¿Borrar ${card.name}?`}
        description="Sus consumos quedan guardados."
        onConfirm={() => remove.mutateAsync(undefined)}
      />
    </div>
  );
}
