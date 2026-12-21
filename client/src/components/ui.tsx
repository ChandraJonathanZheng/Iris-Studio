import { useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { dayNum, monthNum, studioToday } from '../lib/date';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';
import { Button } from './ui/button';
import { Notice } from './ui/notice';

/* skeletons and status tags live in ui/; re-exported so call sites don't change */
export { Sk, PageSkeleton, ListSkeleton } from './ui/skeleton';
export { Tag, type Tone } from './ui/tag';

/** Calendar-leaf date: month strip on top, big day number below. Today gets a forest ring, past days go quiet. */
export function DateBox({ date, className }: { date: string; className?: string }) {
  const today = studioToday();
  const when = date === today ? 'today' : date < today ? 'past' : 'future';
  return (
    <div
      data-when={when}
      aria-hidden="true"
      className={cn(
        'flex h-[60px] w-14 flex-none flex-col overflow-hidden rounded-inner bg-paper shadow-raised',
        when === 'today' && 'ring-2 ring-forest',
        when === 'past' && 'bg-tint shadow-none',
        className,
      )}
    >
      <span className={cn('bg-forest text-center text-[11px] font-semibold leading-5 tracking-[.08em] text-cream', when === 'past' && 'bg-line text-forest')}>{monthNum(date)}月</span>
      <b className={cn('grid flex-1 place-items-center text-[22px] font-semibold leading-7 text-forest', when === 'past' && 'text-muted')}>{dayNum(date)}</b>
    </div>
  );
}

/**
 * Lesson squares, each state differs by more than shade: ✓ filled = attended · ✕ danger ring = late cancel (counted) ·
 * tinted = cancelled by 回報 · ● forest ring = booked · empty hairline ring = free. `plain` drops the glyphs (small summary rows).
 * `size="fill"` stretches squares to their grid cell; pass a grid via `className`.
 */
const Q_BASE = 'box-border grid place-items-center rounded-inner';
const Q_STATE = {
  a: 'bg-forest text-cream',
  x: 'border-2 border-danger text-danger',
  r: 'bg-wash',
  b: 'border-2 border-forest text-forest',
  f: 'border border-line',
} as const;

export function Quota({ attended, booked, free, cancelled = 0, reported = 0, plain, size = 'md', className }: {
  attended: number; booked: number; free: number; cancelled?: number; reported?: number; plain?: boolean; size?: 'md' | 'fill'; className?: string;
}) {
  const label = `已上 ${attended} 堂、${cancelled ? `逾時取消 ${cancelled} 堂、` : ''}${reported ? `已取消 ${reported} 堂、` : ''}已預約 ${booked} 堂、可預約 ${free} 堂`;
  const sq = (k: keyof typeof Q_STATE) => cn(Q_BASE, Q_STATE[k], size === 'fill' ? 'aspect-[1.15]' : 'size-11');
  return (
    <div className={cn('flex flex-wrap gap-2', className)} role="img" aria-label={label}>
      {Array.from({ length: attended }, (_, i) => <span key={`a${i}`} data-q="a" className={sq('a')}>{!plain && <Icon name="check" size={18} weight="bold" />}</span>)}
      {Array.from({ length: cancelled }, (_, i) => <span key={`x${i}`} data-q="x" className={sq('x')}><Icon name="x" size={16} weight="bold" /></span>)}
      {Array.from({ length: reported }, (_, i) => <span key={`r${i}`} data-q="r" className={sq('r')} aria-hidden="true" />)}
      {Array.from({ length: booked }, (_, i) => <span key={`b${i}`} data-q="b" className={sq('b')} aria-hidden="true">{!plain && '●'}</span>)}
      {Array.from({ length: free }, (_, i) => <span key={`f${i}`} data-q="f" className={sq('f')} aria-hidden="true" />)}
    </div>
  );
}

export function PageHead({ title, over, under, back, right }: { title: string; over?: ReactNode; under?: ReactNode; back?: boolean; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="row between">
      {back && <button className="icon-btn" aria-label="返回" onClick={() => navigate(-1)}><Icon name="back" /></button>}
      <div className="grow stack g1">
        {over && <p className="overline">{over}</p>}
        <h1 className="h1">{title}</h1>
        {under && <p className="ph-under">{under}</p>}
      </div>
      {right}
    </div>
  );
}

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="m-0 text-caption text-muted">{text}</p>
      {action}
    </div>
  );
}

export function ErrorCard({ error, retry }: { error: unknown; retry?: () => void }) {
  const message = error instanceof Error ? error.message : null;
  return (
    <Notice tone="error" action={retry && <Button variant="secondary" size="sm" onClick={retry}>重試</Button>}>
      {message ?? '載入失敗。'}
    </Notice>
  );
}

/* ---------- images: blurred placeholder while loading. BlurImage and Photo keep legacy markup; they move with the landing in P5. ---------- */
export function BlurImage({ src, lqip, alt, className, style, eager }: {
  src: string; lqip?: string | null; alt: string; className?: string; style?: CSSProperties; eager?: boolean;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={`blur-img ${className ?? ''}`} style={{ backgroundImage: lqip ? `url(${lqip})` : undefined, backgroundColor: 'var(--mist)', ...style }}>
      <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" {...(eager ? { fetchPriority: 'high' as const } : {})}
        className={loaded ? 'loaded' : ''} onLoad={() => setLoaded(true)} />
    </div>
  );
}

/** A photo, or a labelled placeholder until Iris provides a real, consented one. */
export function Photo({ caption, src, lqip, style, eager }: { caption: string; src?: string; lqip?: string | null; style?: CSSProperties; eager?: boolean }) {
  if (src) return <BlurImage src={src} lqip={lqip} alt={caption} className="photo" style={style} eager={eager} />;
  return (
    <div className="photo" style={style} aria-hidden="true">
      <Icon name="image" size={40} />
      <span className="cap-tag">[{caption}]</span>
    </div>
  );
}
