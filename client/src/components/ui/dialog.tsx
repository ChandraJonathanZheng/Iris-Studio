// Centred modal on Radix Dialog. A required `title` is always announced; the description is optional.
import type { ComponentProps, ReactNode } from 'react';
import * as D from '@radix-ui/react-dialog';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/Icon';
import { IconButton } from './button';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

const SIZE = { sm: 'w-100', md: 'w-120', lg: 'w-160' } as const;

export function DialogContent({ title, description, size = 'md', className, children, ...rest }: Omit<ComponentProps<typeof D.Content>, 'title'> & {
  title: string; description?: string; size?: keyof typeof SIZE; children?: ReactNode;
}) {
  return (
    <D.Portal>
      <D.Overlay className="ov-fade fixed inset-0 z-50 bg-forest/30" />
      <D.Content
        className={cn(
          'ov-pop fixed left-1/2 top-1/2 z-51 flex max-h-[calc(100dvh-32px)] max-w-[calc(100vw-32px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-auto',
          'rounded-card bg-paper p-5 shadow-raised outline-none nav:p-8', SIZE[size], className,
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
        {...rest}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <D.Title className="m-0 font-serif font-bold text-h2 text-forest">{title}</D.Title>
            {description ? <D.Description className="m-0 text-sm text-muted">{description}</D.Description> : null}
          </div>
          <D.Close asChild><IconButton label="關閉" variant="flat" className="-mr-2 -mt-2"><Icon name="x" /></IconButton></D.Close>
        </div>
        {children}
      </D.Content>
    </D.Portal>
  );
}
