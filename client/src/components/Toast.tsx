import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { IconButton } from '@/components/ui/button';
import { Icon } from './Icon';

interface ToastInput { text: string; kind?: 'ok' | 'warning' | 'error'; undo?: () => void | Promise<void> }
interface Toast extends ToastInput { id: number }

const Ctx = createContext<(t: ToastInput) => void>(() => {});
export const useToast = () => useContext(Ctx);

/**
 * One toast at a time. With 復原 it stays 5 s, errors 6 s, others ~1.5 s (UI-SYNC §1.2); hovering or focusing it pauses the timer
 * (then 2 s more), so a reader is never rushed.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const paused = useRef(false);
  const seq = useRef(0);
  const hide = useCallback(() => setToast(null), []);
  const schedule = useCallback((ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { if (!paused.current) hide(); }, ms);
  }, [hide]);
  const show = useCallback((t: ToastInput) => {
    seq.current += 1;
    setToast({ ...t, id: seq.current });
    schedule(t.undo ? 5000 : t.kind === 'error' ? 6000 : 1500);
  }, [schedule]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const pause = () => { paused.current = true; window.clearTimeout(timer.current); };
  const resume = () => { paused.current = false; schedule(2000); };

  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--bnav-h)+24px+var(--safe-b))] z-60 flex justify-center nav:inset-x-auto nav:top-6 nav:right-6 nav:bottom-auto">
        {toast && (
          <div key={toast.id} data-toast data-kind={toast.kind ?? 'ok'} role={toast.kind === 'error' ? 'alert' : 'status'}
            className={cn(
              'ov-lift pointer-events-auto flex w-full max-w-120 items-center gap-3 rounded-card bg-paper px-4 py-3 text-sm text-forest shadow-raised ring-1',
              toast.kind === 'error' ? 'ring-danger' : toast.kind === 'warning' ? 'ring-gold' : 'ring-line',
            )}
            onMouseEnter={pause} onMouseLeave={resume} onFocus={pause} onBlur={resume}>
            <span aria-hidden="true" className={cn(
              'grid size-8 flex-none place-items-center rounded-full',
              toast.kind === 'error' ? 'bg-danger text-cream' : toast.kind === 'warning' ? 'bg-gold text-forest' : 'bg-forest text-cream',
            )}>
              <Icon name={toast.kind === 'error' ? 'x' : toast.kind === 'warning' ? 'warning' : 'check'} size={16} />
            </span>
            <span className="flex-1">{toast.text}</span>
            {toast.undo && (
              <button type="button" onClick={async () => {
                const undo = toast.undo!;
                hide();
                try { await undo(); show({ text: '已復原' }); }
                catch { show({ text: '復原失敗，可能已超過時間。', kind: 'error' }); }
              }} className="-mr-2 min-h-11 min-w-16 cursor-pointer rounded-inner px-2 font-bold text-forest underline underline-offset-3 focus-visible:outline-3 focus-visible:outline-forest focus-visible:outline-offset-1">復原</button>
            )}
            {toast.kind === 'error' && <IconButton label="關閉" variant="flat" className="-my-1 -mr-2" onClick={hide}><Icon name="x" size={16} /></IconButton>}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}
