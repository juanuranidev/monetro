import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * Texto en una línea con ellipsis. Si se corta, un tooltip muestra el texto completo; si entra, no hay
 * tooltip. El DOM es el mismo en los dos casos: solo cambia si el tooltip puede abrirse.
 * Con `maxChars`, el texto se corta a esa cantidad de caracteres antes de medir el ancho.
 */
export function TruncatedText({
  children,
  className,
  maxChars,
}: {
  children: string;
  className?: string;
  maxChars?: number | null;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);
  const limited = maxChars != null && children.length > maxChars;
  const shown = limited ? `${children.slice(0, maxChars).trimEnd()}…` : children;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setTruncated(el.scrollWidth > el.clientWidth);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [shown]);

  return (
    <Tooltip open={truncated || limited ? undefined : false}>
      <TooltipTrigger asChild>
        <span ref={ref} className={cn('truncate', className)}>
          {shown}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs break-words">{children}</TooltipContent>
    </Tooltip>
  );
}
