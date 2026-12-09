import { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import Map, { NavigationControl, Marker, Popup, type MapRef } from 'react-map-gl/maplibre';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useReducedMotion } from 'framer-motion';
import { useStore } from '../store';
import {
  campaignForEvent,
  events,
  eventsForYear,
  layers,
  layersForYear,
  rulersForYear,
} from '../lib/data';
import { CATEGORY_CONFIG, CERTAINTY_CONFIG } from './EventCard';
import { getEventPointType } from '../lib/eventPoints';
import { TerritoryLayers, EventsCollisionGuard } from './TerritoryLayers';
import { CampaignRoutesLayer } from './CampaignRoutesLayer';
import { CampaignStagePin } from './CampaignPins';
import { NeighborsLayer } from './NeighborsLayer';
import { PlacesLayer } from './PlacesLayer';
import { MAP_THEME_COLORS, PLACE_INTERACTIVE_LAYERS } from '../lib/theme';
import {
  AlertTriangleIcon,
  CertaintyIcon,
  CloseIcon,
  CompassIcon,
  CrosshairIcon,
  LayersIcon,
  MapPinIcon,
  ScrollTextIcon,
} from './Icons';
import type { CampaignRoute, LayerPrecision } from '../types';

interface OverlapLayerOption {
  id: string;
  title: string;
  years: string;
  precision: LayerPrecision;
  color: string;
}

interface OverlapMenuState {
  lng: number;
  lat: number;
  year: number;
  items: OverlapLayerOption[];
}

function precisionBadgeLabel(precision: LayerPrecision): { text: string; cls: string } {
  if (precision === 1) {
    return { text: 'Точный', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (precision === 2) {
    return { text: 'Адм.-1', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { text: 'Схемат.', cls: 'bg-stone-100 text-muted-strong border-black/15' };
}

// Настройка Web Worker для MapLibre GL JS v5+ в среде Vite/SPA
maplibregl.setWorkerUrl(maplibreWorkerUrl);

// Координаты центра Кыргызстана для фолбэк-центрирования [lng, lat]
const KYRGYZSTAN_CENTER = {
  longitude: 74.7661,
  latitude: 41.2044,
  zoom: 5.2,
};

// Стартовый фокус на 840 г.: охватывает Саманидов, Тянь-Шань и Енисей–Орхон без обрезки краёв
const INITIAL_VIEW = {
  longitude: 83.5,
  latitude: 45.5,
  zoom: 4.1,
};

const INITIAL_VIEW_MOBILE = {
  longitude: 84.5,
  latitude: 45.5,
  zoom: 2.9,
};

// Путь к нашей локальной светлой исторической подложке (суша #EFE8D8, вода #DCE8EE, без современных подписей)
const HISTORICAL_STYLE = '/data/base/style.json';
// Автономный контурный фолбэк-стиль без внешних сетевых источников (используется при сбое подложки)
const FALLBACK_STYLE = '/data/base/style-fallback.json';

const BOUNDARY_LAYERS = ['boundary_2', 'boundary_3', 'boundary_disputed'];

export interface MapViewProps {
  className?: string;
  onMapLoad?: (map: MapRef) => void;
}

export function MapView({ className, onMapLoad }: MapViewProps) {
  const mapRef = useRef<MapRef>(null);
  const isLoadedRef = useRef(false);
  const prevSelectedIdRef = useRef<number | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const {
    year,
    selectedEventId,
    selectEvent,
    selectedCategories,
    showModernBorders,
    showCampaigns,
    highlightedLayerId,
    setHighlightedLayerId,
    setActiveLayerInfoId,
    setSelectedRulerId,
    leftPanelOpen,
    rightPanelOpen,
    setRightPanelOpen,
    targetFlyTo,
  } = useStore();
  const [mapMounted, setMapMounted] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [usingFallbackStyle, setUsingFallbackStyle] = useState(false);
  const [fallbackToastDismissed, setFallbackToastDismissed] = useState(false);
  const [mapError, setMapError] = useState(false);
  // Ключ ре-маунта карты: увеличивается при «Повторить загрузку» после ошибки
  const [mapRetryCount, setMapRetryCount] = useState(0);
  const [overlapMenu, setOverlapMenu] = useState<OverlapMenuState | null>(null);
  const [overlapActiveIndex, setOverlapActiveIndex] = useState(0);
  const overlapMenuRef = useRef<HTMLDivElement>(null);
  const activeOverlapMenu = overlapMenu && overlapMenu.year === year ? overlapMenu : null;
  const [isMobileScreen, setIsMobileScreen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobileScreen(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Отложенный монтаж WebGL MapLibre до освобождения основного потока (предотвращает тяжёлую синхронную блокировку в Suspense commit)
  useEffect(() => {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const idleId = (
        window as unknown as {
          requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number;
          cancelIdleCallback: (id: number) => void;
        }
      ).requestIdleCallback(() => setMapMounted(true), { timeout: 150 });

      return () => {
        if ('cancelIdleCallback' in window) {
          (
            window as unknown as { cancelIdleCallback: (id: number) => void }
          ).cancelIdleCallback(idleId);
        }
      };
    } else {
      const timer = setTimeout(() => setMapMounted(true), 30);
      return () => clearTimeout(timer);
    }
  }, []);

  // Синхронизация видимости современных границ
  const applyBorderVisibility = useCallback(
    (visible: boolean) => {
      const map = mapRef.current?.getMap();
      if (!map) return;
      const targetVisibility = visible ? 'visible' : 'none';

      for (const layerId of BOUNDARY_LAYERS) {
        if (map.getLayer(layerId)) {
          map.setLayoutProperty(layerId, 'visibility', targetVisibility);
        }
      }
    },
    []
  );

  useEffect(() => {
    applyBorderVisibility(showModernBorders);
  }, [showModernBorders, applyBorderVisibility]);

  const dynamicMapPadding = useMemo(
    () =>
      isMobileScreen
        ? { top: 72, bottom: 176, left: 16, right: 16 }
        : {
            top: 108,
            bottom: 108,
            left: leftPanelOpen ? 328 : 300,
            right: rightPanelOpen ? 364 : 48,
          },
    [isMobileScreen, leftPanelOpen, rightPanelOpen]
  );

  const fitCampaignBounds = useCallback(
    (route: CampaignRoute, maxZoom = 5.3, duration = 1200) => {
      const map = mapRef.current?.getMap();
      if (!map) return;

      const coords: [number, number][] = route.waypoints.map(([lat, lng]) => [lng, lat]);
      if (route.secondaryBranch) {
        for (const [lat, lng] of route.secondaryBranch.waypoints) {
          coords.push([lng, lat]);
        }
      }
      if (coords.length === 0) return;

      let minLng = Infinity;
      let minLat = Infinity;
      let maxLng = -Infinity;
      let maxLat = -Infinity;
      for (const [lng, lat] of coords) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }

      map.fitBounds(
        [
          [minLng, minLat],
          [maxLng, maxLat],
        ],
        {
          padding: dynamicMapPadding,
          maxZoom,
          duration: shouldReduceMotion ? 0 : duration,
          essential: true,
        }
      );
    },
    [dynamicMapPadding, shouldReduceMotion]
  );

  // Плавный полёт (flyTo / fitBounds) при выборе события или снятии выбора с учётом prefers-reduced-motion
  useEffect(() => {
    if (!isLoadedRef.current || !mapRef.current) return;
    const map = mapRef.current.getMap();
    if (!map) return;

    const animDuration = shouldReduceMotion ? 0 : 1400;

    if (selectedEventId !== null) {
      const ev = events.find((e) => e.id === selectedEventId);
      if (ev) {
        const route = showCampaigns ? campaignForEvent(ev.id) : undefined;
        if (route && !route.ambient) {
          fitCampaignBounds(route, Math.min(ev.zoom ?? 5.3, 5.3), animDuration);
        } else {
          // [lat, lng] -> [lng, lat] для MapLibre
          map.flyTo({
            center: [ev.coords[1], ev.coords[0]],
            zoom: ev.zoom ?? 7,
            padding: dynamicMapPadding,
            duration: animDuration,
            essential: true,
          });
        }
      }
    } else if (prevSelectedIdRef.current !== null) {
      // Возврат к общему виду при снятии выбора
      map.flyTo({
        center: [KYRGYZSTAN_CENTER.longitude, KYRGYZSTAN_CENTER.latitude],
        zoom: KYRGYZSTAN_CENTER.zoom,
        padding: dynamicMapPadding,
        duration: animDuration,
        essential: true,
      });
    }

    prevSelectedIdRef.current = selectedEventId;
  }, [selectedEventId, showCampaigns, shouldReduceMotion, dynamicMapPadding, fitCampaignBounds]);

  // Плавный полёт (flyTo) по явному запросу (поиск, клик по региону и т.д.)
  useEffect(() => {
    if (!isLoadedRef.current || !mapRef.current || !targetFlyTo) return;
    const map = mapRef.current.getMap();
    if (!map) return;

    const animDuration = shouldReduceMotion ? 0 : (targetFlyTo.duration ?? 1400);

    map.flyTo({
      center: targetFlyTo.center,
      zoom: targetFlyTo.zoom ?? 7,
      padding: dynamicMapPadding,
      duration: animDuration,
      essential: true,
    });
  }, [targetFlyTo, shouldReduceMotion, dynamicMapPadding]);

  const handleRecenter = useCallback(() => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const animDuration = shouldReduceMotion ? 0 : 900;
    const activeYearLayers = layersForYear(year);
    const rulerLayerIds = new Set(rulersForYear(year).map((r) => r.layer).filter(Boolean));
    const roleRank = (r?: string) => (r === 'focus' ? 2 : r === 'regional' ? 1 : 0);
    const prioritized = [...activeYearLayers].sort((a, b) => {
      const roleDiff = roleRank(b.role ?? 'regional') - roleRank(a.role ?? 'regional');
      if (roleDiff !== 0) return roleDiff;
      const aR = rulerLayerIds.has(a.id) ? 1 : 0;
      const bR = rulerLayerIds.has(b.id) ? 1 : 0;
      if (aR !== bR) return bR - aR;
      return b.from - a.from;
    });

    const targetLayerId = highlightedLayerId ?? prioritized[0]?.id ?? null;
    const targetLayer = targetLayerId
      ? layers.find((l) => l.id === targetLayerId)
      : null;

    if (targetLayer?.bbox) {
      const [w, s, e, n] = targetLayer.bbox;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        {
          padding: dynamicMapPadding,
          maxZoom: 6.5,
          duration: animDuration,
          essential: true,
        }
      );
      return;
    }

    map.flyTo({
      center: [KYRGYZSTAN_CENTER.longitude, KYRGYZSTAN_CENTER.latitude],
      zoom: KYRGYZSTAN_CENTER.zoom,
      padding: dynamicMapPadding,
      duration: animDuration,
      essential: true,
    });
  }, [highlightedLayerId, year, dynamicMapPadding, shouldReduceMotion]);

  // Список активных событий для отображения маркеров (с учётом фильтра категорий)
  const activeEvents = useMemo(() => {
    const base = eventsForYear(year);
    const list =
      selectedCategories.length === 0
        ? base
        : base.filter((e) => selectedCategories.includes(e.category));
    // Если есть выбранное событие, которого нет в точном списке года, добавляем его при совпадении фильтра
    if (selectedEventId !== null && !list.some((e) => e.id === selectedEventId)) {
      const selected = events.find((e) => e.id === selectedEventId);
      if (
        selected &&
        (selectedCategories.length === 0 || selectedCategories.includes(selected.category))
      ) {
        list.push(selected);
      }
    }
    return list;
  }, [year, selectedEventId, selectedCategories]);

  // Данные выбранного события для детального информационного попапа
  const selectedEvent = useMemo(
    () => (selectedEventId !== null ? events.find((e) => e.id === selectedEventId) ?? null : null),
    [selectedEventId]
  );
  const selectedEventLinkedLayer = useMemo(
    () => (selectedEvent?.layer ? layers.find((l) => l.id === selectedEvent.layer) ?? null : null),
    [selectedEvent]
  );
  const selectedEventPointType = useMemo(
    () => (selectedEvent ? getEventPointType(selectedEvent) : null),
    [selectedEvent]
  );

  const selectOverlapLayer = useCallback(
    (layerId: string) => {
      setHighlightedLayerId(layerId);
      setActiveLayerInfoId(layerId);
      setSelectedRulerId(null);
      if (selectedEventId !== null) selectEvent(null);
      setOverlapMenu(null);
    },
    [selectedEventId, selectEvent, setActiveLayerInfoId, setHighlightedLayerId, setSelectedRulerId]
  );

  useEffect(() => {
    if (!activeOverlapMenu) return;
    const raf = requestAnimationFrame(() => {
      overlapMenuRef.current?.focus({ preventScroll: true });
    });
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOverlapMenu(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [activeOverlapMenu]);

  // Повторная попытка загрузки полной карты (с базовой подложкой)
  const handleMapRetry = () => {
    isLoadedRef.current = false;
    setMapLoaded(false);
    setUsingFallbackStyle(false);
    setFallbackToastDismissed(false);
    setMapError(false);
    setMapRetryCount((c) => c + 1);
  };

  return (
    <div
      data-map-loaded={mapLoaded ? 'true' : 'false'}
      className={`relative w-full h-full overflow-hidden bg-paper ${className ?? ''}`}
    >
      {mapMounted && mapError && (
        <div
          role="alert"
          className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-land"
        >
          <div className="max-w-sm w-full atlas-dock rounded-2xl p-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-amber-50 border border-amber-200 text-amber-700 mx-auto flex items-center justify-center">
              <AlertTriangleIcon className="w-5 h-5" />
            </div>
            <h3 className="font-serif font-bold text-ink text-sm">
              Не удалось загрузить историческую карту
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              Не удалось инициализировать карту — проверьте поддержку WebGL в браузере,
              доступность скриптов и локальных файлов стиля, а также подключение к сети.
            </p>
            <button
              type="button"
              onClick={handleMapRetry}
              className="cursor-pointer min-h-[44px] px-4 rounded-xl bg-accent text-white hover:bg-accent-strong active:bg-accent-deep text-xs font-semibold shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-soft"
            >
              Повторить загрузку
            </button>
          </div>
        </div>
      )}
      {mapMounted && !mapError && (
        <Map
        key={`${mapRetryCount}-${usingFallbackStyle ? 'fb' : 'ofm'}`}
        ref={mapRef}
        mapLib={maplibregl}
        initialViewState={isMobileScreen ? INITIAL_VIEW_MOBILE : INITIAL_VIEW}
        mapStyle={usingFallbackStyle ? FALLBACK_STYLE : HISTORICAL_STYLE}
        style={{ width: '100%', height: '100%', backgroundColor: 'var(--color-paper)' }}
        attributionControl={{ compact: true }}
        minZoom={2}
        maxZoom={18}
        onError={(e) => {
          console.error('MAPLIBRE MAP ERROR:', e);
          if (!usingFallbackStyle) {
            // Однократное переключение на локальный автономный стиль без повторных циклов
            isLoadedRef.current = false;
            setMapLoaded(false);
            setUsingFallbackStyle(true);
            setFallbackToastDismissed(false);
            return;
          }
          setMapError(true);
        }}
        onClick={(e) => {
          const map = mapRef.current?.getMap();
          if (!map) return;

          // Приоритет кликов по маркерам событий, открытым поповерам и историческим местам
          const origTarget = e.originalEvent.target as HTMLElement | null;
          if (origTarget?.closest('.maplibregl-marker, .maplibregl-popup, button')) {
            return;
          }

          const placeLayers = PLACE_INTERACTIVE_LAYERS.filter((id) => Boolean(map.getLayer(id)));
          if (
            placeLayers.length > 0 &&
            map.queryRenderedFeatures(e.point, { layers: placeLayers }).length > 0
          ) {
            setOverlapMenu(null);
            return;
          }

          // 1. Собираем все фокусные слои территорий в точке клика
          const fillLayerIds = ['territories-fill', 'territories-labels'].filter((id) =>
            Boolean(map.getLayer(id))
          );
          if (fillLayerIds.length > 0) {
            const fillOnly = map.getLayer('territories-fill')
              ? map.queryRenderedFeatures(e.point, { layers: ['territories-fill'] })
              : [];
            const rendered =
              fillOnly.length > 0
                ? fillOnly
                : map.queryRenderedFeatures(e.point, { layers: fillLayerIds });

            const seen = new Set<string>();
            const uniqueItems: OverlapLayerOption[] = [];

            for (const feat of rendered) {
              const id = feat.properties?.id as string | undefined;
              if (!id || seen.has(id)) continue;
              seen.add(id);

              const layerMeta = layers.find((l) => l.id === id);
              const rawPrec = Number(feat.properties?.precision);
              const precision: LayerPrecision =
                rawPrec === 1 || rawPrec === 2 || rawPrec === 3 ? rawPrec : 3;
              const title =
                (feat.properties?.fullTitle as string) ||
                (feat.properties?.title as string) ||
                layerMeta?.title ||
                id;
              const years =
                (feat.properties?.years as string) ||
                (layerMeta ? `${layerMeta.from}–${layerMeta.to} гг.` : '');
              const color = (feat.properties?.color as string) || MAP_THEME_COLORS.teal;

              uniqueItems.push({ id, title, years, precision, color });
            }

            if (uniqueItems.length > 1) {
              setOverlapActiveIndex(0);
              setOverlapMenu({
                lng: e.lngLat.lng,
                lat: e.lngLat.lat,
                year,
                items: uniqueItems,
              });
              return;
            }

            if (uniqueItems.length === 1) {
              const clickedId = uniqueItems[0].id;
              setOverlapMenu(null);
              setHighlightedLayerId(clickedId === highlightedLayerId ? null : clickedId);
              return;
            }
          }

          // 2. Клик по фону карты снимает выбор меню/события и подсветку слоя
          setOverlapMenu(null);
          if (origTarget?.tagName === 'CANVAS') {
            if (selectedEventId !== null) selectEvent(null);
            if (highlightedLayerId !== null) setHighlightedLayerId(null);
          }
        }}
        onLoad={() => {
          isLoadedRef.current = true;
          setMapLoaded(true);
          applyBorderVisibility(showModernBorders);
          if (mapRef.current && onMapLoad) {
            onMapLoad(mapRef.current);
          }
        }}
        onStyleData={() => {
          applyBorderVisibility(showModernBorders);
        }}
      >
        {/* Элементы управления масштабом */}
        <NavigationControl
          key={`${isMobileScreen ? 'nav-mob' : 'nav-desk'}-${rightPanelOpen ? 'open' : 'shut'}`}
          position={isMobileScreen ? 'top-right' : 'bottom-right'}
          visualizePitch={true}
          style={
            isMobileScreen
              ? { marginTop: '4.5rem', marginRight: '0.625rem' }
              : { marginBottom: '1rem', marginRight: rightPanelOpen ? '23.25rem' : '0.75rem' }
          }
        />

        {/* Фоновый контекст соседних государств, слои территорий, маршруты походов, города и блокаторы коллизий */}
        {mapLoaded && (
          <>
            <NeighborsLayer />
            <TerritoryLayers hideTextLabels={usingFallbackStyle} />
            <CampaignRoutesLayer />
            <PlacesLayer hideTextLabels={usingFallbackStyle} />
            <EventsCollisionGuard />
          </>
        )}

        {/* Маркеры событий, городов и столиц в стиле карты кампаний */}
        {activeEvents.map((ev) => {
          const isSelected = selectedEventId === ev.id;
          const cat = CATEGORY_CONFIG[ev.category] ?? {
            label: ev.category,
            color: 'var(--color-teal)',
          };
          const pointType = getEventPointType(ev);
          const linkedCampaign = showCampaigns ? campaignForEvent(ev.id) : undefined;
          const isActiveCampaignTarget = Boolean(
            linkedCampaign &&
              !linkedCampaign.ambient &&
              (linkedCampaign.yearEnd !== undefined
                ? linkedCampaign.year <= year && year <= linkedCampaign.yearEnd
                : linkedCampaign.year === year)
          );

          return (
            <Marker
              key={ev.id}
              longitude={ev.coords[1]}
              latitude={ev.coords[0]}
              anchor="bottom"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                // Клик по маркеру выбирает событие без переключения года/эпохи!
                selectEvent(isSelected ? null : ev.id);
              }}
            >
              <div
                role="button"
                tabIndex={0}
                aria-label={`${pointType.label}: ${ev.date}, ${ev.title}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    selectEvent(isSelected ? null : ev.id);
                  }
                }}
                className={`group relative flex flex-col items-center cursor-pointer select-none transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-ink-soft rounded-xl ${
                  isSelected ? 'z-50 scale-110' : 'z-20 hover:scale-115'
                }`}
              >
                {/* Всплывающая плашка при наведении */}
                {!isSelected && (
                  <div className="absolute -top-9 hidden group-hover:flex flex-col items-center pointer-events-none whitespace-nowrap z-50 animate-fade-in">
                    <div className="px-2.5 py-1 rounded-lg bg-ink text-white text-[11px] font-medium shadow-xl flex items-center gap-1.5 border border-white/15">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                        aria-hidden="true"
                      />
                      <span>{ev.date}: {ev.title}</span>
                    </div>
                    <div className="w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-ink" />
                  </div>
                )}

                {/* Пульсирующее кольцо подсветки для выбранного маркера */}
                {isSelected && (
                  <span
                    className="absolute top-0.5 w-9 h-9 rounded-full opacity-55 animate-ping pointer-events-none"
                    style={{ backgroundColor: cat.color }}
                  />
                )}

                {/* Иллюстрированный геральдический значок этапа */}
                <CampaignStagePin
                  category={ev.category}
                  isSelected={isSelected}
                  hasCampaign={Boolean(linkedCampaign)}
                />

                {/* Пергаментная табличка цели на карте */}
                {(isSelected || isActiveCampaignTarget) && (
                  <span className="mt-0.5 max-w-[165px] truncate px-1.5 py-0.5 rounded-md bg-[#FBF6E8]/95 border-[1.5px] border-[#2B2A28] shadow-[0_2px_0_rgba(43,42,40,0.22)] text-[10px] font-serif font-bold text-ink leading-none pointer-events-none">
                    {ev.date} ·{' '}
                    {linkedCampaign && !linkedCampaign.ambient
                      ? linkedCampaign.targetLabel
                      : ev.title}
                  </span>
                )}
              </div>
            </Marker>
          );
        })}

        {/* Информационный попап выбранного события (Kingdom Rush свиток-брифинг) */}
        {selectedEvent && selectedEventPointType && (() => {
          const catCfg = CATEGORY_CONFIG[selectedEvent.category];
          const certCfg = CERTAINTY_CONFIG[selectedEvent.certainty] ?? CERTAINTY_CONFIG.high;
          const isLayerActive =
            selectedEventLinkedLayer && highlightedLayerId === selectedEventLinkedLayer.id;
          const linkedCampaign = showCampaigns ? campaignForEvent(selectedEvent.id) : undefined;

          return (
            <Popup
              longitude={selectedEvent.coords[1]}
              latitude={selectedEvent.coords[0]}
              closeButton={true}
              closeOnClick={false}
              onClose={() => selectEvent(null)}
              maxWidth="360px"
              offset={20}
            >
              <div className="p-3.5 pr-7 rounded-2xl bg-[#FBF7EC] border-2 border-[#2B2A28]/85 shadow-[0_6px_0_rgba(43,42,40,0.16),0_16px_32px_rgba(43,42,40,0.22)] max-w-[310px] sm:max-w-[350px] text-left select-none animate-fade-in">
                <div className="flex items-center justify-between gap-1.5 mb-1.5 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${
                          catCfg?.color ?? 'var(--color-accent)'
                        } 12%, transparent)`,
                        color: catCfg?.color ?? 'var(--color-accent)',
                        border: `1px solid color-mix(in srgb, ${
                          catCfg?.color ?? 'var(--color-accent)'
                        } 28%, transparent)`,
                      }}
                    >
                      <MapPinIcon className="w-3 h-3" />
                      <span>{selectedEventPointType.label}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold border ${certCfg.bgClass} ${certCfg.textClass} ${certCfg.borderClass}`}
                      title={certCfg.tooltip}
                    >
                      <CertaintyIcon certainty={selectedEvent.certainty} className="w-2.5 h-2.5" />
                      <span>{certCfg.label}</span>
                    </span>
                  </div>

                  <span className="text-[11px] font-serif font-bold text-accent tabular-nums">
                    {selectedEvent.date}
                  </span>
                </div>

                <h3 className="font-serif font-bold text-sm text-ink leading-snug">
                  {selectedEvent.title}
                </h3>

                {/* Визуальная схема хода похода, если событие имеет маршрут на карте */}
                {linkedCampaign && (
                  <div className="mt-2 px-2.5 py-2 rounded-xl bg-[#F3EAD3]/90 border border-[#2B2A28]/20 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] uppercase tracking-wider font-bold text-[#9C2A1B]">
                        {linkedCampaign.kind === 'trade'
                          ? 'Торговый маршрут'
                          : linkedCampaign.kind === 'migration'
                          ? 'Ход переселения'
                          : linkedCampaign.kind === 'expedition'
                          ? 'Маршрут экспедиции'
                          : 'Ход похода'}
                      </span>
                      <button
                        type="button"
                        onClick={() => fitCampaignBounds(linkedCampaign)}
                        className="cursor-pointer inline-flex items-center gap-1 text-[10px] font-semibold text-accent hover:underline"
                      >
                        <CompassIcon className="w-3 h-3" />
                        <span>Весь поход</span>
                      </button>
                    </div>
                    <div className="text-[11px] font-semibold text-ink leading-tight">
                      {linkedCampaign.actor}
                    </div>
                    <div className="text-[10.5px] text-ink-soft flex items-center gap-1 flex-wrap">
                      <span className="font-medium">{linkedCampaign.originLabel}</span>
                      <span className="text-[#B91C1C] font-bold">→</span>
                      <span className="font-semibold text-ink">{linkedCampaign.targetLabel}</span>
                    </div>
                    {linkedCampaign.secondaryBranch && (
                      <div className="text-[10px] text-muted pt-0.5 border-t border-black/8">
                        Также: {linkedCampaign.secondaryBranch.actor} ({linkedCampaign.secondaryBranch.originLabel} →)
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-2 max-h-36 overflow-y-auto atlas-scroll pr-1">
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {selectedEvent.summary}
                  </p>
                </div>

                {(selectedEventLinkedLayer || !rightPanelOpen) && (
                  <div className="mt-2.5 pt-2 border-t border-black/10 flex items-center justify-between gap-2 flex-wrap">
                    {selectedEventLinkedLayer ? (
                      <button
                        type="button"
                        onClick={() =>
                          setHighlightedLayerId(
                            isLayerActive ? null : selectedEventLinkedLayer.id
                          )
                        }
                        className={`cursor-pointer inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors ${
                          isLayerActive
                            ? 'bg-accent text-white border-accent'
                            : 'bg-white/80 hover:bg-white text-ink border-black/15'
                        }`}
                        title="Подсветить территорию на карте"
                      >
                        <LayersIcon className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[165px]">
                          {selectedEventLinkedLayer.shortTitle || selectedEventLinkedLayer.title}
                        </span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => setRightPanelOpen(true)}
                      className="hidden md:inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-semibold text-accent hover:underline shrink-0"
                    >
                      <ScrollTextIcon className="w-3 h-3" />
                      <span>В хронике →</span>
                    </button>
                  </div>
                )}
              </div>
            </Popup>
          );
        })()}

        {/* Меню выбора при клике на перекрывающиеся слои территорий */}
        {activeOverlapMenu && (
          <Popup
            longitude={activeOverlapMenu.lng}
            latitude={activeOverlapMenu.lat}
            closeButton={false}
            closeOnClick={false}
            onClose={() => setOverlapMenu(null)}
            anchor="bottom"
            offset={12}
          >
            <div
              ref={overlapMenuRef}
              tabIndex={-1}
              role="listbox"
              aria-label={`Слои в ${activeOverlapMenu.year < 0 ? `${Math.abs(activeOverlapMenu.year)} г. до н.э.` : `${activeOverlapMenu.year} г.`}`}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setOverlapMenu(null);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setOverlapActiveIndex((i) => (i + 1) % activeOverlapMenu.items.length);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setOverlapActiveIndex(
                    (i) => (i - 1 + activeOverlapMenu.items.length) % activeOverlapMenu.items.length
                  );
                } else if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  const chosen = activeOverlapMenu.items[overlapActiveIndex];
                  if (chosen) {
                    selectOverlapLayer(chosen.id);
                  }
                }
              }}
              className="p-3 atlas-dock rounded-2xl min-w-[235px] max-w-[295px] text-left select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-black/8">
                <span className="text-[11px] font-semibold text-ink">
                  В {activeOverlapMenu.year < 0 ? `${Math.abs(activeOverlapMenu.year)} г. до н.э.` : `${activeOverlapMenu.year} г.`} здесь:
                </span>
                <button
                  type="button"
                  onClick={() => setOverlapMenu(null)}
                  aria-label="Закрыть список слоёв"
                  className="cursor-pointer w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-black/5 transition-colors"
                >
                  <CloseIcon className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1">
                {activeOverlapMenu.items.map((item, idx) => {
                  const badge = precisionBadgeLabel(item.precision);
                  const isActiveItem = idx === overlapActiveIndex;
                  const isHighlighted = highlightedLayerId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={isActiveItem}
                      onMouseEnter={() => setOverlapActiveIndex(idx)}
                      onClick={() => selectOverlapLayer(item.id)}
                      className={`cursor-pointer w-full text-left px-2 py-1.5 rounded-lg border transition-colors flex items-start justify-between gap-2 focus:outline-none ${
                        isActiveItem || isHighlighted
                          ? 'bg-white border-accent ring-1 ring-accent/30 shadow-xs'
                          : 'bg-surface/70 border-black/5 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 mt-1 border border-black/20"
                          style={{ backgroundColor: item.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-ink leading-snug truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] font-mono text-muted">
                            {item.years}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-semibold border ${badge.cls}`}
                      >
                        {badge.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Popup>
        )}
      </Map>
      )}

      {/* Кнопка «Центрировать карту» рядом с контролом масштаба */}
      {mapMounted && !mapError && (
        <button
          type="button"
          onClick={handleRecenter}
          title={
            highlightedLayerId
              ? 'Центрировать на выбранной территории'
              : 'Центрировать на активной территории или Кыргызстане'
          }
          aria-label="Центрировать карту"
          className={`cursor-pointer fixed md:absolute z-10 w-9 h-9 rounded-xl atlas-glass hover:bg-white text-ink-soft hover:text-accent flex items-center justify-center transition-all active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            isMobileScreen
              ? 'top-[188px] right-2.5'
              : `bottom-[10.75rem] ${rightPanelOpen ? 'right-[372px]' : 'right-3'}`
          }`}
        >
          <CrosshairIcon className="w-4 h-4" />
        </button>
      )}

      {/* Ненавязчивый тост при переключении на автономный стиль */}
      {usingFallbackStyle && !fallbackToastDismissed && !mapError && (
        <div
          role="status"
          aria-live="polite"
          className="fixed md:absolute bottom-[180px] md:bottom-[120px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-50/95 backdrop-blur-sm border border-amber-300/80 shadow-md text-[11px] text-amber-950 max-w-[calc(100vw-1rem)] md:max-w-md pointer-events-auto"
        >
          <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          <span className="truncate sm:whitespace-normal">
            Подложка недоступна — показаны только границы слоёв
          </span>
          <button
            type="button"
            onClick={handleMapRetry}
            className="cursor-pointer shrink-0 font-semibold text-accent hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded px-1"
          >
            Повторить
          </button>
          <button
            type="button"
            onClick={() => setFallbackToastDismissed(true)}
            aria-label="Скрыть уведомление"
            className="cursor-pointer shrink-0 w-5 h-5 rounded-full flex items-center justify-center hover:bg-black/5 text-amber-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <CloseIcon className="w-3 h-3" />
          </button>
        </div>
      )}
    </div>
  );
}
