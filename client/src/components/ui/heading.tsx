// Every new page and section heading. The explicit `font-serif` beats the legacy `h1, h2 { font-family }` rule.
import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export const H1 = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(function H1({ className, ...rest }, ref) {
  return <h1 ref={ref} className={cn('font-serif font-bold text-h1 text-forest', className)} {...rest} />;
});

export const H2 = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(function H2({ className, ...rest }, ref) {
  return <h2 ref={ref} className={cn('font-serif font-bold text-h2 text-forest', className)} {...rest} />;
});
