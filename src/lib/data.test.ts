import { describe, it, expect } from 'vitest';
import {
  events,
  eras,
  layers,
  rulers,
  eventsForYear,
  rulersForYear,
  legendaryFigures,
  layersForYear,
  eraForYear,
  toLngLat,
} from './data';

describe('data selectors & helpers', () => {
  it('loads validated datasets', () => {
    expect(eras.length).toBeGreaterThanOrEqual(8);
    expect(layers.length).toBeGreaterThanOrEqual(20);
    expect(events.length).toBeGreaterThanOrEqual(100);
    expect(rulers.length).toBeGreaterThanOrEqual(80);
  });

  it('matches both exact-year and range events in eventsForYear', () => {
    const at840 = eventsForYear(840);
    expect(at840.some((e) => e.year === 840)).toBe(true);
    expect(at840.every((e) => (e.yearEnd !== undefined ? e.year <= 840 && 840 <= e.yearEnd : e.year === 840))).toBe(true);
  });

  it('excludes legendary figures without dates from rulersForYear and exposes them in legendaryFigures', () => {
    const legends = legendaryFigures();
    expect(legends.length).toBeGreaterThan(0);
    expect(legends.every((r) => r.legendary === true)).toBe(true);

    const active840 = rulersForYear(840);
    expect(active840.some((r) => r.legendary)).toBe(false);
    expect(
      active840.every(
        (r) => r.from !== null && r.to !== null && r.from <= 840 && 840 <= r.to
      )
    ).toBe(true);
  });

  it('resolves eras at boundaries favoring the incoming era and clamps out of bounds', () => {
    expect(eraForYear(-2000)?.id).toBe(eras[0].id);
    expect(eraForYear(-9999)?.id).toBe(eras[0].id);
    expect(eraForYear(552)?.id).toBe('turkic');
    expect(eraForYear(924)?.id).toBe('karakhanid');
    expect(eraForYear(1991)?.id).toBe('modern');
    expect(eraForYear(2050)?.id).toBe(eras[eras.length - 1].id);
  });

  it('returns active layers for year 840 and converts [lat, lng] to MapLibre [lng, lat]', () => {
    const active = layersForYear(840);
    expect(active.some((l) => l.id === 'yenisei_khaganate')).toBe(true);
    expect(toLngLat([42.87, 74.59])).toEqual([74.59, 42.87]);
  });

  it('provides continuous layer coverage across -2000..2026 without Turkic overlaps', () => {
    for (let y = -2000; y <= 2026; y++) {
      expect(layersForYear(y).length).toBeGreaterThanOrEqual(1);
    }

    const ids = (y: number) => layersForYear(y).map((l) => l.id);
    expect(ids(-104)).toEqual(expect.arrayContaining(['dayuan_fergana', 'han_empire']));
    expect(ids(500)).toContain('hephthalite_empire');
    expect(ids(630)).toEqual(expect.arrayContaining(['western_turkic', 'tang_empire']));
    expect(ids(751)).toContain('turgesh_khaganate');
    expect(ids(751)).not.toContain('turkic_khaganates');
    expect(ids(840)).toEqual(expect.arrayContaining(['yenisei_khaganate', 'karluk_khaganate']));
    expect(ids(1220)).toContain('mongol_empire');
    expect(ids(1703)).toEqual(expect.arrayContaining(['khongorai', 'kyrgyz_tianshan', 'bukhara_khanate']));
    expect(ids(1917)).toContain('turkestan_autonomy');
  });
});
