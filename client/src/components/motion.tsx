// Taman Pagi motion primitives (docs/ButtonAndMotionDesignSystem.md §4 #09, §5, §6).
import { useLayoutEffect, useRef } from 'react';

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

  return <span ref={ref} className={`pointer-events-none absolute inset-0 z-0 opacity-0 ${elastic ? 'bg-gold' : 'bg-forest'}`} aria-hidden="true" />;
}
