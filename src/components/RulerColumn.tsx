import { useEffect, useMemo, useState } from 'react';
import { m, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  rulersForYear,
  layersForYear,
  layers,
  events,
  rulers,
  legendaryFigures,
  eraForYear,
} from '../lib/data';
import { useStore } from '../store';
import { RulerAvatar } from './RulerAvatar';
import { useLayerCacheEntry, isLayerWithoutPolygon } from '../lib/layersCache';
import { getPortrait, loadCredits, type PortraitCredit } from '../lib/portrait';
import { CERTAINTY_CONFIG } from '../lib/categories';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  CertaintyIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CompassIcon,
  CrownIcon,
  InfoIcon,
  LandmarkIcon,
  LayersIcon,
  ScrollTextIcon,
  SparklesIcon,
} from './Icons';
import type { LayerRole, Ruler } from '../types';

function rolePriority(role?: LayerRole): number {
  if (role === 'focus') return 2;
  if (role === 'regional') return 1;
  return 0;
}

function formatRulerYears(ruler: Ruler): string {
  if (ruler.from === null || ruler.to === null) {
    return ruler.display;
  }
  const fromStr = ruler.from < 0 ? `${Math.abs(ruler.from)} до н.э.` : `${ruler.from}`;
  const toStr = ruler.to < 0 ? `${Math.abs(ruler.to)} до н.э.` : `${ruler.to}`;
  return `${fromStr} – ${toStr}`;
}

export function RulerColumn() {
  const shouldReduceMotion = useReducedMotion();
  const {
    year,
    selectedEventId,
    selectedRulerId,
    selectedCategories,
    highlightedLayerId,
    activeLayerInfoId,
    leftPanelOpen,
    toggleLeftPanel,
    setSelectedRulerId,
    setHighlightedLayerId,
    setActiveLayerInfoId,
    setMobileSheetOpen,
    flyTo,
  } = useStore();

  const [legendsOpen, setLegendsOpen] = useState(false);
  const [layerInfoOpen, setLayerInfoOpen] = useState(false);
  const [expandedOtherLayersYear, setExpandedOtherLayersYear] = useState<number | null>(null);
  const [creditsMap, setCreditsMap] = useState<Record<string, PortraitCredit>>({});
  const showAllOtherLayers = expandedOtherLayersYear === year;

  useEffect(() => {
    let active = true;
    loadCredits().then((credits) => {
      if (active && credits) {
        setCreditsMap(credits);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const activeEra = eraForYear(year);
  const activeRulers = useMemo(() => rulersForYear(year), [year]);
  const legends = useMemo(() => legendaryFigures(), []);
  const selectedRuler = useMemo(
    () => (selectedRulerId ? rulers.find((r) => r.id === selectedRulerId) ?? null : null),
    [selectedRulerId]
  );
  const isLegendsExpanded = legendsOpen || Boolean(selectedRuler?.legendary);
  const activeLayers = useMemo(() => layersForYear(year), [year]);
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

  // Приоритет слоёв: подсвеченный -> роль (focus > regional > imperial) -> с правителем -> позднейший
  const sortedLayers = useMemo(() => {
    const rulerLayerIds = new Set(activeRulers.map((r) => r.layer).filter(Boolean));

    return [...activeLayers].sort((a, b) => {
      if (a.id === highlightedLayerId && b.id !== highlightedLayerId) return -1;
      if (b.id === highlightedLayerId && a.id !== highlightedLayerId) return 1;

      const roleDiff = rolePriority(b.role ?? 'regional') - rolePriority(a.role ?? 'regional');
      if (roleDiff !== 0) return roleDiff;

      const aHasRuler = rulerLayerIds.has(a.id);
      const bHasRuler = rulerLayerIds.has(b.id);
      if (aHasRuler && !bHasRuler) return -1;
      if (!aHasRuler && bHasRuler) return 1;

      return b.from - a.from;
    });
  }, [activeLayers, activeRulers, highlightedLayerId]);

  const primaryLayer = sortedLayers[0] ?? null;
  const otherLayers = sortedLayers.slice(1);

  const primaryLayerEntry = useLayerCacheEntry(primaryLayer?.id);
  const isPrimaryWithoutPolygon = primaryLayer ? isLayerWithoutPolygon(primaryLayerEntry) : false;

  useEffect(() => {
    if (!selectedRulerId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedRulerId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRulerId, setSelectedRulerId]);

  const handleRulerClick = (ruler: Ruler) => {
    const nextSelected = selectedRulerId === ruler.id ? null : ruler.id;
    setSelectedRulerId(nextSelected);
    if (ruler.layer) {
      setHighlightedLayerId(
        nextSelected !== null
          ? ruler.layer
          : highlightedLayerId === ruler.layer
          ? null
          : highlightedLayerId
      );
    }
  };

  return (
    <>
      {/* 1. КОМПАКТНАЯ МИНИ-КАРТОЧКА ГОСУДАРСТВА И ПРАВИТЕЛЕЙ (когда панель свёрнута и не открыт попап события) */}
      <AnimatePresence>
        {!leftPanelOpen && selectedEventId === null && (
          <m.aside
            key="left-mini-hud"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -12 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: 'easeOut' }}
            aria-label="Краткая сводка: государство и правители"
            className="hidden md:flex fixed left-4 top-[62px] w-[256px] z-10 flex-col pointer-events-auto atlas-glass rounded-2xl overflow-hidden select-none"
          >
            {/* Акцентная полоса текущей эпохи сверху */}
            <div
              aria-hidden="true"
              className="h-[3px] w-full shrink-0"
              style={{ backgroundColor: activeEra?.color ?? 'var(--color-accent)' }}
            />

            {/* Кликабельная шапка государства */}
            <button
              type="button"
              onClick={toggleLeftPanel}
              aria-expanded={false}
              aria-label={`Развернуть панель государства: ${primaryLayer ? primaryLayer.title : 'Кыргызские земли'}`}
              title="Развернуть подробную панель (H)"
              className="cursor-pointer w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-black/[0.03] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div className="min-w-0">
                <div className="font-serif font-bold text-[12.5px] uppercase tracking-wide text-ink leading-tight truncate">
                  {primaryLayer ? primaryLayer.shortTitle || primaryLayer.title : 'Кыргызские земли'}
                </div>
                {primaryLayer && (
                  <div className="text-[10.5px] font-mono tabular-nums text-muted mt-0.5">
                    {primaryLayer.from < 0
                      ? `${Math.abs(primaryLayer.from)} до н.э.`
                      : primaryLayer.from}
                    –
                    {primaryLayer.to < 0
                      ? `${Math.abs(primaryLayer.to)} до н.э.`
                      : primaryLayer.to}
                  </div>
                )}
              </div>
              <ChevronDownIcon className="w-4 h-4 text-muted-strong shrink-0" />
            </button>

            {/* Компактный превью-список правителей */}
            {activeRulers.length > 0 && (
              <div className="px-2 pb-1.5 pt-1 border-t border-black/6 space-y-1">
                {activeRulers.slice(0, 2).map((ruler) => {
                  const isCardSelected = selectedRulerId === ruler.id;
                  return (
                    <button
                      key={`mini-${ruler.id}`}
                      type="button"
                      onClick={() => handleRulerClick(ruler)}
                      aria-pressed={isCardSelected}
                      title={`${ruler.name} (${formatRulerYears(ruler)}) — открыть карточку`}
                      className={`cursor-pointer w-full px-1.5 py-1 rounded-xl flex items-center gap-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isCardSelected
                          ? 'bg-white ring-1 ring-accent/40 shadow-xs'
                          : 'hover:bg-white/75'
                      }`}
                    >
                      <div className="shrink-0">
                        <RulerAvatar ruler={ruler} size={28} compact={true} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-semibold text-ink truncate leading-tight">
                          {ruler.name}
                        </div>
                        <div className="text-[10px] text-muted font-mono tabular-nums truncate">
                          {formatRulerYears(ruler)}
                        </div>
                      </div>
                    </button>
                  );
                })}
                {activeRulers.length > 2 && (
                  <button
                    type="button"
                    onClick={toggleLeftPanel}
                    className="cursor-pointer w-full px-2 py-0.5 text-left text-[10.5px] font-medium text-accent hover:underline"
                  >
                    + ещё {activeRulers.length - 2}
                  </button>
                )}
              </div>
            )}

            {/* Нижняя ссылка-футер для раскрытия */}
            <button
              type="button"
              onClick={toggleLeftPanel}
              className="cursor-pointer w-full px-3 py-1.5 border-t border-black/6 bg-black/[0.02] hover:bg-black/[0.04] text-[10.5px] font-medium text-muted-strong hover:text-ink flex items-center justify-between transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="truncate">
                {otherLayers.length > 0
                  ? `Подробнее · ещё ${otherLayers.length} ${otherLayers.length === 1 ? 'слой' : 'слоя'}`
                  : legends.length > 0
                  ? `Подробнее · легенды (${legends.length})`
                  : 'Подробнее о периоде'}
              </span>
              <ChevronRightIcon className="w-3.5 h-3.5 shrink-0 opacity-70" />
            </button>
          </m.aside>
        )}
      </AnimatePresence>

      {/* 2. ДЕСКТОПНАЯ КОЛОНКА (выдвижная слева) */}
      <AnimatePresence>
        {leftPanelOpen && (
          <m.aside
            key="left-drawer"
            initial={{ opacity: 0, x: shouldReduceMotion ? 0 : -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: shouldReduceMotion ? 0 : -20 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
            className="hidden md:flex fixed left-4 top-[62px] bottom-[96px] w-[292px] xl:w-[308px] z-20 flex-col pointer-events-none"
            aria-label="Правители и исторические деятели"
          >
          <div className="pointer-events-auto relative flex-1 flex flex-col atlas-glass rounded-2xl overflow-hidden">
            {/* Акцентная полоса текущей эпохи сверху */}
            <div
              aria-hidden="true"
              className="h-[3px] w-full shrink-0"
              style={{ backgroundColor: activeEra?.color ?? 'var(--color-accent)' }}
            />

            <div className="flex-1 flex flex-col p-3.5 overflow-hidden">
              {/* Шапка: Государство / Слой */}
              <header className="border-b border-black/8 pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] uppercase tracking-wider text-muted font-semibold shrink-0">
                      Государство
                    </span>
                    {primaryLayer && (
                      <span className="text-[10.5px] font-mono tabular-nums text-muted truncate">
                        {primaryLayer.from < 0
                          ? `${Math.abs(primaryLayer.from)} до н.э.`
                          : primaryLayer.from}
                        –
                        {primaryLayer.to < 0
                          ? `${Math.abs(primaryLayer.to)} до н.э.`
                          : primaryLayer.to}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={toggleLeftPanel}
                    aria-label="Свернуть панель правителей"
                    title="Свернуть панель (H)"
                    className="cursor-pointer w-7 h-7 rounded-lg bg-black/[0.04] hover:bg-black/[0.08] text-muted-strong hover:text-ink flex items-center justify-center shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <ChevronLeftIcon className="w-4 h-4" />
                  </button>
                </div>

                <h2 className="text-[15.5px] xl:text-[17px] font-serif font-bold tracking-wide text-ink uppercase leading-snug mt-1">
                  {primaryLayer ? primaryLayer.title : 'Кыргызские земли'}
                </h2>

                {/* Статус точности границ активного слоя */}
                {primaryLayer && isPrimaryWithoutPolygon ? (
                  <div className="mt-2 px-2.5 py-1.5 rounded-xl bg-amber-50/90 border border-amber-300 text-[11px] text-amber-900 flex items-center gap-1.5">
                    <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                    <span className="font-medium leading-tight">
                      Границы неизвестны или не восстановлены
                    </span>
                  </div>
                ) : primaryLayer && primaryLayerEntry?.precision ? (
                  <div className="mt-2">
                    <div
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] flex items-center justify-between gap-1.5 ${
                        primaryLayerEntry.precision === 3
                          ? 'bg-stone-100/80 border-black/10 text-muted-strong'
                          : primaryLayerEntry.precision === 2
                          ? 'bg-amber-50/75 border-amber-200/80 text-amber-900'
                          : 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {primaryLayerEntry.precision === 1 ? (
                          <CheckCircleIcon className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                        ) : primaryLayerEntry.precision === 2 ? (
                          <LayersIcon className="w-3.5 h-3.5 shrink-0 text-amber-800" />
                        ) : (
                          <CompassIcon className="w-3.5 h-3.5 shrink-0 text-muted-strong" />
                        )}
                        <span className="font-medium leading-tight truncate">
                          {primaryLayerEntry.precision === 3
                            ? 'Схематичный ареал'
                            : primaryLayerEntry.precision === 2
                            ? 'Приблизительно (адм.-1)'
                            : 'Близко к современным границам'}
                        </span>
                      </div>
                      {(primaryLayerEntry.geometryBasis ||
                        (primaryLayerEntry.knownIssues &&
                          primaryLayerEntry.knownIssues.length > 0)) && (
                        <button
                          type="button"
                          onClick={() => {
                            const isCurrentlyShown =
                              layerInfoOpen || activeLayerInfoId === primaryLayer.id;
                            setLayerInfoOpen(!isCurrentlyShown);
                            if (isCurrentlyShown && activeLayerInfoId === primaryLayer.id) {
                              setActiveLayerInfoId(null);
                            }
                          }}
                          aria-expanded={layerInfoOpen || activeLayerInfoId === primaryLayer.id}
                          aria-label="Подробнее об источнике и ограничениях границ слоя"
                          title="Источник и известные ограничения границ"
                          className="cursor-pointer w-5 h-5 rounded-full bg-white/85 hover:bg-white border border-black/15 text-ink flex items-center justify-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <InfoIcon className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {(layerInfoOpen || activeLayerInfoId === primaryLayer.id) && (
                      <div className="mt-1.5 p-2.5 rounded-xl bg-surface border border-black/8 text-[10.5px] text-ink-muted space-y-1">
                        {primaryLayer.note && (
                          <p className="font-medium text-ink leading-snug">{primaryLayer.note}</p>
                        )}
                        {primaryLayerEntry.geometryBasis && (
                          <p className="leading-snug">{primaryLayerEntry.geometryBasis}</p>
                        )}
                        {primaryLayerEntry.knownIssues &&
                          primaryLayerEntry.knownIssues.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
                              {primaryLayerEntry.knownIssues.map((issue, idx) => (
                                <li key={idx} className="leading-snug">
                                  {issue}
                                </li>
                              ))}
                            </ul>
                          )}
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Дополнительные слои */}
                {otherLayers.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-black/6">
                    <span className="text-[9.5px] uppercase tracking-wider text-muted font-semibold block mb-1">
                      Также в этот период:
                    </span>
                    <ul className="space-y-1">
                      {(showAllOtherLayers ? otherLayers : otherLayers.slice(0, 3)).map((l) => {
                        const isHighlighted = l.id === highlightedLayerId;
                        const isImperial = l.role === 'imperial';
                        return (
                          <li key={l.id}>
                            <button
                              type="button"
                              onClick={() =>
                                setHighlightedLayerId(isHighlighted ? null : l.id)
                              }
                              aria-pressed={isHighlighted}
                              aria-label={`${l.title}: ${
                                l.from < 0 ? `${Math.abs(l.from)} до н.э.` : l.from
                              }–${
                                l.to < 0 ? `${Math.abs(l.to)} до н.э.` : l.to
                              }. Нажмите для подсветки на карте`}
                              className={`cursor-pointer w-full text-left flex items-baseline justify-between gap-2 text-xs px-2 py-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                                isHighlighted
                                  ? 'bg-accent/14 text-ink font-semibold ring-1 ring-accent/30'
                                  : 'text-ink-soft hover:bg-black/[0.04]'
                              }`}
                              title={l.note ? `${l.title}: ${l.note}` : l.title}
                            >
                              <span className="font-medium leading-snug truncate flex items-center gap-1.5 min-w-0">
                                <span className="truncate">{l.title}</span>
                                {isImperial && (
                                  <span className="shrink-0 text-[9px] px-1 py-0.2 rounded bg-black/[0.05] text-muted-soft font-normal">
                                    империя
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] text-muted font-mono tabular-nums shrink-0 whitespace-nowrap">
                                {l.from < 0 ? `${Math.abs(l.from)} до н.э.` : l.from}–
                                {l.to < 0 ? `${Math.abs(l.to)} до н.э.` : l.to}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                    {otherLayers.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setExpandedOtherLayersYear(showAllOtherLayers ? null : year)}
                        className="cursor-pointer mt-1 px-2 py-0.5 text-[10.5px] font-medium text-accent hover:underline"
                      >
                        {showAllOtherLayers ? 'Свернуть' : `Показать ещё ${otherLayers.length - 3}`}
                      </button>
                    )}
                  </div>
                )}
              </header>

              {/* Список правителей текущего года */}
              <div
                className="flex-1 overflow-y-auto atlas-scroll mt-2.5 pr-1 space-y-2.5"
                tabIndex={0}
                aria-label="Список исторических деятелей и правителей"
              >
                <div className="flex items-center justify-between text-[11px] text-muted pb-1 border-b border-black/6">
                  <span className="font-medium">Правители и деятели ({activeRulers.length})</span>
                  <span className="font-mono tabular-nums">
                    {year < 0 ? `${Math.abs(year)} до н.э.` : `${year} г.`}
                  </span>
                </div>

                {activeRulers.length === 0 ? (
                  <div className="text-center py-10 px-2 text-xs text-muted">
                    <p className="font-serif text-sm text-ink-soft">Нет зафиксированных деятелей</p>
                    <p className="mt-1 leading-relaxed">
                      для {year < 0 ? `${Math.abs(year)} г. до н.э.` : `${year} года`}.
                    </p>
                  </div>
                ) : activeRulers.length === 1 ? (
                  /* Один деятель — горизонтальная карточка */
                  <div className="pt-0.5">
                    {(() => {
                      const ruler = activeRulers[0];
                      const isLayerActive =
                        ruler.layer !== null && ruler.layer === highlightedLayerId;
                      const isCardSelected = selectedRulerId === ruler.id;
                      const isCulture = ruler.figureType === 'culture';
                      const isConditionalPortrait =
                        ruler.imageType === 'none' || getPortrait(ruler.id).isPlaceholder;
                      const linkedLayer = ruler.layer
                        ? layers.find((l) => l.id === ruler.layer)
                        : null;
                      const yearsDisplay = formatRulerYears(ruler);

                      return (
                        <m.button
                          type="button"
                          layout={!shouldReduceMotion}
                          initial={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.96 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
                          onClick={() => handleRulerClick(ruler)}
                          aria-pressed={isCardSelected || isLayerActive}
                          aria-label={`${ruler.name}, ${isCulture ? 'деятель культуры' : 'правитель'}, ${ruler.display}`}
                          className={`cursor-pointer w-full p-3 rounded-2xl transition-all flex items-center gap-3 border text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                            isCardSelected || isLayerActive
                              ? 'bg-white border-accent/60 ring-2 ring-accent/20 shadow-md'
                              : 'bg-white/75 border-black/8 hover:bg-white hover:border-black/15 hover:shadow-sm'
                          }`}
                          title={
                            linkedLayer
                              ? `${ruler.name} (${ruler.display})\nГосударство: ${linkedLayer.title}\nНажмите для подробностей и подсветки`
                              : `${ruler.name} (${ruler.display})`
                          }
                        >
                          <div className="shrink-0">
                            <RulerAvatar ruler={ruler} size={54} compact={true} />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isCulture ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                                  <BookOpenIcon className="w-2.5 h-2.5" />
                                  <span>Культура</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium text-muted-strong bg-black/[0.05]">
                                  <CrownIcon className="w-2.5 h-2.5" />
                                  <span>Правитель</span>
                                </span>
                              )}
                              <span className="text-[11px] font-serif font-bold text-accent tabular-nums">
                                {yearsDisplay}
                              </span>
                            </div>

                            <h3 className="font-serif font-bold text-sm text-ink leading-tight mt-1">
                              {ruler.name}
                            </h3>

                            <p className="text-[11px] text-muted leading-snug mt-0.5 line-clamp-2">
                              {ruler.role}
                            </p>

                            {isConditionalPortrait ? (
                              <span className="block text-[9.5px] italic text-muted-soft mt-0.5">
                                условное изображение
                              </span>
                            ) : ruler.imageType === 'historical-art' ? (
                              <span className="block text-[9.5px] italic text-muted-soft mt-0.5 leading-snug">
                                Прижизненное/придворное изображение, не фотография
                              </span>
                            ) : null}

                            {ruler.layer && (
                              <div className="mt-1.5 text-[9.5px] font-medium">
                                <span
                                  className={`px-2 py-0.5 rounded-full ${
                                    isLayerActive
                                      ? 'bg-accent text-white'
                                      : 'text-accent bg-accent/10'
                                  }`}
                                >
                                  {isLayerActive ? '● Слой подсвечен' : 'Слой на карте →'}
                                </span>
                              </div>
                            )}
                          </div>
                        </m.button>
                      );
                    })()}
                  </div>
                ) : (
                  /* Несколько деятелей — сетка 2 колонки */
                  <div className="grid grid-cols-2 gap-2 justify-items-center pt-0.5">
                    <AnimatePresence initial={false}>
                      {activeRulers.map((ruler) => {
                        const isLayerActive =
                          ruler.layer !== null && ruler.layer === highlightedLayerId;
                        const isCardSelected = selectedRulerId === ruler.id;
                        const isCulture = ruler.figureType === 'culture';
                        const linkedLayer = ruler.layer
                          ? layers.find((l) => l.id === ruler.layer)
                          : null;

                        return (
                          <m.button
                            key={ruler.id}
                            type="button"
                            layout={!shouldReduceMotion}
                            initial={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.94 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.94 }}
                            transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
                            onClick={() => handleRulerClick(ruler)}
                            aria-pressed={isCardSelected || isLayerActive}
                            aria-label={`${ruler.name}, ${isCulture ? 'деятель культуры' : 'правитель'}, ${ruler.display}.${linkedLayer ? ` Государство: ${linkedLayer.title}. Подсветить территорию` : ''}`}
                            className={`cursor-pointer w-full p-2 rounded-2xl transition-all flex flex-col items-center border text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                              isCardSelected || isLayerActive
                                ? 'bg-white border-accent/60 ring-2 ring-accent/20 shadow-md'
                                : 'bg-white/75 border-black/8 hover:bg-white hover:border-black/15 hover:shadow-sm'
                            }`}
                            title={
                              linkedLayer
                                ? `${ruler.name} (${ruler.display})\nГосударство: ${linkedLayer.title}\nНажмите для подсветки территории`
                                : `${ruler.name} (${ruler.display})`
                            }
                          >
                            <RulerAvatar ruler={ruler} size={56} />

                            {isCulture ? (
                              <span className="mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                                <BookOpenIcon className="w-2.5 h-2.5" />
                                <span>Культура</span>
                              </span>
                            ) : (
                              <span className="mt-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium text-muted-strong bg-black/[0.05] inline-flex items-center gap-1">
                                <CrownIcon className="w-2.5 h-2.5" />
                                <span>Правитель</span>
                              </span>
                            )}

                            <p className="mt-0.5 text-[10px] text-muted leading-tight line-clamp-2 px-0.5 font-normal">
                              {ruler.role}
                            </p>

                            <span className="mt-1 text-[10.5px] font-semibold text-ink tabular-nums">
                              {formatRulerYears(ruler)}
                            </span>

                            {ruler.layer && (
                              <span
                                className={`mt-1 text-[9.5px] px-1.5 py-0.5 rounded-full font-medium transition-colors ${
                                  isLayerActive
                                    ? 'bg-accent text-white'
                                    : 'text-accent bg-accent/8'
                                }`}
                              >
                                {isLayerActive ? '● Подсвечен' : 'Слой на карте'}
                              </span>
                            )}
                          </m.button>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}

                {/* Блок «Легенды и эпос» */}
                {legends.length > 0 && (
                  <section aria-label="Легенды и эпос" className="pt-2 border-t border-black/8">
                    <button
                      type="button"
                      onClick={() => setLegendsOpen((v) => !v)}
                      aria-expanded={isLegendsExpanded}
                      className="cursor-pointer w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-left hover:bg-black/[0.04] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-muted-strong">
                        <SparklesIcon className="w-3.5 h-3.5 text-accent" />
                        <span>Легенды и эпос ({legends.length})</span>
                      </span>
                      {isLegendsExpanded ? (
                        <ChevronDownIcon className="w-3.5 h-3.5 text-muted" />
                      ) : (
                        <ChevronRightIcon className="w-3.5 h-3.5 text-muted" />
                      )}
                    </button>

                    {isLegendsExpanded && (
                      <div className="mt-1.5 space-y-2">
                        <p className="text-[10.5px] text-muted-soft px-2">
                          Вне линейной хронологии
                        </p>
                        {legends.map((legend) => {
                          const isCardSelected = selectedRulerId === legend.id;
                          const isConditionalPortrait =
                            legend.imageType === 'none' || getPortrait(legend.id).isPlaceholder;
                          return (
                            <button
                              key={legend.id}
                              type="button"
                              onClick={() => handleRulerClick(legend)}
                              aria-pressed={isCardSelected}
                              className={`cursor-pointer w-full p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                                isCardSelected
                                  ? 'bg-white border-accent/60 ring-2 ring-accent/20 shadow-sm'
                                  : 'bg-surface border-black/8 hover:bg-white hover:border-black/15'
                              }`}
                            >
                              <div className="shrink-0">
                                <RulerAvatar ruler={legend} size={42} compact={true} />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-serif font-bold text-xs text-ink">
                                    {legend.name}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-medium bg-purple-50 text-purple-900 border border-purple-200">
                                    {legend.display}
                                  </span>
                                </div>
                                <p className="text-[10.5px] text-muted leading-snug mt-0.5 line-clamp-2">
                                  {legend.role}
                                </p>
                                {isConditionalPortrait && (
                                  <span className="text-[9.5px] italic text-muted-soft block mt-0.5">
                                    условное изображение
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
              </div>
            </div>
          </div>
          </m.aside>
        )}
      </AnimatePresence>

      {/* 3. МОБИЛЬНАЯ ВЕРСИЯ: НИЖНЯЯ ПОЛОСА КОНТЕКСТА НАД ТАЙМЛАЙНОМ */}
      <aside
        className="flex md:hidden fixed bottom-[140px] inset-x-0 z-20 pointer-events-none px-2.5"
        aria-label="Контекст периода: государство, правители и хроника (мобильная версия)"
      >
        <div className="pointer-events-auto w-full flex items-center gap-1.5">
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {/* Плашка названия государства */}
            <button
              type="button"
              onClick={() => {
                if (primaryLayer) {
                  setHighlightedLayerId(
                    highlightedLayerId === primaryLayer.id ? null : primaryLayer.id
                  );
                }
              }}
              aria-label={`${primaryLayer ? primaryLayer.shortTitle || primaryLayer.title : 'Кыргызские земли'}: нажать для подсветки на карте`}
              className={`cursor-pointer shrink-0 min-h-[42px] px-3 py-1 rounded-full border text-left text-xs transition-all flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                primaryLayer && highlightedLayerId === primaryLayer.id
                  ? 'bg-accent text-white border-accent shadow-md'
                  : 'atlas-glass text-ink hover:bg-white'
              }`}
            >
              <LandmarkIcon className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span className="font-serif font-bold uppercase truncate max-w-[130px] sm:max-w-[200px]">
                {primaryLayer ? primaryLayer.shortTitle || primaryLayer.title : 'Кыргызские земли'}
              </span>
              {primaryLayerEntry?.precision && (
                <span
                  className={`text-[9.5px] font-mono px-1 py-0.5 rounded font-semibold ${
                    primaryLayer && highlightedLayerId === primaryLayer.id
                      ? 'bg-white/20 text-white'
                      : 'bg-black/[0.06] text-muted-strong'
                  }`}
                  title={`Точность ${primaryLayerEntry.precision}`}
                >
                  P{primaryLayerEntry.precision}
                </span>
              )}
              {otherLayers.length > 0 && (
                <span className="text-[10px] opacity-75 font-mono">+{otherLayers.length}</span>
              )}
            </button>

            {/* Горизонтальный список правителей */}
            <AnimatePresence initial={false}>
              {activeRulers.map((ruler) => {
                const isLayerActive = ruler.layer !== null && ruler.layer === highlightedLayerId;
                const isCulture = ruler.figureType === 'culture';

                return (
                  <m.button
                    key={`mob-${ruler.id}`}
                    type="button"
                    layout={!shouldReduceMotion}
                    initial={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: shouldReduceMotion ? 1 : 0.9 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.15 }}
                    onClick={() => handleRulerClick(ruler)}
                    aria-pressed={selectedRulerId === ruler.id || isLayerActive}
                    aria-label={`${ruler.name}: ${isCulture ? 'деятель культуры' : 'правитель'}.`}
                    className={`cursor-pointer shrink-0 min-h-[42px] flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      selectedRulerId === ruler.id || isLayerActive
                        ? 'border-accent ring-2 ring-accent/25 bg-white shadow-md'
                        : 'atlas-glass hover:bg-white'
                    }`}
                  >
                    <RulerAvatar ruler={ruler} size={30} compact={true} />
                    <div className="text-left leading-none">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-semibold text-ink leading-tight truncate max-w-[110px]">
                          {ruler.name}
                        </span>
                        {isCulture && (
                          <BookOpenIcon className="w-3 h-3 text-amber-800 shrink-0" />
                        )}
                      </div>
                      <div className="text-[9.5px] text-muted-strong mt-0.5 tabular-nums">
                        {formatRulerYears(ruler)}
                      </div>
                    </div>
                  </m.button>
                );
              })}
            </AnimatePresence>
          </div>

          {/* Кнопка «Хроника» (закреплена справа, всегда видима) */}
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            aria-label={`Хроника: открыть список событий (${exactYearCount})`}
            className="cursor-pointer shrink-0 min-h-[42px] px-3.5 py-1 rounded-full bg-accent hover:bg-accent-strong text-white shadow-md border border-accent text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <ScrollTextIcon className="w-3.5 h-3.5" />
            <span>Хроника</span>
            {exactYearCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-mono tabular-nums">
                {exactYearCount}
              </span>
            )}
          </button>
        </div>
      </aside>

      {/* 4. ДЕТАЛЬНЫЙ ПОПОВЕР ВЫБРАННОГО ДЕЯТЕЛЯ */}
      <AnimatePresence>
        {selectedRuler && (() => {
          const cert = CERTAINTY_CONFIG[selectedRuler.certainty] ?? CERTAINTY_CONFIG.high;
          const linkedLayer = selectedRuler.layer
            ? layers.find((l) => l.id === selectedRuler.layer)
            : null;
          const isLayerHighlighted =
            linkedLayer !== null &&
            linkedLayer !== undefined &&
            highlightedLayerId === linkedLayer.id;
          const isConditionalPortrait =
            selectedRuler.imageType === 'none' || getPortrait(selectedRuler.id).isPlaceholder;
          const credit = creditsMap[selectedRuler.id];
          const desktopPosClass = leftPanelOpen
            ? 'md:left-[320px] xl:left-[336px] md:top-[62px]'
            : 'md:left-[284px] md:top-[62px]';

          return (
            <div
              key={`ruler-detail-${selectedRuler.id}`}
              role="region"
              aria-label={`Карточка исторического деятеля: ${selectedRuler.name}`}
              className={`fixed inset-0 z-40 flex items-end md:items-start justify-center md:justify-start md:inset-auto ${desktopPosClass} md:w-80 pointer-events-none`}
            >
              <div
                aria-hidden="true"
                onClick={() => setSelectedRulerId(null)}
                className="fixed inset-0 bg-black/30 backdrop-blur-[1px] md:hidden pointer-events-auto"
              />

              <m.div
                initial={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : 10,
                  scale: shouldReduceMotion ? 1 : 0.97,
                }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  y: shouldReduceMotion ? 0 : 10,
                  scale: shouldReduceMotion ? 1 : 0.97,
                }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                className="relative z-10 pointer-events-auto w-full md:w-80 max-h-[75vh] overflow-y-auto atlas-scroll atlas-dock rounded-t-2xl md:rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="shrink-0">
                    <RulerAvatar ruler={selectedRuler} size={68} compact={true} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap pr-8">
                      {selectedRuler.legendary ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-purple-100 text-purple-900 border border-purple-200">
                          <SparklesIcon className="w-3 h-3" />
                          <span>Эпический персонаж</span>
                        </span>
                      ) : selectedRuler.figureType === 'culture' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                          <BookOpenIcon className="w-3 h-3" />
                          <span>Деятель культуры</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-medium bg-black/[0.05] text-muted-strong">
                          <CrownIcon className="w-3 h-3" />
                          <span>Правитель</span>
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold border ${cert.bgClass} ${cert.textClass} ${cert.borderClass}`}
                        title={cert.tooltip}
                      >
                        <CertaintyIcon certainty={selectedRuler.certainty} className="w-3 h-3" />
                        <span>{cert.label}</span>
                      </span>
                    </div>

                    <h3 className="font-serif font-bold text-base text-ink leading-snug mt-1">
                      {selectedRuler.name}
                    </h3>
                    <div className="text-xs font-serif font-bold text-accent mt-0.5 tabular-nums">
                      {selectedRuler.display}
                      {selectedRuler.from !== null &&
                        selectedRuler.to !== null &&
                        selectedRuler.display !== formatRulerYears(selectedRuler) && (
                          <span className="text-muted font-sans font-normal ml-1.5">
                            ({formatRulerYears(selectedRuler)})
                          </span>
                        )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedRulerId(null)}
                    aria-label="Закрыть карточку деятеля"
                    title="Закрыть (Esc)"
                    className="cursor-pointer absolute top-2.5 right-2.5 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-black/5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-xs font-medium text-ink-soft leading-relaxed">
                  {selectedRuler.role}
                </p>

                {selectedRuler.note && (
                  <p className="text-xs text-ink-muted leading-relaxed bg-surface border border-black/8 rounded-xl p-2.5">
                    {selectedRuler.note}
                  </p>
                )}

                {isConditionalPortrait ? (
                  <div className="text-[11px] italic text-muted-soft">условное изображение</div>
                ) : selectedRuler.imageType === 'historical-art' ? (
                  <div className="text-[11px] italic text-muted-soft">
                    Прижизненное/придворное изображение, не фотография
                  </div>
                ) : null}

                {credit && (
                  <div className="text-[10.5px] text-muted-soft border-t border-black/8 pt-2">
                    Портрет: {credit.author || 'Автор не указан'}
                    {credit.license ? ` • ${credit.license}` : ''}
                    {credit.source && (
                      <>
                        {' • '}
                        <a
                          href={credit.source}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline hover:text-ink-soft"
                        >
                          Источник
                        </a>
                      </>
                    )}
                  </div>
                )}

                {linkedLayer && (
                  <div className="pt-1 flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const [w, s, e, n] = linkedLayer.bbox;
                        setHighlightedLayerId(isLayerHighlighted ? null : linkedLayer.id);
                        flyTo([(w + e) / 2, (s + n) / 2], 6, 1200);
                      }}
                      className={`cursor-pointer min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isLayerHighlighted
                          ? 'bg-accent text-white border-accent shadow-sm'
                          : 'bg-white text-ink border-black/15 hover:bg-black/[0.04]'
                      }`}
                    >
                      <LayersIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isLayerHighlighted ? 'Слой подсвечен: ' : 'Показать территорию: '}
                        {linkedLayer.shortTitle || linkedLayer.title}
                      </span>
                    </button>
                  </div>
                )}
              </m.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* 5. Мобильная карточка выбранного слоя при клике на перекрытие */}
      {primaryLayer && activeLayerInfoId === primaryLayer.id && (
        <div
          role="region"
          aria-label={`Информация о слое: ${primaryLayer.title}`}
          className="md:hidden fixed inset-x-3 bottom-[184px] z-30 atlas-dock rounded-2xl p-3.5 space-y-2 animate-fade-in"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-semibold font-mono tabular-nums block">
                {primaryLayer.from < 0 ? `${Math.abs(primaryLayer.from)} до н.э.` : primaryLayer.from}–
                {primaryLayer.to < 0 ? `${Math.abs(primaryLayer.to)} до н.э.` : primaryLayer.to} гг.
              </span>
              <h3 className="font-serif font-bold text-sm text-ink leading-snug">
                {primaryLayer.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveLayerInfoId(null)}
              aria-label="Закрыть карточку слоя"
              className="cursor-pointer min-w-[40px] min-h-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-black/5"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
          {primaryLayer.note && (
            <p className="text-xs text-ink-muted leading-relaxed">{primaryLayer.note}</p>
          )}
          {primaryLayerEntry?.geometryBasis && (
            <p className="text-[10.5px] text-muted-soft leading-snug">
              {primaryLayerEntry.geometryBasis}
            </p>
          )}
        </div>
      )}
    </>
  );
}
