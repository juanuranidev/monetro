import type { Transaction } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { type ColumnDef, flexRender, tableFeatures, useTable } from '@tanstack/react-table';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FormDialog } from '@/components/form-dialog';
import { PageHeader } from '@/components/page-header';
import { SelectField } from '@/components/select-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatDate, formatMoney, todayInput } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery, transactionsQuery } from '@/lib/queries';
import { TransactionForm } from './transaction-form';

const features = tableFeatures({});

/** "AAAA-MM" → rango del mes completo en hora de Argentina. */
function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const lastDay = new Date(y, m, 0).getDate();
  return { from: `${month}-01T00:00:00-03:00`, to: `${month}-${lastDay}T23:59:59.999-03:00` };
}

export function TransactionsPage() {
  const [month, setMonth] = useState(() => todayInput().slice(0, 7));
  const [accountId, setAccountId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ transaction?: Transaction } | null>(null);

  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: transactions = [], isPending } = useQuery(
    transactionsQuery({ ...(month && monthRange(month)), accountId: accountId ?? undefined }),
  );

  const columns = useMemo<ColumnDef<typeof features, Transaction>[]>(() => {
    const name = <T extends { id: string; name: string }>(list: T[], id: string | null) =>
      list.find((x) => x.id === id)?.name;
    return [
      {
        header: 'Fecha',
        cell: ({ row }) => (
          <span className="whitespace-nowrap">{formatDate(row.original.occurredAt)}</span>
        ),
      },
      {
        header: 'Descripción',
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            {row.original.description}
            {row.original.status === 'pending_review' && (
              <Badge variant="outline" className="border-warning text-warning">
                Pendiente
              </Badge>
            )}
          </span>
        ),
      },
      {
        header: 'Categoría',
        cell: ({ row }) => name(categories, row.original.categoryId) ?? '—',
      },
      {
        header: 'Cuenta',
        cell: ({ row }) =>
          [name(accounts, row.original.accountId), name(cards, row.original.creditCardId)]
            .filter(Boolean)
            .join(' · ') || '—',
      },
      {
        header: () => <span className="block text-right">Monto</span>,
        id: 'amount',
        cell: ({ row }) => {
          const t = row.original;
          return (
            <span
              className={cn(
                'block text-right font-medium whitespace-nowrap',
                t.type === 'income' ? 'text-positive' : 'text-negative',
                t.status === 'pending_review' && 'opacity-60',
              )}
            >
              {t.type === 'income' ? '+' : '−'}
              {formatMoney(t.amount, t.currency)}
            </span>
          );
        },
      },
    ];
  }, [accounts, cards, categories]);

  const table = useTable({ features, data: transactions, columns });

  return (
    <>
      <PageHeader
        title="Movimientos"
        actions={
          <Button onClick={() => setEditing({})} disabled={accounts.length === 0}>
            <Plus /> Nuevo movimiento
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="grid gap-2">
          <Label htmlFor="month">Mes</Label>
          <Input
            id="month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-44"
          />
        </div>
        <div className="w-56">
          <SelectField
            label="Cuenta"
            value={accountId}
            onChange={setAccountId}
            emptyLabel="Todas las cuentas"
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
          />
        </div>
      </div>

      {accounts.length === 0 ? (
        <p className="text-muted-foreground">
          Para cargar movimientos, primero creá una cuenta en la sección Cuentas.
        </p>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((group) => (
                <TableRow key={group.id}>
                  {group.headers.map((header) => (
                    <TableHead key={header.id}>
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  tabIndex={0}
                  onClick={() => setEditing({ transaction: row.original })}
                  onKeyDown={(e) => e.key === 'Enter' && setEditing({ transaction: row.original })}
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {!isPending && transactions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                    No hay movimientos en este mes.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
      )}

      <FormDialog
        title={editing?.transaction ? 'Editar movimiento' : 'Nuevo movimiento'}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
      >
        {editing && (
          <TransactionForm
            transaction={editing.transaction}
            accounts={accounts}
            cards={cards}
            categories={categories}
            onDone={() => setEditing(null)}
          />
        )}
      </FormDialog>
    </>
  );
}
