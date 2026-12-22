import { forwardRef, type HTMLAttributes } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/cn';

export type CardProps = HTMLAttributes<HTMLDivElement> & { asChild?: boolean; tight?: boolean };

/** The one card surface. `tight` drops the padding so rows can run edge to edge; `asChild` renders onto the child element. */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card({ asChild, tight, className, ...rest }, ref) {
  const Comp = asChild ? Slot : 'div';
  return <Comp ref={ref} className={cn('rounded-card bg-paper ring-1 ring-line shadow-soft', tight ? 'p-0' : 'p-5 nav:p-6', className)} {...rest} />;
});
