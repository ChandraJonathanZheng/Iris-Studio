// Bottom sheet on vaul: swipe to dismiss, focus trap, Escape. Bottom card on phones, a 480px card from the nav breakpoint.
import type { ComponentProps } from 'react';
import { Drawer as Vaul } from 'vaul';
import { cn } from '@/lib/cn';

export const Drawer = Vaul.Root;
export const DrawerTrigger = Vaul.Trigger;
export const DrawerClose = Vaul.Close;

export function DrawerContent({ className, children, onOpenAutoFocus, ...rest }: ComponentProps<typeof Vaul.Content>) {
  return (
    <Vaul.Portal>
      <Vaul.Overlay className="fixed inset-0 z-40 bg-forest/30" />
      <Vaul.Content
        aria-describedby={undefined}
        tabIndex={-1}
        // vaul 1.x prevents Radix's focus-on-open (autoFocus defaults to false), so the focus trap never engages.
        // Focus the content node itself: a screen reader reads the title, and no phone keyboard pops up.
        onOpenAutoFocus={(e) => { onOpenAutoFocus?.(e); e.preventDefault(); (e.currentTarget as HTMLElement).focus({ preventScroll: true }); }}
        className={cn(
          'fixed inset-x-2 bottom-[calc(8px+var(--safe-b))] z-41 flex flex-col gap-4 overflow-auto outline-none',
          'max-h-[calc(100dvh-48px-var(--safe-t))] rounded-card bg-paper px-6 pt-4 pb-6 shadow-raised',
          'nav:inset-x-0 nav:mx-auto nav:bottom-8 nav:w-120 nav:p-8',
          className,
        )}
        {...rest}
      >
        <div aria-hidden="true" className="mx-auto mb-1 h-1 w-10 flex-none rounded-full bg-line" />
        {children}
      </Vaul.Content>
    </Vaul.Portal>
  );
}

export function DrawerTitle({ className, ...rest }: ComponentProps<typeof Vaul.Title>) {
  return <Vaul.Title className={cn('m-0 font-serif font-bold text-h2 text-forest', className)} {...rest} />;
}
