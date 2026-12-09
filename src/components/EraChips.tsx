import { useEffect, useRef, useState } from 'react';
import { m, AnimatePresence, useReducedMotion } from 'framer-motion';
import { eras, eraForYear, ERA_SHORT_TITLES } from '../lib/data';
import { useStore } from '../store';
import { CheckIcon, ChevronDownIcon } from './Icons';

function formatEraSpan(from: number, to: number): string {
  const f = from < 0 ? `${Math.abs(from)} до н.э.` : `${from}`;
  const t = to < 0 ? `${Math.abs(to)} до н.э.` : `${to}`;
  return `${f} – ${t}`;
}

export function EraChips() {
  const { year, setYear, activeEraId } = useStore();
  const shouldReduceMotion = useReducedMotion();
  const currentEra = eraForYear(year);
  const selectedEraId = activeEraId || currentEra?.id;
  const activeEra = eras.find((e) => e.id === selectedEraId) ?? currentEra ?? eras[0];

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative select-none">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`Выбор исторической эпохи. Текущая: ${activeEra?.title ?? 'Все эпохи'}`}
        className={`cursor-pointer min-h-[40px] sm:min-h-[38px] px-3 sm:px-3.5 rounded-full text-xs sm:text-[13px] font-medium transition-all flex items-center gap-2 atlas-glass hover:bg-white active:scale-[0.98] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          isOpen ? 'bg-white ring-2 ring-accent/25 border-accent/40' : ''
        }`}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15"
          style={{ backgroundColor: activeEra?.color ?? 'var(--color-accent)' }}
          aria-hidden="true"
        />
        <span className="font-semibold text-ink hidden md:inline">
          {activeEra?.title}
        </span>
        <span className="font-semibold text-ink md:hidden max-w-[104px] truncate">
          {activeEra ? ERA_SHORT_TITLES[activeEra.id] ?? activeEra.title : 'Эпохи'}
        </span>
        {activeEra && (
          <span className="hidden lg:inline text-[11px] font-mono tabular-nums text-muted-strong border-l border-black/10 pl-2">
            {formatEraSpan(activeEra.from, activeEra.to)}
          </span>
        )}
        <ChevronDownIcon
          className={`w-3.5 h-3.5 text-muted-strong transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-ink' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <m.div
            role="menu"
            aria-label="Исторические эпохи"
            initial={{ opacity: 0, y: shouldReduceMotion ? 0 : -6, scale: shouldReduceMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -6, scale: shouldReduceMotion ? 1 : 0.98 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: 'easeOut' }}
            className="absolute top-full mt-2 right-0 md:right-auto md:left-1/2 md:-translate-x-1/2 w-[min(90vw,330px)] sm:w-[360px] atlas-dock rounded-2xl p-1.5 z-50 origin-top"
          >
            <div className="px-2.5 py-1.5 flex items-center justify-between border-b border-black/8 mb-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-strong">
                Исторические эпохи
              </span>
              <span className="text-[10.5px] font-mono tabular-nums text-muted-soft">
                2000 до н.э. – 2026
              </span>
            </div>

            <div className="max-h-[60vh] overflow-y-auto atlas-scroll space-y-0.5 pr-0.5">
              {eras.map((era) => {
                const isSelected = activeEra?.id === era.id;
                return (
                  <button
                    key={era.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setYear(era.from);
                      setIsOpen(false);
                    }}
                    className={`cursor-pointer w-full text-left min-h-[44px] px-2.5 py-2 rounded-xl transition-colors flex items-center justify-between gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isSelected
                        ? 'bg-accent/10 text-ink font-semibold'
                        : 'hover:bg-black/[0.04] text-ink-soft'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 ring-1 ring-black/15"
                        style={{ backgroundColor: era.color }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="text-xs sm:text-[13px] leading-snug truncate">
                          {era.title}
                        </div>
                        <div className="text-[10.5px] font-mono tabular-nums text-muted">
                          {formatEraSpan(era.from, era.to)}
                        </div>
                      </div>
                    </div>
                    {isSelected && <CheckIcon className="w-4 h-4 text-accent shrink-0" />}
                  </button>
                );
              })}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
