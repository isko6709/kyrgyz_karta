import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Source, Layer, Popup, useMap } from 'react-map-gl/maplibre';
import type {
  FilterSpecification,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapStyleImageMissingEvent,
} from 'maplibre-gl';
import type { FeatureCollection, Point } from 'geojson';
import { useStore } from '../store';
import { CERTAINTY_CONFIG } from '../lib/categories';
import { MAP_THEME_COLORS, PLACE_INTERACTIVE_LAYERS } from '../lib/theme';
import { CertaintyIcon, CloseIcon, CompassIcon, LandmarkIcon, MapPinIcon } from './Icons';
import type { Certainty } from '../types';

const DIAMOND_ICON_ID = 'place-diamond';
const EMPTY_PLACES: FeatureCollection = { type: 'FeatureCollection', features: [] };

type PlaceKind = 'capital' | 'city' | 'monument';

interface PlaceFeatureProps {
  id: string;
  name: string;
  kind: PlaceKind;
  from: number;
  to: number;
  certainty: Certainty;
  zoomMin: number;
  note?: string;
}

interface SelectedPlace extends PlaceFeatureProps {
  lng: number;
  lat: number;
}

let cachedPlaces: FeatureCollection | null = null;
let placesPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribePlaces(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getPlacesSnapshot(): FeatureCollection {
  return cachedPlaces ?? EMPTY_PLACES;
}

function ensurePlacesLoaded(): void {
  if (cachedPlaces || placesPromise) return;
  placesPromise = fetch('/data/places.geojson')
    .then((r) => (r.ok ? (r.json() as Promise<FeatureCollection>) : EMPTY_PLACES))
    .then((data) => {
      cachedPlaces = data && data.type === 'FeatureCollection' ? data : EMPTY_PLACES;
      for (const l of listeners) l();
    })
    .catch(() => {
      cachedPlaces = EMPTY_PLACES;
      for (const l of listeners) l();
    });
}

function createDiamondImage(): ImageData | null {
  if (typeof document === 'undefined') return null;
  const size = 18;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const mid = size / 2;
  const r = 6.2;
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(mid, mid - r);
  ctx.lineTo(mid + r, mid);
  ctx.lineTo(mid, mid + r);
  ctx.lineTo(mid - r, mid);
  ctx.closePath();
  ctx.fillStyle = MAP_THEME_COLORS.planned;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = MAP_THEME_COLORS.card;
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

function ensureDiamondIcon(map: MapLibreMap) {
  try {
    if (map.hasImage(DIAMOND_ICON_ID)) return;
    const img = createDiamondImage();
    if (img) {
      map.addImage(DIAMOND_ICON_ID, img, { pixelRatio: 1 });
    }
  } catch {
    // Повторим при styledata / styleimagemissing
  }
}

function formatPlaceYears(from: number, to: number): string {
  const f = from < 0 ? `${Math.abs(from)} до н.э.` : `${from}`;
  const t = to < 0 ? `${Math.abs(to)} до н.э.` : `${to}`;
  return `${f}–${t} гг.`;
}

function getKindLabel(kind: PlaceKind): string {
  if (kind === 'capital') return 'Столица / ставка';
  if (kind === 'monument') return 'Памятник / городище';
  return 'Город';
}

function PlaceKindIcon({ kind, className = 'w-3 h-3' }: { kind: PlaceKind; className?: string }) {
  if (kind === 'capital') return <LandmarkIcon className={className} />;
  if (kind === 'monument') return <CompassIcon className={className} />;
  return <MapPinIcon className={className} />;
}

export function PlacesLayer({ hideTextLabels = false }: { hideTextLabels?: boolean }) {
  const { current: mapInstance } = useMap();
  const year = useStore((s) => s.year);
  const allPlaces = useSyncExternalStore(subscribePlaces, getPlacesSnapshot, getPlacesSnapshot);
  const [selectedPlace, setSelectedPlace] = useState<SelectedPlace | null>(null);

  useEffect(() => {
    ensurePlacesLoaded();
  }, []);

  const visiblePlacesGeojson = useMemo<FeatureCollection>(() => {
    const filtered = allPlaces.features.filter((f) => {
      const props = f.properties as Partial<PlaceFeatureProps> | null;
      if (!props || typeof props.from !== 'number' || typeof props.to !== 'number') {
        return false;
      }
      return props.from <= year && year <= props.to;
    });
    return { type: 'FeatureCollection', features: filtered };
  }, [allPlaces, year]);

  const activeSelectedPlace =
    selectedPlace && selectedPlace.from <= year && year <= selectedPlace.to
      ? selectedPlace
      : null;

  useEffect(() => {
    if (!mapInstance) return;
    const map = mapInstance.getMap();

    const handleMissingImage = (e: MapStyleImageMissingEvent) => {
      if (e.id === DIAMOND_ICON_ID) ensureDiamondIcon(map);
    };
    const handleStyleData = () => ensureDiamondIcon(map);

    ensureDiamondIcon(map);
    map.on('styleimagemissing', handleMissingImage);
    map.on('styledata', handleStyleData);
    map.on('load', handleStyleData);

    return () => {
      map.off('styleimagemissing', handleMissingImage);
      map.off('styledata', handleStyleData);
      map.off('load', handleStyleData);
    };
  }, [mapInstance]);

  useEffect(() => {
    if (!mapInstance) return;
    const map = mapInstance.getMap();

    const getPlaceHit = (e: MapLayerMouseEvent) => {
      const activeIds = PLACE_INTERACTIVE_LAYERS.filter((id) => Boolean(map.getLayer(id)));
      if (activeIds.length === 0) return null;
      const hits = map.queryRenderedFeatures(e.point, { layers: activeIds });
      return hits[0] ?? null;
    };

    const handleClick = (e: MapLayerMouseEvent) => {
      const origTarget = e.originalEvent.target as HTMLElement | null;
      if (origTarget?.closest('.maplibregl-marker, .maplibregl-popup, button')) return;

      const hit = getPlaceHit(e);
      if (!hit) {
        setSelectedPlace(null);
        return;
      }

      const props = hit.properties ?? {};
      const coords =
        hit.geometry.type === 'Point'
          ? (hit.geometry as Point).coordinates
          : [e.lngLat.lng, e.lngLat.lat];

      const rawCert = props.certainty;
      const certainty: Certainty =
        rawCert === 'high' || rawCert === 'medium' || rawCert === 'debated'
          ? rawCert
          : 'medium';
      const rawKind = props.kind;
      const kind: PlaceKind =
        rawKind === 'capital' || rawKind === 'monument' || rawKind === 'city'
          ? rawKind
          : 'city';

      setSelectedPlace({
        id: String(props.id ?? props.name ?? 'place'),
        name: String(props.name ?? ''),
        kind,
        from: Number(props.from ?? year),
        to: Number(props.to ?? year),
        certainty,
        zoomMin: Number(props.zoomMin ?? 4),
        note: typeof props.note === 'string' && props.note ? props.note : undefined,
        lng: Number(coords[0]),
        lat: Number(coords[1]),
      });
    };

    const handleMouseMove = (e: MapLayerMouseEvent) => {
      const hit = getPlaceHit(e);
      if (hit) {
        map.getCanvas().style.cursor = 'pointer';
      }
    };

    map.on('click', handleClick);
    map.on('mousemove', handleMouseMove);
    return () => {
      map.off('click', handleClick);
      map.off('mousemove', handleMouseMove);
    };
  }, [mapInstance, year]);

  useEffect(() => {
    if (!activeSelectedPlace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPlace(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSelectedPlace]);

  const zoomFilter: FilterSpecification = [
    '>=',
    ['zoom'],
    ['coalesce', ['get', 'zoomMin'], 4],
  ];

  return (
    <>
      <Source id="places-source" type="geojson" data={visiblePlacesGeojson}>
        {/* Города — аккуратные кружки */}
        <Layer
          id="places-city"
          type="circle"
          filter={['all', ['==', ['get', 'kind'], 'city'], zoomFilter]}
          paint={{
            'circle-radius': 4,
            'circle-color': MAP_THEME_COLORS.card,
            'circle-stroke-color': MAP_THEME_COLORS.inkSoft,
            'circle-stroke-width': 1.6,
            'circle-opacity': 0.95,
          }}
        />

        {/* Столицы / ставки — крупнее, с акцентной заливкой и светлой обводкой */}
        <Layer
          id="places-capital"
          type="circle"
          filter={['all', ['==', ['get', 'kind'], 'capital'], zoomFilter]}
          paint={{
            'circle-radius': 6,
            'circle-color': MAP_THEME_COLORS.accent,
            'circle-stroke-color': MAP_THEME_COLORS.card,
            'circle-stroke-width': 2.2,
            'circle-opacity': 0.98,
          }}
        />

        {/* Памятники / городища — ромб */}
        <Layer
          id="places-monument"
          type="symbol"
          filter={['all', ['==', ['get', 'kind'], 'monument'], zoomFilter]}
          layout={{
            'icon-image': DIAMOND_ICON_ID,
            'icon-size': 0.9,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          }}
        />

        {/* Подписи городов, столиц и памятников с защитой от коллизий */}
        {!hideTextLabels && (
          <Layer
            id="places-labels"
            type="symbol"
            filter={zoomFilter}
            layout={{
              'text-field': ['get', 'name'],
              'text-font': ['Noto Sans Bold'],
              'text-size': ['case', ['==', ['get', 'kind'], 'capital'], 11, 10],
              'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
              'text-radial-offset': ['case', ['==', ['get', 'kind'], 'capital'], 0.95, 0.75],
              'text-justify': 'auto',
              'text-padding': 4,
              'text-allow-overlap': false,
              'text-ignore-placement': false,
              'symbol-sort-key': [
                'case',
                ['==', ['get', 'kind'], 'capital'],
                100,
                ['==', ['get', 'kind'], 'monument'],
                200,
                300,
              ],
            }}
            paint={{
              'text-color': MAP_THEME_COLORS.inkSoft,
              'text-halo-color': 'rgba(253, 251, 247, 0.95)',
              'text-halo-width': 2.2,
              'text-halo-blur': 0.6,
            }}
          />
        )}
      </Source>

      {/* Поповер при клике по городу, столице или памятнику */}
      {activeSelectedPlace && (() => {
        const cert = CERTAINTY_CONFIG[activeSelectedPlace.certainty] ?? CERTAINTY_CONFIG.medium;
        const kindLabel = getKindLabel(activeSelectedPlace.kind);
        return (
          <Popup
            longitude={activeSelectedPlace.lng}
            latitude={activeSelectedPlace.lat}
            closeButton={false}
            closeOnClick={false}
            onClose={() => setSelectedPlace(null)}
            anchor="bottom"
            offset={12}
          >
            <div className="p-3 bg-card/98 backdrop-blur-md rounded-2xl shadow-xl border border-black/10 max-w-[265px] text-left select-none animate-fade-in">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-black/[0.05] text-ink-soft">
                  <PlaceKindIcon kind={activeSelectedPlace.kind} className="w-3 h-3 text-accent" />
                  <span>{kindLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPlace(null)}
                  aria-label="Закрыть карточку места"
                  className="cursor-pointer w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-black/5 shrink-0 transition-colors"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <h3 className="font-serif font-bold text-sm text-ink leading-snug">
                {activeSelectedPlace.name}
              </h3>

              <div className="mt-1.5 flex items-center justify-between gap-1.5 flex-wrap">
                <span className="text-[10.5px] font-mono tabular-nums text-accent font-semibold">
                  {formatPlaceYears(activeSelectedPlace.from, activeSelectedPlace.to)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold border ${cert.bgClass} ${cert.textClass} ${cert.borderClass}`}
                  title={cert.tooltip}
                >
                  <CertaintyIcon certainty={activeSelectedPlace.certainty} className="w-3 h-3" />
                  <span>{cert.label}</span>
                </span>
              </div>

              {activeSelectedPlace.note && (
                <p className="mt-2 pt-1.5 border-t border-black/8 text-[11px] text-ink-muted leading-snug">
                  {activeSelectedPlace.note}
                </p>
              )}
            </div>
          </Popup>
        );
      })()}
    </>
  );
}
