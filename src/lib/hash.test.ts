import { describe, it, expect } from 'vitest';
import { parseHashParams, formatHashParams, isValidCategory } from './hash';

describe('hash utilities', () => {
  it('parses empty or malformed hashes safely', () => {
    expect(parseHashParams('')).toEqual({ year: null, eventId: null, categories: [] });
    expect(parseHashParams('#year=abc&event=xyz&cat=invalid')).toEqual({
      year: null,
      eventId: null,
      categories: [],
    });
  });

  it('parses negative BC years, events and deduplicated valid categories', () => {
    expect(parseHashParams('#year=-201&event=42&cat=war,STATE,unknown,war,culture')).toEqual({
      year: -201,
      eventId: 42,
      categories: ['war', 'state', 'culture'],
    });
    expect(isValidCategory('war')).toBe(true);
    expect(isValidCategory('bogus')).toBe(false);
  });

  it('round-trips formatted hash state cleanly', () => {
    const formatted = formatHashParams({
      year: 840,
      selectedEventId: 15,
      selectedCategories: ['war', 'state'],
    });
    expect(formatted).toBe('year=840&event=15&cat=war,state');
    expect(parseHashParams(`#${formatted}`)).toEqual({
      year: 840,
      eventId: 15,
      categories: ['war', 'state'],
    });
  });
});
