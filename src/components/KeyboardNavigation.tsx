'use client';

import { useEffect, useRef } from 'react';

const REPEAT_THROTTLE_MS = 150;

type Direction = 'left' | 'right' | 'up' | 'down';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function shouldYieldToNativeControl(
  target: EventTarget | null,
  dir: Direction
): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;

  if (tag === 'CANVAS' || target.getAttribute('role') === 'slider') {
    return true;
  }
  if (tag === 'TEXTAREA') {
    if (dir === 'left' || dir === 'right') return true;
    const ta = target as HTMLTextAreaElement;
    const start = ta.selectionStart ?? 0;
    const end = ta.selectionEnd ?? 0;
    if (dir === 'up') {
      return ta.value.slice(0, start).includes('\n');
    }
    return ta.value.slice(end).includes('\n');
  }
  if (target.isContentEditable) {
    return true;
  }
  if (tag === 'SELECT') {
    return true;
  }
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type.toLowerCase();
    // Preserve native horizontal caret movement in all text-like inputs,
    // and native up/down stepping in number/date/time/range inputs.
    if (dir === 'left' || dir === 'right') return true;
    if (
      type === 'number' ||
      type === 'date' ||
      type === 'time' ||
      type === 'datetime-local' ||
      type === 'range'
    ) {
      return true;
    }
  }

  return false;
}

function isElementVisible(el: HTMLElement): boolean {
  if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getVisibleItems(group: HTMLElement, selector: string): HTMLElement[] {
  return Array.from(group.querySelectorAll<HTMLElement>(selector)).filter(
    isElementVisible
  );
}

function getActiveScope(): HTMLElement {
  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('[aria-modal="true"]')
  ).filter(isElementVisible);
  return dialogs.length > 0 ? dialogs[dialogs.length - 1] : document.body;
}

function getVisibleHorizontalGroups(scope: HTMLElement): HTMLElement[] {
  return Array.from(
    scope.querySelectorAll<HTMLElement>(
      '[role="tablist"], [data-arrow-nav="horizontal"]'
    )
  ).filter(
    (group) =>
      getVisibleItems(group, '[role="tab"]:not([disabled]), button:not([disabled])')
        .length > 1
  );
}

function findSpatialCandidate(
  current: HTMLElement | null,
  scope: HTMLElement,
  dir: Direction
): HTMLElement | null {
  const candidates = getVisibleItems(scope, FOCUSABLE_SELECTOR).filter(
    (el) => el !== current && el.tagName !== 'CANVAS'
  );
  if (candidates.length === 0) return null;

  if (!current || current === document.body || !scope.contains(current)) {
    return dir === 'up' ? candidates[candidates.length - 1] : candidates[0];
  }

  const cur = current.getBoundingClientRect();
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Infinity;

  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    const tx = r.left + r.width / 2;
    const ty = r.top + r.height / 2;

    let primary = 0;
    let secondary = 0;

    if (dir === 'right') {
      primary = tx - cx;
      secondary = Math.abs(ty - cy);
    } else if (dir === 'left') {
      primary = cx - tx;
      secondary = Math.abs(ty - cy);
    } else if (dir === 'down') {
      primary = ty - cy;
      secondary = Math.abs(tx - cx);
    } else {
      primary = cy - ty;
      secondary = Math.abs(tx - cx);
    }

    if (primary <= 4) continue;

    // Weight perpendicular offset heavier so Up/Down stays in-column and Left/Right stays in-row.
    const score = primary + secondary * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  return best;
}

export default function KeyboardNavigation() {
  const lastStepAtRef = useRef(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;

      let dir: Direction | null = null;
      if (e.key === 'ArrowLeft') dir = 'left';
      else if (e.key === 'ArrowRight') dir = 'right';
      else if (e.key === 'ArrowUp') dir = 'up';
      else if (e.key === 'ArrowDown') dir = 'down';
      if (!dir) return;

      if (shouldYieldToNativeControl(e.target, dir)) return;

      const active =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      const scope = getActiveScope();
      const horizontalGroups = getVisibleHorizontalGroups(scope);

      // Throttle held-down repeats so springs & focus jumps stay smooth.
      const checkRepeatThrottle = () => {
        const now = performance.now();
        if (e.repeat && now - lastStepAtRef.current < REPEAT_THROTTLE_MS) {
          return true;
        }
        lastStepAtRef.current = now;
        return false;
      };

      // 1. Horizontal slider / tablist traversal (ArrowLeft / ArrowRight)
      if (dir === 'left' || dir === 'right') {
        const activeTablist = active?.closest<HTMLElement>(
          '[role="tablist"], [data-arrow-nav="horizontal"]'
        );
        const fallbackGroup =
          !active || active === document.body
            ? (horizontalGroups[0] ?? null)
            : null;
        const currentGroup = activeTablist ?? fallbackGroup;

        if (currentGroup) {
          const items = getVisibleItems(
            currentGroup,
            '[role="tab"]:not([disabled]), button:not([disabled]), a[href]'
          );
          if (items.length > 1) {
            e.preventDefault();
            if (checkRepeatThrottle()) return;

            let idx = active ? items.indexOf(active) : -1;
            if (idx === -1) {
              idx = items.findIndex(
                (el) => el.getAttribute('aria-selected') === 'true'
              );
              if (idx === -1) idx = 0;
            }

            const delta = dir === 'right' ? 1 : -1;
            const next = items[(idx + delta + items.length) % items.length];
            next.focus({ preventScroll: true });
            if (
              next.getAttribute('role') === 'tab' ||
              currentGroup.dataset.arrowActivate !== 'false'
            ) {
              next.click();
            }
            return;
          }
        }
      }

      // 2. Vertical navigation lists (desktop Feed categories, Drawer, Report reasons)
      const verticalGroup = active?.closest<HTMLElement>(
        '[data-arrow-nav="vertical"]'
      );
      if (verticalGroup && (dir === 'up' || dir === 'down')) {
        const items = getVisibleItems(
          verticalGroup,
          'button:not([disabled]), a[href]'
        );
        const idx = active ? items.indexOf(active) : -1;
        if (idx !== -1 && items.length > 1) {
          e.preventDefault();
          if (checkRepeatThrottle()) return;

          const delta = dir === 'down' ? 1 : -1;
          const next = items[(idx + delta + items.length) % items.length];
          next.focus({ preventScroll: true });
          if (
            next.tagName === 'BUTTON' &&
            verticalGroup.dataset.arrowActivate !== 'false'
          ) {
            next.click();
          }
          return;
        }
      }

      // 3. Switch between multiple horizontal sliders with ArrowUp / ArrowDown
      const activeSlider = active?.closest<HTMLElement>(
        '[role="tablist"], [data-arrow-nav="horizontal"]'
      );
      if (
        activeSlider &&
        (dir === 'up' || dir === 'down') &&
        horizontalGroups.length > 1
      ) {
        const gIdx = horizontalGroups.indexOf(activeSlider);
        const delta = dir === 'down' ? 1 : -1;
        const nextIdx = gIdx + delta;
        if (nextIdx >= 0 && nextIdx < horizontalGroups.length) {
          e.preventDefault();
          if (checkRepeatThrottle()) return;

          const nextGroup = horizontalGroups[nextIdx];
          const nextItems = getVisibleItems(
            nextGroup,
            '[role="tab"]:not([disabled]), button:not([disabled])'
          );
          const targetBtn =
            nextItems.find((el) => el.getAttribute('aria-selected') === 'true') ??
            nextItems[0];
          targetBtn?.focus({ preventScroll: true });
          targetBtn?.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
            behavior: 'smooth',
          });
          return;
        }
      }

      // 4. Full 4-directional spatial navigation across buttons, links, cards, and form controls
      const candidate = findSpatialCandidate(active, scope, dir);
      if (candidate) {
        e.preventDefault();
        if (checkRepeatThrottle()) return;

        // If jumping into a tablist from outside, land on its active tab.
        const candidateTablist = candidate.closest<HTMLElement>('[role="tablist"]');
        let finalTarget = candidate;
        if (candidateTablist && !active?.closest('[role="tablist"]')) {
          const activeTab = getVisibleItems(
            candidateTablist,
            '[role="tab"][aria-selected="true"]'
          )[0];
          if (activeTab) finalTarget = activeTab;
        }

        finalTarget.focus({ preventScroll: true });
        finalTarget.scrollIntoView({
          block: 'nearest',
          inline: 'nearest',
          behavior: 'smooth',
        });
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return null;
}
