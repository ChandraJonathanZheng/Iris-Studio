// Every app page's heading block: optional ‹ parent link above, serif H1, over/under lines, actions at the right.
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { H1 } from './heading';

export interface PageHeadProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: string;
  over?: ReactNode;
  under?: ReactNode;
  /** the parent screen; a real link (not history back) so it also works after a deep link */
  back?: { label: string; to: string };
  right?: ReactNode;
}

export const PageHead = forwardRef<HTMLDivElement, PageHeadProps>(function PageHead({ title, over, under, back, right, className, ...rest }, ref) {
  return (
    <div ref={ref} className={cn('flex items-center justify-between gap-4', className)} {...rest}>
      <div className="flex min-w-0 grow flex-col gap-1">
        {back && (
          <Button asChild variant="link" size="md" className="self-start text-sm">
            <Link to={back.to} viewTransition><span aria-hidden="true">‹</span>{back.label}</Link>
          </Button>
        )}
        {over && <p className="m-0 text-over font-semibold text-muted">{over}</p>}
        <H1 className="m-0">{title}</H1>
        {under && <p className="m-0 mt-0.5 text-sm text-muted tabular-nums">{under}</p>}
      </div>
      {right}
    </div>
  );
});
