import { type CreditCard as CreditCardData, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft, CreditCard, ListOrdered, Plus, Scale } from 'lucide-react';
import { useState } from 'react';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { MovementsPanel } from '@/features/transactions/movements-panel';
import { formatMoney, currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, balancesQuery, cardsQuery } from '@/lib/queries';
import { AccountMenu } from './account-menu';
import { CardChip } from './card-row';

export function AccountDetailPage() {
  const { accountId } = useParams({ from: '/app/cuentas/$accountId' });
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const { data: accounts, isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);

  const account = accounts?.find((a) => a.id === accountId);
  const balance = balances.find((b) => b.accountId === accountId)?.balance;
  const accountCards = cards.filter((c) => c.accountId === accountId);

  if (isPending) return <Skeleton className="h-32 rounded-xl" />;
  if (!account) {
    return (
      <EmptyState
        icon={<ListOrdered />}
        title="Esta cuenta no existe"
        description="Puede que la hayas borrado."
        action={
          <Button asChild variant="outline">
            <Link to="/cuentas">Volver a Cuentas</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link to="/cuentas">
          <ArrowLeft /> Cuentas
        </Link>
      </Button>

      {/* Encabezado: identidad a la izquierda, saldo como dato principal, acciones agrupadas. */}
      {/* Jerarquía: identidad y acciones en la primera línea, saldo como dato principal debajo. */}
      <header className="mb-8 grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-2xl"
            >
              {account.emoji}
            </span>
            <div className="grid min-w-0 gap-0.5">
              <h1 className="truncate text-[26px] leading-tight font-semibold tracking-[-0.02em]">
                {account.name}
              </h1>
              {account.alias && (
                <span className="truncate text-sm text-muted-foreground">{account.alias}</span>
              )}
              <span className="text-sm text-muted-foreground">
                {LABELS.currency[account.currency]}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
              <Plus /> Movimiento
            </Button>
            <Button
              variant="outline"
              onClick={() => openDialog({ kind: 'level-account', account })}
            >
              <Scale /> Nivelar
            </Button>
            <AccountMenu account={account} afterDelete="/cuentas" />
          </div>
        </div>
        <div className="grid gap-1">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Saldo actual
          </span>
          {balance === undefined ? (
            <Skeleton className="h-11 w-48" />
          ) : (
            <Money
              amount={balance}
              currency={account.currency}
              className="text-5xl font-semibold tracking-tight"
            />
          )}
        </div>
      </header>

      {/* Pestañas en su propia fila; totales y selector de mes comparten la fila de cada pestaña. */}
      <Tabs defaultValue="movimientos" className="gap-6 border-t pt-6">
        <TabsList>
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="tarjetas">Tarjetas ({accountCards.length})</TabsTrigger>
        </TabsList>

        {/* Sin tarjeta: lo que mueve el saldo de la cuenta, con el saldo corrido de cada día. */}
        <TabsContent value="movimientos" className="grid gap-6">
          <MovementsPanel
            currency={account.currency}
            withUsd={false}
            toolbar={<MonthPicker value={month} onChange={setMonth} />}
            filters={{ ...monthRange(month), accountId, card: 'none' }}
            empty={
              <EmptyState
                icon={<ListOrdered />}
                title="Sin movimientos este mes"
                description="Los gastos e ingresos de esta cuenta aparecen acá. Los consumos con tarjeta van en la pestaña Tarjetas."
                action={
                  <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
                    <Plus /> Nuevo movimiento
                  </Button>
                }
              />
            }
          />
        </TabsContent>

        <TabsContent value="tarjetas">
          {accountCards.length === 0 ? (
            <EmptyState
              icon={<CreditCard />}
              title="Esta cuenta no tiene tarjetas"
              description="Agregá las tarjetas de crédito que se pagan desde esta cuenta para registrar sus consumos."
              action={
                <Button onClick={() => openDialog({ kind: 'card', accountId })}>
                  <Plus /> Agregar tarjeta
                </Button>
              }
            />
          ) : (
            // Una tarjeta por fila: al abrirla aparecen sus consumos del mes con sus totales.
            <div className="grid gap-6">
              <div className="flex justify-end">
                <MonthPicker value={month} onChange={setMonth} />
              </div>
              <Accordion
                type="multiple"
                defaultValue={accountCards.length === 1 ? [accountCards[0].id] : []}
                className="grid gap-3"
              >
              {accountCards.map((card) => (
                <AccordionItem
                  key={card.id}
                  value={card.id}
                  className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/[0.06] not-last:border-b-0"
                >
                  <AccordionTrigger className="items-center gap-3 px-4 py-3 hover:no-underline">
                    <CardSummary card={card} />
                  </AccordionTrigger>
                  <AccordionContent className="px-4">
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 border-t pt-4">
                      <div className="flex justify-end">
                        <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
                          <Link
                            to="/cuentas/$accountId/tarjetas/$cardId"
                            params={{ accountId, cardId: card.id }}
                          >
                            Ver y editar tarjeta
                          </Link>
                        </Button>
                      </div>
                      <MovementsPanel
                        currency={account.currency}
                        withUsd={false}
                        filters={{ ...monthRange(month), accountId, creditCardId: card.id }}
                        empty={
                          <EmptyState
                            icon={<CreditCard />}
                            title="Sin consumos con esta tarjeta este mes"
                            description="Se pagan con el resumen de la tarjeta: no mueven el saldo de la cuenta hasta entonces."
                          />
                        }
                      />
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
              </Accordion>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

/** Encabezado de cada tarjeta en el acordeón: marca, nombre, últimos cuatro y límite. */
function CardSummary({ card }: { card: CreditCardData }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <CardChip card={card} />
      <span className="grid min-w-0 gap-0.5">
        <span className="truncate font-medium">{card.name}</span>
        <span className="truncate text-xs font-normal text-muted-foreground">
          {LABELS.cardLevel[card.level]}
          {card.lastFour && ` terminada en ${card.lastFour}`}
          {card.limit && ` · Límite ${formatMoney(card.limit, 'ARS')}`}
        </span>
      </span>
    </span>
  );
}
