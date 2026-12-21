// Status = colour + shape + word, never colour alone. The glyph is its own element (`data-glyph`).
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'ok' | 'accent' | 'grey' | 'warn' | 'bad';

const GLYPH: Record<Tone, 'dot' | 'ring' | 'diamond' | 'cross'> = { ok: 'dot', accent: 'dot', warn: 'diamond', bad: 'cross', grey: 'ring' };

const PILL: Record<Tone, string> = {
  ok: 'bg-tint text-forest',
  accent: 'bg-gold-soft text-forest',
  warn: 'bg-gold-soft text-forest',
  bad: 'bg-paper text-danger ring-1 ring-danger',
  grey: 'bg-wash text-muted',
};

const GLYPH_CLASS: Record<Tone, string> = {
  ok: 'size-2 rounded-full bg-forest',
  accent: 'size-2 rounded-full bg-gold ring-1 ring-forest',
  warn: 'size-2 rotate-45 rounded-[1px] bg-forest',
  bad: 'text-caption leading-none font-bold text-danger',
  grey: 'size-2 rounded-full ring-2 ring-inset ring-muted',
};

export function Tag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span data-tone={tone} className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-caption font-bold whitespace-nowrap', PILL[tone])}>
      <span data-glyph={GLYPH[tone]} aria-hidden="true" className={cn('shrink-0', GLYPH_CLASS[tone])}>{tone === 'bad' ? '✕' : null}</span>
      {children}
    </span>
  );
}
