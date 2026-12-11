/**
 * El encabezado del resumen ("Total en pesos | Total en dólares") dibuja los montos con los centavos
 * en superíndice. El texto plano del PDF mezcla los dígitos de las dos columnas ("$ U$S723 093 58"),
 * así que cada total se arma con la posición de los fragmentos: la columna de cada uno y, dentro de
 * ella, el símbolo, la parte entera y los centavos (que van más arriba).
 */
export interface TextItem {
  str: string;
  x: number;
  y: number;
}

/** Debajo del rótulo, hasta acá (en puntos del PDF) se buscan los montos. */
const BELOW = 45;
const SYMBOL = /^-?(\$|U\$S)$/;

/** "$ 723,93" / "U$S 0,58" de una columna, o null si no tiene parte entera y centavos. */
function total(items: TextItem[], from: number, to: number): string | null {
  const mine = items.filter((i) => i.x >= from && i.x < to).sort((a, b) => a.x - b.x);
  const digits = mine.filter((i) => !SYMBOL.test(i.str.trim()));
  if (digits.length === 0) return null;
  const baseline = Math.min(...digits.map((i) => i.y));
  const whole = digits
    .filter((i) => i.y - baseline < 2)
    .map((i) => i.str.trim())
    .join('');
  const cents = digits
    .filter((i) => i.y - baseline >= 2)
    .map((i) => i.str.trim())
    .join('');
  const symbol = mine.find((i) => SYMBOL.test(i.str.trim()))?.str.trim();
  if (!symbol || !whole || !cents) return null;
  return `${symbol} ${whole},${cents}`;
}

/**
 * "$ 723,93  U$S 0,58" a partir de los fragmentos de la primera página, o null si el encabezado no
 * está o no se puede leer. Es el formato que ya entiende `readSantanderStatement`.
 */
export function readHeaderTotals(items: TextItem[]): string | null {
  const pesos = items.find((i) => i.str.trim() === 'Total en pesos');
  const dollars = items.find((i) => i.str.trim() === 'Total en dólares');
  if (!pesos || !dollars || Math.abs(pesos.y - dollars.y) > 2) return null;
  const below = items.filter((i) => i.y < pesos.y && pesos.y - i.y < BELOW && i.str.trim());
  const p = total(below, pesos.x - 2, dollars.x - 2);
  const d = total(below, dollars.x - 2, Infinity);
  return p && d ? `${p}  ${d}` : null;
}
