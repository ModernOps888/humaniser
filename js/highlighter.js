import { applyPatternFix } from './detector.js';

const controllerByLayer = new WeakMap();

/**
 * Render detected AI pattern highlights behind the textarea using safe DOM nodes (no innerHTML),
 * and bind coordinate hit-testing over the editor container so hover tooltips & quick-fix buttons
 * remain reachable even though the textarea sits above the highlight layer.
 */
export function highlightPatterns(highlightLayer, text, patterns) {
  clearHighlights(highlightLayer);

  if (!text) {
    return;
  }

  const sorted = [...(patterns || [])].sort((a, b) => a.start - b.start);
  const fragment = document.createDocumentFragment();
  let lastIndex = 0;

  sorted.forEach((p, idx) => {
    if (p.start >= lastIndex && p.end >= p.start) {
      if (p.start > lastIndex) {
        fragment.appendChild(document.createTextNode(text.substring(lastIndex, p.start)));
      }
      const match = text.substring(p.start, p.end);
      const mark = document.createElement('mark');
      mark.className = 'pattern-highlight';
      mark.dataset.category = String(p.category || '');
      mark.dataset.id = String(idx);
      mark.textContent = match;
      fragment.appendChild(mark);
      lastIndex = p.end;
    }
  });

  if (lastIndex < text.length) {
    fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
  }

  // Trailing space keeps scrolling synchronized when text ends with a newline
  if (text.endsWith('\n')) {
    fragment.appendChild(document.createTextNode(' '));
  }

  highlightLayer.replaceChildren(fragment);

  const marks = Array.from(highlightLayer.querySelectorAll('.pattern-highlight'));
  if (marks.length === 0) return;

  let currentTooltip = null;
  let activeMark = null;
  let hideTimer = null;

  const removeTooltip = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (activeMark) {
      activeMark.classList.remove('is-hovered');
      activeMark = null;
    }
    if (currentTooltip) {
      currentTooltip.remove();
      currentTooltip = null;
    }
  };

  const scheduleHide = () => {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (currentTooltip && currentTooltip.matches(':hover')) return;
      removeTooltip();
    }, 140);
  };

  const showTooltipForMark = (mark) => {
    if (activeMark === mark && currentTooltip) {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
      return;
    }

    removeTooltip();

    const pId = Number(mark.dataset.id);
    const p = sorted[pId];
    if (!p) return;

    activeMark = mark;
    activeMark.classList.add('is-hovered');

    const tooltip = document.createElement('div');
    tooltip.className = 'highlight-tooltip';

    const rawColor = getComputedStyle(mark).getPropertyValue('border-bottom-color').trim();
    const categoryColor = /^[#a-zA-Z0-9(),.\s%-]+$/.test(rawColor) ? rawColor : 'var(--accent)';

    const header = document.createElement('div');
    header.className = 'tooltip-header';
    const dot = document.createElement('span');
    dot.className = 'legend-dot';
    dot.style.background = categoryColor;
    header.appendChild(dot);
    header.appendChild(document.createTextNode(String(p.category || '')));
    tooltip.appendChild(header);

    const msgEl = document.createElement('div');
    msgEl.className = 'tooltip-msg';
    msgEl.textContent = String(p.message || 'AI pattern detected');
    tooltip.appendChild(msgEl);

    if (p.suggestion) {
      const suggEl = document.createElement('div');
      suggEl.className = 'tooltip-sugg';
      const rawSugg = String(p.suggestion).trim();
      if (p.replacement === '' && /^(?:remove|cut this)$/i.test(rawSugg)) {
        suggEl.textContent = 'Suggestion: Remove this phrase';
      } else if (p.replacement === null || p.replacement === undefined) {
        suggEl.textContent = `Suggestion: ${rawSugg}`;
      } else {
        suggEl.textContent = `Try: ${rawSugg}`;
      }
      tooltip.appendChild(suggEl);
    }

    if (p.replacement !== null && p.replacement !== undefined) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tooltip-btn';
      btn.textContent = p.replacement === '' ? 'Remove' : 'Fix';
      btn.addEventListener('click', () => {
        const textarea = document.getElementById('input-text');
        if (!textarea) return;
        textarea.value = applyPatternFix(textarea.value, p);
        textarea.dispatchEvent(new Event('input'));
        removeTooltip();
      });
      tooltip.appendChild(btn);
    }

    const arrow = document.createElement('div');
    arrow.className = 'tooltip-arrow';
    tooltip.appendChild(arrow);

    document.body.appendChild(tooltip);
    currentTooltip = tooltip;

    const rect = mark.getBoundingClientRect();
    const ttRect = tooltip.getBoundingClientRect();

    let top = rect.top - ttRect.height - 8;
    let left = rect.left + (rect.width / 2) - (ttRect.width / 2);

    arrow.style.left = '50%';
    arrow.style.marginLeft = '-4px';
    arrow.style.bottom = '-4px';

    if (top < 10) {
      top = rect.bottom + 8;
      arrow.style.bottom = 'auto';
      arrow.style.top = '-4px';
      arrow.style.borderBottom = 'none';
      arrow.style.borderRight = 'none';
      arrow.style.borderLeft = '1px solid var(--border)';
      arrow.style.borderTop = '1px solid var(--border)';
    }

    if (left < 10) left = 10;
    if (left + ttRect.width > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - ttRect.width - 10);
    }

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${left}px`;

    tooltip.addEventListener('mouseenter', () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = null;
      }
    });
    tooltip.addEventListener('mouseleave', () => {
      scheduleHide();
    });
  };

  // Hit-test pointer coordinates against mark client rects so tooltips work beneath .editor-textarea
  const hitTarget = highlightLayer.parentElement || highlightLayer;
  const controller = new AbortController();
  controllerByLayer.set(highlightLayer, controller);

  hitTarget.addEventListener(
    'mousemove',
    (e) => {
      const x = e.clientX;
      const y = e.clientY;
      let hitMark = null;
      for (const mark of marks) {
        const rects = mark.getClientRects();
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            hitMark = mark;
            break;
          }
        }
        if (hitMark) break;
      }

      if (hitMark) {
        showTooltipForMark(hitMark);
      } else if (currentTooltip) {
        scheduleHide();
      }
    },
    { signal: controller.signal }
  );

  hitTarget.addEventListener(
    'mouseleave',
    () => {
      scheduleHide();
    },
    { signal: controller.signal }
  );
}

export function clearHighlights(highlightLayer) {
  const prevController = controllerByLayer.get(highlightLayer);
  if (prevController) {
    prevController.abort();
    controllerByLayer.delete(highlightLayer);
  }
  highlightLayer.replaceChildren();
  document.querySelectorAll('.highlight-tooltip').forEach((t) => t.remove());
}
