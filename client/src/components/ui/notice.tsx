import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const TONE = {
  info: 'bg-tint',
  success: 'bg-tint ring-1 ring-forest/30',
  warn: 'bg-gold-soft ring-1 ring-gold',
  error: 'bg-danger-soft ring-1 ring-danger',
} as const;

const GLYPH = { success: '✓', warn: '◆', error: '✕' } as const;

export type NoticeProps = HTMLAttributes<HTMLDivElement> & { tone: keyof typeof TONE; action?: ReactNode };

/** info carries no icon (spec 6.2); success, warn and error lead with a glyph so colour is never the only cue. */
export const Notice = forwardRef<HTMLDivElement, NoticeProps>(function Notice({ tone, action, className, children, role, ...rest }, ref) {
  return (
    <div ref={ref} role={role ?? (tone === 'error' ? 'alert' : tone === 'success' ? 'status' : undefined)} data-tone={tone}
      className={cn('flex items-start gap-3 rounded-inner px-4 py-3 text-sm text-forest', TONE[tone], className)} {...rest}>
      {tone !== 'info' && <span aria-hidden="true" className={cn('font-bold', tone === 'error' && 'text-danger')}>{GLYPH[tone]}</span>}
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
});
