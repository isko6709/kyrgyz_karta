export type LatLng = [number, number]; // [lat, lng]. Для MapLibre переворачивать в [lng, lat]!

export interface Era { id: string; title: string; from: number; to: number; color: string }

export type LayerRole = 'focus' | 'regional' | 'imperial';

export interface Layer {
  id: string;
  title: string;
  shortTitle?: string;
  from: number;
  to: number;
  bbox: [number, number, number, number]; // [west, south, east, north] — заглушка до появления GeoJSON
  note?: string;
  role?: LayerRole;
}

export type Certainty = 'high' | 'medium' | 'debated';

export type LayerPrecision = 1 | 2 | 3;

export interface LayerGeoProperties {
  id?: string;
  precision?: LayerPrecision;
  type?: string;
  approximate?: boolean;
  schematic?: boolean;
  certainty?: Certainty;
  source?: string;
  geometryBasis?: string;
  knownIssues?: string[];
}

export type FigureType = 'ruler' | 'culture';

export type EventCategory =
  | 'state'
  | 'war'
  | 'culture'
  | 'trade'
  | 'society'
  | 'tragedy'
  | 'economy';

export interface HistEvent {
  id: number;
  year: number;            // отрицательные — до н.э.
  yearEnd?: number;
  date: string;            // готовая строка для показа
  era: string;
  category: EventCategory;
  title: string;
  summary: string;
  coords: LatLng;
  zoom: number;
  layer: string | null;
  certainty: Certainty;
  planned?: boolean;
}

export interface Ruler {
  id: string;              // = имя файла портрета в public/portraits
  name: string;
  role: string;
  display: string;
  from: number | null;     // null — вне шкалы (эпический персонаж)
  to: number | null;
  era: string;
  layer: string | null;
  imageType: 'photo' | 'historical-art' | 'none';
  commonsQuery: string;
  certainty: Certainty;
  legendary?: boolean;
  figureType?: FigureType | string;
  note: string;
}

export type CampaignKind = 'campaign' | 'expedition' | 'trade' | 'migration';

export interface CampaignBranch {
  actor: string;
  originLabel: string;
  waypoints: LatLng[]; // [lat, lng]
  color?: string;
}

export interface CampaignRoute {
  id: string;
  eventId: number;
  year: number;
  yearEnd?: number;
  kind: CampaignKind;
  actor: string;
  target: string;
  originLabel: string;
  targetLabel: string;
  waypoints: LatLng[]; // [lat, lng]
  color?: string;
  ambient?: boolean; // true for multi-century backdrop like Silk Road
  secondaryBranch?: CampaignBranch;
}
