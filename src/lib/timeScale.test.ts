import { describe, it, expect } from 'vitest';
import { toPos, toYear } from './timeScale';

describe('timeScale', () => {
  const keyStops: Array<[number, number]> = [
    [-2000, 0.0],
    [552, 0.14],
    [924, 0.24],
    [1207, 0.32],
    [1500, 0.42],
    [1855, 0.55],
    [1917, 0.68],
    [1991, 0.84],
    [2027, 1.0],
  ];

  it('maps boundary stops accurately', () => {
    for (const [year, expectedPos] of keyStops) {
      expect(toPos(year)).toBeCloseTo(expectedPos, 6);
      expect(toYear(expectedPos)).toBe(year);
    }
  });

  it('clamps out-of-range values at both ends', () => {
    expect(toPos(-5000)).toBe(0);
    expect(toPos(2500)).toBe(1);
    expect(toYear(-0.2)).toBe(-2000);
    expect(toYear(1.5)).toBe(2027);
  });

  it('is strictly monotonic across the entire timeline', () => {
    let prev = -1;
    for (let y = -2000; y <= 2027; y += 25) {
      const pos = toPos(y);
      expect(pos).toBeGreaterThan(prev);
      prev = pos;
    }
  });

  it('round-trips representative historical years closely', () => {
    for (const y of [-201, 552, 840, 1207, 1855, 1924, 1991, 2025]) {
      const roundTripped = toYear(toPos(y));
      expect(Math.abs(roundTripped - y)).toBeLessThanOrEqual(2);
    }
  });
});
