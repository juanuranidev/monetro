import { decrypt, encrypt } from './crypto.js';

describe('crypto', () => {
  it('cifra y descifra, con un resultado distinto cada vez', () => {
    const a = encrypt('abcd efgh ijkl mnop');
    expect(a).not.toContain('abcd');
    expect(a).not.toBe(encrypt('abcd efgh ijkl mnop'));
    expect(decrypt(a)).toBe('abcd efgh ijkl mnop');
  });

  it('rechaza un dato alterado', () => {
    const [v, iv, tag, data] = encrypt('secreto').split('.');
    const tampered = [v, iv, tag, data!.slice(0, -2) + (data!.endsWith('A') ? 'BB' : 'AA')].join(
      '.',
    );
    expect(() => decrypt(tampered)).toThrow();
  });
});
