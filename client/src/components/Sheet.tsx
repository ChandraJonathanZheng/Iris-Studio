import { useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer';
import { IconButton } from '@/components/ui/button';
import { Icon } from './Icon';

/** Close a route-sheet: step back in history (so Back doesn't reopen it); on a deep link go to the parent page. */
export function useSheetClose(parent: string) {
  const nav = useNavigate();
  const { key } = useLocation();
  return () => (key !== 'default' ? nav(-1) : nav(parent, { replace: true }));
}

/**
 * A bottom sheet that is a ROUTE (e.g. /app/book/confirm): the browser back button, the iOS swipe and
 * Android predictive back close the sheet instead of leaving the app. Vaul gives swipe-to-dismiss and focus trap.
 * dismissible=false while a request is running, so the sheet can't be swiped away mid-save.
 */
export function RouteSheet({ title, parent = '..', children, dismissible = true, footer, onClose }: {
  title: string; parent?: string; children: ReactNode; dismissible?: boolean; footer?: ReactNode; onClose?: () => void;
}) {
  const goBack = useSheetClose(parent);
  const [open, setOpen] = useState(true);
  // the control that opened the sheet (still focused during the first render); focus goes back to it on close if it is still on the page
  const opener = useRef<Element | null>(typeof document === 'undefined' ? null : document.activeElement);
  const close = () => {
    setOpen(false);
    window.setTimeout(() => {
      (onClose ?? goBack)();
      const el = opener.current;
      if (el instanceof HTMLElement && el.isConnected && el !== document.body) window.setTimeout(() => { if (el.isConnected) el.focus({ preventScroll: true }); }, 0);
    }, 180);
  };
  return (
    <Drawer open={open} dismissible={dismissible} onOpenChange={(o) => { if (!o) close(); }}>
      <DrawerContent>
        <div className="flex items-center justify-between gap-3">
          <DrawerTitle>{title}</DrawerTitle>
          <IconButton label="關閉" variant="flat" disabled={!dismissible} onClick={close}><Icon name="x" /></IconButton>
        </div>
        {children}
        {footer}
      </DrawerContent>
    </Drawer>
  );
}
