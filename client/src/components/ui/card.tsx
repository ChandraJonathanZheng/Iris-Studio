import type { ElementType, HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type CardProps = HTMLAttributes<HTMLElement> & { as?: ElementType; tight?: boolean };

/** The one card surface. `tight` drops the padding so rows can run edge to edge. */
export function Card({ as: Tag = 'div', tight, className, ...rest }: CardProps) {
  return <Tag className={cn('rounded-card bg-paper ring-1 ring-line shadow-soft', tight ? 'p-0' : 'p-5 nav:p-6', className)} {...rest} />;
}
