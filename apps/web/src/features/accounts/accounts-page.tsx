import { type Account, type CreditCard, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { CreditCard as CardIcon, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDelete } from '@/components/confirm-delete';
import { FormDialog } from '@/components/form-dialog';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { accountsQuery, balancesQuery, cardsQuery, useApiMutation } from '@/lib/queries';
import { AccountForm } from './account-form';
import { CardForm } from './card-form';

type Editing =
  | { kind: 'account'; account?: Account }
  | { kind: 'card'; card?: CreditCard }
  | null;

export function AccountsPage() {
  const { data: accounts = [], isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const [editing, setEditing] = useState<Editing>(null);
  const close = () => setEditing(null);

  const deleteAccount = useApiMutation(
    (id: string) => api(`/accounts/${id}`, { method: 'DELETE' }),
    [['accounts'], ['credit-cards'], ['balances']],
  );
  const deleteCard = useApiMutation(
    (id: string) => api(`/credit-cards/${id}`, { method: 'DELETE' }),
    [['credit-cards']],
  );

  return (
    <>
      <PageHeader
        title="Cuentas"
        actions={
          <>
            {accounts.length > 0 && (
              <Button variant="outline" onClick={() => setEditing({ kind: 'card' })}>
                <CardIcon /> Nueva tarjeta
              </Button>
            )}
            <Button onClick={() => setEditing({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          </>
        }
      />

      {!isPending && accounts.length === 0 && (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="font-semibold">Creá tu primera cuenta</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Cada movimiento pertenece a una cuenta: tu caja de ahorro, una billetera virtual o el
            efectivo.
          </p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((account) => {
          const balance = balances.find((b) => b.accountId === account.id)?.balance;
          const accountCards = cards.filter((c) => c.accountId === account.id);
          return (
            <Card key={account.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle>{account.name}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {LABELS.currency[account.currency]}
                    {account.excludeFromStats && (
                      <Badge variant="secondary" className="ml-2">
                        Fuera de estadísticas
                      </Badge>
                    )}
                  </p>
                </div>
                <div className="flex">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Editar cuenta ${account.name}`}
                    onClick={() => setEditing({ kind: 'account', account })}
                  >
                    <Pencil />
                  </Button>
                  <ConfirmDelete
                    label={`Borrar cuenta ${account.name}`}
                    title={`¿Borrar ${account.name}?`}
                    description="También se borran sus tarjetas. Los movimientos quedan guardados."
                    onConfirm={() => deleteAccount.mutateAsync(account.id)}
                  />
                </div>
              </CardHeader>
              <CardContent className="grid gap-4">
                <p className="text-2xl font-semibold">
                  {balance === undefined ? '—' : formatMoney(balance, account.currency)}
                </p>
                {accountCards.length > 0 && (
                  <ul className="grid gap-2 border-t pt-3">
                    {accountCards.map((card) => (
                      <li key={card.id} className="flex items-center justify-between gap-2 text-sm">
                        <span>
                          <span className="font-medium">{card.name}</span>
                          <span className="text-muted-foreground">
                            {' · '}
                            {LABELS.cardBrand[card.brand]} {LABELS.cardLevel[card.level]}
                            {card.lastFour && ` · ${card.lastFour}`}
                            {card.limit && ` · Límite ${formatMoney(card.limit, account.currency)}`}
                          </span>
                        </span>
                        <span className="flex">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Editar tarjeta ${card.name}`}
                            onClick={() => setEditing({ kind: 'card', card })}
                          >
                            <Pencil />
                          </Button>
                          <ConfirmDelete
                            label={`Borrar tarjeta ${card.name}`}
                            title={`¿Borrar ${card.name}?`}
                            description="Sus consumos quedan guardados."
                            onConfirm={() => deleteCard.mutateAsync(card.id)}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <FormDialog
        title={editing?.kind === 'account' && editing.account ? 'Editar cuenta' : 'Nueva cuenta'}
        open={editing?.kind === 'account'}
        onOpenChange={(open) => !open && close()}
      >
        {editing?.kind === 'account' && <AccountForm account={editing.account} onDone={close} />}
      </FormDialog>
      <FormDialog
        title={editing?.kind === 'card' && editing.card ? 'Editar tarjeta' : 'Nueva tarjeta'}
        description="Los consumos con tarjeta no mueven el saldo de la cuenta hasta que se paga el resumen."
        open={editing?.kind === 'card'}
        onOpenChange={(open) => !open && close()}
      >
        {editing?.kind === 'card' && (
          <CardForm card={editing.card} accounts={accounts} onDone={close} />
        )}
      </FormDialog>
    </>
  );
}
