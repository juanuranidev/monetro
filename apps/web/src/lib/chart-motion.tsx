import { type CSSProperties, useEffect, useState } from 'react';
import { motion } from 'motion/react';

/**
 * Props de animación para Recharts: la línea recorre su camino de izquierda a derecha y las barras
 * crecen (900 ms), una sola vez, desde que el gráfico tiene datos. Pasado ese tiempo se apaga: un
 * cambio de año o de filtro no vuelve a animar. Como los números (`Money`), no depende del ajuste
 * "reducir movimiento" del sistema. `ready`: ya llegaron los datos.
 */
export function useChartEntrance(ready: boolean) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!ready || done) return;
    const timer = setTimeout(() => setDone(true), 1000);
    return () => clearTimeout(timer);
  }, [ready, done]);
  return { isAnimationActive: !done, animationDuration: 900, animationEasing: 'ease-out' } as const;
}

/**
 * Barra de ancho fijo (`width`, en %) que crece desde la izquierda con scaleX (400 ms). Solo se
 * anima la escala; el ancho lo da el dato.
 */
export function GrowBar({
  width,
  className,
  style,
}: {
  width: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <motion.span
      className={className}
      style={{ ...style, width, transformOrigin: 'left center' }}
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.4, ease: [0.25, 0.1, 0.25, 1] }}
    />
  );
}
