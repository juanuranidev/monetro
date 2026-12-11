import type {
  Account,
  Category,
  CreditCard,
  FixedDeposit,
  KnownSubscription,
  RecurringExpense,
  RecurringOccurrence,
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
import { FromExpenses, type RecurringDraft } from '@/features/recurring-expenses/from-expenses';
import { RecurringExpenseForm } from '@/features/recurring-expenses/recurring-expense-form';
import { RecurringPaymentForm } from '@/features/recurring-expenses/recurring-payment-form';
import { SubscriptionPicker } from '@/features/recurring-expenses/subscription-picker';
import { RuleForm } from '@/features/rules/rule-form';
import { TransactionForm } from '@/features/transactions/transaction-form';

export type DialogRequest =
  | {
      kind: 'transaction';
      transaction?: Transaction;
      type?: TransactionType;
      accountId?: string;
      /** Desde la pantalla de una tarjeta: el movimiento queda asociado a esa tarjeta. */
      creditCardId?: string;
    }
  | {
      kind: 'account';
      account?: Account;
      /** Alta desde un banco: llega con el banco elegido. */ bankId?: string;
    }
  | { kind: 'level-account'; account: Account }
  | { kind: 'card'; card?: CreditCard; accountId?: string }
  | { kind: 'category'; category?: Category }
  | { kind: 'rule'; rule?: Rule }
  | { kind: 'fixed-deposit'; accountId?: string }
  | { kind: 'fixed-deposit-detail'; deposit: FixedDeposit }
  | { kind: 'fixed-deposit-settle'; deposit: FixedDeposit }
  | { kind: 'fixed-deposit-import' }
  | { kind: 'card-statement-import'; cardId: string }
  | {
      kind: 'recurring-expense';
      expense?: RecurringExpense;
      preset?: KnownSubscription;
      draft?: RecurringDraft;
    }
  | { kind: 'recurring-from-expense' }
  | { kind: 'recurring-subscription' }
  | { kind: 'recurring-payment'; occurrence: RecurringOccurrence; mode: 'create' | 'link' };

const DialogsContext = createContext<(request: DialogRequest) => void>(() => {});

/** Abre los formularios de alta y edición desde cualquier lugar (páginas, buscador, sidebar). */
export const useOpenDialog = () => use(DialogsContext);

function titleFor(r: DialogRequest) {
  switch (r.kind) {
    case 'transaction':
      return r.transaction ? 'Editar movimiento' : 'Nuevo movimiento';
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
    case 'recurring-expense':
      return r.expense ? 'Editar gasto recurrente' : 'Nuevo gasto recurrente';
    case 'recurring-from-expense':
      return 'Crear desde mis gastos';
    case 'recurring-subscription':
      return 'Agregar suscripción';
    case 'recurring-payment':
      return r.mode === 'link' ? 'Vincular un movimiento' : 'Pagar con otro monto o fecha';
  }
}

const DESCRIPTIONS: Partial<Record<DialogRequest['kind'], string>> = {
  card: 'Los consumos con tarjeta no mueven el saldo de la cuenta hasta que se paga el resumen.',
  'fixed-deposit':
    'Es una colocación propia: el monto sale de la cuenta bancaria y no cuenta en las estadísticas.',
  'level-account': 'Igualá el saldo de Monetro con el que ves en tu banco.',
  'recurring-expense': 'Lo que se repite. Solo marca lo que toca pagar: no crea movimientos solo.',
  'recurring-from-expense': 'Elegí un gasto y se completa el resto.',
};

export function DialogsProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const close = () => setRequest(null);

  return (
    <DialogsContext value={setRequest}>
      {children}
      <FormDialog
        title={request ? titleFor(request) : ''}
        description={request ? (DESCRIPTIONS[request.kind] ?? '') : undefined}
        open={!!request}
        onOpenChange={(open) => !open && close()}
      >
        {request?.kind === 'transaction' && (
          <TransactionForm
            transaction={request.transaction}
            defaultType={request.type}
            defaultAccountId={request.accountId}
            defaultCardId={request.creditCardId}
            onDone={close}
          />
        )}
        {request?.kind === 'account' && (
          <AccountForm account={request.account} bankId={request.bankId} onDone={close} />
        )}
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
        {request?.kind === 'recurring-expense' && (
          <RecurringExpenseForm
            expense={request.expense}
            preset={request.preset}
            draft={request.draft}
            onDone={close}
          />
        )}
        {request?.kind === 'recurring-from-expense' && <FromExpenses />}
        {request?.kind === 'recurring-subscription' && <SubscriptionPicker />}
        {request?.kind === 'recurring-payment' && (
          <RecurringPaymentForm
            occurrence={request.occurrence}
            mode={request.mode}
            onDone={close}
          />
        )}
      </FormDialog>
    </DialogsContext>
  );
}
