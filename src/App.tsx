import { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { LazyMotion, AnimatePresence, m, useReducedMotion } from 'framer-motion';
import { RulerColumn } from './components/RulerColumn';
import { Timeline } from './components/Timeline';
import { EventList } from './components/EventList';
import { EraChips } from './components/EraChips';
import { SearchBox } from './components/SearchBox';
import {
  AlertTriangleIcon,
  CloseIcon,
  CompassIcon,
  GlobeIcon,
  InfoIcon,
  LayersIcon,
  ScrollTextIcon,
  SlidersIcon,
} from './components/Icons';
import { useHashSync } from './hooks/useHashSync';
import { usePlayback } from './hooks/usePlayback';
import { eraForYear, events } from './lib/data';
import { useStore } from './store';

const loadFeatures = () => import('framer-motion').then((res) => res.domAnimation);

const MapView = lazy(() =>
  import('./components/MapView').then((mod) => ({ default: mod.MapView }))
);

const LayersDebugModal = lazy(() =>
  import('./components/LayersDebugModal').then((mod) => ({ default: mod.LayersDebugModal }))
);
const AboutModal = lazy(() =>
  import('./components/AboutModal').then((mod) => ({ default: mod.AboutModal }))
);

function MapSkeleton() {
  return (
    <div
      className="w-full h-full bg-land flex items-center justify-center select-none"
      style={{
        backgroundImage: 'radial-gradient(rgba(43, 42, 40, 0.09) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
      aria-label="Загрузка исторической карты"
    >
      <div className="flex flex-col items-center gap-2.5 px-5 py-4 rounded-2xl atlas-glass text-ink-muted">
        <CompassIcon className="w-6 h-6 text-accent animate-pulse" />
        <span className="text-xs font-serif tracking-wide text-ink-soft">
          Подготовка исторической карты...
        </span>
      </div>
    </div>
  );
}

interface LayersMenuProps {
  compact?: boolean;
  onOpenAbout: () => void;
  onOpenDebug?: () => void;
}

function MapLayersMenu({ compact = false, onOpenAbout, onOpenDebug }: LayersMenuProps) {
  const shouldReduceMotion = useReducedMotion();
  const {
    year,
    showNeighbors,
    toggleNeighbors,
    showModernBorders,
    toggleModernBorders,
    showCampaigns,
    toggleCampaigns,
    showImperialLayers,
    toggleImperialLayers,
  } = useStore();
  const activeEra = eraForYear(year);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative select-none">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Слои карты и легенда точности границ"
        title="Слои карты, границы и легенда"
        className={`cursor-pointer rounded-full text-xs font-medium transition-all flex items-center justify-center gap-1.5 atlas-glass hover:bg-white active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          compact ? 'min-h-[42px] min-w-[42px] px-2.5' : 'min-h-[38px] px-3.5'
        } ${open ? 'bg-white ring-2 ring-accent/25 border-accent/40 text-ink' : 'text-ink-soft'}`}
      >
        <LayersIcon className="w-4 h-4 text-accent" />
        {!compact && <span className="font-semibold">Слои</span>}
        {showModernBorders && (
          <span
            className="w-1.5 h-1.5 rounded-full bg-accent shrink-0"
            title="Современные границы включены"
            aria-hidden="true"
          />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <m.div
            role="dialog"
            aria-label="Настройки слоёв и обозначения на карте"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : -6, scale: shouldReduceMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -6, scale: shouldReduceMotion ? 1 : 0.98 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: 'easeOut' }}
            className="absolute right-0 top-full mt-2 w-[min(90vw,310px)] atlas-dock rounded-2xl p-3.5 z-50 text-xs text-muted-strong space-y-3 origin-top-right"
          >
            <div className="flex items-center justify-between border-b border-black/8 pb-2">
              <span className="text-[10.5px] font-bold text-ink uppercase tracking-wider">
                Слои и легенда карты
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Закрыть меню слоёв"
                className="cursor-pointer w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-black/5 transition-colors"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Переключатели фоновых слоёв */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={toggleNeighbors}
                aria-pressed={showNeighbors}
                className="cursor-pointer w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/[0.03] hover:bg-black/[0.06] transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded shrink-0 border border-muted bg-neighbor"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-ink">Соседние государства</span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors ${
                    showNeighbors
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-muted border-black/15'
                  }`}
                >
                  {showNeighbors ? 'Вкл' : 'Выкл'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleModernBorders}
                aria-pressed={showModernBorders}
                className="cursor-pointer w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/[0.03] hover:bg-black/[0.06] transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GlobeIcon className="w-3.5 h-3.5 text-muted-strong" />
                  <span className="font-medium text-ink">Современные границы КР</span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors ${
                    showModernBorders
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-muted border-black/15'
                  }`}
                >
                  {showModernBorders ? 'Вкл' : 'Выкл'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleCampaigns}
                aria-pressed={showCampaigns}
                className="cursor-pointer w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/[0.03] hover:bg-black/[0.06] transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-4 border-t-2 border-dashed border-[#B91C1C] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-ink">Походы и маршруты</span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors ${
                    showCampaigns
                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                      : 'bg-white text-muted border-black/15'
                  }`}
                >
                  {showCampaigns ? 'Вкл' : 'Выкл'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleImperialLayers}
                aria-pressed={showImperialLayers}
                className="cursor-pointer w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-black/[0.03] hover:bg-black/[0.06] transition-colors text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded shrink-0 border border-dashed border-[#7B7468] bg-[#A39A8B]/25"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-ink">Внешние империи</span>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors ${
                    showImperialLayers
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-muted border-black/15'
                  }`}
                >
                  {showImperialLayers ? 'Вкл' : 'Выкл'}
                </span>
              </button>
            </div>

            {/* Обозначения точности исторических контуров */}
            <div className="pt-2 border-t border-black/8 space-y-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-3.5 h-3.5 rounded shrink-0 border-2 border-ink-soft"
                  style={{ backgroundColor: activeEra?.color ?? 'var(--color-teal)' }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-ink leading-tight">Кыргызские земли</div>
                  <div className="text-[10.5px] text-muted truncate">
                    {activeEra?.title ?? 'Исторический период'}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-[11px] text-muted">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-soft">
                  Точность границ
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 border-t-2 border-ink-soft shrink-0" aria-hidden="true" />
                  <span>Близко к современным границам</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-5 border-t-2 border-dashed border-ink-soft shrink-0" aria-hidden="true" />
                  <span>Приблизительная граница ядра</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="w-5 h-2.5 rounded-xs border border-dotted border-ink-soft shrink-0"
                    style={{
                      backgroundImage:
                        'repeating-linear-gradient(-45deg, rgba(43,42,40,0.24) 0 1px, transparent 1px 4px)',
                    }}
                    aria-hidden="true"
                  />
                  <span>Схематичный ареал (сфера влияния)</span>
                </div>
              </div>
            </div>

            <div className="text-[10px] leading-snug text-muted-soft pt-2 border-t border-black/8 flex items-center justify-between gap-2">
              <span>Границы и маршруты походов схематичны.</span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenAbout();
                }}
                className="cursor-pointer shrink-0 text-accent hover:underline font-semibold"
              >
                Подробнее →
              </button>
            </div>

            {onOpenDebug && (
              <div className="pt-2 border-t border-black/8">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenDebug();
                  }}
                  className="cursor-pointer w-full min-h-[34px] px-2.5 py-1.5 rounded-xl text-[11px] font-mono font-semibold text-purple-800 hover:text-purple-950 bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-colors flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-800"
                  title="Открыть режим отладки слоёв GeoJSON (?debug=layers)"
                >
                  <SlidersIcon className="w-3.5 h-3.5" />
                  <span>Отладка GeoJSON</span>
                </button>
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  const {
    year,
    selectedCategories,
    rightPanelOpen,
    toggleRightPanel,
    toggleFocusMode,
    showAboutModal,
    setShowAboutModal,
  } = useStore();

  const exactYearEventsCount = useMemo(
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

  const isDebugAllowed =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      (window.location.search.includes('debug=layers') ||
        window.location.hash.includes('debug=layers')));

  const [showDebugLayers, setShowDebugLayers] = useState(() => {
    return (
      isDebugAllowed &&
      (window.location.search.includes('debug=layers') ||
        window.location.hash.includes('debug=layers'))
    );
  });

  // Отслеживание изменений query params или hash для debug=layers и ?about
  useEffect(() => {
    const checkUrlParams = () => {
      const isDebug =
        window.location.search.includes('debug=layers') ||
        window.location.hash.includes('debug=layers');
      if (isDebug && isDebugAllowed) {
        setShowDebugLayers(true);
      }

      const isAbout =
        window.location.search.includes('about') ||
        window.location.hash.includes('about');
      if (isAbout) {
        setShowAboutModal(true);
      }
    };

    checkUrlParams();
    window.addEventListener('popstate', checkUrlParams);
    window.addEventListener('hashchange', checkUrlParams);
    return () => {
      window.removeEventListener('popstate', checkUrlParams);
      window.removeEventListener('hashchange', checkUrlParams);
    };
  }, [isDebugAllowed, setShowAboutModal]);

  // Глобальные горячие клавиши атласа: `/` для поиска, `H` для режима чистой карты
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('atlas-search-input')?.focus();
      } else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        e.preventDefault();
        toggleFocusMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFocusMode]);

  // Синхронизация URL хэш-ссылок (#event=ID, #year=YYYY, #cat=...)
  useHashSync();

  // Автовоспроизведение Play (каждые 5 сек по хронологии)
  usePlayback();

  // Ленивая инициализация тяжелого WebGL MapLibre:
  // При первом движении мыши, клике, таче или через 3.5 сек пассивного просмотра
  const [loadMap, setLoadMap] = useState(false);

  useEffect(() => {
    const triggerLoad = () => {
      setLoadMap(true);
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener('pointerdown', triggerLoad);
      window.removeEventListener('pointermove', triggerLoad);
      window.removeEventListener('keydown', triggerLoad);
      window.removeEventListener('touchstart', triggerLoad);
      window.removeEventListener('scroll', triggerLoad);
    };

    window.addEventListener('pointerdown', triggerLoad, { passive: true });
    window.addEventListener('pointermove', triggerLoad, { passive: true, once: true });
    window.addEventListener('keydown', triggerLoad, { passive: true });
    window.addEventListener('touchstart', triggerLoad, { passive: true });
    window.addEventListener('scroll', triggerLoad, { passive: true });

    const timer = setTimeout(triggerLoad, 3500);

    return () => {
      cleanup();
      clearTimeout(timer);
    };
  }, []);

  return (
    <LazyMotion features={loadFeatures} strict={false}>
      <div className="relative w-full h-screen supports-[height:100dvh]:h-dvh overflow-hidden bg-paper font-sans text-ink-soft">
        {/* 1. ПОЛНОЭКРАННАЯ КАРТА (MapLibre GL) */}
        <div className="absolute inset-0 z-0">
          {loadMap ? (
            <Suspense fallback={<MapSkeleton />}>
              <MapView />
            </Suspense>
          ) : (
            <div
              className="w-full h-full cursor-pointer"
              onClick={() => setLoadMap(true)}
              aria-label="Интерактивная карта Кыргызстана"
            >
              <MapSkeleton />
            </div>
          )}
        </div>

        {/* ОДНОСТРОЧНАЯ ПЛАВАЮЩАЯ КОМАНДНАЯ ПАНЕЛЬ */}
        <header className="absolute top-[max(0.625rem,env(safe-area-inset-top))] sm:top-3 inset-x-0 z-20 pointer-events-none px-2.5 sm:px-4">
          {/* МОБИЛЬНАЯ ВЕРСИЯ (< md): единая компактная строка без второго ряда */}
          <div className="pointer-events-auto flex md:hidden items-center gap-1.5 w-full">
            <div className="flex-1 min-w-0">
              <SearchBox />
            </div>

            <EraChips />

            <MapLayersMenu compact={true} onOpenAbout={() => setShowAboutModal(true)} />

            <button
              type="button"
              onClick={() => setShowAboutModal(true)}
              className="cursor-pointer min-h-[42px] min-w-[42px] rounded-full atlas-glass text-ink-soft hover:bg-white hover:text-ink flex items-center justify-center active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="О проекте, источниках и лицензиях"
              aria-label="О проекте"
            >
              <InfoIcon className="w-4 h-4 text-accent" />
            </button>
          </div>

          {/* ДЕСКТОПНАЯ ВЕРСИЯ (md+): 3-зонная облегчённая шапка */}
          <div className="hidden md:grid md:grid-cols-[1fr_auto_1fr] items-center gap-3 w-full max-w-[1600px] mx-auto">
            {/* Левая зона: Компактная эмблема атласа + Поиск */}
            <div className="pointer-events-auto flex items-center gap-2 justify-self-start min-w-0">
              <button
                type="button"
                onClick={() => setShowAboutModal(true)}
                title="Кыргызстан сквозь века — о проекте"
                aria-label="Кыргызстан сквозь века: информация о проекте"
                className="cursor-pointer shrink-0 w-[38px] h-[38px] rounded-full atlas-glass hover:bg-white transition-all flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.97]"
              >
                <CompassIcon className="w-4 h-4 text-accent" />
              </button>

              <SearchBox />
            </div>

            {/* Центральная зона: Компактный переключатель эпох */}
            <div className="pointer-events-auto justify-self-center">
              <EraChips />
            </div>

            {/* Правая зона: Хроника, Слои, О проекте */}
            <div className="pointer-events-auto flex items-center gap-2 justify-self-end">
              <button
                type="button"
                onClick={toggleRightPanel}
                aria-expanded={rightPanelOpen}
                aria-label={
                  rightPanelOpen
                    ? 'Скрыть панель хроники событий'
                    : `Открыть хронику событий (${exactYearEventsCount})`
                }
                title={rightPanelOpen ? 'Скрыть хронику (H)' : 'Открыть хронику событий'}
                className={`cursor-pointer min-h-[38px] px-3.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 border active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  rightPanelOpen
                    ? 'bg-accent text-white border-accent shadow-sm hover:bg-accent-strong'
                    : 'atlas-glass text-ink-soft hover:bg-white hover:text-ink'
                }`}
              >
                <ScrollTextIcon
                  className={`w-4 h-4 ${rightPanelOpen ? 'text-white' : 'text-accent'}`}
                />
                <span>Хроника</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-mono tabular-nums ${
                    rightPanelOpen
                      ? 'bg-white/20 text-white'
                      : 'bg-accent/12 text-accent'
                  }`}
                >
                  {exactYearEventsCount}
                </span>
              </button>

              <MapLayersMenu
                compact={false}
                onOpenAbout={() => setShowAboutModal(true)}
                onOpenDebug={isDebugAllowed ? () => setShowDebugLayers(true) : undefined}
              />

              <div className="relative group/disclaimer">
                <button
                  type="button"
                  onClick={() => setShowAboutModal(true)}
                  className="cursor-pointer w-[38px] h-[38px] rounded-full transition-all atlas-glass text-ink-soft hover:bg-white hover:text-ink flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-[0.97]"
                  title="О проекте, источниках, лицензиях и авторах фото"
                  aria-label="О проекте и историческая справка"
                >
                  <InfoIcon className="w-4 h-4 text-accent" />
                </button>

                <div
                  role="tooltip"
                  className="pointer-events-none absolute right-0 top-full mt-2 hidden group-hover/disclaimer:block group-focus-within/disclaimer:block w-72 p-3 rounded-2xl bg-ink text-white text-xs leading-relaxed shadow-xl border border-white/10 z-50 text-left"
                >
                  <div className="font-semibold text-white mb-1 flex items-center gap-1.5">
                    <AlertTriangleIcon className="w-3.5 h-3.5 text-amber-300" />
                    <span>Историческая справка</span>
                  </div>
                  <p className="text-white/80 text-[11.5px] leading-snug">
                    Границы схематичны. Даты до XIX века приблизительны.
                  </p>
                  <div className="mt-1.5 pt-1.5 border-t border-white/10 text-[10.5px] text-accent-light">
                    Нажмите для источников и лицензий
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* 2. ЛЕВАЯ КОЛОНКА: ПРАВИТЕЛИ И ГОСУДАРСТВА */}
        <RulerColumn />

        {/* 3. ПРАВАЯ КОЛОНКА: КАРТОЧКИ СОБЫТИЙ */}
        <EventList />

        {/* 4. ТАЙМЛАЙН СНИЗУ */}
        <Timeline />

        {/* 5. МОДАЛЬНЫЙ РЕЖИМ ОТЛАДКИ GEOJSON СЛОЁВ (?debug=layers) */}
        {showDebugLayers && (
          <Suspense fallback={null}>
            <LayersDebugModal
              onClose={() => {
                setShowDebugLayers(false);
                if (window.location.search.includes('debug=layers')) {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('debug');
                  window.history.replaceState(null, '', url.pathname + url.hash);
                }
              }}
            />
          </Suspense>
        )}

        {/* 6. МОДАЛЬНОЕ ОКНО «О ПРОЕКТЕ» (?about / #about) */}
        {showAboutModal && (
          <Suspense fallback={null}>
            <AboutModal
              onClose={() => {
                setShowAboutModal(false);
                if (
                  window.location.search.includes('about') ||
                  window.location.hash.includes('about')
                ) {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('about');
                  const cleanHash = url.hash.replace(/[#&?]about(=true)?/g, '');
                  window.history.replaceState(
                    null,
                    '',
                    url.pathname + (url.search ? url.search : '') + (cleanHash !== '#' ? cleanHash : '')
                  );
                }
              }}
            />
          </Suspense>
        )}
      </div>
    </LazyMotion>
  );
}
