import { useMemo, useEffect, useRef, useCallback, useState } from 'react';
import { m, AnimatePresence, useReducedMotion } from 'framer-motion';
import { events, eraForYear, layers } from '../lib/data';
import { useStore } from '../store';
import { useModalA11y } from '../hooks/useModalA11y';
import { EventCard, CATEGORY_CONFIG, CERTAINTY_CONFIG } from './EventCard';
import { pluralizeEvents } from '../lib/categories';
import {
  CertaintyIcon,
  ChevronRightIcon,
  CloseIcon,
  CrosshairIcon,
  FilterIcon,
  LayersIcon,
} from './Icons';
import type { EventCategory, HistEvent } from '../types';

const CATEGORY_ORDER: EventCategory[] = [
  'state',
  'war',
  'culture',
  'trade',
  'society',
  'economy',
  'tragedy',
];

export function EventList() {
  const {
    year,
    selectedEventId,
    selectEvent,
    selectedCategories,
    toggleCategory,
    clearCategories,
    mobileSheetOpen,
    setMobileSheetOpen,
    rightPanelOpen,
    toggleRightPanel,
    activeEraId,
    flyTo,
    highlightedLayerId,
    setHighlightedLayerId,
  } = useStore();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const shouldReduceMotion = useReducedMotion();

  const activeEra = eraForYear(year);
  const showFilters = filtersOpen || selectedCategories.length > 0;

  const categoryCounts = useMemo(() => {
    const counts: Record<EventCategory, number> = {
      state: 0,
      war: 0,
      culture: 0,
      trade: 0,
      society: 0,
      economy: 0,
      tragedy: 0,
    };
    for (const ev of events) {
      counts[ev.category] = (counts[ev.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  // Выбираем события (с учётом фильтра категорий), ближайшие к текущему году
  const sortedEvents = useMemo(() => {
    const list =
      selectedCategories.length === 0
        ? [...events]
        : events.filter((ev) => selectedCategories.includes(ev.category));

    const getDistance = (ev: HistEvent): number => {
      if (ev.yearEnd !== undefined) {
        if (ev.year <= year && year <= ev.yearEnd) return 0;
        return Math.min(Math.abs(ev.year - year), Math.abs(ev.yearEnd - year));
      }
      return Math.abs(ev.year - year);
    };

    list.sort((a, b) => {
      if (a.id === selectedEventId) return -1;
      if (b.id === selectedEventId) return 1;

      const distA = getDistance(a);
      const distB = getDistance(b);

      if (distA === 0 && distB !== 0) return -1;
      if (distB === 0 && distA !== 0) return 1;

      const inEraA = a.era === activeEraId;
      const inEraB = b.era === activeEraId;
      if (inEraA && !inEraB) return -1;
      if (!inEraA && inEraB) return 1;

      if (distA !== distB) return distA - distB;
      return a.year - b.year;
    });

    const result = list.slice(0, 14);

    if (selectedEventId !== null && !result.some((e) => e.id === selectedEventId)) {
      const selected = events.find((e) => e.id === selectedEventId);
      if (
        selected &&
        (selectedCategories.length === 0 || selectedCategories.includes(selected.category))
      ) {
        result.unshift(selected);
      }
    }

    return result;
  }, [year, selectedEventId, activeEraId, selectedCategories]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [selectedEventId]
  );

  const selectedLinkedLayer = useMemo(() => {
    if (!selectedEvent?.layer) return null;
    return layers.find((l) => l.id === selectedEvent.layer) ?? null;
  }, [selectedEvent]);

  // Закрытие карточки или шторки по Escape
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedEventId !== null || mobileSheetOpen) {
          selectEvent(null);
          setMobileSheetOpen(false);
        }
      }
    },
    [selectedEventId, mobileSheetOpen, selectEvent, setMobileSheetOpen]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // При выборе события на десктопе прокручиваем список наверх
  useEffect(() => {
    if (selectedEventId !== null && listRef.current) {
      listRef.current.scrollTo({ top: 0, behavior: shouldReduceMotion ? 'auto' : 'smooth' });
    }
  }, [selectedEventId, shouldReduceMotion]);

  const exactYearCount = useMemo(
    () =>
      events.filter((e) => {
        if (selectedCategories.length > 0 && !selectedCategories.includes(e.category)) {
          return false;
        }
        return e.yearEnd !== undefined
          ? e.year <= year && year <= e.yearEnd
          : e.year === year;
      }).length,
    [year, selectedCategories]
  );

  const isMobileSheetOpen = selectedEventId !== null || mobileSheetOpen;
  const sheetPanelRef = useModalA11y(isMobileSheetOpen);

  const handleFlyToEvent = (ev: HistEvent) => {
    flyTo([ev.coords[1], ev.coords[0]], ev.zoom ?? 7, shouldReduceMotion ? 0 : 1200);
  };

  const renderCategoryChips = (compact = false) => (
    <div
      className={`flex items-center flex-wrap gap-1.5 ${
        compact ? 'mb-2.5' : 'pt-2.5 pb-2.5 border-b border-black/8'
      }`}
      role="group"
      aria-label="Фильтр событий по категориям"
    >
      {CATEGORY_ORDER.map((catKey) => {
        const cfg = CATEGORY_CONFIG[catKey];
        const isActive = selectedCategories.includes(catKey);
        const count = categoryCounts[catKey];
        const shortName = cfg.label.split(' / ')[0];

        return (
          <button
            key={catKey}
            type="button"
            onClick={() => toggleCategory(catKey)}
            aria-pressed={isActive}
            aria-label={`${cfg.label}: ${count}`}
            title={`${cfg.label} (${count})`}
            className={`cursor-pointer px-2.5 py-1 rounded-full text-[10.5px] font-medium border transition-all inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isActive ? 'shadow-xs font-semibold' : 'bg-white/85 hover:bg-white border-black/10 text-muted-strong'
            }`}
            style={
              isActive
                ? {
                    backgroundColor: cfg.bg,
                    color: cfg.color,
                    borderColor: cfg.color,
                  }
                : undefined
            }
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: cfg.color }}
              aria-hidden="true"
            />
            <span>{shortName}</span>
            <span className="text-[9.5px] opacity-75 font-mono tabular-nums">{count}</span>
          </button>
        );
      })}
      {selectedCategories.length > 0 && (
        <button
          type="button"
          onClick={clearCategories}
          className="cursor-pointer px-2.5 py-1 rounded-full text-[10.5px] font-medium bg-ink text-white hover:bg-ink-soft transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          title="Показать события всех категорий"
        >
          Сбросить
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* 1. ДЕСКТОПНАЯ ВЕРСИЯ: ВЫДВИЖНАЯ ПРАВАЯ ПАНЕЛЬ (md+) */}
      <AnimatePresence>
        {rightPanelOpen && (
          <m.section
            key="right-drawer"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: shouldReduceMotion ? 0 : 20 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
            className="hidden md:flex fixed right-4 top-[62px] bottom-[96px] w-[316px] xl:w-[344px] z-20 flex-col pointer-events-none"
            aria-label="Хроника исторических событий"
          >
          <div className="pointer-events-auto flex-1 flex flex-col atlas-glass rounded-2xl p-3.5 overflow-hidden">
            {/* Компактная шапка колонки */}
            <header className="flex items-start justify-between gap-2 border-b border-black/8 pb-2.5">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider text-muted font-semibold block">
                  Хроника событий
                </span>
                <h2 className="text-[15.5px] xl:text-base font-serif font-bold text-ink leading-snug mt-0.5 truncate">
                  {exactYearCount > 0
                    ? `${pluralizeEvents(exactYearCount)} (${year < 0 ? `${Math.abs(year)} до н.э.` : `${year} г.`})`
                    : activeEra?.title ?? 'Все эпохи'}
                </h2>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {selectedEventId !== null && (
                  <button
                    type="button"
                    onClick={() => selectEvent(null)}
                    className="cursor-pointer text-[11px] text-muted-strong hover:text-ink px-2 py-1 rounded-lg bg-black/[0.04] hover:bg-black/[0.08] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    title="Сбросить выбор события (Esc)"
                    aria-label="Сбросить выбранное событие"
                  >
                    Сброс
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={showFilters}
                  aria-label="Фильтр категорий событий"
                  title="Фильтр по категориям"
                  className={`cursor-pointer h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    showFilters
                      ? 'bg-accent text-white border-accent'
                      : 'bg-black/[0.04] hover:bg-black/[0.08] border-transparent text-muted-strong hover:text-ink'
                  }`}
                >
                  <FilterIcon className="w-3.5 h-3.5" />
                  {selectedCategories.length > 0 && (
                    <span className="font-mono text-[10px] tabular-nums">
                      {selectedCategories.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleRightPanel}
                  aria-label="Свернуть панель хроники"
                  title="Свернуть панель (H)"
                  className="cursor-pointer w-7 h-7 rounded-lg bg-black/[0.04] hover:bg-black/[0.08] text-muted-strong hover:text-ink flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ChevronRightIcon className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Раскрываемый фильтр категорий (по требованию, освобождает место для карточек) */}
            <AnimatePresence initial={false}>
              {showFilters && (
                <m.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.16 }}
                  className="overflow-hidden shrink-0"
                >
                  {renderCategoryChips()}
                </m.div>
              )}
            </AnimatePresence>

            {/* Прокручиваемый список карточек событий */}
            <div
              ref={listRef}
              className="flex-1 overflow-y-auto atlas-scroll mt-2.5 pr-1 space-y-2.5"
              tabIndex={0}
              aria-label="Список исторических событий"
            >
              {exactYearCount === 0 && (
                <p className="text-[11px] leading-snug text-muted-soft bg-black/[0.03] border border-black/6 rounded-xl px-2.5 py-2">
                  {selectedCategories.length > 0
                    ? `В ${year < 0 ? `${Math.abs(year)} г. до н.э.` : `${year} г.`} нет событий выбранных категорий — показаны ближайшие.`
                    : `Событий точно в ${year < 0 ? `${Math.abs(year)} г. до н.э.` : `${year} г.`} нет — показаны ближайшие по хронологии.`}
                </p>
              )}
              <AnimatePresence initial={false}>
                {sortedEvents.map((ev) => (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    isSelected={selectedEventId === ev.id}
                    onSelect={(id) => selectEvent(selectedEventId === id ? null : id)}
                  />
                ))}
              </AnimatePresence>
            </div>
          </div>
          </m.section>
        )}
      </AnimatePresence>

      {/* 2. МОБИЛЬНАЯ ВЕРСИЯ: АДАПТИВНЫЙ BOTTOM SHEET (360–430px) */}
      <AnimatePresence>
        {isMobileSheetOpen && (
          <div
            className="flex md:hidden fixed inset-0 z-40 pointer-events-auto flex-col justify-end"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-sheet-title"
          >
            {/* Затемняющий оверлей */}
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
              onClick={() => {
                selectEvent(null);
                setMobileSheetOpen(false);
              }}
              className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
              aria-hidden="true"
            />

            {/* Панель Bottom Sheet */}
            <m.div
              ref={sheetPanelRef}
              tabIndex={-1}
              initial={{ y: shouldReduceMotion ? 0 : '100%' }}
              animate={{ y: 0 }}
              exit={{ y: shouldReduceMotion ? 0 : '100%' }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-h-[78vh] pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-card/98 backdrop-blur-md text-ink rounded-t-[24px] shadow-[0_-12px_40px_rgba(0,0,0,0.25)] border-t border-black/15 flex flex-col overflow-hidden focus:outline-none"
            >
              {/* Ручка перетаскивания */}
              <div
                onClick={() => {
                  selectEvent(null);
                  setMobileSheetOpen(false);
                }}
                className="w-full pt-3 pb-1.5 flex flex-col items-center cursor-pointer select-none shrink-0"
                role="button"
                aria-label="Закрыть панель событий"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectEvent(null);
                    setMobileSheetOpen(false);
                  }
                }}
              >
                <div className="w-10 h-1 rounded-full bg-black/20" />
              </div>

              {/* Шапка Bottom Sheet */}
              <div className="px-4 py-2 border-b border-black/8 flex items-center justify-between gap-2 shrink-0 bg-white/75">
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  {selectedEvent ? (
                    <>
                      {(() => {
                        const cat = CATEGORY_CONFIG[selectedEvent.category] ?? {
                          label: selectedEvent.category,
                          color: 'var(--color-teal)',
                        };
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-ink bg-black/[0.05] border border-black/10 shrink-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span>{cat.label}</span>
                          </span>
                        );
                      })()}

                      {(() => {
                        const cert = CERTAINTY_CONFIG[selectedEvent.certainty] ?? CERTAINTY_CONFIG.high;
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border shrink-0 ${cert.bgClass} ${cert.textClass} ${cert.borderClass}`}
                            title={cert.tooltip}
                          >
                            <CertaintyIcon certainty={selectedEvent.certainty} className="w-3 h-3" />
                            <span>{cert.label}</span>
                          </span>
                        );
                      })()}
                    </>
                  ) : (
                    <span
                      id="mobile-sheet-title"
                      className="font-serif font-bold text-sm text-ink"
                    >
                      Хроника событий ({year < 0 ? `${Math.abs(year)} до н.э.` : `${year} г.`})
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    selectEvent(null);
                    setMobileSheetOpen(false);
                  }}
                  className="cursor-pointer min-w-[44px] min-h-[44px] -mr-1 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-black/5 active:bg-black/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  aria-label="Закрыть карточку события"
                  title="Закрыть карточку"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Содержимое карточки события / списка */}
              <div className="flex-1 overflow-y-auto atlas-scroll p-4 space-y-4">
                {selectedEvent ? (
                  <article className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-serif font-bold text-accent uppercase tracking-wider tabular-nums">
                        {selectedEvent.date}
                        {selectedEvent.planned && (
                          <span className="ml-2 text-[10px] text-amber-900 font-sans font-medium px-1.5 py-0.5 bg-amber-100 rounded border border-amber-300">
                            запланировано
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-muted font-mono tabular-nums">
                        {selectedEvent.coords[0].toFixed(2)}° N, {selectedEvent.coords[1].toFixed(2)}° E
                      </span>
                    </div>

                    <h3
                      id="mobile-sheet-title"
                      className="text-base font-serif font-bold text-ink leading-snug"
                    >
                      {selectedEvent.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                      {selectedEvent.summary}
                    </p>

                    <div className="pt-1 flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleFlyToEvent(selectedEvent)}
                        className="cursor-pointer min-h-[44px] px-4 py-2 rounded-xl bg-accent text-white hover:bg-accent-strong active:bg-accent-deep text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        aria-label={`Центрировать карту на месте события: ${selectedEvent.title}`}
                      >
                        <CrosshairIcon className="w-4 h-4" />
                        <span>Показать на карте</span>
                      </button>

                      {selectedLinkedLayer && (
                        <button
                          type="button"
                          onClick={() => {
                            setHighlightedLayerId(
                              highlightedLayerId === selectedLinkedLayer.id
                                ? null
                                : selectedLinkedLayer.id
                            );
                          }}
                          className={`cursor-pointer min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            highlightedLayerId === selectedLinkedLayer.id
                              ? 'bg-ink text-white border-ink shadow-sm'
                              : 'bg-white text-ink border-black/15 hover:bg-black/5'
                          }`}
                          aria-label={`Территория: ${selectedLinkedLayer.title}. Нажмите для подсветки границ на карте.`}
                        >
                          <LayersIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[160px]">
                            {selectedLinkedLayer.shortTitle || selectedLinkedLayer.title}
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                ) : null}

                {/* Другие события периода + фильтр */}
                <div className="pt-3 border-t border-black/10">
                  {renderCategoryChips(true)}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] uppercase tracking-wider text-muted-soft font-bold">
                      {selectedEvent ? 'Другие события хроники' : 'События периода'}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted-soft">
                      показ. {sortedEvents.length}
                    </span>
                  </div>

                  {exactYearCount === 0 && (
                    <p className="mb-2 text-[11px] leading-snug text-muted-soft">
                      Событий точно в этом году нет — показаны ближайшие по хронологии.
                    </p>
                  )}

                  <div className="space-y-2">
                    {sortedEvents.map((ev) => {
                      const isCurrent = selectedEventId === ev.id;
                      const cat = CATEGORY_CONFIG[ev.category] ?? {
                        label: ev.category,
                        color: 'var(--color-teal)',
                      };

                      return (
                        <button
                          key={`sheet-ev-${ev.id}`}
                          type="button"
                          onClick={() => {
                            selectEvent(ev.id);
                            handleFlyToEvent(ev);
                          }}
                          aria-pressed={isCurrent}
                          aria-label={`Выбрать событие: ${ev.date}, ${ev.title}`}
                          className={`cursor-pointer w-full text-left min-h-[44px] p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            isCurrent
                              ? 'bg-white border-accent/60 ring-2 ring-accent/20 shadow-xs'
                              : 'bg-white/80 hover:bg-white border-black/10'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span className="text-[10.5px] font-serif font-bold text-accent shrink-0 tabular-nums">
                                {ev.date}
                              </span>
                              <span className="text-xs font-semibold text-ink truncate">
                                {ev.title}
                              </span>
                            </div>
                          </div>
                          <ChevronRightIcon className="w-4 h-4 text-muted shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
