import type { Account } from '@monetro/shared';
import { useNavigate } from '@tanstack/react-router';
import { CreditCard, MoreHorizontal, Pencil, Scale, Trash2 } from '@/components/icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';

/** Acciones de una cuenta: editar, agregar tarjeta y borrar. */
export function AccountMenu({
  account,
  afterDelete,
  tutorialId,
}: {
  account: Account;
  afterDelete?: string;
  tutorialId?: string;
}) {
  const openDialog = useOpenDialog();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const preview = useQuery({
    queryKey: ['account-removal', account.id],
    queryFn: () =>
      api<{ mercadopago: boolean; mailboxes: string[] }>(`/accounts/${account.id}/removal-preview`),
    enabled: confirm,
  });
  const integrations = [
    preview.data?.mercadopago
      ? 'Se desconecta Mercado Pago y se borra su historial de pagos.'
      : null,
    ...(preview.data?.mailboxes ?? []).map((email) => `Se desconecta la casilla ${email}.`),
  ].filter(Boolean);
  const remove = useApiMutation(
    () => api(`/accounts/${account.id}`, { method: 'DELETE' }),
    [['accounts'], ['credit-cards'], ['balances']],
    'Cuenta borrada',
  );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Acciones de ${account.name}`}
            data-tutorial={tutorialId}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => openDialog({ kind: 'level-account', account })}>
            <Scale /> Nivelar con el banco
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openDialog({ kind: 'account', account })}>
            <Pencil /> Editar cuenta
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openDialog({ kind: 'card', accountId: account.id })}>
            <CreditCard /> Agregar tarjeta
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <Trash2 /> Borrar cuenta
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`¿Borrar ${account.name}?`}
        description={[
          ...integrations,
          'También se borran sus tarjetas y todos sus movimientos. No se puede deshacer desde la app.',
        ].join(' ')}
        onConfirm={async () => {
          await remove.mutateAsync(undefined);
          if (afterDelete) await navigate({ to: afterDelete });
        }}
      />
    </>
  );
}
