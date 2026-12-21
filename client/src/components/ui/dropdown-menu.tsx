// Menu on Radix DropdownMenu: arrow keys, typeahead, Escape returning focus to the trigger.
import type { ComponentProps } from 'react';
import * as M from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/cn';

export const DropdownMenu = M.Root;
export const DropdownMenuTrigger = M.Trigger;

export function DropdownMenuContent({ className, sideOffset = 10, ...rest }: ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={sideOffset}
        className={cn(
          'ov-pop z-55 flex min-w-44 origin-(--radix-dropdown-menu-content-transform-origin) flex-col rounded-card bg-paper p-1.5 shadow-raised ring-1 ring-line',
          className,
        )}
        {...rest}
      />
    </M.Portal>
  );
}

export function DropdownMenuItem({ className, ...rest }: ComponentProps<typeof M.Item>) {
  return (
    <M.Item
      className={cn(
        'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-inner px-3 text-left text-[15px] leading-5 font-medium text-forest no-underline outline-none',
        'data-highlighted:bg-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest',
        className,
      )}
      {...rest}
    />
  );
}
