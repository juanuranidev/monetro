import { describe, expect, it, vi } from 'vitest';
import { DomainError } from '../../common/domain-error.js';
import { AccountRemovalService } from './account-removal.service.js';

const ACCOUNT = '00000000-0000-7000-8000-000000000001';

function setup({ exists = true, mpConnected = false } = {}) {
  const accounts = {
    listAccounts: vi.fn(async () => (exists ? [{ id: ACCOUNT }] : [])),
    deleteAccount: vi.fn(async () => undefined),
  };
  const mercadopago = {
    removeIfConnectedTo: vi.fn(async () => mpConnected),
    isConnectedTo: vi.fn(async () => mpConnected),
  };
  const mail = {
    removeMailboxesForAccount: vi.fn(async () => undefined),
    mailboxesForAccount: vi.fn(async () => [{ email: 'casilla@ejemplo.com' }]),
  };
  const service = new AccountRemovalService(accounts as never, mercadopago as never, mail as never);
  return { service, accounts, mercadopago, mail };
}

describe('AccountRemovalService', () => {
  it('una cuenta común: desconecta las casillas y borra la cuenta', async () => {
    const { service, accounts, mail, mercadopago } = setup();
    await service.remove('user', ACCOUNT);
    expect(mail.removeMailboxesForAccount).toHaveBeenCalledWith('user', ACCOUNT);
    expect(mercadopago.removeIfConnectedTo).toHaveBeenCalledWith('user', ACCOUNT);
    expect(accounts.deleteAccount).toHaveBeenCalledWith('user', ACCOUNT);
  });

  it('una cuenta de Mercado Pago: la desconexión ya la borra, no se borra dos veces', async () => {
    const { service, accounts, mercadopago } = setup({ mpConnected: true });
    await service.remove('user', ACCOUNT);
    expect(mercadopago.removeIfConnectedTo).toHaveBeenCalledWith('user', ACCOUNT);
    expect(accounts.deleteAccount).not.toHaveBeenCalled();
  });

  it('una cuenta que no es del usuario: no toca nada', async () => {
    const { service, accounts, mail, mercadopago } = setup({ exists: false });
    await expect(service.remove('user', ACCOUNT)).rejects.toBeInstanceOf(DomainError);
    expect(mail.removeMailboxesForAccount).not.toHaveBeenCalled();
    expect(mercadopago.removeIfConnectedTo).not.toHaveBeenCalled();
    expect(accounts.deleteAccount).not.toHaveBeenCalled();
  });

  it('la vista previa dice qué integraciones se van a desconectar, sin cambiar nada', async () => {
    const { service, accounts, mail, mercadopago } = setup({ mpConnected: true });
    const out = await service.preview('user', ACCOUNT);
    expect(out).toEqual({ mercadopago: true, mailboxes: ['casilla@ejemplo.com'] });
    expect(mail.mailboxesForAccount).toHaveBeenCalledWith('user', ACCOUNT);
    expect(mercadopago.isConnectedTo).toHaveBeenCalledWith('user', ACCOUNT);
    expect(accounts.deleteAccount).not.toHaveBeenCalled();
  });
});
