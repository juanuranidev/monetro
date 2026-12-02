import { LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft, CreditCard, FileSpreadsheet, ListOrdered, Plus } from '@/components/icons';
import { useState } from 'react';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { MovementsPanel } from '@/features/transactions/movements-panel';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, cardsQuery } from '@/lib/queries';
import { CardFace } from './card-row';
import { CardMenu } from './card-menu';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

/** Una tarjeta: sus consumos del mes (que se pagan con el resumen) y sus acciones. */
export function CardDetailPage() {
  const { accountId, cardId } = useParams({ from: '/app/accounts/$accountId/cards/$cardId' });
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const { data: accounts, isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: cards, isPending: loadingCards } = useQuery(cardsQuery);

  if (loadingAccounts || loadingCards) return <Skeleton className="h-32 rounded-xl" />;
  const card = cards?.find((c) => c.id === cardId && c.accountId === accountId);
  const account = accounts?.find((a) => a.id === accountId);

  if (!card || !account) {
    return (
      <EmptyState
        icon={<CreditCard />}
        title="Esta tarjeta no existe"
        description="Puede que la hayas borrado."
        action={
          <Button asChild variant="outline">
            <Link to="/accounts">Volver a Cuentas</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <PageTutorial tutorial="tarjetas" />
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link to="/accounts/$accountId" params={{ accountId }}>
          <ArrowLeft /> {account.name}
        </Link>
      </Button>

      <div
        data-tutorial="card-summary"
        className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"
      >
        <CardFace card={card} className="w-40 shrink-0 p-3" />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <h1 className="truncate text-[26px] leading-tight font-semibold tracking-[-0.02em]">
            {card.name}
          </h1>
          <span className="text-sm text-muted-foreground">
            {LABELS.cardBrand[card.brand]} · {LABELS.cardLevel[card.level]}
            {card.lastFour && ` · terminada en ${card.lastFour}`}
          </span>
        </div>
        <div className="flex gap-2">
          <Button
            data-tutorial="card-statement"
            variant="outline"
            onClick={() => openDialog({ kind: 'card-statement-import', cardId: card.id })}
          >
            <FileSpreadsheet /> Cargar resumen
          </Button>
          <Button
            data-tutorial="card-new"
            onClick={() => openDialog({ kind: 'transaction', accountId, creditCardId: card.id })}
          >
            <Plus /> Movimiento
          </Button>
          <CardMenu card={card} />
        </div>
      </div>

      <div className="grid gap-6 border-t pt-6">
        <MovementsPanel
          currency={account.currency}
          withUsd={false}
          cardView
          toolbar={<MonthPicker value={month} onChange={setMonth} />}
          filters={{ ...monthRange(month), creditCardId: card.id }}
          empty={
            <EmptyState
              icon={<ListOrdered />}
              title="Sin consumos este mes"
              description="Los consumos con esta tarjeta se pagan con el resumen: no mueven el saldo de la cuenta hasta entonces."
              action={
                <Button
                  data-tutorial="card-new"
                  onClick={() =>
                    openDialog({ kind: 'transaction', accountId, creditCardId: card.id })
                  }
                >
                  <Plus /> Nuevo movimiento
                </Button>
              }
            />
          }
        />
      </div>
    </>
  );
}
