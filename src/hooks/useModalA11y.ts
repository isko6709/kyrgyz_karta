import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Доступность модальных окон (WCAG 2.1, «Keyboard» / «Focus Order»):
 * - при открытии переводит фокус внутрь диалога (на панель с tabIndex={-1});
 * - зацикливает Tab внутри панели — фокус не уходит на фон под оверлеем;
 * - при закрытии возвращает фокус на элемент, который был активен до открытия.
 *
 * Верните `panelRef` и повесьте его на контейнер диалога вместе с tabIndex={-1}.
 * Если панель временно не смонтирована (например, свернутый режим отладки),
 * цикл Tab безопасно отключается (проверка isConnected).
 */
export function useModalA11y(isOpen: boolean) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel || !panel.isConnected) return;

      const focusable = panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;

      if (e.shiftKey && (current === first || current === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && current === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      previouslyFocused?.focus({ preventScroll: true });
    };
  }, [isOpen]);

  return panelRef;
}
