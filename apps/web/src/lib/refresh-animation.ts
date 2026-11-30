import { useSyncExternalStore } from 'react';

/**
 * Ventana en la que los números pueden animarse. La abre una acción del usuario que cambia datos
 * (`useApiMutation`) mientras se vuelven a pedir los totales. Cargas, navegación, cambios de
 * filtro o de mes y refrescos automáticos no la abren, así que muestran el valor directo.
 */
let open = 0;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function openRefreshAnimation() {
  open += 1;
  emit();
}

export function closeRefreshAnimation() {
  open = Math.max(0, open - 1);
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** `true` mientras hay un refresco pedido por el usuario en curso. */
export function useAnimateNumbers() {
  return useSyncExternalStore(subscribe, () => open > 0);
}
