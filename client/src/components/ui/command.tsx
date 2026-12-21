// ⌘K palette: cmdk inside a Radix dialog (CommandDialog). Ordered pieces: Input, List, Empty, Group, Item.
import type { ComponentProps } from 'react';
import { Command as C } from 'cmdk';
import { cn } from '@/lib/cn';

export function CommandDialog({ className, ...rest }: Omit<ComponentProps<typeof C.Dialog>, 'overlayClassName' | 'contentClassName'> & { className?: string }) {
  return (
    <C.Dialog
      overlayClassName="ov-fade fixed inset-0 z-70 bg-forest/30"
      contentClassName={cn(
        'ov-pop fixed left-1/2 top-[12vh] z-71 w-[min(560px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-card bg-paper shadow-raised',
        className,
      )}
      {...rest}
    />
  );
}

export function CommandInput({ className, ...rest }: ComponentProps<typeof C.Input>) {
  return (
    <C.Input
      className={cn(
        'h-14 w-full border-0 border-b border-line bg-transparent px-4 text-lg text-forest outline-none placeholder:text-muted',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest',
        className,
      )}
      {...rest}
    />
  );
}

export function CommandList({ className, ...rest }: ComponentProps<typeof C.List>) {
  return <C.List className={cn('max-h-[50vh] overflow-auto p-2', className)} {...rest} />;
}

export function CommandEmpty({ className, ...rest }: ComponentProps<typeof C.Empty>) {
  return <C.Empty className={cn('p-4 text-muted', className)} {...rest} />;
}

export function CommandGroup({ className, ...rest }: ComponentProps<typeof C.Group>) {
  return (
    <C.Group
      className={cn('[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-over [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted', className)}
      {...rest}
    />
  );
}

export function CommandItem({ className, ...rest }: ComponentProps<typeof C.Item>) {
  return (
    <C.Item
      className={cn(
        'flex min-h-11 cursor-pointer items-center justify-between rounded-inner px-3 text-base text-forest',
        'data-[selected=true]:bg-tint data-[selected=true]:font-bold',
        className,
      )}
      {...rest}
    />
  );
}
