import type { Transaction, TransactionOrigin as Origin } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Mail, PencilLine, Scale } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { accountsQuery, cardsQuery } from '@/lib/queries';

/** De dónde salió el movimiento: a mano, o el mail del banco con lo que leyó Monetro. */
export function TransactionOrigin({ transaction }: { transaction: Transaction }) {
  const fromMail = transaction.source === 'email';
  const { data, isPending, isError } = useQuery({
    queryKey: ['origin', transaction.id],
    queryFn: () => api<Origin>(`/mail/origin/${transaction.id}`),
    enabled: fromMail,
    staleTime: Infinity,
  });
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const account = accounts.find((a) => a.id === transaction.accountId);
  const card = cards.find((c) => c.id === transaction.creditCardId);
  // Débito: va a la cuenta donde se realizó. Crédito: a la tarjeta, que pertenece a una cuenta.
  const associated = card
    ? `Tarjeta ${card.name}${card.lastFour ? ` …${card.lastFour}` : ''} · ${account?.name ?? 'su cuenta'}`
    : `Débito en la cuenta ${account?.name ?? '—'}`;

  if (transaction.source === 'adjustment') {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Scale className="size-3.5" /> Ajuste para igualar la cuenta con el saldo del banco
      </p>
    );
  }
  if (!fromMail) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <PencilLine className="size-3.5" /> Cargado a mano
      </p>
    );
  }
  if (isPending) return <Skeleton className="h-14" />;
  if (isError) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Mail className="size-3.5" /> Llegó por mail, pero no se encontró el aviso original.
      </p>
    );
  }

  return (
    <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
      <div className="flex items-start gap-3">
        <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate font-medium">{data.subject || '(sin asunto)'}</span>
          <span className="truncate text-xs text-muted-foreground">
            {data.from} · {formatDate(data.receivedAt)}
          </span>
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href={data.gmailUrl} target="_blank" rel="noreferrer">
            Abrir en Gmail <ExternalLink />
          </a>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Asociado a: {associated}</p>
      {data.excerpt ? (
        <details className="group">
          <summary className="cursor-pointer text-xs text-muted-foreground select-none hover:text-foreground">
            Ver lo que leyó Monetro
          </summary>
          <p className="mt-2 max-h-48 overflow-y-auto rounded-md bg-background p-2 text-xs leading-relaxed whitespace-pre-wrap">
            {data.excerpt}
          </p>
        </details>
      ) : (
        <p className="text-xs text-muted-foreground">
          El texto leído no se guardó porque llegó antes de esta versión. Compará con el mail en
          Gmail.
        </p>
      )}
    </div>
  );
}
