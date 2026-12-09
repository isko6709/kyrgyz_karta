import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  loadLayerGeoJson,
  getCachedLayer,
  isLayerWithoutPolygon,
  countGeometryVertices,
} from './layersCache';

describe('layersCache', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('counts polygon and multipolygon ring vertices', () => {
    expect(
      countGeometryVertices({
        type: 'Polygon',
        coordinates: [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ],
      })
    ).toBe(4);
    expect(countGeometryVertices(null)).toBe(0);
  });

  it('parses valid GeoJSON layers, extracts precision metadata, and caches subsequent calls', async () => {
    const sample = {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {
            id: 'test_ok',
            precision: 2,
            certainty: 'medium',
            source: 'natural-earth-admin1-union',
            geometryBasis: 'Собрано по адм.-1 областям',
            knownIssues: ['Граница приблизительная'],
            snapshotYear: 1924,
          },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [70, 40],
                [75, 40],
                [75, 42],
                [70, 42],
                [70, 40],
              ],
            ],
          },
        },
      ],
    };

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify(sample), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const data = await loadLayerGeoJson('test_layer_valid_1');
    expect(data).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const entry = getCachedLayer('test_layer_valid_1');
    expect(entry.status).toBe('loaded');
    expect(entry.precision).toBe(2);
    expect(entry.certainty).toBe('medium');
    expect(entry.geometryBasis).toBe('Собрано по адм.-1 областям');
    expect(entry.knownIssues).toEqual(['Граница приблизительная']);
    expect(entry.vertices).toBe(5);
    expect(isLayerWithoutPolygon(entry)).toBe(false);

    // Повторный вызов берётся из кэша без сетевого запроса
    await loadLayerGeoJson('test_layer_valid_1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('marks HTML SPA fallback, 404 and HTTP 500 responses as missing without crashing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })
      )
    );
    await loadLayerGeoJson('test_layer_html_2');
    expect(getCachedLayer('test_layer_html_2').status).toBe('missing');
    expect(isLayerWithoutPolygon(getCachedLayer('test_layer_html_2'))).toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Not Found', { status: 404 }))
    );
    await loadLayerGeoJson('test_layer_404_3');
    expect(getCachedLayer('test_layer_404_3').status).toBe('missing');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Server Error', { status: 500, statusText: 'Server Error' }))
    );
    await loadLayerGeoJson('test_layer_500_4');
    const errEntry = getCachedLayer('test_layer_500_4');
    expect(errEntry.status).toBe('missing');
    expect(errEntry.error).toContain('HTTP 500');
  });
});
