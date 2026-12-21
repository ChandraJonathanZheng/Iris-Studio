// Every new page and section heading. The explicit `font-serif` beats the legacy `h1, h2 { font-family }` rule.
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type HeadingProps = { children: ReactNode; className?: string; id?: string };

export function H1({ children, className, id }: HeadingProps) {
  return <h1 id={id} className={cn('font-serif font-bold text-h1 text-forest', className)}>{children}</h1>;
}

export function H2({ children, className, id }: HeadingProps) {
  return <h2 id={id} className={cn('font-serif font-bold text-h2 text-forest', className)}>{children}</h2>;
}
