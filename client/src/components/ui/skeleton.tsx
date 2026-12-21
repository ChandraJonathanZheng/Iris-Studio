// Skeletons shaped like the content, no spinners. The pulse is opacity only and sits behind `motion-safe:`.
import { cn } from '@/lib/cn';
import { Card } from './card';

export function Sk({ w = '100%', h = 16, card }: { w?: string | number; h?: number; card?: boolean }) {
  return <span data-sk className={cn('[display:block] bg-line motion-safe:animate-pulse', card ? 'rounded-card' : 'rounded-inner')} style={{ width: w, height: h }} />;
}

export function PageSkeleton({ blocks = [140, 200] }: { blocks?: number[] }) {
  return (
    <div className="flex flex-col gap-4" role="status" aria-busy="true" aria-label="載入中">
      <Sk w="35%" h={16} />
      <Sk w="60%" h={32} />
      {blocks.map((h, i) => <Sk key={i} h={h} card />)}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card tight role="status" aria-busy="true" aria-label="載入中">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-14 items-center gap-3 px-5 py-3 not-first:border-t not-first:border-line">
          <Sk w={44} h={44} />
          <div className="flex min-w-0 flex-1 flex-col gap-2"><Sk w="50%" h={16} /><Sk w="70%" h={12} /></div>
        </div>
      ))}
    </Card>
  );
}
