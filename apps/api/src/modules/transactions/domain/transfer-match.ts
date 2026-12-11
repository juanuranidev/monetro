/** Texto sin mayúsculas, tildes ni signos, para comparar descripciones ("Transf. recibida" → "transf recibida"). */
export const normalizeText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** La descripción contiene alguna de las palabras clave. */
export const hasTransferKeyword = (description: string, keywords: readonly string[]) => {
  const text = normalizeText(description);
  return keywords.some((k) => {
    const word = normalizeText(k);
    return word !== '' && text.includes(word);
  });
};

export interface TransferPair<T> {
  income: T;
  expense: T;
}

/**
 * Marca como ambiguo el par cuya pata aparece en más de un par: no hay forma de saber cuál es el
 * correcto, así que solo se propone y nunca se vincula solo.
 */
export function flagAmbiguous<T>(pairs: TransferPair<T>[], idOf: (leg: T) => string) {
  const uses = new Map<string, number>();
  for (const { income, expense } of pairs) {
    uses.set(idOf(income), (uses.get(idOf(income)) ?? 0) + 1);
    uses.set(idOf(expense), (uses.get(idOf(expense)) ?? 0) + 1);
  }
  return pairs.map((p) => ({
    ...p,
    ambiguous: (uses.get(idOf(p.income)) ?? 0) > 1 || (uses.get(idOf(p.expense)) ?? 0) > 1,
  }));
}
