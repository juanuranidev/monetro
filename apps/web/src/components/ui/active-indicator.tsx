import * as React from 'react';
import { motion } from 'motion/react';
import { cn } from 'cn';

/** Transición del indicador que se desliza: 250 ms, curva suave (ease-in-out). */
export const indicatorTransition = { duration: 0.25, ease: [0.4, 0, 0.2, 1] } as const;

/**
 * Indicador que se desliza entre opciones (segmented, ítem activo de la sidebar). Se monta solo en
 * la opción activa: `layoutId` hace que se mueva desde la anterior. El padre debe ser
 * `relative isolate` para que quede detrás del texto.
 */
export function SlidingIndicator({
  layoutId,
  className,
}: {
  layoutId: string;
  className?: string;
}) {
  return (
    <motion.span
      aria-hidden
      layoutId={layoutId}
      transition={indicatorTransition}
      className={cn('pointer-events-none absolute inset-0 -z-10 rounded-lg bg-raised', className)}
    />
  );
}

/**
 * Lee el `data-state` de un elemento de Radix (active, on, …) y lo sigue cuando cambia.
 * Radix no expone su estado a los hijos, así que se mira el atributo del DOM.
 */
export function useDataState<T extends HTMLElement>(ref: React.RefObject<T | null>) {
  const [state, setState] = React.useState<string | null>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setState(el.getAttribute('data-state'));
    read();
    const observer = new MutationObserver(read);
    observer.observe(el, { attributes: true, attributeFilter: ['data-state'] });
    return () => observer.disconnect();
  }, [ref]);
  return state;
}
