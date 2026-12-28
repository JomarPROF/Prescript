/**
 * ============================================================================
 * PRESCRIPT CLOUD — TACTILE LIQUID GLASS FLIP REORDER ENGINE (#ui-items-list)
 * ============================================================================
 * Substitui o HTML5 Drag & Drop nativo por arrasto via Pointer Events com:
 *  - Efeito físico de segurar (micro-compressão -> elevação Liquid Glass + tilt)
 *  - Slot magnético de destino em vidro rebaixado + selo vivo de posição (#1, #2…)
 *  - Troca de posição ao vivo com animação FLIP de mola 60fps nos cards vizinhos
 *  - Pouso magnético suave + sincronização imediata da folha A4
 * ============================================================================
 */
(function () {
  'use strict';

  const HOLD_LIFT_MOUSE_MS = 115;
  const HOLD_LIFT_TOUCH_MS = 250;
  const DRAG_THRESHOLD_PX = 5;
  const SETTLE_MS = 235;
  const AUTO_SCROLL_EDGE = 44;
  const AUTO_SCROLL_SPEED = 7;

  let active = null;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function getListEl() {
    return document.getElementById('ui-items-list');
  }

  function getSiblingRows(listEl) {
    return Array.from(listEl.querySelectorAll(':scope > .item-row:not(.rx-is-hidden-source)'));
  }

  function getCurrentPlaceholderIndex(listEl, placeholder) {
    const children = Array.from(listEl.children).filter(
      (el) => el === placeholder || (el.classList.contains('item-row') && !el.classList.contains('rx-is-hidden-source'))
    );
    return Math.max(0, children.indexOf(placeholder));
  }

  function updateBadge(state, newIndex) {
    if (!state.badgeEl) return;
    const label = `#${newIndex + 1}`;
    if (state.badgeEl.textContent !== label) {
      state.badgeEl.textContent = label;
      state.badgeEl.classList.remove('is-bump');
      void state.badgeEl.offsetWidth;
      state.badgeEl.classList.add('is-bump');
      clearTimeout(state.bumpTimer);
      state.bumpTimer = setTimeout(() => {
        if (state.badgeEl) state.badgeEl.classList.remove('is-bump');
      }, 170);
    }
  }

  function flipSwapPlaceholder(state, targetRow, insertAfter) {
    const { listEl, placeholder } = state;
    const siblings = getSiblingRows(listEl);

    // 1. FIRST — registra posições anteriores
    const firstRects = new Map();
    siblings.forEach((el) => {
      firstRects.set(el, el.getBoundingClientRect().top);
    });

    // 2. LAST — move o placeholder no DOM
    if (insertAfter) {
      targetRow.after(placeholder);
    } else {
      targetRow.before(placeholder);
    }

    // 3. INVERT + PLAY — desliza cada vizinho suavemente com física de mola
    siblings.forEach((el) => {
      const firstTop = firstRects.get(el);
      const lastTop = el.getBoundingClientRect().top;
      const dy = firstTop - lastTop;
      if (Math.abs(dy) < 0.5) return;

      el.style.transition = 'none';
      el.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
      void el.offsetHeight;
      el.style.transition = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = 'translate3d(0, 0, 0)';

      clearTimeout(el.__rxFlipTimer);
      el.__rxFlipTimer = setTimeout(() => {
        el.style.transition = '';
        el.style.transform = '';
      }, 300);
    });

    state.targetIdx = getCurrentPlaceholderIndex(listEl, placeholder);
    updateBadge(state, state.targetIdx);
  }

  function liftCard(state) {
    if (state.lifted) return;
    state.lifted = true;
    clearTimeout(state.holdTimer);

    const { listEl, sourceRow, originRect } = state;
    sourceRow.classList.remove('rx-is-pressing');

    // Cria o card flutuante Liquid Glass (sem classe .item-row nem camadas de swipe/botões)
    const floating = sourceRow.cloneNode(true);
    floating.className = 'rx-drag-floating';
    floating.removeAttribute('data-index');
    floating.removeAttribute('data-item');
    floating.removeAttribute('data-pose');
    floating.removeAttribute('oncontextmenu');
    floating.querySelectorAll('.rx-item-action, .rx-item-controls, .rx-item-hover-actions').forEach((el) => el.remove());
    const clonedCard = floating.querySelector('.rx-item-card');
    if (clonedCard) {
      clonedCard.style.transform = '';
      clonedCard.style.transition = '';
    }
    floating.style.setProperty('width', `${Math.round(originRect.width)}px`, 'important');
    floating.style.setProperty('height', `${Math.round(originRect.height)}px`, 'important');
    floating.style.setProperty('left', `${Math.round(originRect.left)}px`, 'important');
    floating.style.setProperty('top', `${Math.round(originRect.top)}px`, 'important');
    floating.style.setProperty('transform', 'scale(1.02) rotate(0deg)', 'important');

    // Selo vivo de posição (#1, #2…)
    const badge = document.createElement('span');
    badge.className = 'rx-drag-pos-badge';
    badge.textContent = `#${state.fromIdx + 1}`;
    floating.appendChild(badge);
    document.body.appendChild(floating);

    // Cria o slot magnético de destino (placeholder com altura fixa garantida em flex)
    const placeholder = document.createElement('div');
    placeholder.className = 'rx-drag-placeholder';
    placeholder.style.height = `${originRect.height}px`;
    placeholder.style.minHeight = `${originRect.height}px`;
    sourceRow.after(placeholder);

    // Oculta o item original do fluxo mantendo-o intacto até o pouso
    sourceRow.classList.add('rx-is-hidden-source');
    sourceRow.style.setProperty('display', 'none', 'important');
    listEl.classList.add('rx-is-reordering');

    state.floating = floating;
    state.badgeEl = badge;
    state.placeholder = placeholder;
    state.targetIdx = state.fromIdx;

    // Inicia loop leve de auto-scroll + amortecimento suave do tilt
    const tick = () => {
      if (!active || active !== state || state.settling) return;

      // Amortecimento suave do tilt quando o usuário segura parado
      state.tilt *= 0.84;
      if (Math.abs(state.tilt) < 0.04) state.tilt = 0;
      if (state.floating) {
        state.floating.style.setProperty('transform', `scale(1.02) rotate(${state.tilt.toFixed(2)}deg)`, 'important');
      }

      // Auto-scroll suave próximo das bordas superior/inferior da lista
      const listRect = listEl.getBoundingClientRect();
      if (listEl.scrollHeight > listEl.clientHeight + 2) {
        if (state.lastClientY < listRect.top + AUTO_SCROLL_EDGE) {
          listEl.scrollTop -= AUTO_SCROLL_SPEED;
          evaluateSwaps(state);
        } else if (state.lastClientY > listRect.bottom - AUTO_SCROLL_EDGE) {
          listEl.scrollTop += AUTO_SCROLL_SPEED;
          evaluateSwaps(state);
        }
      }

      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function evaluateSwaps(state) {
    if (!state.floating || !state.placeholder) return;

    const floatRect = state.floating.getBoundingClientRect();
    const floatMidY = floatRect.top + floatRect.height / 2;
    const siblings = getSiblingRows(state.listEl);
    const placeholderIdx = getCurrentPlaceholderIndex(state.listEl, state.placeholder);

    for (let i = 0; i < siblings.length; i++) {
      const row = siblings[i];
      const r = row.getBoundingClientRect();
      const rowMidY = r.top + r.height / 2;

      const allOrder = Array.from(state.listEl.children).filter(
        (el) => el === state.placeholder || (el.classList.contains('item-row') && !el.classList.contains('rx-is-hidden-source'))
      );
      const rowIdx = allOrder.indexOf(row);

      if (rowIdx < placeholderIdx && floatMidY < rowMidY) {
        flipSwapPlaceholder(state, row, false);
        break;
      }
      if (rowIdx > placeholderIdx && floatMidY > rowMidY) {
        flipSwapPlaceholder(state, row, true);
        break;
      }
    }
  }

  function finishDrag(state, cancelled = false) {
    if (!state || state.settling) return;
    clearTimeout(state.holdTimer);
    if (state.rafId) cancelAnimationFrame(state.rafId);

    window.removeEventListener('pointermove', onPointerMove, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerCancel, true);
    window.removeEventListener('keydown', onKeyDown, true);

    // Se o usuário soltou antes de levantar, apenas encerra a micro-compressão
    if (!state.lifted) {
      state.sourceRow.classList.remove('rx-is-pressing');
      active = null;
      return;
    }

    state.settling = true;

    // Se cancelou com ESC, devolve o placeholder à posição original
    if (cancelled && state.placeholder && state.sourceRow) {
      state.sourceRow.after(state.placeholder);
      state.targetIdx = state.fromIdx;
    }

    const destRect = state.placeholder.getBoundingClientRect();
    const floating = state.floating;

    floating.classList.add('is-settling');
    floating.style.setProperty('top', `${Math.round(destRect.top)}px`, 'important');
    floating.style.setProperty('left', `${Math.round(destRect.left)}px`, 'important');
    floating.style.setProperty('transform', 'scale(1) rotate(0deg)', 'important');

    const fromIdx = state.fromIdx;
    const toIdx = cancelled ? fromIdx : state.targetIdx;

    setTimeout(() => {
      if (floating && floating.parentNode) floating.remove();
      if (state.placeholder && state.placeholder.parentNode) state.placeholder.remove();
      state.sourceRow.style.removeProperty('display');
      state.sourceRow.classList.remove('rx-is-hidden-source');
      state.listEl.classList.remove('rx-is-reordering');

      active = null;

      if (!cancelled && fromIdx !== toIdx && window.App && Array.isArray(window.App.items)) {
        const actualFrom = state.movedItemRef ? window.App.items.indexOf(state.movedItemRef) : fromIdx;
        if (actualFrom < 0 || actualFrom >= window.App.items.length) return;
        const safeTo = clamp(toIdx, 0, window.App.items.length - 1);
        if (actualFrom === safeTo) return;
        const editedRef = (typeof window.App.editingIndex === 'number' && window.App.editingIndex >= 0)
          ? window.App.items[window.App.editingIndex]
          : state.editedItemRef;
        const [moved] = window.App.items.splice(actualFrom, 1);
        if (moved) {
          window.App.items.splice(safeTo, 0, moved);
          if (editedRef) {
            window.App.editingIndex = window.App.items.indexOf(editedRef);
          }
          if (typeof window.App.render === 'function') {
            window.App.render();
          }
          if (window.RxTopEdit && typeof window.RxTopEdit.syncEditingIndex === 'function') {
            try { window.RxTopEdit.syncEditingIndex(window.App.editingIndex); } catch (_) {}
          }
          if (window.RxSwipeItem && typeof window.RxSwipeItem.announce === 'function') {
            window.RxSwipeItem.announce(`Item movido para a posição ${safeTo + 1} de ${window.App.items.length}`);
          }
          // Flash cristalino de confirmação na nova posição
          requestAnimationFrame(() => {
            const listEl = getListEl();
            const landedRow = listEl ? listEl.querySelector(`.item-row[data-index="${safeTo}"]`) : null;
            if (landedRow) {
              landedRow.classList.add('rx-is-landed');
              setTimeout(() => landedRow.classList.remove('rx-is-landed'), 520);
            }
          });
        }
      }
    }, SETTLE_MS);
  }

  function onPointerMove(e) {
    if (!active || active.settling) return;
    if (e.pointerId !== active.pointerId) return;

    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    const dist = Math.hypot(dx, dy);

    if (!active.lifted) {
      if (active.isTouch) {
        if (dist > 12) finishDrag(active, true);
        return;
      }
      if (dist >= DRAG_THRESHOLD_PX) {
        liftCard(active);
      } else {
        return;
      }
    }

    e.preventDefault();

    const vy = e.clientY - active.lastClientY;
    active.lastClientY = e.clientY;
    active.tilt = clamp(active.tilt * 0.55 + vy * 0.14, -2.0, 2.0);

    // Mantém o card contido horizontalmente perto da coluna, com leve liberdade orgânica (±14px)
    const clampedDx = clamp(dx, -14, 14);
    const nextTop = active.originRect.top + dy;
    const nextLeft = active.originRect.left + clampedDx;

    active.floating.style.setProperty('top', `${Math.round(nextTop)}px`, 'important');
    active.floating.style.setProperty('left', `${Math.round(nextLeft)}px`, 'important');
    active.floating.style.setProperty('transform', `scale(1.02) rotate(${active.tilt.toFixed(2)}deg)`, 'important');

    evaluateSwaps(active);
  }

  function onPointerUp(e) {
    if (!active || e.pointerId !== active.pointerId) return;
    finishDrag(active, false);
  }

  function onPointerCancel(e) {
    if (!active || e.pointerId !== active.pointerId) return;
    finishDrag(active, true);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && active) {
      e.preventDefault();
      e.stopPropagation();
      finishDrag(active, true);
    }
  }

  function onPointerDown(e) {
    if (active) return;
    if (e.button !== 0) return;

    // SÓ a alça (⋮⋮) inicia o reordenar (evita qualquer conflito com o swipe horizontal no corpo do card)
    const handle = e.target.closest('.rx-drag-handle');
    if (!handle) return;

    // Se um gesto horizontal de swipe já está ativo, não inicia reordenação
    if (window.RxSwipeItem && typeof window.RxSwipeItem.isGestureActive === 'function' && window.RxSwipeItem.isGestureActive()) {
      return;
    }

    const listEl = getListEl();
    if (!listEl || !listEl.contains(handle)) return;

    const row = handle.closest('.item-row');
    if (!row || !row.parentElement || row.parentElement !== listEl) return;
    if (row.dataset.deleting === 'true') return;
    if (row.classList.contains('is-being-edited')) return;

    if (window.RxSwipeItem && typeof window.RxSwipeItem.closeOpenRow === 'function') {
      window.RxSwipeItem.closeOpenRow(null, true);
    }

    // Só ativa o arrasto quando há 2 ou mais medicamentos para reordenar
    const itemCount = (window.App && Array.isArray(window.App.items))
      ? window.App.items.length
      : listEl.querySelectorAll(':scope > .item-row').length;
    if (itemCount < 2) return;

    const fromIdx = parseInt(row.dataset.index, 10);
    if (Number.isNaN(fromIdx)) return;

    const originRect = row.getBoundingClientRect();
    row.classList.add('rx-is-pressing');
    const isTouch = e.pointerType === 'touch';

    active = {
      pointerId: e.pointerId,
      isTouch,
      listEl,
      sourceRow: row,
      fromIdx,
      targetIdx: fromIdx,
      movedItemRef: (window.App && Array.isArray(window.App.items)) ? window.App.items[fromIdx] : null,
      editedItemRef: (window.App && Array.isArray(window.App.items) && window.App.editingIndex >= 0) ? window.App.items[window.App.editingIndex] : null,
      startX: e.clientX,
      startY: e.clientY,
      lastClientY: e.clientY,
      originRect,
      lifted: false,
      settling: false,
      tilt: 0,
      floating: null,
      badgeEl: null,
      placeholder: null,
      rafId: null,
      bumpTimer: null,
      holdTimer: null
    };

    // No toque, segurar 250ms na alça levanta o item; no desktop, 115ms ou arrasto vertical
    const holdDelay = isTouch ? HOLD_LIFT_TOUCH_MS : HOLD_LIFT_MOUSE_MS;
    active.holdTimer = setTimeout(() => {
      if (active && !active.lifted && !active.settling) {
        liftCard(active);
      }
    }, holdDelay);

    window.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('keydown', onKeyDown, true);
  }

  function init() {
    document.addEventListener('pointerdown', onPointerDown, true);

    // Bloqueia o dragstart nativo feio do navegador na lista de medicamentos
    document.addEventListener('dragstart', (e) => {
      const listEl = getListEl();
      if (listEl && listEl.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
