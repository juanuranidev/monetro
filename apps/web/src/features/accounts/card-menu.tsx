import type { CreditCard } from '@monetro/shared';
import { useNavigate } from '@tanstack/react-router';
import { MoreHorizontal, Pencil, Trash2 } from '@/components/icons';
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
import { useApiMutation } from '@/lib/queries';

/** Acciones de una tarjeta: editar y borrar. Se usa solo en la página de la tarjeta. */
export function CardMenu({ card }: { card: CreditCard }) {
  const openDialog = useOpenDialog();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const remove = useApiMutation(
    () => api(`/credit-cards/${card.id}`, { method: 'DELETE' }),
    [['credit-cards'], ['transactions']],
    'Tarjeta borrada',
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Acciones de ${card.name}`}>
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
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
          await navigate({ to: '/accounts/$accountId', params: { accountId: card.accountId } });
        }}
      />
    </>
  );
}
