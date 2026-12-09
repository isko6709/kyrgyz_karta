import type { EventCategory } from '../types';

const VALID_CATEGORIES = new Set<EventCategory>([
  'state',
  'war',
  'culture',
  'trade',
  'society',
  'tragedy',
  'economy',
]);

export interface ParsedHashParams {
  year: number | null;
  eventId: number | null;
  categories: EventCategory[];
}

export function isValidCategory(value: string): value is EventCategory {
  return VALID_CATEGORIES.has(value as EventCategory);
}

/**
 * Разбирает URL-хэш вида `#year=840&event=15&cat=war,state`.
 */
export function parseHashParams(rawHash: string): ParsedHashParams {
  const cleaned = rawHash.replace(/^#/, '').trim();
  if (!cleaned) {
    return { year: null, eventId: null, categories: [] };
  }

  const params = new URLSearchParams(cleaned);
  const yearParam = params.get('year');
  const eventParam = params.get('event');
  const catParam = params.get('cat');

  let year: number | null = null;
  if (yearParam) {
    const parsedYear = parseInt(yearParam, 10);
    if (!Number.isNaN(parsedYear)) {
      year = parsedYear;
    }
  }

  let eventId: number | null = null;
  if (eventParam) {
    const parsedEvent = parseInt(eventParam, 10);
    if (!Number.isNaN(parsedEvent)) {
      eventId = parsedEvent;
    }
  }

  const categories: EventCategory[] = [];
  if (catParam) {
    const seen = new Set<EventCategory>();
    for (const part of catParam.split(',')) {
      const normalized = part.trim().toLowerCase();
      if (isValidCategory(normalized) && !seen.has(normalized)) {
        seen.add(normalized);
        categories.push(normalized);
      }
    }
  }

  return { year, eventId, categories };
}

/**
 * Собирает строку хэша (без `#`) из текущего состояния фильтра и навигации.
 */
export function formatHashParams(state: {
  year: number;
  selectedEventId: number | null;
  selectedCategories?: readonly EventCategory[];
}): string {
  const parts = [`year=${state.year}`];
  if (state.selectedEventId !== null) {
    parts.push(`event=${state.selectedEventId}`);
  }
  if (state.selectedCategories && state.selectedCategories.length > 0) {
    parts.push(`cat=${state.selectedCategories.join(',')}`);
  }
  return parts.join('&');
}
