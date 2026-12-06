import { describe, expect, it } from 'vitest';
import { DomainError } from './domain-error.js';
import { parseImportRange } from './import-range.js';

describe('parseImportRange', () => {
  it('acepta el JSON como texto de un formulario', () => {
    expect(parseImportRange('{"mode":"month","month":"2026-11"}')).toEqual({
      from: '2026-11-01',
      to: '2026-11-30',
    });
  });

  it('acepta un objeto', () => {
    expect(parseImportRange({ mode: 'range', from: '2026-01-05', to: '2026-01-09' })).toEqual({
      from: '2026-01-05',
      to: '2026-01-09',
    });
  });

  it('sin valor usa el mes actual', () => {
    const r = parseImportRange(undefined);
    expect(r.from).toMatch(/^\d{4}-\d{2}-01$/);
    expect(r.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('un rango vacío falla sin crear nada', () => {
    expect(() => parseImportRange({ mode: 'range', from: '2026-06-02', to: '2026-06-01' })).toThrow(
      DomainError,
    );
  });

  it('un JSON roto o un modo desconocido fallan', () => {
    expect(() => parseImportRange('{no es json')).toThrow(DomainError);
    expect(() => parseImportRange({ mode: 'para_siempre' })).toThrow(DomainError);
  });
});
