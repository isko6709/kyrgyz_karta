import { m, AnimatePresence, useReducedMotion } from 'framer-motion';
import type { HistEvent } from '../types';
import { campaignForEvent, layers } from '../lib/data';
import { CATEGORY_CONFIG, CERTAINTY_CONFIG } from '../lib/categories';
import { useLayerCacheEntry, isLayerWithoutPolygon } from '../lib/layersCache';
import { AlertTriangleIcon, CertaintyIcon } from './Icons';

export { CATEGORY_CONFIG, CERTAINTY_CONFIG };

export interface EventCardProps {
  event: HistEvent;
  isSelected: boolean;
  onSelect: (id: number) => void;
}

export function EventCard({ event, isSelected, onSelect }: EventCardProps) {
  const shouldReduceMotion = useReducedMotion();
  const cat = CATEGORY_CONFIG[event.category] ?? {
    label: event.category,
    color: 'var(--color-muted-warm)',
    bg: 'var(--color-badge-neutral)',
  };
  const cert = CERTAINTY_CONFIG[event.certainty] ?? CERTAINTY_CONFIG.high;
  const linkedLayer = event.layer ? layers.find((l) => l.id === event.layer) : null;
  const linkedCampaign = campaignForEvent(event.id);
  const layerEntry = useLayerCacheEntry(event.layer);
  const layerWithoutPolygon = event.layer ? isLayerWithoutPolygon(layerEntry) : false;

  return (
    <m.article
      layout={!shouldReduceMotion}
      initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -8 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
      tabIndex={0}
      role="button"
      title="Нажмите для показа события на карте"
      aria-expanded={isSelected}
      onClick={() => onSelect(event.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(event.id);
        }
      }}
      className={`relative cursor-pointer rounded-2xl p-3 pl-3.5 transition-all border focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isSelected
          ? 'bg-white border-accent/60 shadow-md ring-2 ring-accent/15'
          : 'bg-white/75 border-black/8 hover:bg-white hover:border-black/15 hover:shadow-sm'
      }`}
    >
      {/* Вертикальный цветовой акцент категории */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full transition-opacity"
        style={{ backgroundColor: cat.color, opacity: isSelected ? 1 : 0.78 }}
      />

      {/* Шапка карточки: категория и бейдж достоверности */}
      <header className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: cat.color }}
            aria-hidden="true"
          />
          <span className="text-[10px] font-semibold text-muted-warm uppercase tracking-wider truncate">
            {cat.label}
          </span>
        </div>

        {/* Бейдж достоверности с тултипом */}
        <div
          className="relative group/cert shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <span
            tabIndex={0}
            role="note"
            aria-label={`Достоверность: ${cert.label}. ${cert.tooltip}`}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border cursor-help transition-colors ${cert.bgClass} ${cert.textClass} ${cert.borderClass}`}
          >
            <CertaintyIcon certainty={event.certainty} className="w-3 h-3" />
            <span>{cert.label}</span>
          </span>

          <div
            role="tooltip"
            className="pointer-events-none absolute right-0 top-full mt-1.5 z-40 hidden group-hover/cert:block group-focus-within/cert:block w-56 p-2.5 rounded-xl bg-ink text-white text-[11px] leading-tight shadow-xl border border-white/10 text-left"
          >
            <div className="font-semibold mb-1 flex items-center gap-1.5">
              <CertaintyIcon certainty={event.certainty} className="w-3.5 h-3.5 shrink-0" />
              <span>{cert.label}</span>
            </div>
            <div className="text-white/80 text-[10.5px] font-sans font-normal leading-relaxed">
              {cert.tooltip}
            </div>
          </div>
        </div>
      </header>

      {/* Дата и заголовок */}
      <hgroup>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-serif font-bold text-accent tabular-nums">
            {event.date}
          </span>
          {event.planned && (
            <span className="text-[9.5px] text-amber-900 font-sans font-medium px-1.5 py-0.5 bg-amber-50 rounded border border-amber-200">
              планируемое
            </span>
          )}
          {linkedCampaign && (
            <span
              className={`text-[9.5px] font-sans font-semibold px-1.5 py-0.5 rounded border ${
                linkedCampaign.kind === 'campaign'
                  ? 'bg-red-50 text-[#991B1B] border-red-200'
                  : 'bg-[#FBF6E8] text-[#92400E] border-amber-300'
              }`}
              title={`${linkedCampaign.actor}: ${linkedCampaign.originLabel} → ${linkedCampaign.targetLabel}`}
            >
              {linkedCampaign.kind === 'campaign' ? 'Поход на карте' : 'Маршрут на карте'}
            </span>
          )}
        </div>
        <h3 className="text-[13.5px] font-semibold text-ink leading-snug mt-0.5">
          {event.title}
        </h3>
      </hgroup>

      {/* Описание события */}
      <p
        className={`mt-1.5 text-xs text-muted-soft leading-relaxed transition-all ${
          isSelected ? 'line-clamp-none text-ink-soft' : 'line-clamp-2'
        }`}
      >
        {event.summary}
      </p>

      {/* Подробности при выборе карточки */}
      <AnimatePresence>
        {isSelected && (
          <m.footer
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
            className="mt-2.5 pt-2.5 border-t border-black/8 flex flex-col gap-1.5 text-[11px] text-muted-soft overflow-hidden"
          >
            {linkedLayer && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink-soft">Территория:</span>
                  <span className="truncate text-right text-ink">{linkedLayer.title}</span>
                </div>
                {layerWithoutPolygon && (
                  <div className="text-[10px] text-amber-900 bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 flex items-center gap-1.5 font-sans">
                    <AlertTriangleIcon className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                    <span>Границы не восстановлены (показан маркер события)</span>
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="font-medium text-ink-soft">Координаты:</span>
              <span className="font-mono text-[10.5px] tabular-nums">
                {event.coords[0].toFixed(2)}° N, {event.coords[1].toFixed(2)}° E
              </span>
            </div>
            <div className="text-[10px] text-accent italic">
              Нажмите ещё раз, чтобы свернуть карточку
            </div>
          </m.footer>
        )}
      </AnimatePresence>
    </m.article>
  );
}
