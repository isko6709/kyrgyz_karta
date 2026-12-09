import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Source, Layer, Popup, useMap } from 'react-map-gl/maplibre';
import type { Map as MapLibreMap, MapLayerMouseEvent, MapStyleImageMissingEvent } from 'maplibre-gl';
import type { Feature, FeatureCollection } from 'geojson';
import type { LayerPrecision, LayerRole } from '../types';
import { layers, layersForYear, eraForYear, eventsForYear } from '../lib/data';
import { useStore } from '../store';
import {
  loadLayerGeoJson,
  getCachedLayer,
  getLayerCacheSnapshot,
  subscribeLayerCache,
} from '../lib/layersCache';
import { computeGeometryArea } from '../lib/contextCache';
import { MAP_THEME_COLORS } from '../lib/theme';

/**
 * Вычисляет приближенную площадь замкнутого контура (ring)
 */
function getRingBbox(ring: number[][]): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of ring) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLng, minLat, maxLng, maxLat];
}

function estimateLabelWidthPx(text: string, fontSize: number): number {
  const words = text.trim().split(/\s+/);
  const maxWordLen = words.reduce((m, w) => Math.max(m, w.length), 0);
  const approxLineChars = Math.min(text.length, Math.max(maxWordLen, Math.min(12, text.length)));
  return approxLineChars * fontSize * 0.72 + 12;
}

function roleRank(role?: LayerRole): number {
  if (role === 'focus') return 2;
  if (role === 'regional') return 1;
  return 0;
}

/**
 * Приоритет подписи в MapLibre (меньшее значение = выше приоритет):
 * учитывает выделение, роль слоя (focus > regional > imperial), площадь и точность.
 */
function computeLabelSortKey(
  area: number,
  precision: LayerPrecision,
  isHighlighted: boolean,
  role: LayerRole = 'regional'
): number {
  const highlightBonus = isHighlighted ? 10000000 : 0;
  const roleBonus = roleRank(role) * 2000000;
  const precisionBonus = (4 - precision) * 200000;
  const areaBonus = Math.min(1000000, Math.round(area * 100));
  return Math.max(0, 20000000 - (highlightBonus + roleBonus + areaBonus + precisionBonus));
}

function computeRingArea(ring: number[][]): number {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p1 = ring[j];
    const p2 = ring[i];
    area += (p1[0] * p2[1] - p2[0] * p1[1]);
  }
  return Math.abs(area / 2);
}

/**
 * Вычисляет визуальный центр (центроид или bbox-центр) замкнутого кольца
 */
function getRingCenter(ring: number[][]): [number, number] {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const p1 = ring[j];
    const p2 = ring[i];
    const f = (p1[0] * p2[1] - p2[0] * p1[1]);
    area += f;
    cx += (p1[0] + p2[0]) * f;
    cy += (p1[1] + p2[1]) * f;
  }
  area = area / 2;
  if (Math.abs(area) < 1e-6) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of ring) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return [(minX + maxX) / 2, (minY + maxY) / 2];
  }
  cx = cx / (6 * area);
  cy = cy / (6 * area);
  return [cx, cy];
}

/**
 * Преобразует HEX-цвет в [H, S, L]
 */
function hexToHsl(hex: string): [number, number, number] {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const num = parseInt(c, 16);
  const r = (num >> 16) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * Генерирует гармоничный цвет для слоёв одной эпохи, чтобы два фокусных слоя
 * не сливались и не скрывали друг друга
 */
function getLayerColor(baseEraColor: string, index: number, total: number): string {
  if (total <= 1 || index === 0) return baseEraColor;
  try {
    const [h, s, l] = hexToHsl(baseEraColor);
    const newHue = (h + index * 32) % 360;
    const newLight = Math.min(62, Math.max(38, l + (index % 2 === 1 ? 6 : -6)));
    return `hsl(${newHue}, ${s}%, ${newLight}%)`;
  } catch {
    return baseEraColor;
  }
}

/**
 * Генерирует контрастный контур для каждого слоя
 */
function getLayerBorderColor(index: number, isHighlighted: boolean): string {
  if (isHighlighted) return MAP_THEME_COLORS.borderHighlight;
  return index === 0 ? MAP_THEME_COLORS.inkSoft : MAP_THEME_COLORS.borderSecondary;
}

const HATCH_PATTERN_ID = 'schematic-hatch';

function createSchematicHatchImage(): ImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(43, 42, 40, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-2, size + 2);
  ctx.lineTo(size + 2, -2);
  ctx.moveTo(-2, 2);
  ctx.lineTo(2, -2);
  ctx.moveTo(size - 2, size + 2);
  ctx.lineTo(size + 2, size - 2);
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

function ensureHatchPattern(map: MapLibreMap) {
  try {
    if (map.hasImage(HATCH_PATTERN_ID)) return;
    const imgData = createSchematicHatchImage();
    if (imgData) {
      map.addImage(HATCH_PATTERN_ID, imgData, { pixelRatio: 1 });
    }
  } catch {
    // Стиль карты ещё не готов или контекст недоступен — повторим на styledata / styleimagemissing
  }
}

interface HoveredTerritory {
  id: string;
  fullTitle: string;
  years: string;
  note?: string;
  precision: LayerPrecision;
  geometryBasis?: string;
  knownIssue?: string;
  isSchematic: boolean;
  isApproximate: boolean;
  lng: number;
  lat: number;
}

export function TerritoryLayers({ hideTextLabels = false }: { hideTextLabels?: boolean }) {
  const { current: mapInstance } = useMap();
  const year = useStore((s) => s.year);
  const showImperialLayers = useStore((s) => s.showImperialLayers);
  const highlightedLayerId = useStore((s) => s.highlightedLayerId);
  const debugSelectedLayerId = useStore((s) => s.debugSelectedLayerId);
  const debugForcedLayerIds = useStore((s) => s.debugForcedLayerIds);

  const [hoveredTerritory, setHoveredTerritory] = useState<HoveredTerritory | null>(null);
  const [viewportTick, setViewportTick] = useState(0);

  // Пересчитываем видимость подписей по экранной ширине полигонов после перемещения/масштабирования
  useEffect(() => {
    if (!mapInstance) return;
    const map = mapInstance.getMap();
    const bumpViewport = () => setViewportTick((t) => t + 1);

    map.on('moveend', bumpViewport);
    map.on('zoomend', bumpViewport);
    map.on('load', bumpViewport);

    return () => {
      map.off('moveend', bumpViewport);
      map.off('zoomend', bumpViewport);
      map.off('load', bumpViewport);
    };
  }, [mapInstance]);

  const activeLayers = useMemo(() => {
    const base = layersForYear(year);
    const forcedIds = new Set(debugForcedLayerIds);
    const combined =
      debugForcedLayerIds.length === 0
        ? base
        : [
            ...base,
            ...layers.filter(
              (l) => forcedIds.has(l.id) && !base.some((b) => b.id === l.id)
            ),
          ];

    return combined.filter((l) => {
      const role: LayerRole = l.role ?? 'regional';
      if (role !== 'imperial') return true;
      return showImperialLayers || l.id === highlightedLayerId || forcedIds.has(l.id);
    });
  }, [year, showImperialLayers, highlightedLayerId, debugForcedLayerIds]);

  const activeEra = useMemo(() => eraForYear(year), [year]);
  const eraColor = activeEra?.color ?? MAP_THEME_COLORS.teal;

  const subscribeActiveLayers = useCallback(
    (onStoreChange: () => void) =>
      subscribeLayerCache((layerId) => {
        if (activeLayers.some((l) => l.id === layerId)) {
          onStoreChange();
        }
      }),
    [activeLayers]
  );

  const cacheEntries = useSyncExternalStore(
    subscribeActiveLayers,
    getLayerCacheSnapshot,
    getLayerCacheSnapshot
  );

  // Загружаем GeoJSON для активных слоёв с кэшированием
  useEffect(() => {
    for (const l of activeLayers) {
      const entry = getCachedLayer(l.id);
      if (entry.status === 'idle') {
        void loadLayerGeoJson(l.id);
      }
    }
  }, [activeLayers]);

  // Регистрируем текстуру диагональной штриховки для схематичных слоёв (precision === 3)
  useEffect(() => {
    if (!mapInstance) return;
    const map = mapInstance.getMap();

    const handleMissingImage = (e: MapStyleImageMissingEvent) => {
      if (e.id === HATCH_PATTERN_ID) {
        ensureHatchPattern(map);
      }
    };
    const handleStyleData = () => {
      ensureHatchPattern(map);
    };

    ensureHatchPattern(map);
    map.on('styleimagemissing', handleMissingImage);
    map.on('styledata', handleStyleData);
    map.on('load', handleStyleData);

    return () => {
      map.off('styleimagemissing', handleMissingImage);
      map.off('styledata', handleStyleData);
      map.off('load', handleStyleData);
    };
  }, [mapInstance]);

  // Интерактивность при наведении на полигоны или подписи слоя (всплывающая подсказка с точностью и источником)
  useEffect(() => {
    if (!mapInstance) return;
    const map = mapInstance.getMap();

    const handleMouseMove = (e: MapLayerMouseEvent) => {
      const interactiveLayers = ['territories-labels', 'territories-fill'].filter((id) =>
        Boolean(map.getLayer(id))
      );
      if (interactiveLayers.length === 0) {
        setHoveredTerritory(null);
        return;
      }

      const features = map.queryRenderedFeatures(e.point, { layers: interactiveLayers });
      if (features.length > 0) {
        const feat = features[0];
        const id = feat.properties?.id as string | undefined;
        const fullTitle =
          (feat.properties?.fullTitle as string) ||
          (feat.properties?.title as string) ||
          '';
        const years = (feat.properties?.years as string) || '';
        const note = (feat.properties?.note as string) || undefined;
        const rawPrecision = Number(feat.properties?.precision);
        const precision: LayerPrecision =
          rawPrecision === 1 || rawPrecision === 2 || rawPrecision === 3 ? rawPrecision : 3;
        const geometryBasis = (feat.properties?.geometryBasis as string) || undefined;
        const knownIssue = (feat.properties?.knownIssue as string) || undefined;
        const isSchematic = Boolean(feat.properties?.isSchematic);
        const isApproximate = Boolean(feat.properties?.isApproximate);

        if (id && fullTitle) {
          map.getCanvas().style.cursor = 'pointer';
          setHoveredTerritory({
            id,
            fullTitle,
            years,
            note,
            precision,
            geometryBasis,
            knownIssue,
            isSchematic,
            isApproximate,
            lng: e.lngLat.lng,
            lat: e.lngLat.lat,
          });
          return;
        }
      }

      setHoveredTerritory(null);
    };

    const handleMouseLeave = () => {
      setHoveredTerritory(null);
    };

    map.on('mousemove', handleMouseMove);
    map.on('mouseout', handleMouseLeave);

    return () => {
      map.off('mousemove', handleMouseMove);
      map.off('mouseout', handleMouseLeave);
    };
  }, [mapInstance]);

  // Собираем единый GeoJSON FeatureCollection со всеми активными территориями
  const geojson = useMemo<FeatureCollection>(() => {
    interface PreparedLayer {
      index: number;
      layer: (typeof activeLayers)[number];
      cached: NonNullable<ReturnType<typeof getCachedLayer>['data']>;
      precision: LayerPrecision;
      geometryBasis: string;
      knownIssue: string;
      isApproximate: boolean;
      isSchematic: boolean;
      isHighlighted: boolean;
      isDebugSelected: boolean;
      area: number;
    }

    const prepared: PreparedLayer[] = [];

    for (let i = 0; i < activeLayers.length; i++) {
      const l = activeLayers[i];
      const isHighlighted = l.id === highlightedLayerId;
      const isDebugSelected = l.id === debugSelectedLayerId;
      const cachedEntry = cacheEntries[l.id];
      const cached = cachedEntry?.status === 'loaded' ? cachedEntry.data : null;

      let isSchematic = false;
      let isApproximate = false;
      let precision: LayerPrecision = cachedEntry?.precision ?? 3;
      let geometryBasis = cachedEntry?.geometryBasis ?? '';
      let knownIssue = cachedEntry?.knownIssues?.[0] ?? '';
      let rawGeom: unknown = null;

      if (cached) {
        const feat =
          cached.type === 'FeatureCollection' && cached.features.length > 0
            ? cached.features[0]
            : cached.type === 'Feature'
            ? cached
            : null;

        if (feat) {
          rawGeom = feat.geometry;
          const propPrec = feat.properties?.precision;
          if (propPrec === 1 || propPrec === 2 || propPrec === 3) {
            precision = propPrec;
          }
          isApproximate = Boolean(
            feat.properties?.approximate === true ||
              feat.properties?.type === 'approximate-admin'
          );
          isSchematic = Boolean(
            precision === 3 || feat.properties?.schematic === true
          );
          if (!geometryBasis && typeof feat.properties?.geometryBasis === 'string') {
            geometryBasis = feat.properties.geometryBasis;
          }
          if (
            !knownIssue &&
            Array.isArray(feat.properties?.knownIssues) &&
            typeof feat.properties.knownIssues[0] === 'string'
          ) {
            knownIssue = feat.properties.knownIssues[0];
          }
        }
      }

      // Строгое правило: если у слоя нет геометрии, НЕ рисуем никаких прямоугольников!
      if (!rawGeom || !cached) {
        continue;
      }

      const area = Math.round(computeGeometryArea(rawGeom) * 10) / 10;
      prepared.push({
        index: i,
        layer: l,
        cached,
        precision,
        geometryBasis,
        knownIssue,
        isApproximate,
        isSchematic,
        isHighlighted,
        isDebugSelected,
        area,
      });
    }

    // Сортируем снизу вверх: imperial -> regional -> focus -> подсвеченный слой
    prepared.sort((a, b) => {
      const rankA = (a.isHighlighted ? 10 : 0) + roleRank(a.layer.role ?? 'regional');
      const rankB = (b.isHighlighted ? 10 : 0) + roleRank(b.layer.role ?? 'regional');
      if (rankA !== rankB) return rankA - rankB;
      return b.area - a.area;
    });

    const nFocus = Math.max(
      1,
      prepared.filter((p) => (p.layer.role ?? 'regional') === 'focus').length
    );
    const nRegional = Math.max(
      1,
      prepared.filter((p) => (p.layer.role ?? 'regional') === 'regional').length
    );

    const features: Feature[] = [];

    for (const item of prepared) {
      const {
        index: i,
        layer: l,
        cached,
        precision,
        geometryBasis,
        knownIssue,
        isApproximate,
        isSchematic,
        isHighlighted,
        isDebugSelected,
        area,
      } = item;

      const role: LayerRole = l.role ?? 'regional';
      const layerColor =
        role === 'imperial'
          ? `hsl(${36 + ((i * 19) % 40)}, 17%, 62%)`
          : getLayerColor(eraColor, i, activeLayers.length);
      const borderColor =
        role === 'imperial' && !isHighlighted
          ? '#7B7468'
          : getLayerBorderColor(i, isHighlighted);

      // Приоритет по выделению, роли, площади и точности: меньше = важнее в collision
      const sortKey = computeLabelSortKey(area, precision, isHighlighted, role);
      // При zoom < 4 отображаем только крупные территории (area >= 20)
      const isMajor = area >= 20;

      let baseOpacity: number;
      let highlightOpacity: number;
      if (role === 'focus') {
        const focusNorm = Math.min(0.42, 0.78 / nFocus);
        baseOpacity =
          nFocus === 1
            ? precision === 1
              ? focusNorm
              : precision === 2
              ? Math.min(focusNorm, 0.36)
              : Math.min(focusNorm, 0.3)
            : Math.round(focusNorm * 0.9 * 100) / 100;
        highlightOpacity = 0.56;
      } else if (role === 'regional') {
        const regNorm = Math.min(0.23, 0.48 / nRegional);
        baseOpacity = Math.round(regNorm * 100) / 100;
        highlightOpacity = 0.48;
      } else {
        baseOpacity = 0.12;
        highlightOpacity = 0.4;
      }

      const shortTitle = (l.shortTitle || l.title).toUpperCase();
      const mapLabel = shortTitle;
      const years = `${l.from < 0 ? `${Math.abs(l.from)} до н.э.` : l.from}–${l.to < 0 ? `${Math.abs(l.to)} до н.э.` : l.to} гг.`;

      const commonProps = {
        id: l.id,
        role,
        title: l.title,
        fullTitle: l.title,
        shortTitle,
        mapLabel,
        years,
        note: l.note || '',
        color: layerColor,
        borderColor,
        precision,
        geometryBasis,
        knownIssue,
        baseOpacity,
        highlightOpacity,
        isFallback: false,
        isHighlighted,
        isDebugSelected,
        isSchematic,
        isApproximate,
        area,
        sortKey,
        isMajor,
        layerIndex: i,
      };

      if (cached.type === 'FeatureCollection') {
        for (const f of cached.features) {
          features.push({
            ...f,
            properties: {
              ...f.properties,
              ...commonProps,
            },
          });
        }
      } else if (cached.type === 'Feature') {
        features.push({
          ...cached,
          properties: {
            ...cached.properties,
            ...commonProps,
          },
        });
      }
    }

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [activeLayers, eraColor, highlightedLayerId, debugSelectedLayerId, cacheEntries]);

  // GeoJSON для текстовых подписей государств: скрываем подпись, если полигон на экране уже текста,
  // а размещение и анти-коллизии выполняем средствами MapLibre (variable anchor + sort-key).
  const labelsGeojson = useMemo<FeatureCollection>(() => {
    const labelFeatures: Feature[] = [];
    const map = viewportTick >= 0 ? mapInstance?.getMap() : undefined;

    for (let i = 0; i < activeLayers.length; i++) {
      const l = activeLayers[i];
      const isHighlighted = l.id === highlightedLayerId;
      const cachedEntry = cacheEntries[l.id];
      const cached = cachedEntry?.status === 'loaded' ? cachedEntry.data : null;

      if (!cached) continue;

      const feat =
        cached.type === 'FeatureCollection' && cached.features.length > 0
          ? cached.features[0]
          : cached.type === 'Feature'
          ? cached
          : null;

      if (!feat || !feat.geometry) continue;

      const geom = feat.geometry as { type: string; coordinates: unknown };
      let bestRing: number[][] | null = null;

      if (geom.type === 'Polygon') {
        const rings = geom.coordinates as number[][][];
        if (rings && rings.length > 0) {
          bestRing = rings[0];
        }
      } else if (geom.type === 'MultiPolygon') {
        const polygons = geom.coordinates as number[][][][];
        if (polygons && polygons.length > 0) {
          let maxArea = -1;
          for (const poly of polygons) {
            if (poly && poly.length > 0) {
              const a = computeRingArea(poly[0]);
              if (a > maxArea) {
                maxArea = a;
                bestRing = poly[0];
              }
            }
          }
        }
      }

      if (!bestRing || bestRing.length < 3) continue;

      const shortTitle = (l.shortTitle || l.title).toUpperCase();
      const [lng, lat] = getRingCenter(bestRing);

      // Если полигон на текущем зуме уже оценочной ширины текста — подпись скрывается
      if (map) {
        const [minLng, minLat, maxLng, maxLat] = getRingBbox(bestRing);
        const midLat = (minLat + maxLat) / 2;
        const pLeft = map.project([minLng, midLat]);
        const pRight = map.project([maxLng, midLat]);
        const pixelWidth = Math.abs(pRight.x - pLeft.x);
        const fontSize = isHighlighted ? 13 : 11;
        if (pixelWidth < estimateLabelWidthPx(shortTitle, fontSize)) {
          continue;
        }
      }

      const propPrec = feat.properties?.precision;
      const precision: LayerPrecision =
        propPrec === 1 || propPrec === 2 || propPrec === 3
          ? propPrec
          : cachedEntry?.precision ?? 3;
      const area = Math.round(computeGeometryArea(geom) * 10) / 10;
      const role: LayerRole = l.role ?? 'regional';
      const sortKey = computeLabelSortKey(area, precision, isHighlighted, role);
      const isMajor = area >= 20;

      labelFeatures.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        properties: {
          id: l.id,
          role,
          title: l.title,
          shortTitle,
          mapLabel: shortTitle,
          isMajor,
          isHighlighted,
          sortKey,
        },
      });
    }

    return {
      type: 'FeatureCollection',
      features: labelFeatures,
    };
  }, [activeLayers, highlightedLayerId, cacheEntries, mapInstance, viewportTick]);

  return (
    <>
      {/* 1. Полигоны заливки, штриховки и 3-уровневых контуров точности */}
      <Source id="territories-source" type="geojson" data={geojson}>
        {/* Заливка фокусного государства: нормирована как min(0.45, 0.8 / N) */}
        <Layer
          id="territories-fill"
          type="fill"
          paint={{
            'fill-color': ['get', 'color'],
            'fill-opacity': [
              'case',
              ['==', ['get', 'isHighlighted'], true],
              ['coalesce', ['get', 'highlightOpacity'], 0.58],
              ['coalesce', ['get', 'baseOpacity'], 0.35],
            ],
            'fill-opacity-transition': { duration: 500, delay: 0 },
          }}
        />

        {/* Диагональная штриховка поверх схематичных фокусных и региональных слоёв (без имперских фонов) */}
        <Layer
          id="territories-hatch"
          type="fill"
          filter={['all', ['==', ['get', 'precision'], 3], ['!=', ['get', 'role'], 'imperial']]}
          paint={{
            'fill-pattern': HATCH_PATTERN_ID,
            'fill-opacity': [
              'case',
              ['==', ['get', 'isHighlighted'], true],
              0.65,
              0.45,
            ],
          }}
        />

        {/* Контур точности 1: сплошной */}
        <Layer
          id="territories-line-exact"
          type="line"
          filter={['==', ['get', 'precision'], 1]}
          paint={{
            'line-color': ['get', 'borderColor'],
            'line-width': [
              'case',
              ['==', ['get', 'isHighlighted'], true],
              3.8,
              2.5,
            ],
            'line-opacity': 0.95,
            'line-opacity-transition': { duration: 500, delay: 0 },
          }}
        />

        {/* Контур точности 2: средний пунктир (ориентировочно по совр. адм.-1 областям) */}
        <Layer
          id="territories-line-approx"
          type="line"
          filter={['==', ['get', 'precision'], 2]}
          paint={{
            'line-color': ['get', 'borderColor'],
            'line-dasharray': [5, 3],
            'line-width': [
              'case',
              ['==', ['get', 'isHighlighted'], true],
              3.4,
              2.2,
            ],
            'line-opacity': 0.85,
            'line-opacity-transition': { duration: 500, delay: 0 },
          }}
        />

        {/* Контур точности 3: частый пунктир (имперский фон — тоньше и мягче) */}
        <Layer
          id="territories-line-schematic"
          type="line"
          filter={['==', ['get', 'precision'], 3]}
          paint={{
            'line-color': ['get', 'borderColor'],
            'line-dasharray': [2, 3],
            'line-width': [
              'case',
              ['==', ['get', 'isHighlighted'], true],
              3.0,
              ['==', ['get', 'role'], 'imperial'],
              1.3,
              1.9,
            ],
            'line-opacity': [
              'case',
              ['==', ['get', 'isHighlighted'], true],
              0.92,
              ['==', ['get', 'role'], 'imperial'],
              0.45,
              0.78,
            ],
            'line-opacity-transition': { duration: 500, delay: 0 },
          }}
        />

        {/* Красная обводка выбранного слоя в режиме отладки ?debug=layers */}
        <Layer
          id="territories-debug-selected-line"
          type="line"
          paint={{
            'line-color': MAP_THEME_COLORS.debug,
            'line-width': 4.5,
            'line-opacity': [
              'case',
              ['==', ['get', 'isDebugSelected'], true],
              1.0,
              0.0,
            ],
          }}
        />
      </Source>

      {/* 2. Строго единичные подписи государств со средствами анти-коллизий MapLibre */}
      {!hideTextLabels && (
        <Source id="territories-labels-source" type="geojson" data={labelsGeojson}>
          <Layer
            id="territories-labels"
            type="symbol"
            layout={{
              'text-field': ['get', 'mapLabel'],
              'text-font': ['Noto Sans Bold'],
              'text-size': ['case', ['==', ['get', 'isHighlighted'], true], 13, 11],
              'text-transform': 'uppercase',
              'text-letter-spacing': 0.08,
              'text-max-width': 12,
              'text-padding': 8,
              'text-variable-anchor': ['center', 'top', 'bottom', 'left', 'right'],
              'text-radial-offset': 1.1,
              'text-justify': 'auto',
              'symbol-avoid-edges': true,
              'text-allow-overlap': false,
              'text-ignore-placement': false,
              'symbol-sort-key': ['coalesce', ['get', 'sortKey'], 20000000],
            }}
            paint={{
              'text-color': MAP_THEME_COLORS.ink,
              'text-halo-color': 'rgba(255, 255, 255, 0.98)',
              'text-halo-width': 3.0,
              'text-halo-blur': 1.0,
              'text-opacity': [
                'case',
                ['==', ['get', 'role'], 'imperial'],
                0.62,
                0.95,
              ],
            }}
          />
        </Source>
      )}

      {/* Всплывающая подсказка с полным названием, эпохой и примечаниями при наведении */}
      {hoveredTerritory && (
        <Popup
          longitude={hoveredTerritory.lng}
          latitude={hoveredTerritory.lat}
          closeButton={false}
          closeOnClick={false}
          anchor="bottom"
          offset={14}
        >
          <div className="pointer-events-none select-none px-3 py-2 bg-white/98 backdrop-blur-md rounded-xl shadow-xl border border-black/10 max-w-xs text-center">
            <div className="flex items-center justify-between gap-2 border-b border-black/5 pb-1 mb-1">
              <span className="text-[10px] uppercase tracking-wider text-muted-soft font-semibold">
                Историческая территория
              </span>
              <span className="text-[10px] font-mono text-muted bg-paper px-1.5 py-0.5 rounded border border-black/5">
                {hoveredTerritory.years}
              </span>
            </div>
            <div className="text-xs font-bold text-ink-soft leading-snug">
              {hoveredTerritory.fullTitle}
            </div>
            <div className="mt-1 flex justify-center">
              <span
                className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${
                  hoveredTerritory.precision === 1
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : hoveredTerritory.precision === 2
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-stone-100 text-muted-strong border-black/15'
                }`}
              >
                {hoveredTerritory.precision === 1
                  ? 'Точность 1 · Близкий контур'
                  : hoveredTerritory.precision === 2
                  ? 'Точность 2 · По совр. адм.-1 областям'
                  : 'Точность 3 · Схематичная область'}
              </span>
            </div>
            {hoveredTerritory.note && (
              <div className="text-[10.5px] text-muted mt-1 border-t border-black/5 pt-1 text-left">
                {hoveredTerritory.note}
              </div>
            )}
            {hoveredTerritory.geometryBasis && (
              <div className="text-[9.5px] text-muted-soft mt-1 text-left leading-snug">
                {hoveredTerritory.geometryBasis}
              </div>
            )}
            {hoveredTerritory.knownIssue && (
              <div className="text-[9.5px] text-amber-900 bg-amber-50/80 border border-amber-200 rounded px-1.5 py-1 mt-1 text-left leading-snug">
                ⚠️ {hoveredTerritory.knownIssue}
              </div>
            )}
            <div className="mt-1.5 pt-1 text-[9px] text-accent font-medium border-t border-black/5">
              {hoveredTerritory.id === highlightedLayerId ? '✓ Слой подсвечен' : 'Кликните для подсветки границ'}
            </div>
          </div>
        </Popup>
      )}
    </>
  );
}

/**
 * Невидимый symbol-слой на координатах активных событий текущего года:
 * рендерится последним, чтобы MapLibre резервировал место под пины событий раньше подписей.
 */
export function EventsCollisionGuard() {
  const year = useStore((s) => s.year);
  const selectedCategories = useStore((s) => s.selectedCategories);

  const eventsCollisionGeojson = useMemo<FeatureCollection>(() => {
    const activeEventsList =
      selectedCategories.length === 0
        ? eventsForYear(year)
        : eventsForYear(year).filter((ev) => selectedCategories.includes(ev.category));
    return {
      type: 'FeatureCollection',
      features: activeEventsList.map((ev) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [ev.coords[1], ev.coords[0]],
        },
        properties: { id: ev.id },
      })),
    };
  }, [year, selectedCategories]);

  return (
    <Source id="events-collision-source" type="geojson" data={eventsCollisionGeojson}>
      <Layer
        id="events-collision-guard"
        type="symbol"
        layout={{
          'text-field': 'M',
          'text-font': ['Noto Sans Bold'],
          'text-size': 22,
          'text-padding': 14,
          'text-allow-overlap': true,
          'text-ignore-placement': false,
        }}
        paint={{
          'text-opacity': 0,
          'text-halo-width': 0,
        }}
      />
    </Source>
  );
}
