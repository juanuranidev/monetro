import { User } from './user.js';

describe('User.register', () => {
  it('normaliza el email y recorta el nombre', () => {
    const user = User.register({ name: '  Juan ', email: ' Juan@Mail.COM ', passwordHash: 'h' });
    expect(user.toProfile()).toEqual({
      id: user.id,
      name: 'Juan',
      email: 'juan@mail.com',
      avatar: null,
    });
  });

  it('rechaza un nombre vacío o un email inválido', () => {
    expect(() => User.register({ name: ' ', email: 'a@b.com', passwordHash: 'h' })).toThrow();
    expect(() => User.register({ name: 'A', email: 'no-es-email', passwordHash: 'h' })).toThrow();
  });
});
