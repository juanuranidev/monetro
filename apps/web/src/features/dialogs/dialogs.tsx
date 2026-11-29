import type {
  Account,
  Category,
  CreditCard,
  Rule,
  Transaction,
  TransactionType,
} from '@monetro/shared';
import { createContext, type ReactNode, use, useState } from 'react';
import { FormDialog } from '@/components/form-dialog';
import { AccountForm } from '@/features/accounts/account-form';
import { CardForm } from '@/features/accounts/card-form';
import { CategoryForm } from '@/features/categories/category-form';
import { RuleForm } from '@/features/rules/rule-form';
import { TransactionForm } from '@/features/transactions/transaction-form';

export type DialogRequest =
  | { kind: 'transaction'; transaction?: Transaction; type?: TransactionType; accountId?: string }
  | { kind: 'account'; account?: Account }
  | { kind: 'card'; card?: CreditCard; accountId?: string }
  | { kind: 'category'; category?: Category }
  | { kind: 'rule'; rule?: Rule };

const DialogsContext = createContext<(request: DialogRequest) => void>(() => {});

/** Abre los formularios de alta y edición desde cualquier lugar (páginas, buscador, sidebar). */
export const useOpenDialog = () => use(DialogsContext);

function titleFor(r: DialogRequest) {
  switch (r.kind) {
    case 'transaction':
      return r.transaction
        ? 'Editar movimiento'
        : r.type === 'income'
          ? 'Nuevo ingreso'
          : 'Nuevo gasto';
    case 'account':
      return r.account ? 'Editar cuenta' : 'Nueva cuenta';
    case 'card':
      return r.card ? 'Editar tarjeta' : 'Nueva tarjeta';
    case 'category':
      return r.category ? 'Editar categoría' : 'Nueva categoría';
    case 'rule':
      return r.rule ? 'Editar regla' : 'Nueva regla';
  }
}

const DESCRIPTIONS: Partial<Record<DialogRequest['kind'], string>> = {
  card: 'Los consumos con tarjeta no mueven el saldo de la cuenta hasta que se paga el resumen.',
};

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const close = () => setRequest(null);

  return (
    <DialogsContext value={setRequest}>
      {children}
      <FormDialog
        title={request ? titleFor(request) : ''}
        description={request ? DESCRIPTIONS[request.kind] : undefined}
        open={!!request}
        onOpenChange={(open) => !open && close()}
      >
        {request?.kind === 'transaction' && (
          <TransactionForm
            transaction={request.transaction}
            defaultType={request.type}
            defaultAccountId={request.accountId}
            onDone={close}
          />
        )}
        {request?.kind === 'account' && <AccountForm account={request.account} onDone={close} />}
        {request?.kind === 'card' && (
          <CardForm card={request.card} defaultAccountId={request.accountId} onDone={close} />
        )}
        {request?.kind === 'rule' && <RuleForm rule={request.rule} onDone={close} />}
        {request?.kind === 'category' && (
          <CategoryForm category={request.category} onDone={close} />
        )}
      </FormDialog>
    </DialogsContext>
  );
}
