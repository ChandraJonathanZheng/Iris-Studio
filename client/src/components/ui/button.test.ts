import { describe, expect, it } from 'vitest';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/cn';

// imports through the `@/` alias, so this also proves vitest resolves it (M1)
describe('buttonVariants', () => {
  it('link variant drops the size height and padding at every size (F3)', () => {
    for (const size of ['sm', 'md', 'lg'] as const) {
      const c = cn(buttonVariants({ variant: 'link', size })).split(' ');
      expect(c).toContain('px-0');
      expect(c).toContain('h-auto');
      expect(c).not.toContain('px-4');
      expect(c).not.toContain('h-11');
    }
  });

  it('uses not-disabled: so hover also applies to links (F2)', () => {
    expect(buttonVariants({ variant: 'primary' })).not.toMatch(/(^|\s)(motion-safe:)?enabled:/);
    expect(buttonVariants({ variant: 'link' })).toContain('not-disabled:hover:bg-[size:100%_2px]');
  });
});
