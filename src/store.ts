import { create } from 'zustand';
import { events, eraForYear } from './lib/data';
import type { EventCategory } from './types';

export interface FlyToOptions {
  center: [number, number]; // [lng, lat]
  zoom?: number;
  duration?: number;
}

export interface AppState {
  year: number;
  selectedEventId: number | null;
  selectedRulerId: string | null;
  playing: boolean;
  activeEraId: string;
  search: string;
  selectedCategories: EventCategory[];
  showModernBorders: boolean;
  showNeighbors: boolean;
  showCampaigns: boolean;
  showImperialLayers: boolean;
  highlightedLayerId: string | null;
  activeLayerInfoId: string | null;
  targetFlyTo: FlyToOptions | null;
  mobileSheetOpen: boolean;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  debugMode: boolean;
  debugSelectedLayerId: string | null;
  debugForcedLayerIds: string[];
  showAboutModal: boolean;

  setYear: (year: number) => void;
  selectEvent: (id: number | null, shouldChangeYear?: boolean) => void;
  setSelectedRulerId: (id: string | null) => void;
  setMobileSheetOpen: (open: boolean) => void;
  toggleLeftPanel: () => void;
  toggleRightPanel: () => void;
  setLeftPanelOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  toggleFocusMode: () => void;
  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  setSearch: (search: string) => void;
  toggleCategory: (category: EventCategory) => void;
  setSelectedCategories: (categories: EventCategory[]) => void;
  clearCategories: () => void;
  setActiveEraId: (eraId: string) => void;
  toggleModernBorders: () => void;
  setShowModernBorders: (show: boolean) => void;
  toggleNeighbors: () => void;
  setShowNeighbors: (show: boolean) => void;
  toggleCampaigns: () => void;
  toggleImperialLayers: () => void;
  setHighlightedLayerId: (id: string | null) => void;
  setActiveLayerInfoId: (id: string | null) => void;
  setDebugMode: (debugMode: boolean) => void;
  setDebugSelectedLayerId: (id: string | null) => void;
  toggleDebugForcedLayer: (id: string) => void;
  setDebugForcedLayers: (ids: string[]) => void;
  setShowAboutModal: (show: boolean) => void;
  flyTo: (center: [number, number], zoom?: number, duration?: number) => void;
}

const INITIAL_YEAR = 840;
const initialEra = eraForYear(INITIAL_YEAR);

export const useStore = create<AppState>((set, get) => ({
  year: INITIAL_YEAR,
  selectedEventId: null,
  selectedRulerId: null,
  playing: false,
  activeEraId: initialEra ? initialEra.id : 'turkic',
  search: '',
  selectedCategories: [],
  showModernBorders: false,
  showNeighbors: true,
  showCampaigns: true,
  showImperialLayers: true,
  highlightedLayerId: null,
  activeLayerInfoId: null,
  targetFlyTo: null,
  mobileSheetOpen: false,
  leftPanelOpen: false,
  rightPanelOpen: false,
  debugMode:
    typeof window !== 'undefined' &&
    (window.location.search.includes('debug=layers') ||
      window.location.hash.includes('debug=layers')),
  debugSelectedLayerId: null,
  debugForcedLayerIds: [],
  showAboutModal:
    typeof window !== 'undefined' &&
    (window.location.search.includes('about') ||
      window.location.hash.includes('about')),

  setYear: (year: number) => {
    const era = eraForYear(year);
    set((state) => {
      // Проверяем, остаётся ли выбранное событие актуальным в новом году
      let nextSelected = state.selectedEventId;
      if (nextSelected !== null) {
        const ev = events.find((e) => e.id === nextSelected);
        if (ev) {
          const inRange =
            ev.yearEnd !== undefined
              ? ev.year <= year && year <= ev.yearEnd
              : ev.year === year;
          if (!inRange) nextSelected = null;
        } else {
          nextSelected = null;
        }
      }

      return {
        year,
        activeEraId: era ? era.id : state.activeEraId,
        selectedEventId: nextSelected,
        selectedRulerId: state.year !== year ? null : state.selectedRulerId,
        activeLayerInfoId: state.year !== year ? null : state.activeLayerInfoId,
      };
    });
  },

  selectEvent: (id: number | null, shouldChangeYear = false) => {
    if (id === null) {
      set({ selectedEventId: null, mobileSheetOpen: false });
      return;
    }
    const event = events.find((e) => e.id === id);
    if (event) {
      const currentYear = get().year;
      const isWithinCurrentYear =
        event.yearEnd !== undefined
          ? event.year <= currentYear && currentYear <= event.yearEnd
          : event.year === currentYear;

      // Меняем год и эпоху только если это явно запрошено (например, поиск по истории).
      // При клике по точкам на карте текущий год и эпоха НЕ СБРАСЫВАЮТСЯ!
      if (shouldChangeYear && !isWithinCurrentYear) {
        const era = eraForYear(event.year);
        set({
          selectedEventId: id,
          selectedRulerId: null,
          mobileSheetOpen: true,
          year: event.year,
          activeEraId: event.era || (era ? era.id : 'turkic'),
        });
      } else {
        set({
          selectedEventId: id,
          selectedRulerId: null,
          mobileSheetOpen: true,
        });
      }
    } else {
      set({ selectedEventId: id, selectedRulerId: null, mobileSheetOpen: true });
    }
  },

  setSelectedRulerId: (selectedRulerId: string | null) => set({ selectedRulerId }),

  setMobileSheetOpen: (mobileSheetOpen: boolean) => set({ mobileSheetOpen }),
  toggleLeftPanel: () => set((state) => ({ leftPanelOpen: !state.leftPanelOpen })),
  toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),
  setLeftPanelOpen: (leftPanelOpen: boolean) => set({ leftPanelOpen }),
  setRightPanelOpen: (rightPanelOpen: boolean) => set({ rightPanelOpen }),
  toggleFocusMode: () =>
    set((state) => {
      const anyOpen = state.leftPanelOpen || state.rightPanelOpen;
      return { leftPanelOpen: !anyOpen, rightPanelOpen: !anyOpen };
    }),

  togglePlay: () => set((state) => ({ playing: !state.playing })),
  setPlaying: (playing: boolean) => set({ playing }),
  setSearch: (search: string) => set({ search }),
  toggleCategory: (category: EventCategory) =>
    set((state) => ({
      selectedCategories: state.selectedCategories.includes(category)
        ? state.selectedCategories.filter((c) => c !== category)
        : [...state.selectedCategories, category],
    })),
  setSelectedCategories: (selectedCategories: EventCategory[]) => set({ selectedCategories }),
  clearCategories: () => set({ selectedCategories: [] }),
  setActiveEraId: (activeEraId: string) => set({ activeEraId }),
  toggleModernBorders: () =>
    set((state) => ({ showModernBorders: !state.showModernBorders })),
  setShowModernBorders: (showModernBorders: boolean) =>
    set({ showModernBorders }),
  toggleNeighbors: () =>
    set((state) => ({ showNeighbors: !state.showNeighbors })),
  setShowNeighbors: (showNeighbors: boolean) =>
    set({ showNeighbors }),
  toggleCampaigns: () =>
    set((state) => ({ showCampaigns: !state.showCampaigns })),
  toggleImperialLayers: () =>
    set((state) => ({ showImperialLayers: !state.showImperialLayers })),
  setHighlightedLayerId: (highlightedLayerId: string | null) =>
    set((state) => ({
      highlightedLayerId,
      activeLayerInfoId: highlightedLayerId ? state.activeLayerInfoId : null,
    })),
  setActiveLayerInfoId: (activeLayerInfoId: string | null) =>
    set({ activeLayerInfoId }),
  setDebugMode: (debugMode: boolean) => set({ debugMode }),
  setDebugSelectedLayerId: (debugSelectedLayerId: string | null) =>
    set({ debugSelectedLayerId }),
  toggleDebugForcedLayer: (id: string) =>
    set((state) => ({
      debugForcedLayerIds: state.debugForcedLayerIds.includes(id)
        ? state.debugForcedLayerIds.filter((x) => x !== id)
        : [...state.debugForcedLayerIds, id],
    })),
  setDebugForcedLayers: (debugForcedLayerIds: string[]) =>
    set({ debugForcedLayerIds }),
  setShowAboutModal: (showAboutModal: boolean) => set({ showAboutModal }),
  flyTo: (center: [number, number], zoom = 7, duration = 1400) =>
    set({ targetFlyTo: { center, zoom, duration } }),
}));

export const useAppStore = useStore;
