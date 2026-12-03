import { describe, expect, it } from 'vitest';
import { capitalise, formatTimestamp } from './format';

describe('format', () => {
  it('formats API timestamps in UTC', () => {
    expect(formatTimestamp('2026-11-28T08:00:00+00:00')).toBe('28 Nov 2026, 08:00 UTC');
  });
  it('returns unparseable input unchanged', () => {
    expect(formatTimestamp('yesterday')).toBe('yesterday');
  });
  it('capitalises', () => {
    expect(capitalise('triage')).toBe('Triage');
  });
});
