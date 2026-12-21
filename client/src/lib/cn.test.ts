import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('keeps a custom colour next to a custom text size', () => {
    expect(cn('text-h1', 'text-forest')).toBe('text-h1 text-forest');
  });
  it('lets a custom text size replace a default one', () => {
    expect(cn('text-sm', 'text-h1')).toBe('text-h1');
  });
  it('merges custom radii', () => {
    expect(cn('rounded-card', 'rounded-button')).toBe('rounded-button');
  });
  it('merges custom shadows', () => {
    expect(cn('shadow-soft', 'shadow-raised')).toBe('shadow-raised');
  });
  it('drops falsy values and the earlier conflicting class', () => {
    expect(cn('px-2', false, 'px-4')).toBe('px-4');
  });
});
