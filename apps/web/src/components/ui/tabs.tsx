import * as React from 'react';
import { cn } from 'cn';
import { motion } from 'motion/react';
import { Tabs as TabsPrimitive } from 'radix-ui';
import { indicatorTransition, useDataState } from '@/components/ui/active-indicator';

const TabsIdContext = React.createContext('tabs');

/**
 * Pestañas de toda la app. Una sola variante con forma de pestaña (no de botón): una línea fina
 * debajo de la fila y, en la pestaña activa, una barra neutra que se desliza hacia la nueva.
 */
function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Root>) {
  const id = React.useId();
  return (
    <TabsIdContext.Provider value={id}>
      <TabsPrimitive.Root
        data-slot="tabs"
        className={cn('group/tabs flex flex-col gap-2', className)}
        {...props}
      />
    </TabsIdContext.Provider>
  );
}

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        'inline-flex w-full max-w-full items-end gap-6 overflow-x-auto border-b border-foreground/[0.08] text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const ref = React.useRef<HTMLButtonElement>(null);
  const id = React.useContext(TabsIdContext);
  const state = useDataState(ref);
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      data-slot="tabs-trigger"
      className={cn(
        'relative isolate inline-flex h-10 shrink-0 items-center justify-center gap-1.5 px-0.5 text-sm font-medium whitespace-nowrap transition-colors duration-200 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-t-sm disabled:pointer-events-none disabled:opacity-50 data-[state=active]:text-foreground tabular-nums [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    >
      {children}
      {state === 'active' && (
        <motion.span
          aria-hidden
          layoutId={`tabs-indicator-${id}`}
          transition={indicatorTransition}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-foreground"
        />
      )}
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 text-sm outline-none', className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
