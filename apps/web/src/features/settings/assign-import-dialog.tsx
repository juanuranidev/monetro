import type { ImportedEmail } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FormDialog } from '@/components/form-dialog';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { accountsQuery, cardsQuery, useApiMutation } from '@/lib/queries';

const REFRESH = [['imports'], ['transactions'], ['balances'], ['dashboard'], ['credit-cards']];

/**
 * Destino de un aviso pendiente. Consumo con tarjeta: se elige la tarjeta (de cualquier cuenta).
 * Débito: se elige la cuenta donde se realizó. También se puede descartar el aviso.
 */
export function AssignImportDialog({
  item,
  open,
  onOpenChange,
}: {
  item: ImportedEmail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const [target, setTarget] = useState<string | null>(null);
  const movement = item.movement!;
  const isCard = !!movement.cardLastFour;
  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '';

  const assign = useApiMutation(
    () => {
      if (isCard) {
        const card = cards.find((c) => c.id === target);
        return api(`/mail/imports/${item.id}/assign`, {
          method: 'POST',
          body: { accountId: card?.accountId, creditCardId: target },
        });
      }
      return api(`/mail/imports/${item.id}/assign`, {
        method: 'POST',
        body: { accountId: target },
      });
    },
    REFRESH,
    'Movimiento cargado',
  );
  const discard = useApiMutation(
    () => api(`/mail/imports/${item.id}/discard`, { method: 'POST' }),
    REFRESH,
    'Aviso descartado',
  );

  const done = () => onOpenChange(false);
  const amount = formatMoney(movement.amount, movement.currency);

  return (
    <FormDialog
      title={isCard ? 'Asignar a una tarjeta' : 'Asignar a una cuenta'}
      description={`${movement.description} · ${amount}. ${isCard ? `Tarjeta terminada en ${movement.cardLastFour}.` : 'Débito.'}`}
      open={open}
      onOpenChange={onOpenChange}
    >
      <form
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (target) assign.mutate(undefined, { onSuccess: done });
        }}
      >
        <SelectField
          label={isCard ? 'Tarjeta' : 'Cuenta'}
          value={target}
          onChange={setTarget}
          placeholder={isCard ? 'Elegí una tarjeta' : 'Elegí una cuenta'}
          options={
            isCard
              ? cards.map((c) => ({
                  value: c.id,
                  label: `${c.name} · ${accountName(c.accountId)}`,
                }))
              : accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }))
          }
        />
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            className="text-negative hover:text-negative"
            disabled={discard.isPending || assign.isPending}
            onClick={() => discard.mutate(undefined, { onSuccess: done })}
          >
            Descartar aviso
          </Button>
          <Button type="submit" disabled={!target || assign.isPending}>
            Asignar
          </Button>
        </div>
      </form>
    </FormDialog>
  );
}
