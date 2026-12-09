import { useEffect, useMemo, useState } from 'react';
import { Source, Layer, Marker } from 'react-map-gl/maplibre';
import { useReducedMotion } from 'framer-motion';
import type { Feature, FeatureCollection, LineString } from 'geojson';
import { campaignsForYear, campaignForEvent, events } from '../lib/data';
import { useStore } from '../store';
import { CampOriginPin, MarchingVanguardSvg } from './CampaignPins';
import type { CampaignKind, CampaignRoute, LatLng } from '../types';

interface RenderBranch {
  key: string;
  eventId: number;
  actor: string;
  originLabel: string;
  targetLabel: string;
  kind: CampaignKind;
  color: string;
  ambient: boolean;
  isSelected: boolean;
  isPrimaryLabel: boolean;
  skipOriginMarker: boolean;
  pointsLngLat: [number, number][];
  originLngLat: [number, number];
  phaseOffset: number;
}

const DEFAULT_KIND_COLOR: Record<CampaignKind, string> = {
  campaign: '#B91C1C',
  expedition: '#1E6F78',
  trade: '#C8922A',
  migration: '#D97706',
};

/**
 * Сглаживает ломаную маршевую трассу [lat, lng] в плавную дугу (Catmull-Rom)
 * и переводит координаты в формат MapLibre [lng, lat].
 */
function sampleSmoothPolyline(waypoints: LatLng[], stepsPerSeg = 22): [number, number][] {
  const pts: [number, number][] = waypoints.map(([lat, lng]) => [lng, lat]);
  if (pts.length < 2) return pts;

  // Если ровно 2 точки, добавляем лёгкую дугу, чтобы маршрут не выглядел жёсткой линейкой
  let ctrl = pts;
  if (pts.length === 2) {
    const [x0, y0] = pts[0];
    const [x1, y1] = pts[1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const midX = (x0 + x1) / 2 - dy * 0.14;
    const midY = (y0 + y1) / 2 + dx * 0.08;
    ctrl = [pts[0], [midX, midY], pts[1]];
  }

  const out: [number, number][] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];

    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const lng =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([lng, lat]);
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/**
 * Возвращает точку [lng, lat] и азимут (градусы по часовой стрелке от севера)
 * на нормализованной позиции t ∈ [0, 1] вдоль сглаженного маршрута.
 */
function getPointAndBearingAt(
  pts: [number, number][],
  t: number
): { coord: [number, number]; bearingDeg: number } {
  if (pts.length === 0) return { coord: [0, 0], bearingDeg: 0 };
  if (pts.length === 1) return { coord: pts[0], bearingDeg: 0 };

  const clamped = Math.max(0, Math.min(1, t));
  const cumLengths: number[] = [0];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    total += Math.hypot(dx, dy);
    cumLengths.push(total);
  }

  if (total === 0) return { coord: pts[0], bearingDeg: 0 };
  const targetDist = clamped * total;

  let segIdx = 0;
  for (let i = 1; i < cumLengths.length; i++) {
    if (cumLengths[i] >= targetDist) {
      segIdx = i - 1;
      break;
    }
  }

  const d0 = cumLengths[segIdx];
  const d1 = cumLengths[segIdx + 1];
  const segT = d1 > d0 ? (targetDist - d0) / (d1 - d0) : 0;
  const a = pts[segIdx];
  const b = pts[segIdx + 1];

  const lng = a[0] + (b[0] - a[0]) * segT;
  const lat = a[1] + (b[1] - a[1]) * segT;

  // Учитываем косинус широты для точного визуального угла в проекции Меркатора
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dxMerc = (b[0] - a[0]) * cosLat;
  const dyMerc = b[1] - a[1];
  const bearingDeg = (Math.atan2(dxMerc, dyMerc) * 180) / Math.PI;

  return { coord: [lng, lat], bearingDeg };
}

export function CampaignRoutesLayer() {
  const shouldReduceMotion = useReducedMotion();
  const { year, selectedEventId, selectedCategories, showCampaigns, selectEvent } = useStore();
  const [animProgress, setAnimProgress] = useState(0.55);

  const eventMap = useMemo(() => {
    const m = new Map<number, (typeof events)[number]>();
    for (const ev of events) {
      m.set(ev.id, ev);
    }
    return m;
  }, []);

  const visibleRoutes = useMemo<CampaignRoute[]>(() => {
    if (!showCampaigns) return [];

    const byId = new Map<string, CampaignRoute>();
    for (const r of campaignsForYear(year)) {
      byId.set(r.id, r);
    }
    if (selectedEventId !== null) {
      const selectedRoute = campaignForEvent(selectedEventId);
      if (selectedRoute) {
        byId.set(selectedRoute.id, selectedRoute);
      }
    }

    const list = Array.from(byId.values()).filter((r) => {
      if (selectedCategories.length === 0) return true;
      const cat = eventMap.get(r.eventId)?.category;
      return cat ? selectedCategories.includes(cat) : true;
    });

    // Сортируем: сначала фоновые (Шёлковый путь), затем активные, выбранный маршрут — сверху
    list.sort((a, b) => {
      const aSel = a.eventId === selectedEventId ? 1 : 0;
      const bSel = b.eventId === selectedEventId ? 1 : 0;
      if (aSel !== bSel) return aSel - bSel;
      const aAmb = a.ambient ? 0 : 1;
      const bAmb = b.ambient ? 0 : 1;
      return aAmb - bAmb;
    });

    return list;
  }, [showCampaigns, year, selectedEventId, selectedCategories, eventMap]);

  const branches = useMemo<RenderBranch[]>(() => {
    const out: RenderBranch[] = [];
    const primaryRouteId =
      visibleRoutes.find((r) => r.eventId === selectedEventId)?.id ??
      visibleRoutes.find((r) => !r.ambient)?.id ??
      null;

    visibleRoutes.forEach((route, idx) => {
      const isSelected = route.eventId === selectedEventId;
      const color = route.color || DEFAULT_KIND_COLOR[route.kind];
      const mainPts = sampleSmoothPolyline(route.waypoints);
      const ev = eventMap.get(route.eventId);
      const skipOriginMarker = Boolean(
        ev &&
          Math.hypot(ev.coords[1] - mainPts[0][0], ev.coords[0] - mainPts[0][1]) < 0.75
      );
      if (mainPts.length >= 2) {
        out.push({
          key: route.id,
          eventId: route.eventId,
          actor: route.actor,
          originLabel: route.originLabel,
          targetLabel: route.targetLabel,
          kind: route.kind,
          color,
          ambient: Boolean(route.ambient),
          isSelected,
          isPrimaryLabel: route.id === primaryRouteId,
          skipOriginMarker,
          pointsLngLat: mainPts,
          originLngLat: mainPts[0],
          phaseOffset: (idx * 0.27) % 1,
        });
      }

      if (route.secondaryBranch && route.secondaryBranch.waypoints.length >= 2) {
        const branchPts = sampleSmoothPolyline(route.secondaryBranch.waypoints);
        if (branchPts.length >= 2) {
          out.push({
            key: `${route.id}-branch`,
            eventId: route.eventId,
            actor: route.secondaryBranch.actor,
            originLabel: route.secondaryBranch.originLabel,
            targetLabel: route.targetLabel,
            kind: route.kind,
            color: route.secondaryBranch.color || color,
            ambient: Boolean(route.ambient),
            isSelected,
            isPrimaryLabel: isSelected,
            skipOriginMarker: false,
            pointsLngLat: branchPts,
            originLngLat: branchPts[0],
            phaseOffset: (idx * 0.27 + 0.12) % 1,
          });
        }
      }
    });

    return out;
  }, [visibleRoutes, selectedEventId, eventMap]);

  const animatedBranches = useMemo(
    () => branches.filter((b) => !b.ambient || b.isSelected),
    [branches]
  );

  // Плавная анимация марша вдоль трассы (при reduced motion фиксируется на 55%)
  useEffect(() => {
    if (shouldReduceMotion || animatedBranches.length === 0) {
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const PERIOD_MS = 3800;

    const tick = (now: number) => {
      const elapsed = (now - start) % PERIOD_MS;
      setAnimProgress(elapsed / PERIOD_MS);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [shouldReduceMotion, animatedBranches.length]);

  const geojson = useMemo<FeatureCollection<LineString>>(() => {
    const features: Feature<LineString>[] = branches.map((b) => ({
      type: 'Feature',
      properties: {
        id: b.key,
        color: b.color,
        ambient: b.ambient ? 1 : 0,
        selected: b.isSelected ? 1 : 0,
      },
      geometry: {
        type: 'LineString',
        coordinates: b.pointsLngLat,
      },
    }));

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [branches]);

  if (!showCampaigns || branches.length === 0) {
    return null;
  }

  return (
    <>
      <Source id="campaign-routes-src" type="geojson" data={geojson}>
        {/* Тёмно-чернильная обводка пунктира в духе рисованных карт Kingdom Rush */}
        <Layer
          id="campaign-routes-casing"
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{
            'line-color': '#2B2A28',
            'line-width': [
              'case',
              ['==', ['get', 'selected'], 1],
              6.5,
              ['==', ['get', 'ambient'], 1],
              3.5,
              4.8,
            ],
            'line-opacity': [
              'case',
              ['==', ['get', 'selected'], 1],
              0.42,
              ['==', ['get', 'ambient'], 1],
              0.16,
              0.32,
            ],
          }}
        />
        {/* Яркая пунктирная тропа похода */}
        <Layer
          id="campaign-routes-dash"
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{
            'line-color': ['get', 'color'],
            'line-dasharray': [2.2, 1.7],
            'line-width': [
              'case',
              ['==', ['get', 'selected'], 1],
              3.8,
              ['==', ['get', 'ambient'], 1],
              2.2,
              2.8,
            ],
            'line-opacity': [
              'case',
              ['==', ['get', 'selected'], 1],
              0.96,
              ['==', ['get', 'ambient'], 1],
              0.48,
              0.92,
            ],
          }}
        />
      </Source>

      {/* Оверлеи похода: исходный лагерь, бегущий авангард и пергаментная лента хода событий */}
      {animatedBranches.map((b) => {
        const effectivePhase = shouldReduceMotion
          ? 0.55
          : 0.08 + ((animProgress + b.phaseOffset) % 1) * 0.84;
        const vanguard = getPointAndBearingAt(b.pointsLngLat, effectivePhase);
        const midpoint = getPointAndBearingAt(b.pointsLngLat, 0.5);

        return (
          <div key={`overlay-${b.key}`}>
            {/* 1. Исходный лагерь (откуда вышел поход), если маркер события не стоит в той же точке */}
            {!b.skipOriginMarker && (
              <Marker
                longitude={b.originLngLat[0]}
                latitude={b.originLngLat[1]}
                anchor="center"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  selectEvent(b.eventId);
                }}
              >
                <button
                  type="button"
                  className="group relative flex flex-col items-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-full"
                  aria-label={`Исходный пункт: ${b.originLabel} (${b.actor})`}
                  title={`${b.originLabel} — начало маршрута: ${b.actor}`}
                >
                  <CampOriginPin color={b.color} />
                  <span className="mt-0.5 px-1.5 py-0.5 rounded bg-[#FBF6E8]/95 border border-[#2B2A28]/70 shadow-[0_1.5px_0_rgba(43,42,40,0.18)] text-[9.5px] font-semibold text-ink whitespace-nowrap pointer-events-none">
                    {b.originLabel}
                  </span>
                </button>
              </Marker>
            )}

            {/* 2. Авангард движения по дуге маршрута */}
            <Marker
              longitude={vanguard.coord[0]}
              latitude={vanguard.coord[1]}
              anchor="center"
            >
              <div
                className="pointer-events-none select-none"
                style={{ transform: `rotate(${vanguard.bearingDeg}deg)` }}
                aria-hidden="true"
              >
                <MarchingVanguardSvg color={b.color} kind={b.kind} />
              </div>
            </Marker>

            {/* 3. Пергаментная лента описания хода похода в стиле Kingdom Rush */}
            {(b.isSelected || b.isPrimaryLabel) && (
              <Marker
                longitude={midpoint.coord[0]}
                latitude={midpoint.coord[1]}
                anchor="bottom"
                offset={[0, -14]}
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  selectEvent(b.eventId);
                }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectEvent(b.eventId);
                  }}
                  className="cursor-pointer max-w-[270px] truncate bg-[#FBF6E8] hover:bg-white border-[1.75px] border-[#2B2A28] shadow-[0_3px_0_rgba(43,42,40,0.22)] px-2 py-0.5 rounded-lg text-[10.5px] font-serif font-bold text-ink leading-tight transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  title={`${b.actor} → ${b.targetLabel}`}
                >
                  {b.actor.replace(/\s*\([^)]*\)/g, '')} → {b.targetLabel}
                </button>
              </Marker>
            )}
          </div>
        );
      })}
    </>
  );
}
