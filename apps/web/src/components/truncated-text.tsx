import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

/**
 * Texto en una línea con ellipsis. Si se corta, un tooltip muestra el texto completo; si entra, no hay
 * tooltip. El DOM es el mismo en los dos casos: solo cambia si el tooltip puede abrirse.
 */
export function TruncatedText({ children, className }: { children: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setTruncated(el.scrollWidth > el.clientWidth);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [children]);

  return (
    <Tooltip open={truncated ? undefined : false}>
      <TooltipTrigger asChild>
        <span ref={ref} className={cn('truncate', className)}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs break-words">{children}</TooltipContent>
    </Tooltip>
  );
}
