import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cn, THEME } from './cn';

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
  it('theme keys cannot drift from theme.css', () => {
    const css = readFileSync(new URL('../styles/theme.css', import.meta.url), 'utf8');
    const names = (p: string) => [...css.matchAll(new RegExp(`--${p}-([a-z-]+):`, 'g'))].map((m) => m[1]).filter((n) => n !== '*');
    expect(names('radius').sort()).toEqual(THEME.radius.slice().sort());
    expect(names('shadow').sort()).toEqual(THEME.shadow.slice().sort());
    expect(names('breakpoint').sort()).toEqual(THEME.breakpoint.slice().sort());
  });
});
