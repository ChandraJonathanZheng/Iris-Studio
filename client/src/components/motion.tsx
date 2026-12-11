// Taman Pagi motion primitives (docs/ButtonAndMotionDesignSystem.md §4 #09, §5, §6).
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes } from 'react';

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Box { top: number; right: number; bottom: number; left: number }

/**
 * A highlight that follows the selected item of its parent element (nav, tablist).
 * Drop it in as the LAST child; it finds the selected item itself via `selector`, so routing and
 * tab state stay where they are. The pill is an absolutely positioned layer shaped with clip-path,
 * so moving it never changes layout.
 *  - `elastic` (main navbar, ~720 ms): stretches from A toward B, squashes on the cross axis,
 *    overshoots slightly and settles around B.
 *  - default (segmented tabs, 260 ms): stretches to cover A..B, then contracts around B.
 */
export function MovingPill({ selector, elastic = false, radius = 12, inset = 0 }: {
  selector: string; elastic?: boolean; radius?: number; inset?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef<{ el: Element | null; box: Box | null }>({ el: null, box: null });

  useLayoutEffect(() => {
    const pill = ref.current!;
    const host = pill.parentElement!;
    const clip = (b: Box) => `inset(${b.top}px ${b.right}px ${b.bottom}px ${b.left}px round ${radius}px)`;
    const measure = (el: Element): Box => {
      const h = host.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return { top: r.top - h.top + inset, left: r.left - h.left + inset, right: h.right - r.right + inset, bottom: h.bottom - r.bottom + inset };
    };
    let anim: Animation | null = null;

    const update = (animate: boolean) => {
      const el = host.querySelector(selector);
      if (!el || (el as HTMLElement).offsetParent === null) {
        // nothing selected right now (e.g. between route commits, or a page without a matching tab):
        // hide, but remember where the pill was so the next selection still pulls from there
        anim?.cancel(); anim = null; pill.style.opacity = '0'; last.current = { ...last.current, el: null }; return;
      }
      const to = measure(el);
      const prev = last.current;
      const from = prev.box;
      last.current = { el, box: to };
      pill.style.opacity = '1';
      pill.style.clipPath = clip(to);
      if (!animate || !from || prev.el === el || reduced()) { anim?.cancel(); anim = null; return; }

      // start from where the pill is right now (mid-flight when tapping quickly)
      const start = anim ? getComputedStyle(pill).clipPath : clip(from);
      anim?.cancel();
      const horizontal = Math.abs(to.left - from.left) >= Math.abs(to.top - from.top);
      const union: Box = { top: Math.min(from.top, to.top), left: Math.min(from.left, to.left), right: Math.min(from.right, to.right), bottom: Math.min(from.bottom, to.bottom) };
      if (!elastic) {
        anim = pill.animate([{ clipPath: start }, { clipPath: clip(union), offset: .45 }, { clipPath: clip(to) }],
          { duration: 260, easing: 'cubic-bezier(.2,0,.2,1)' });
      } else {
        const h = host.getBoundingClientRect();
        const cross = (horizontal ? h.height - to.top - to.bottom : h.width - to.left - to.right) * .09; // vertical squash while stretched
        const squash: Box = horizontal ? { ...union, top: union.top + cross, bottom: union.bottom + cross } : { ...union, left: union.left + cross, right: union.right + cross };
        const forward = horizontal ? to.left > from.left : to.top > from.top;
        const o = 4; // overshoot past B, px
        const over: Box = horizontal
          ? { ...to, left: to.left + (forward ? o : -o), right: to.right - (forward ? o : -o) }
          : { ...to, top: to.top + (forward ? o : -o), bottom: to.bottom - (forward ? o : -o) };
        // leading edge reaches B first while the trailing edge is still anchored at A
        const lead: Box = horizontal
          ? (forward ? { ...squash, left: from.left + (to.left - from.left) * .15 } : { ...squash, right: from.right + (to.right - from.right) * .15 })
          : (forward ? { ...squash, top: from.top + (to.top - from.top) * .15 } : { ...squash, bottom: from.bottom + (to.bottom - from.bottom) * .15 });
        anim = pill.animate([
          { clipPath: start, easing: 'cubic-bezier(.3,0,.2,1)' },
          { clipPath: clip(lead), offset: .3, easing: 'cubic-bezier(.4,0,.2,1)' },
          { clipPath: clip(over), offset: .7, easing: 'cubic-bezier(.3,0,.3,1)' },
          { clipPath: clip(to) },
        ], { duration: 720 });
      }
      anim.onfinish = () => { anim = null; };
    };

    update(false);
    const mo = new MutationObserver(() => update(true));
    mo.observe(host, { subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-selected', 'aria-checked', 'aria-pressed', 'class'] });
    const ro = new ResizeObserver(() => update(false));
    ro.observe(host);
    host.querySelectorAll(':scope > *').forEach((c) => ro.observe(c));
    return () => { mo.disconnect(); ro.disconnect(); anim?.cancel(); };
  }, [selector, elastic, radius, inset]);

  return <span ref={ref} className={`mpill${elastic ? ' elastic' : ''}`} aria-hidden="true" />;
}

/* ---------- 儲存 → Saved (Save Motion V2) ---------- */
type Phase = 'idle' | 'loading' | 'completing' | 'revealing' | 'checked';
const LOOP = 650;          // one bounce loop of the three dots
const DOTS_OUT = 75 * 2 + 200;
const LETTERS = 70 * 4 + 220;
const DRAW = 360;
const HOLD = 1500;

/**
 * Primary 儲存 button with the custom V2 choreography, driven by the REAL mutation status
 * (TanStack `mutation.status`): it never shows "Saved" unless the save resolved.
 * idle → (press) → loading (gold dots, until the server answers) → dots drop out one by one →
 * "Saved" letters fill in D, E, V, A, S → only then the check stroke draws left → bend → right → hold → idle.
 * On error: back to 儲存 with an inline 儲存失敗 message, ready to retry.
 */
export function SaveButton({ status, label = '儲存', disabled, className = '', ...rest }: {
  status: 'idle' | 'pending' | 'success' | 'error'; label?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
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

  const busy = phase !== 'idle';
  const live = phase === 'loading' ? '儲存中…' : phase === 'checked' ? '已儲存' : '';
  return (
    <>
      <button {...rest} className={`btn primary save ${className}`} data-phase={phase} disabled={disabled || busy}
        aria-label={label} aria-busy={phase === 'loading' || undefined}>
        <span className="sv-label">{label}</span>
        <span className="sv-dots" aria-hidden="true"><i /><i /><i /></span>
        <span className="sv-done" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4.5 12.5l5 5L19.5 6.5" pathLength={1} /></svg>
          <span className="sv-word">{'Saved'.split('').map((ch, i) => <b key={i} style={{ '--i': 4 - i } as React.CSSProperties}>{ch}</b>)}</span>
        </span>
      </button>
      <span className="sr-only" aria-live="polite">{live}</span>
      {failed && <p className="save-err" role="alert">儲存失敗，請再試一次</p>}
    </>
  );
}
