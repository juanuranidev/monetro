import { cn } from 'cn';

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn('animate-in rounded-md bg-muted duration-150 fade-in-0', className)}
      {...props}
    />
  );
}

export { Skeleton };
