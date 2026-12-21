import { useEffect, useRef, useState } from 'react';
import { Button, type ButtonProps } from './button';
import { cn } from '@/lib/cn';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 儲存 → Saved (Save Motion V2; keyframes live in styles/motion.css) ---------- */
type Phase = 'idle' | 'loading' | 'completing' | 'revealing' | 'checked';
const LOOP = 650;          // one bounce loop of the three dots
const DOTS_OUT = 75 * 2 + 200;
const LETTERS = 70 * 4 + 220;
const DRAW = 360;
const HOLD = 1500;

// While the choreography runs the button is `disabled` (no double submit) but must still look like the
// forest primary, so the dashed disabled look is overridden for every non-idle phase.
const busy = '[&:disabled:not([data-phase=idle])]:bg-forest [&:disabled:not([data-phase=idle])]:text-cream [&:disabled:not([data-phase=idle])]:border-solid [&:disabled:not([data-phase=idle])]:border-forest [&:disabled:not([data-phase=idle])]:cursor-progress';

/**
 * Primary 儲存 button with the custom V2 choreography, driven by the REAL mutation status
 * (TanStack `mutation.status`): it never shows "Saved" unless the save resolved.
 * idle → (press) → loading (gold dots, until the server answers) → dots drop out one by one →
 * "Saved" letters fill in D, E, V, A, S → only then the check stroke draws left → bend → right → hold → idle.
 * On error: back to 儲存 with an inline 儲存失敗 message, ready to retry.
 */
export function SaveButton({ status, label = '儲存', disabled, className, type = 'submit', ...rest }: {
  status: 'idle' | 'pending' | 'success' | 'error'; label?: string;
} & ButtonProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [failed, setFailed] = useState(false);
  const started = useRef(0);
  const prevStatus = useRef(status);
  const timers = useRef<number[]>([]);
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); };
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  useEffect(() => {
    const was = prevStatus.current;
    prevStatus.current = status;
    if (status === 'pending' && was !== 'pending') {
      clear(); setFailed(false); started.current = performance.now(); setPhase('loading');
    } else if (was === 'pending' && status === 'success') {
      const fast = reduced();
      // let the dots finish their current loop, so they stop on the downbeat
      const wait = fast ? 0 : LOOP - ((performance.now() - started.current) % LOOP);
      later(wait, () => setPhase('completing'));
      later(wait + (fast ? 0 : DOTS_OUT), () => setPhase('revealing'));
      later(wait + (fast ? 0 : DOTS_OUT + LETTERS), () => setPhase('checked'));
      later(wait + (fast ? 0 : DOTS_OUT + LETTERS + DRAW) + HOLD, () => setPhase('idle'));
    } else if (was === 'pending' && status !== 'pending') {
      // error, or the mutation was reset/cancelled: never show Saved
      clear(); setPhase('idle'); setFailed(status === 'error');
    }
  }, [status]);

  const running = phase !== 'idle';
  const live = phase === 'loading' ? '儲存中…' : phase === 'checked' ? '已儲存' : '';
  return (
    <>
      <Button {...rest} type={type} className={cn('sv-btn inline-grid place-items-center overflow-hidden', busy, className)}
        data-phase={phase} disabled={disabled || running} aria-label={label} aria-busy={phase === 'loading' || undefined}>
        <span className="sv-label">{label}</span>
        <span className="sv-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="sv-done" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4.5 12.5l5 5L19.5 6.5" pathLength={1} /></svg>
          <span className="sv-word">{'Saved'.split('').map((ch, i) => <b key={i} style={{ '--i': 4 - i } as React.CSSProperties}>{ch}</b>)}</span>
        </span>
      </Button>
      <span className="sr-only" aria-live="polite">{live}</span>
      {failed && <p className="text-sm leading-normal font-bold text-danger m-0 before:content-['✕_']" role="alert">儲存失敗，請再試一次</p>}
    </>
  );
}
