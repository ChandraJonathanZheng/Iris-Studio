import { describe, expect, it } from 'vitest';
import { fmtDate, fmtFullDate, fmtInstantDate, fmtMoney, fmtSlot, fmtStamp } from './date';

describe('date formats', () => {
  it('formats a full date with a Chinese weekday', () => {
    expect(fmtFullDate('2026-12-20')).toBe('2026-12-20(日)');
  });
  it('formats an instant in studio time, no seconds', () => {
    expect(fmtStamp('2026-12-19T15:34:19Z')).toBe('2026-12-19 23:34');
  });
  it('formats an instant as a studio-time full date', () => {
    expect(fmtInstantDate('2026-12-19T16:30:00Z')).toBe('2026-12-20(日)');
  });
  it('keeps the unchanged formats', () => {
    expect(fmtSlot('2026-12-22', '17:00')).toBe('12-22(二) 17:00');
    expect(fmtDate('2026-12-22')).toBe('12-22(二)');
    expect(fmtMoney(6200)).toBe('NT$ 6,200');
  });
});
