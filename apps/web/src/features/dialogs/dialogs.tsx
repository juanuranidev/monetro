import type {
  Account,
  Category,
  CreditCard,
  FixedDeposit,
  Rule,
  Transaction,
  TransactionType,
} from '@monetro/shared';
import { createContext, type ReactNode, use, useState } from 'react';
import { FormDialog } from '@/components/form-dialog';
import { AccountForm } from '@/features/accounts/account-form';
import { LevelAccountForm } from '@/features/accounts/level-account-form';
import { CardForm } from '@/features/accounts/card-form';
import { CategoryForm } from '@/features/categories/category-form';
import { FixedDepositDetail } from '@/features/fixed-deposits/fixed-deposit-detail';
import { FixedDepositForm } from '@/features/fixed-deposits/fixed-deposit-form';
import { FixedDepositImport } from '@/features/fixed-deposits/fixed-deposit-import';
import { CardStatementImport } from '@/features/accounts/card-statement-import';
import { FixedDepositSettle } from '@/features/fixed-deposits/fixed-deposit-settle';
import { RuleForm } from '@/features/rules/rule-form';
import { TransactionForm } from '@/features/transactions/transaction-form';

export type DialogRequest =
  | { kind: 'transaction'; transaction?: Transaction; type?: TransactionType; accountId?: string }
  | { kind: 'account'; account?: Account }
  | { kind: 'level-account'; account: Account }
  | { kind: 'card'; card?: CreditCard; accountId?: string }
  | { kind: 'category'; category?: Category }
  | { kind: 'rule'; rule?: Rule }
  | { kind: 'fixed-deposit'; accountId?: string }
  | { kind: 'fixed-deposit-detail'; deposit: FixedDeposit }
  | { kind: 'fixed-deposit-settle'; deposit: FixedDeposit }
  | { kind: 'fixed-deposit-import' }
  | { kind: 'card-statement-import'; cardId: string };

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
    case 'level-account':
      return 'Nivelar con el banco';
    case 'card':
      return r.card ? 'Editar tarjeta' : 'Nueva tarjeta';
    case 'category':
      return r.category ? 'Editar categoría' : 'Nueva categoría';
    case 'rule':
      return r.rule ? 'Editar regla' : 'Nueva regla';
    case 'fixed-deposit':
      return 'Nuevo plazo fijo';
    case 'fixed-deposit-detail':
      return 'Plazo fijo';
    case 'fixed-deposit-settle':
      return 'Cobrar ganancias';
    case 'fixed-deposit-import':
      return 'Importar plazos fijos';
    case 'card-statement-import':
      return 'Cargar resumen de tarjeta';
  }
}

const DESCRIPTIONS: Partial<Record<DialogRequest['kind'], string>> = {
  card: 'Los consumos con tarjeta no mueven el saldo de la cuenta hasta que se paga el resumen.',
  'fixed-deposit': 'Es una colocación propia: el monto sale de la cuenta bancaria y no cuenta en las estadísticas.',
  'level-account': 'Igualá el saldo de Monetro con el que ves en tu banco.',
};

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const close = () => setRequest(null);

  return (
    <DialogsContext value={setRequest}>
      {children}
      <FormDialog
        title={request ? titleFor(request) : ''}
        description={request ? DESCRIPTIONS[request.kind] ?? '' : undefined}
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
        {request?.kind === 'level-account' && (
          <LevelAccountForm account={request.account} onDone={close} />
        )}
        {request?.kind === 'card' && (
          <CardForm card={request.card} defaultAccountId={request.accountId} onDone={close} />
        )}
        {request?.kind === 'rule' && <RuleForm rule={request.rule} onDone={close} />}
        {request?.kind === 'category' && (
          <CategoryForm category={request.category} onDone={close} />
        )}
        {request?.kind === 'fixed-deposit' && (
          <FixedDepositForm defaultAccountId={request.accountId} onDone={close} />
        )}
        {request?.kind === 'fixed-deposit-detail' && (
          <FixedDepositDetail deposit={request.deposit} onDone={close} />
        )}
        {request?.kind === 'fixed-deposit-settle' && (
          <FixedDepositSettle deposit={request.deposit} onDone={close} />
        )}
        {request?.kind === 'fixed-deposit-import' && <FixedDepositImport onDone={close} />}
        {request?.kind === 'card-statement-import' && (
          <CardStatementImport cardId={request.cardId} onDone={close} />
        )}
      </FormDialog>
    </DialogsContext>
  );
}
