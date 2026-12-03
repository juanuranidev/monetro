import { useEffect, useState } from 'react';

/**
 * Cuántos elementos tenía una lista la última vez que se cargó. Los skeletons dibujan esa cantidad
 * para no cambiar de alto cuando llegan los datos. `fallback` es lo que se muestra la primera vez.
 */
export function useLastCount(key: string, loading: boolean, count: number, fallback = 1) {
  const [initial] = useState(() => {
    try {
      const n = Number(localStorage.getItem(key));
      return Number.isInteger(n) && n > 0 ? Math.min(n, 20) : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    if (loading) return;
    try {
      localStorage.setItem(key, String(count));
    } catch {
      // sin almacenamiento: el skeleton usa el valor por defecto
    }
  }, [key, loading, count]);
  return initial;
}
