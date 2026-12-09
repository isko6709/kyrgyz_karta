import type { HistEvent } from '../types';
import { CATEGORY_CONFIG } from '../lib/categories';

/**
 * Определяет историческую роль точки на карте (столица, город, битва, памятник)
 * по категории события и ключевым словам в названии/описании.
 */
export function getEventPointType(ev: HistEvent): { label: string; icon: string } {
  const text = `${ev.title} ${ev.summary}`.toLowerCase();
  if (text.includes('столиц') || text.includes('ставка')) {
    return { label: 'Столица / Ставка', icon: '🏛️' };
  }
  if (text.includes('город') || text.includes('крепост') || text.includes('укреплен') || text.includes('поселен')) {
    return { label: 'Исторический город', icon: '🏰' };
  }
  if (ev.category === 'war' || text.includes('битв') || text.includes('сражен') || text.includes('поход') || text.includes('разгром') || text.includes('восстан')) {
    return { label: 'Сражение / Восстание', icon: '⚔️' };
  }
  if (ev.category === 'trade' || text.includes('шёлковый') || text.includes('торгов') || text.includes('караван')) {
    return { label: 'Торговый узел / Путь', icon: '🐫' };
  }
  if (ev.category === 'culture' || text.includes('минарет') || text.includes('комплекс') || text.includes('надпис') || text.includes('петроглиф') || text.includes('памятник') || text.includes('мавзолей')) {
    return { label: 'Памятник культуры', icon: '📜' };
  }
  if (ev.category === 'state') {
    return { label: 'Государственный центр', icon: '🏛️' };
  }
  return { label: CATEGORY_CONFIG[ev.category]?.label ?? 'Историческое событие', icon: '📍' };
}
