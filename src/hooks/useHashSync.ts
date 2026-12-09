import { useCallback, useEffect, useRef } from 'react';
import { events } from '../lib/data';
import { formatHashParams, parseHashParams } from '../lib/hash';
import { useStore } from '../store';

/**
 * Синхронизирует состояние приложения с URL-хэшем (#year=YYYY&event=ID&cat=war,state):
 * - Чтение при инициализации
 * - Плавное обновление через history.replaceState при смене года, события или фильтра категорий
 * - Реакция на hashchange (кнопки «Назад / Вперёд» в браузере)
 */
export function useHashSync() {
  const {
    year,
    selectedEventId,
    selectedCategories,
    setYear,
    selectEvent,
    setSelectedCategories,
  } = useStore();
  const isInitializedRef = useRef(false);

  const applyHashParams = useCallback(
    (hash: string, clearWhenMissing: boolean) => {
      const parsed = parseHashParams(hash);

      if (parsed.categories.length > 0) {
        setSelectedCategories(parsed.categories);
      } else if (clearWhenMissing && useStore.getState().selectedCategories.length > 0) {
        setSelectedCategories([]);
      }

      const hasValidYear = parsed.year !== null;
      if (parsed.year !== null) {
        setYear(parsed.year);
      }

      if (parsed.eventId !== null) {
        const ev = events.find((e) => e.id === parsed.eventId);
        if (ev) {
          // Если год явно указан в хэше (#year=840&event=15), сохраняем его;
          // если указан только #event=15 — переходим к году события.
          selectEvent(ev.id, !hasValidYear);
        }
      } else if (clearWhenMissing && useStore.getState().selectedEventId !== null) {
        selectEvent(null);
      }
    },
    [selectEvent, setSelectedCategories, setYear]
  );

  // 1. Чтение при начальной загрузке
  useEffect(() => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;

    applyHashParams(hash, false);
  }, [applyHashParams]);

  // 2. Обновление хэша при изменении выбранного года, события или категорий
  useEffect(() => {
    if (!isInitializedRef.current) return;

    // Не перезаписываем начальный URL устаревшими значениями замыкания до первого ре-рендера после чтения хэша
    const liveState = useStore.getState();
    if (
      liveState.year !== year ||
      liveState.selectedEventId !== selectedEventId ||
      liveState.selectedCategories.join(',') !== selectedCategories.join(',')
    ) {
      return;
    }

    const targetHash = formatHashParams({
      year,
      selectedEventId,
      selectedCategories,
    });

    const currentHash = window.location.hash.replace(/^#/, '');
    if (currentHash !== targetHash) {
      history.replaceState(null, '', `#${targetHash}`);
    }
  }, [year, selectedEventId, selectedCategories]);

  // 3. Поддержка браузерной навигации hashchange
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (!hash) return;
      applyHashParams(hash, true);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [applyHashParams]);
}
