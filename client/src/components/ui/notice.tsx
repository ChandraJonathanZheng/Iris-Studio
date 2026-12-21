import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONE = {
  info: 'bg-tint',
  warn: 'bg-gold-soft ring-1 ring-gold',
  error: 'bg-danger-soft ring-1 ring-danger',
} as const;

/** info carries no icon (spec 6.2); warn and error lead with a glyph so colour is never the only cue. */
export function Notice({ tone, children, action }: { tone: keyof typeof TONE; children: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'error' ? 'alert' : undefined} data-tone={tone} className={cn('flex items-start gap-3 rounded-inner px-4 py-3 text-sm text-forest', TONE[tone])}>
      {tone !== 'info' && <span aria-hidden="true" className={cn('font-bold', tone === 'error' && 'text-danger')}>{tone === 'warn' ? '◆' : '✕'}</span>}
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
