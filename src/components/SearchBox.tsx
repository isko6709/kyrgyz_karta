import { useState, useRef, useEffect, useMemo } from 'react';
import { events, rulers, layers } from '../lib/data';
import { useStore } from '../store';
import { CATEGORY_CONFIG } from './EventCard';
import { BookOpenIcon, CloseIcon, CrownIcon, SearchIcon, SparklesIcon } from './Icons';
import type { HistEvent, Ruler } from '../types';

type SearchOption = { type: 'event'; ev: HistEvent } | { type: 'ruler'; ruler: Ruler };

export function SearchBox() {
  const {
    search,
    setSearch,
    setYear,
    selectEvent,
    setSelectedRulerId,
    setHighlightedLayerId,
    flyTo,
  } = useStore();
  const [isOpen, setIsOpen] = useState(false);
  // Активная опция combobox для клавиатурной навигации (↑/↓/Enter)
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isCompactPlaceholder, setIsCompactPlaceholder] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = (e: MediaQueryListEvent) => setIsCompactPlaceholder(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const query = search.trim().toLowerCase();

  // Поиск по событиям (title и summary)
  const matchedEvents = useMemo<HistEvent[]>(() => {
    if (!query) return [];
    return events
      .filter(
        (e) =>
          e.title.toLowerCase().includes(query) ||
          e.summary.toLowerCase().includes(query) ||
          e.date.toLowerCase().includes(query)
      )
      .slice(0, 8);
  }, [query]);

  // Поиск по правителям (name, role, display, note)
  const matchedRulers = useMemo<Ruler[]>(() => {
    if (!query) return [];
    return rulers
      .filter(
        (r) =>
          r.name.toLowerCase().includes(query) ||
          r.role.toLowerCase().includes(query) ||
          r.display.toLowerCase().includes(query) ||
          r.note.toLowerCase().includes(query)
      )
      .slice(0, 6);
  }, [query]);

  const hasResults = matchedEvents.length > 0 || matchedRulers.length > 0;

  // Плоский список опций для клавиатурной навигации (события, затем правители)
  const flatResults = useMemo<SearchOption[]>(
    () => [
      ...matchedEvents.map((ev) => ({ type: 'event' as const, ev })),
      ...matchedRulers.map((ruler) => ({ type: 'ruler' as const, ruler })),
    ],
    [matchedEvents, matchedRulers]
  );

  const resetActive = () => setActiveIndex(-1);

  const closeAndReset = () => {
    setIsOpen(false);
    resetActive();
  };

  // Закрытие при клике вне компонента
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeAndReset();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Выбор события: ставит год, выбирает событие и вызывает flyTo
  const handleSelectEvent = (ev: HistEvent) => {
    setYear(ev.year);
    selectEvent(ev.id, true);
    flyTo([ev.coords[1], ev.coords[0]], ev.zoom ?? 7, 1400);
    closeAndReset();
  };

  // Выбор правителя: ставит год (если задан), открывает карточку деятеля и вызывает flyTo к его территории
  const handleSelectRuler = (ruler: Ruler) => {
    if (ruler.from !== null) {
      setYear(ruler.from);
    }
    setSelectedRulerId(ruler.id);
    if (ruler.layer) {
      setHighlightedLayerId(ruler.layer);
      const linkedLayer = layers.find((l) => l.id === ruler.layer);
      if (linkedLayer) {
        const [w, s, e, n] = linkedLayer.bbox;
        const centerLng = (w + e) / 2;
        const centerLat = (s + n) / 2;
        flyTo([centerLng, centerLat], 6, 1400);
      }
    } else {
      setHighlightedLayerId(null);
      flyTo([74.7661, 41.2044], 6, 1400);
    }
    closeAndReset();
  };

  const selectItem = (item: SearchOption) => {
    if (item.type === 'event') {
      handleSelectEvent(item.ev);
    } else {
      handleSelectRuler(item.ruler);
    }
  };

  const optionId = (index: number) => `search-option-${index}`;

  const moveActive = (next: number) => {
    if (flatResults.length === 0) return;
    const clamped = Math.max(0, Math.min(flatResults.length - 1, next));
    setActiveIndex(clamped);
    document.getElementById(optionId(clamped))?.scrollIntoView({ block: 'nearest' });
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setSearch('');
      resetActive();
      return;
    }
    if (!isOpen || !hasResults) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveActive(activeIndex + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveActive(activeIndex <= 0 ? 0 : activeIndex - 1);
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && activeIndex < flatResults.length) {
        e.preventDefault();
        selectItem(flatResults[activeIndex]);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative w-full md:w-52 lg:w-60 select-none">
      {/* Поле ввода поиска */}
      <div className="relative flex items-center">
        <SearchIcon className="w-4 h-4 absolute left-2.5 sm:left-3 text-muted-strong pointer-events-none" />
        <input
          id="atlas-search-input"
          type="text"
          value={search}
          role="combobox"
          aria-expanded={isOpen && hasResults}
          aria-controls="search-results-list"
          aria-autocomplete="list"
          aria-activedescendant={
            isOpen && activeIndex >= 0 && activeIndex < flatResults.length
              ? optionId(activeIndex)
              : undefined
          }
          aria-label="Поиск по историческим событиям и правителям"
          onChange={(e) => {
            setSearch(e.target.value);
            setIsOpen(true);
            resetActive();
          }}
          onFocus={() => {
            setIsOpen(true);
            resetActive();
          }}
          onKeyDown={handleInputKeyDown}
          placeholder={isCompactPlaceholder ? 'Поиск...' : 'Поиск событий, ханов...'}
          className="w-full pl-8 pr-7 sm:pl-9 sm:pr-9 py-1.5 min-h-[40px] sm:min-h-[38px] rounded-full atlas-glass text-xs sm:text-[13px] text-ink placeholder-muted focus:outline-none focus:bg-white focus:ring-2 focus:ring-accent/35 focus:border-accent"
        />
        {!search && (
          <kbd
            aria-hidden="true"
            className="hidden lg:inline-flex items-center justify-center absolute right-2.5 px-1.5 py-0.5 text-[10px] font-mono text-muted-soft bg-black/[0.04] border border-black/10 rounded pointer-events-none"
          >
            /
          </kbd>
        )}
        {search && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              closeAndReset();
            }}
            aria-label="Очистить поисковый запрос"
            className="cursor-pointer absolute right-1 min-w-[34px] min-h-[34px] flex items-center justify-center text-muted-strong hover:text-ink hover:bg-black/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-full transition-colors"
            title="Очистить"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Выпадающий список результатов */}
      {isOpen && query && (
        <div
          id="search-results-list"
          role="listbox"
          aria-label="Результаты поиска"
          className="absolute top-full mt-2 left-0 min-w-[min(92vw,340px)] sm:min-w-0 sm:right-0 max-h-96 overflow-y-auto atlas-scroll atlas-dock rounded-2xl p-2 z-50"
        >
          {!hasResults ? (
            <div className="py-6 text-center text-xs text-muted-strong">
              Ничего не найдено по запросу «{search}»
            </div>
          ) : (
            <div className="space-y-3">
              {/* События */}
              {matchedEvents.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] uppercase tracking-wider font-semibold text-muted-strong">
                    События ({matchedEvents.length})
                  </div>
                  <div className="space-y-1">
                    {matchedEvents.map((ev, i) => {
                      const cat = CATEGORY_CONFIG[ev.category];
                      const isActive = i === activeIndex;
                      return (
                        <button
                          key={ev.id}
                          id={optionId(i)}
                          role="option"
                          aria-selected={isActive}
                          onClick={() => handleSelectEvent(ev)}
                          onMouseEnter={() => setActiveIndex(i)}
                          className={`cursor-pointer w-full text-left min-h-[44px] p-2 rounded-xl transition-colors flex flex-col justify-center gap-0.5 border focus:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                            isActive
                              ? 'bg-paper border-black/5'
                              : 'border-transparent hover:bg-paper hover:border-black/5'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10.5px]">
                            <span className="font-semibold text-accent">{ev.date}</span>
                            <span
                              className="px-1.5 py-0.5 rounded text-[9.5px] font-medium"
                              style={{
                                color: cat?.color ?? 'var(--color-ink)',
                                backgroundColor: cat?.bg ?? 'var(--color-pill-neutral)',
                              }}
                            >
                              {cat?.label}
                            </span>
                          </div>
                          <span className="text-xs font-medium text-ink leading-snug">
                            {ev.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Правители */}
              {matchedRulers.length > 0 && (
                <div className="pt-1 border-t border-black/5">
                  <div className="px-2 py-1 text-[10px] uppercase tracking-wider font-semibold text-muted-strong">
                    Правители и деятели ({matchedRulers.length})
                  </div>
                  <div className="space-y-1">
                    {matchedRulers.map((ruler, j) => {
                      const index = matchedEvents.length + j;
                      const isActive = index === activeIndex;
                      return (
                        <button
                          key={ruler.id}
                          id={optionId(index)}
                          role="option"
                          aria-selected={isActive}
                          onClick={() => handleSelectRuler(ruler)}
                          onMouseEnter={() => setActiveIndex(index)}
                          className={`cursor-pointer w-full text-left min-h-[44px] p-2 rounded-xl transition-colors flex items-center justify-between gap-2 border focus:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                            isActive
                              ? 'bg-paper border-black/5'
                              : 'border-transparent hover:bg-paper hover:border-black/5'
                          }`}
                        >
                          <div className="flex flex-col min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-ink truncate">
                                {ruler.name}
                              </span>
                              {ruler.legendary ? (
                                <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-semibold bg-purple-100 text-purple-900 border border-purple-200">
                                  <SparklesIcon className="w-2.5 h-2.5" />
                                  <span>Эпос</span>
                                </span>
                              ) : ruler.figureType === 'culture' ? (
                                <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                                  <BookOpenIcon className="w-2.5 h-2.5" />
                                  <span>Культура</span>
                                </span>
                              ) : (
                                <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-medium bg-black/5 text-muted-strong">
                                  <CrownIcon className="w-2.5 h-2.5" />
                                  <span>Правитель</span>
                                </span>
                              )}
                            </div>
                            <span className="text-[10.5px] text-muted-strong truncate">
                              {ruler.role}
                            </span>
                          </div>
                          <span className="text-[10px] font-medium text-muted-strong shrink-0">
                            {ruler.display}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
