import { describe, it, expect, beforeEach } from 'vitest';
import { useStore } from './store';
import { events } from './lib/data';

describe('useStore event selection & category filters', () => {
  beforeEach(() => {
    useStore.setState({
      year: 840,
      selectedEventId: null,
      selectedRulerId: null,
      activeLayerInfoId: null,
      highlightedLayerId: null,
      selectedCategories: [],
      mobileSheetOpen: false,
      playing: false,
    });
  });

  it('toggles categories cleanly and clears selection filter', () => {
    const store = useStore.getState();
    store.toggleCategory('war');
    store.toggleCategory('state');
    expect(useStore.getState().selectedCategories).toEqual(['war', 'state']);

    store.toggleCategory('war');
    expect(useStore.getState().selectedCategories).toEqual(['state']);

    store.clearCategories();
    expect(useStore.getState().selectedCategories).toEqual([]);
  });

  it('keeps year when selectEvent(id, false) is called and jumps year when selectEvent(id, true)', () => {
    const ev1991 = events.find((e) => e.year === 1991);
    expect(ev1991).toBeDefined();
    if (!ev1991) return;

    useStore.getState().selectEvent(ev1991.id, false);
    expect(useStore.getState().year).toBe(840);
    expect(useStore.getState().selectedEventId).toBe(ev1991.id);

    useStore.getState().selectEvent(ev1991.id, true);
    expect(useStore.getState().year).toBe(1991);
    expect(useStore.getState().activeEraId).toBe('modern');
  });

  it('clears out-of-range selected event and ruler popover when year changes', () => {
    const ev840 = events.find((e) => e.year === 840 && e.yearEnd === undefined);
    expect(ev840).toBeDefined();
    if (!ev840) return;

    useStore.setState({
      year: 840,
      selectedEventId: ev840.id,
      selectedRulerId: 'ajo',
      activeLayerInfoId: 'yenisei_khaganate',
    });

    useStore.getState().setYear(1991);
    expect(useStore.getState().selectedEventId).toBeNull();
    expect(useStore.getState().selectedRulerId).toBeNull();
    expect(useStore.getState().activeLayerInfoId).toBeNull();
  });
});
