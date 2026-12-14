import { describe, expect, it } from 'vitest';
import { formatDateValue, formatTimeValue } from '@/lib/dateFormat';

describe('date formatting', () => {
  it('formats date-only values as DD-MM-YYYY', () => {
    expect(formatDateValue('2026-12-14')).toBe('14-12-2026');
  });

  it('formats datetime values as DD-MM-YYYY HH:mm', () => {
    expect(formatDateValue('2026-12-14T09:07:45')).toBe('14-12-2026 09:07');
  });

  it('formats time-only values as HH:mm', () => {
    expect(formatDateValue('8:07:45')).toBe('08:07');
    expect(formatTimeValue('08:07:45')).toBe('08:07');
  });

  it('formats Date objects as calendar dates without a time', () => {
    expect(formatDateValue(new Date(2026, 11, 14))).toBe('14-12-2026');
  });

  it('formats timestamps as time-only when requested', () => {
    expect(formatTimeValue('2026-12-14T09:07:45')).toBe('09:07');
  });

  it('handles empty and invalid values safely', () => {
    expect(formatDateValue(null)).toBe('-');
    expect(formatDateValue('2026-13-40')).toBe('2026-13-40');
  });
});
