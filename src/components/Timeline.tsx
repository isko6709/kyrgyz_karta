import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { toPos, toYear } from '../lib/timeScale';
import { events, eras, eraForYear, ERA_SHORT_TITLES } from '../lib/data';
import { useStore } from '../store';
import { YearPickerModal } from './YearPickerModal';
import {
  CalendarIcon,
  PauseIcon,
  PlayIcon,
  SkipNextIcon,
  SkipPrevIcon,
} from './Icons';
import type { HistEvent } from '../types';

function formatYear(year: number): string {
  if (year < 0) {
    return `${Math.abs(year)} г. до н.э.`;
  }
  return `${year} г.`;
}

/**
 * Хук для поддержки зажатия кнопки шага (Hold-to-repeat)
 */
function useHoldStep(stepFn: () => void) {
  const timerRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const start = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      stepFn();
      stop();
      timerRef.current = window.setTimeout(() => {
        intervalRef.current = window.setInterval(() => {
          stepFn();
        }, 75);
      }, 320);
    },
    [stepFn, stop]
  );

  useEffect(() => {
    return stop;
  }, [stop]);

  return {
    onPointerDown: start,
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  };
}

export function Timeline() {
  const {
    year,
    setYear,
    selectedEventId,
    selectEvent,
    selectedCategories,
    playing,
    togglePlay,
  } = useStore();
  const trackRef = useRef<HTMLDivElement>(null);
  const eraStripRef = useRef<HTMLDivElement>(null);
  const [eraStripWidth, setEraStripWidth] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredEvent, setHoveredEvent] = useState<HistEvent | null>(null);
  const [isYearModalOpen, setIsYearModalOpen] = useState(false);

  useEffect(() => {
    const el = eraStripRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setEraStripWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleEvents = useMemo(
    () =>
      selectedCategories.length === 0
        ? events
        : events.filter((ev) => selectedCategories.includes(ev.category)),
    [selectedCategories]
  );

  const sortedKeyYears = useMemo(() => {
    const years = new Set<number>();
    for (const ev of visibleEvents) {
      years.add(ev.year);
    }
    return Array.from(years).sort((a, b) => a - b);
  }, [visibleEvents]);

  const prevEventYear = useMemo(() => {
    for (let i = sortedKeyYears.length - 1; i >= 0; i--) {
      if (sortedKeyYears[i] < year) return sortedKeyYears[i];
    }
    return null;
  }, [sortedKeyYears, year]);

  const nextEventYear = useMemo(() => {
    for (const y of sortedKeyYears) {
      if (y > year) return y;
    }
    return null;
  }, [sortedKeyYears, year]);

  const jumpToPrevEvent = useCallback(() => {
    if (prevEventYear !== null) {
      setYear(prevEventYear);
    }
  }, [prevEventYear, setYear]);

  const jumpToNextEvent = useCallback(() => {
    if (nextEventYear !== null) {
      setYear(nextEventYear);
    }
  }, [nextEventYear, setYear]);

  const stepMinus1 = useCallback(() => setYear(Math.max(-2000, year - 1)), [setYear, year]);
  const stepPlus1 = useCallback(() => setYear(Math.min(2026, year + 1)), [setYear, year]);
  const stepMinus10 = useCallback(() => setYear(Math.max(-2000, year - 10)), [setYear, year]);
  const stepPlus10 = useCallback(() => setYear(Math.min(2026, year + 10)), [setYear, year]);
  const stepMinus25 = useCallback(() => setYear(Math.max(-2000, year - 25)), [setYear, year]);
  const stepPlus25 = useCallback(() => setYear(Math.min(2026, year + 25)), [setYear, year]);

  const holdMinus1 = useHoldStep(stepMinus1);
  const holdPlus1 = useHoldStep(stepPlus1);
  const holdMinus10 = useHoldStep(stepMinus10);
  const holdPlus10 = useHoldStep(stepPlus10);
  const holdMinus25 = useHoldStep(stepMinus25);
  const holdPlus25 = useHoldStep(stepPlus25);

  const updateYearFromPointer = useCallback(
    (clientX: number) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPos = (clientX - rect.left) / rect.width;
      const clampedPos = Math.max(0, Math.min(1, rawPos));
      setYear(toYear(clampedPos));
    },
    [setYear]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    updateYearFromPointer(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    updateYearFromPointer(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
  };

  // Клавиатурное управление таймлайном
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLCanvasElement ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (e.altKey) {
          jumpToPrevEvent();
          return;
        }
        const step = e.shiftKey ? 25 : 1;
        setYear(Math.max(-2000, year - step));
      } else if (e.key === 'ArrowRight') {
        if (e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (e.altKey) {
          jumpToNextEvent();
          return;
        }
        const step = e.shiftKey ? 25 : 1;
        setYear(Math.min(2026, year + step));
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        setYear(Math.max(-2000, year - 50));
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        setYear(Math.min(2026, year + 50));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setYear(-2000);
      } else if (e.key === 'End') {
        e.preventDefault();
        setYear(2026);
      } else if (e.key === ' ' && target === document.body) {
        e.preventDefault();
        togglePlay();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [year, setYear, togglePlay, jumpToPrevEvent, jumpToNextEvent]);

  const currentPos = toPos(year);
  const activeEra = eraForYear(year);

  const { intervalEvents, pointEvents } = useMemo(() => {
    const intervals: HistEvent[] = [];
    const points: HistEvent[] = [];
    for (const ev of visibleEvents) {
      if (ev.yearEnd !== undefined && ev.yearEnd > ev.year) {
        intervals.push(ev);
      } else {
        points.push(ev);
      }
    }
    return { intervalEvents: intervals, pointEvents: points };
  }, [visibleEvents]);

  const keyStops = [
    { year: -2000, label: '-2000', title: '2000 до н.э.', mobile: true },
    { year: 552, label: '552', mobile: true },
    { year: 924, label: '924', mobile: false },
    { year: 1207, label: '1207', mobile: true },
    { year: 1500, label: '1500', mobile: false },
    { year: 1855, label: '1855', mobile: true },
    { year: 1917, label: '1917', mobile: false },
    { year: 1991, label: '1991', mobile: true },
    { year: 2026, label: '2026', mobile: true },
  ];

  return (
    <>
      <footer
        className="fixed bottom-0 inset-x-0 md:bottom-5 md:left-4 md:right-[300px] xl:left-1/2 xl:right-auto xl:-translate-x-1/2 xl:w-[760px] 2xl:w-[1000px] rounded-t-2xl md:rounded-2xl min-h-[112px] md:min-h-0 md:h-[66px] z-20 atlas-dock px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:px-3.5 md:py-1.5 flex flex-col md:flex-row md:items-center justify-between gap-1.5 md:gap-3 pointer-events-auto select-none"
        role="region"
        aria-label="Временная шкала истории"
      >
        {/* 1. ДЕСКТОПНАЯ ЛЕВАЯ ГРУППА (Play, год, компактный степпер) */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={togglePlay}
            className={`cursor-pointer w-9 h-9 rounded-full flex items-center justify-center transition-all shadow-sm active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              playing
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'bg-accent text-white hover:bg-accent-strong'
            }`}
            title={playing ? 'Пауза (Пробел)' : 'Play: автоматическое путешествие (Пробел)'}
            aria-label={playing ? 'Пауза: остановить воспроизведение' : 'Play: запустить воспроизведение хроники'}
          >
            {playing ? <PauseIcon className="w-4 h-4" /> : <PlayIcon className="w-4 h-4 ml-0.5" />}
          </button>

          {/* Кнопка года (открывает YearPickerModal) */}
          <button
            type="button"
            onClick={() => setIsYearModalOpen(true)}
            className="flex items-center gap-1.5 text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-xl px-2 py-1 -mx-1 transition-colors hover:bg-black/[0.04]"
            title="Нажмите, чтобы ввести точный год или выбрать эпоху"
            aria-label={`Текущий год: ${formatYear(year)}. Нажмите для выбора года`}
          >
            <span className="font-serif text-[19px] font-bold text-ink leading-none group-hover:text-accent transition-colors tabular-nums">
              {formatYear(year)}
            </span>
            <CalendarIcon className="w-3.5 h-3.5 text-accent opacity-65 group-hover:opacity-100 transition-opacity shrink-0" />
          </button>

          {/* Сегментированный блок шагов */}
          <div className="inline-flex items-center gap-0.5 bg-black/[0.045] border border-black/8 rounded-xl p-0.5">
            <button
              type="button"
              onClick={jumpToPrevEvent}
              disabled={prevEventYear === null}
              className="cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed min-h-[30px] min-w-[26px] px-1 rounded-lg hover:bg-white text-accent flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title={
                prevEventYear !== null
                  ? `Предыдущая ключевая дата: ${formatYear(prevEventYear)} (Alt + ←)`
                  : 'Предыдущих ключевых дат нет'
              }
              aria-label={
                prevEventYear !== null
                  ? `Перейти к предыдущей ключевой дате: ${formatYear(prevEventYear)} (Alt + ←)`
                  : 'Предыдущая ключевая дата недоступна'
              }
            >
              <SkipPrevIcon className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              {...holdMinus25}
              className="cursor-pointer min-h-[30px] px-1.5 rounded-lg hover:bg-white active:bg-black/5 text-[11px] font-medium text-muted-strong flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="-25 лет (Shift + ←, удерживайте)"
              aria-label="Назад на 25 лет"
            >
              -25
            </button>
            <button
              type="button"
              {...holdMinus1}
              className="cursor-pointer min-h-[30px] px-1.5 rounded-lg hover:bg-white active:bg-black/5 text-xs font-semibold text-ink flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="-1 год (←, удерживайте)"
              aria-label="Назад на 1 год"
            >
              -1
            </button>
            <button
              type="button"
              {...holdPlus1}
              className="cursor-pointer min-h-[30px] px-1.5 rounded-lg hover:bg-white active:bg-black/5 text-xs font-semibold text-ink flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="+1 год (→, удерживайте)"
              aria-label="Вперёд на 1 год"
            >
              +1
            </button>
            <button
              type="button"
              {...holdPlus25}
              className="cursor-pointer min-h-[30px] px-1.5 rounded-lg hover:bg-white active:bg-black/5 text-[11px] font-medium text-muted-strong flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="+25 лет (Shift + →, удерживайте)"
              aria-label="Вперёд на 25 лет"
            >
              +25
            </button>
            <button
              type="button"
              onClick={jumpToNextEvent}
              disabled={nextEventYear === null}
              className="cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed min-h-[30px] min-w-[26px] px-1 rounded-lg hover:bg-white text-accent flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title={
                nextEventYear !== null
                  ? `Следующая ключевая дата: ${formatYear(nextEventYear)} (Alt + →)`
                  : 'Следующих ключевых дат нет'
              }
              aria-label={
                nextEventYear !== null
                  ? `Перейти к следующей ключевой дате: ${formatYear(nextEventYear)} (Alt + →)`
                  : 'Следующая ключевая дата недоступна'
              }
            >
              <SkipNextIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 2. МОБИЛЬНАЯ ШАПКА ТАЙМЛАЙНА (< md) */}
        <div className="flex md:hidden items-center justify-between gap-1.5 w-full">
          <button
            type="button"
            onClick={togglePlay}
            className={`cursor-pointer min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-all shadow-xs active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              playing ? 'bg-amber-600 text-white' : 'bg-accent text-white hover:bg-accent-strong'
            }`}
            title={playing ? 'Пауза' : 'Воспроизведение'}
            aria-label={playing ? 'Пауза' : 'Воспроизведение'}
          >
            {playing ? <PauseIcon className="w-4 h-4" /> : <PlayIcon className="w-4 h-4 ml-0.5" />}
          </button>

          <div className="flex items-center gap-1 bg-black/[0.045] border border-black/8 p-0.5 rounded-xl flex-1 justify-center max-w-[290px]">
            <button
              type="button"
              {...holdMinus10}
              className="cursor-pointer min-h-[38px] min-w-[34px] px-1 rounded-lg bg-white/90 shadow-xs text-[11px] font-semibold text-ink active:bg-black/10 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="-10 лет"
              aria-label="Назад на 10 лет"
            >
              -10
            </button>
            <button
              type="button"
              {...holdMinus1}
              className="cursor-pointer min-h-[38px] min-w-[30px] px-1 rounded-lg bg-white/90 shadow-xs text-xs font-bold text-ink active:bg-black/10 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="-1 год"
              aria-label="Назад на 1 год"
            >
              -1
            </button>

            <button
              type="button"
              onClick={() => setIsYearModalOpen(true)}
              className="cursor-pointer min-h-[38px] px-2 rounded-lg bg-white shadow-xs hover:bg-card active:scale-95 transition-transform flex items-center gap-1 border border-black/5 flex-1 justify-center min-w-[88px] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="Выбрать год или эпоху"
              aria-label={`Текущий год: ${formatYear(year)}. Нажмите для выбора года`}
            >
              <span className="font-serif font-bold text-sm text-ink truncate tabular-nums">
                {formatYear(year)}
              </span>
            </button>

            <button
              type="button"
              {...holdPlus1}
              className="cursor-pointer min-h-[38px] min-w-[30px] px-1 rounded-lg bg-white/90 shadow-xs text-xs font-bold text-ink active:bg-black/10 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="+1 год"
              aria-label="Вперёд на 1 год"
            >
              +1
            </button>
            <button
              type="button"
              {...holdPlus10}
              className="cursor-pointer min-h-[38px] min-w-[34px] px-1 rounded-lg bg-white/90 shadow-xs text-[11px] font-semibold text-ink active:bg-black/10 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="+10 лет"
              aria-label="Вперёд на 10 лет"
            >
              +10
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsYearModalOpen(true)}
            className="cursor-pointer min-h-[40px] min-w-[40px] rounded-xl bg-accent/10 text-accent hover:bg-accent/20 flex items-center justify-center active:scale-95 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            title="Открыть список эпох и годов"
            aria-label="Открыть список эпох и годов"
          >
            <CalendarIcon className="w-4 h-4" />
          </button>
        </div>

        {/* 3. ЦЕНТРАЛЬНАЯ ЧАСТЬ: Сегменты эпох и ползунок */}
        <div className="flex-1 flex flex-col justify-center min-w-0">
          {/* Лента эпох */}
          <div
            ref={eraStripRef}
            className="relative h-3 sm:h-3.5 w-full flex rounded-t-lg overflow-hidden border-x border-t border-black/10"
            aria-hidden="true"
          >
            {eras.map((era) => {
              const p0 = toPos(era.from);
              const p1 = toPos(era.to);
              const widthPct = Math.max(0.01, p1 - p0) * 100;
              const left = p0 * 100;
              const isActive = activeEra?.id === era.id;
              const shortLabel = ERA_SHORT_TITLES[era.id] ?? era.title;
              const segWidthPx = eraStripWidth > 0 ? (p1 - p0) * eraStripWidth : 999;
              const showSegmentLabel = segWidthPx >= shortLabel.length * 5.8 + 8;

              return (
                <div
                  key={era.id}
                  onClick={() => setYear(era.from)}
                  className={`absolute top-0 bottom-0 flex items-center justify-center cursor-pointer transition-all border-r border-white/35 px-0.5 overflow-hidden ${
                    isActive ? 'ring-2 ring-black/45 z-10' : 'hover:brightness-95 opacity-90'
                  }`}
                  style={{
                    left: `${left}%`,
                    width: `${widthPct}%`,
                    backgroundColor: era.color,
                  }}
                  title={`${era.title}: ${
                    era.from < 0 ? `${Math.abs(era.from)} до н.э.` : era.from
                  }–${era.to < 0 ? `${Math.abs(era.to)} до н.э.` : era.to}`}
                >
                  {showSegmentLabel && (
                    <span className="text-[8.5px] sm:text-[9px] text-ink font-bold whitespace-nowrap pointer-events-none drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
                      {shortLabel}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Дорожка ползунка */}
          <div
            ref={trackRef}
            tabIndex={0}
            role="slider"
            aria-label="Выбор года на временной шкале"
            aria-valuemin={-2000}
            aria-valuemax={2026}
            aria-valuenow={year}
            aria-valuetext={formatYear(year)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onLostPointerCapture={() => setIsDragging(false)}
            className={`relative h-5 sm:h-[22px] flex items-center cursor-pointer select-none touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent bg-black/[0.04] border-x border-b border-black/12 rounded-b-lg shadow-inner overflow-visible before:absolute before:-inset-y-3 before:inset-x-0 before:content-[''] ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              touchAction: 'none',
              userSelect: 'none',
              WebkitUserSelect: 'none',
            }}
          >
            {/* Тонкий прогресс-след до бегунка */}
            <div
              aria-hidden="true"
              className="absolute left-0 top-0 bottom-0 rounded-bl-lg pointer-events-none opacity-20"
              style={{
                width: `${currentPos * 100}%`,
                backgroundColor: activeEra?.color ?? 'var(--color-accent)',
              }}
            />

            {/* Полосы интервальных событий */}
            {intervalEvents.map((ev) => {
              const p0 = toPos(ev.year);
              const p1 = toPos(ev.yearEnd ?? ev.year);
              const left = Math.min(p0, p1) * 100;
              const width = Math.max(0.6, Math.abs(p1 - p0) * 100);
              const isSelected = selectedEventId === ev.id;
              const isPlanned = ev.planned === true;

              return (
                <div
                  key={`interval-${ev.id}`}
                  aria-hidden="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectEvent(ev.id, true);
                  }}
                  onPointerEnter={() => setHoveredEvent(ev)}
                  onPointerLeave={() => setHoveredEvent(null)}
                  className={`absolute top-1 h-2 rounded transition-all cursor-pointer after:absolute after:-inset-y-2 after:inset-x-0 after:content-[''] ${
                    isPlanned
                      ? 'border-2 border-dashed border-planned bg-planned/25'
                      : isSelected
                      ? 'bg-ink border border-black z-10 scale-y-125'
                      : 'bg-muted/40 hover:bg-ink/70 border border-black/10'
                  }`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${ev.date}: ${ev.title}${isPlanned ? ' (планируемое)' : ''}`}
                />
              );
            })}

            {/* Точки событий */}
            {pointEvents.map((ev) => {
              const left = toPos(ev.year) * 100;
              const isSelected = selectedEventId === ev.id;
              const isPlanned = ev.planned === true;

              return (
                <div
                  key={`point-${ev.id}`}
                  aria-hidden="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectEvent(ev.id, true);
                  }}
                  onPointerEnter={() => setHoveredEvent(ev)}
                  onPointerLeave={() => setHoveredEvent(null)}
                  className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full cursor-pointer transition-all after:absolute after:-inset-3 after:content-[''] ${
                    isPlanned
                      ? 'w-2.5 h-2.5 border-2 border-dashed border-planned-point bg-white'
                      : isSelected
                      ? 'w-3.5 h-3.5 bg-ink ring-2 ring-white z-10 scale-125 shadow-sm'
                      : 'w-2 h-2 sm:w-1.5 sm:h-1.5 bg-accent hover:bg-ink hover:scale-150'
                  }`}
                  style={{ left: `${left}%` }}
                  title={`${ev.date}: ${ev.title}${isPlanned ? ' (планируемое)' : ''}`}
                />
              );
            })}

            {/* Бегунок текущего года */}
            <div
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 flex items-center justify-center transition-transform z-20 pointer-events-none after:absolute after:-inset-4 after:content-[''] ${
                isDragging ? 'scale-115' : ''
              }`}
              style={{ left: `${currentPos * 100}%` }}
            >
              <div
                className="w-6 h-6 sm:w-5 sm:h-5 rounded-full bg-white border-2 shadow-[0_2px_8px_rgba(0,0,0,0.28)] flex items-center justify-center"
                style={{ borderColor: activeEra?.color ?? 'var(--color-ink-soft)' }}
              >
                <div
                  className="w-2.5 h-2.5 sm:w-2 sm:h-2 rounded-full"
                  style={{ backgroundColor: activeEra?.color ?? 'var(--color-ink-soft)' }}
                />
              </div>

              {/* Плашка года над полосой эпох (появляется только при перетаскивании или наведении) */}
              <div
                className={`absolute bottom-full pointer-events-none whitespace-nowrap px-2.5 py-1 rounded-xl bg-ink text-white shadow-xl border border-white/10 flex-col items-center transition-all ${
                  isDragging || hoveredEvent ? 'flex' : 'hidden'
                } ${
                  isDragging
                    ? 'mb-8 sm:mb-7 scale-105 z-30'
                    : 'mb-5 sm:mb-[22px] z-20'
                }`}
              >
                <span className="font-serif font-bold text-xs sm:text-[11px] leading-tight tabular-nums">
                  {hoveredEvent ? `${hoveredEvent.date}: ${hoveredEvent.title}` : formatYear(year)}
                </span>
                {isDragging && activeEra && (
                  <span className="text-[9px] text-white/75 font-sans leading-none mt-0.5">
                    {activeEra.title}
                  </span>
                )}
                <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-ink" />
              </div>
            </div>
          </div>

          {/* Шкала ключевых лет */}
          <div className="relative h-3 mt-0.5 text-[8.5px] sm:text-[9.5px] text-ink-muted font-medium tabular-nums">
            {keyStops.map((stop) => {
              const pos = toPos(stop.year);
              const isEdgeLeft = pos < 0.05;
              const isEdgeRight = pos > 0.95;
              return (
                <span
                  key={stop.year}
                  onClick={() => setYear(stop.year)}
                  title={stop.title}
                  className={`absolute top-0 cursor-pointer hover:text-ink transition-colors ${
                    !stop.mobile ? 'hidden sm:inline' : 'inline'
                  }`}
                  style={{
                    left: `${pos * 100}%`,
                    transform: isEdgeLeft
                      ? 'translateX(0)'
                      : isEdgeRight
                      ? 'translateX(-100%)'
                      : 'translateX(-50%)',
                  }}
                >
                  {stop.label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Компактная строка-дисклеймер для мобильной версии */}
        <p className="md:hidden text-[9px] text-ink/55 text-center leading-tight pt-0.5 select-none truncate">
          Границы схематичны. Даты до XIX века приблизительны
        </p>
      </footer>

      {/* Деликатная строка-дисклеймер под десктопным таймлайном */}
      <div className="hidden md:block fixed bottom-0.5 left-1/2 -translate-x-1/2 z-10 text-[10px] text-ink/60 pointer-events-none select-none whitespace-nowrap">
        Границы схематичны. Даты до XIX века приблизительны
      </div>

      <YearPickerModal
        isOpen={isYearModalOpen}
        currentYear={year}
        onClose={() => setIsYearModalOpen(false)}
        onSelectYear={(newYear) => setYear(newYear)}
      />
    </>
  );
}
