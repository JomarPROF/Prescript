/* ============================================================================
   PRESCRIPT CLOUD — COMPONENTE ITEM DA RECEITA + SWIPE TO DELETE (LIQUID GLASS)
   Escopo: SOMENTE itens de #ui-items-list (excluir, desfazer, reordenar, editar,
   menu "..."). Preserva intactos dados, impressão, contadores e atalhos globais.

   POSES DO GESTO (data-pose em [data-item]):
   1. repouso   : dx = 0; ação oculta; cartão mostra nome, posologia (até 2 linhas
                  sem chip), alça (⋮⋮) e menu "...".
   2. revelando : 0 < -dx <= LARGURA_ACAO (96px); ação revelada por baixo do
                  cartão sem espaço entre camadas; sombra projetada do cartão;
                  vinho evolui 0.18 -> 0.32 e ícone escala 0.8 -> 1.
   3. aberto    : dx = -96px (spring-snappy); tocar na ação exclui; tocar no
                  cartão, rolar a lista, Esc ou abrir outra linha fecha.
   4. armado    : arrasto >= 55% da largura OU velocidade > 1.2 px/ms; vinho 0.48;
                  anticipation (-4% / 60ms) -> pop 1.15 (spring-bouncy) + tampa
                  da lixeira abre (-20°); vibração curta 10ms; soltar revela a ação.
   5. saindo    : Tier 1 (<= 240ms); cartão sai até -24px (--ease-accel, 180ms)
                  enquanto opacidade cai; vizinhos sobem via FLIP (transform),
                  começando 60ms antes do fim da saída (overlapping action).
   6. desfeito  : item volta à posição original com vizinhos abrindo via FLIP e
                  assentamento spring-snappy (overshoot <= 4%).
   ============================================================================ */
(function () {
  'use strict';

  /* --------------------------------------------------------------------------
     AJUSTES — CONSTANTES NO TOPO
     -------------------------------------------------------------------------- */
  const MODO_EXCLUIR_ITEM='segurar', HOLD_MS=600, HOLD_MS_LISTA=900, ARMANDO_MS=120;
  const TOLERANCIA_TREMOR_PX=6, TOLERANCIA_SAIDA_PX=24, ATRASO_TOOLTIP_MS=400;
  const AGREGAR_TOASTS_MS=2000, ANTICIPATION_APENAS_N_PRIMEIRAS=3, RESERVA_ACOES_PX=128, VIBRAR=true;
  const LARGURA_ACAO = 96;
  const LIMIAR_ABRIR = 0.4;
  const LIMIAR_ARMAR = 0.55;
  const VELOCIDADE_ABRIR = 0.5;
  const VELOCIDADE_ARMAR = 1.2;
  const TOLERANCIA_ANGULO = 25;
  const RESISTENCIA_ELASTICA = 0.35;
  const TEMPO_DESFAZER_MS = 6000;
  const SWIPE_TRACKPAD = true;
  const PEEK_DESCOBERTA = true;
  const ALTURA_MIN_LINHA = 60;

  const DRAG_THRESHOLD_PX = 6;
  const STORAGE_SWIPE_VISTO = 'swipe-visto';

  /* --------------------------------------------------------------------------
     ÍCONES SVG (traço 1.6, zero emojis)
     -------------------------------------------------------------------------- */
  const SVG = {
    grip: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/>
      <circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/>
      <circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/>
    </svg>`,
    edit: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>
      <path d="M15 5l4 4"></path>
    </svg>`,
    trash18: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <g class="rx-lid"><path d="M3 6h18"></path>
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></g>
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
      <path d="M10 11v6"></path>
      <path d="M14 11v6"></path>
    </svg>`,
    trash20: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path class="rx-trash-lid" d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
      <path d="M10 11v6"></path>
      <path d="M14 11v6"></path>
    </svg>`,
    more: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="6" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18" cy="12" r="1.5"/>
    </svg>`,
    copy: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
    </svg>`,
    arrowUp: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="12" y1="19" x2="12" y2="5"></line>
      <polyline points="5 12 12 5 19 12"></polyline>
    </svg>`,
    arrowDown: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19"></line>
      <polyline points="19 12 12 19 5 12"></polyline>
    </svg>`
  };

  /* --------------------------------------------------------------------------
     ESTADO INTERNO DO COMPONENTE
     -------------------------------------------------------------------------- */
  const rowStates = new WeakMap();
  let openRow = null;
  let activeDrag = null;
  let activeMenu = null;
  let focusedIndex = 0;
  let sessionDeleteCount = 0;
  let peekPlayedThisSession = false;

  let wheelState = null;

  /* --------------------------------------------------------------------------
     UTILITÁRIOS
     -------------------------------------------------------------------------- */
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMedName(raw) {
    const clean = String(raw || 'Medicamento').trim();
    if (!clean) return 'Medicamento';
    const isAllUpper = clean === clean.toUpperCase() && /[A-ZÀ-Ú]/.test(clean);
    if (!isAllUpper) return clean;
    const lower = clean.toLowerCase();
    return lower
      .replace(/^([a-zà-ú])/, (m) => m.toUpperCase())
      .replace(/\b(mg|ml|mcg|g|ui|gt|gts|cp|comp|amp|fr|tb|xr|sr|cr|lp|er|iv|im|vo|sl|sc|ev)\b/gi, (m) => {
        const up = m.toUpperCase();
        if (['UI', 'XR', 'SR', 'CR', 'LP', 'ER', 'IV', 'IM', 'VO', 'SL', 'SC', 'EV'].includes(up)) return up;
        return m.toLowerCase();
      });
  }

  function getListEl() {
    return document.getElementById('ui-items-list');
  }

  function ensureLiveRegion() {
    let el = document.getElementById('rx-items-live-region');
    if (!el) {
      el = document.createElement('div');
      el.id = 'rx-items-live-region';
      el.className = 'rx-sr-only';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      document.body.appendChild(el);
    }
    return el;
  }

  function announce(message) {
    const el = ensureLiveRegion();
    el.textContent = '';
    requestAnimationFrame(() => {
      el.textContent = message;
    });
  }

  function markSwipeSeen() {
    peekPlayedThisSession = true;
    try { localStorage.setItem(STORAGE_SWIPE_VISTO, '1'); } catch {}
  }

  function hasSeenSwipe() {
    if (peekPlayedThisSession) return true;
    try { return localStorage.getItem(STORAGE_SWIPE_VISTO) === '1'; } catch { return false; }
  }

  function getRowState(row) {
    let st = rowStates.get(row);
    if (!st) {
      st = {
        visualX: 0,      // px negativos (0 = repouso, -96 = aberto)
        velX: 0,
        sx: 1,
        sy: 1,
        armed: false,
        armTimer: null,
        rafId: null,
        deleting: false
      };
      rowStates.set(row, st);
    }
    return st;
  }

  function cancelSpring(row) {
    const st = getRowState(row);
    if (st.rafId) {
      cancelAnimationFrame(st.rafId);
      st.rafId = null;
    }
  }

  function mapRawToVisualLeft(rawLeft) {
    if (rawLeft <= 0) return 0;
    if (rawLeft <= LARGURA_ACAO) return rawLeft;
    return LARGURA_ACAO + (rawLeft - LARGURA_ACAO) * RESISTENCIA_ELASTICA;
  }

  function mapVisualToRawLeft(visualLeft) {
    if (visualLeft <= 0) return 0;
    if (visualLeft <= LARGURA_ACAO) return visualLeft;
    return LARGURA_ACAO + (visualLeft - LARGURA_ACAO) / RESISTENCIA_ELASTICA;
  }

  /* --------------------------------------------------------------------------
     RENDERIZAÇÃO VISUAL DE UM FRAME DO CARTÃO (APENAS transform E opacity)
     -------------------------------------------------------------------------- */
  function renderRowVisual(row, visualX, sx = 1, sy = 1, poseOverride = null) {
    const card = row.querySelector(':scope > .rx-item-card');
    if (!card) return;
    const st = getRowState(row);
    st.visualX = visualX;
    st.sx = sx;
    st.sy = sy;

    const leftPx = Math.max(0, -visualX);
    const p = clamp(leftPx / LARGURA_ACAO, 0, 1);

    // Somente transform no cartão (GPU composited, zero layout)
    const isScaled = Math.abs(sx - 1) > 0.0005 || Math.abs(sy - 1) > 0.0005;
    card.style.transform = isScaled
      ? `translate3d(${visualX.toFixed(2)}px, 0, 0) scaleX(${sx.toFixed(4)}) scaleY(${sy.toFixed(4)})`
      : `translate3d(${visualX.toFixed(2)}px, 0, 0)`;

    // Progresso visual na camada de ação abaixo: vinho 0.18 -> 0.32 (armado = 0.48), ícone 0.8 -> 1
    const wineAlpha = st.armed ? 0.48 : (0.18 + 0.14 * p);
    const iconScale = 0.8 + 0.2 * p;
    row.style.setProperty('--rx-wine-alpha', wineAlpha.toFixed(3));
    row.style.setProperty('--rx-action-opacity', p.toFixed(3));
    row.style.setProperty('--rx-icon-scale', iconScale.toFixed(3));

    if (poseOverride) {
      row.dataset.pose = poseOverride;
    } else if (st.deleting) {
      row.dataset.pose = 'saindo';
    } else if (st.armed) {
      row.dataset.pose = 'armado';
    } else if (leftPx <= 0.4) {
      row.dataset.pose = 'repouso';
    } else if (Math.abs(leftPx - LARGURA_ACAO) <= 1.2 && row.dataset.dragging !== 'true') {
      row.dataset.pose = 'aberto';
    } else {
      row.dataset.pose = 'revelando';
    }
  }

  function setArmedState(row, nextArmed) {
    const st = getRowState(row);
    if (st.armed === nextArmed) return;
    st.armed = nextArmed;

    if (st.armTimer) {
      clearTimeout(st.armTimer);
      st.armTimer = null;
    }

    if (nextArmed) {
      // ANTICIPATION: ícone encolhe 4% por 60ms antes do pop (1.15, spring-bouncy)
      row.dataset.pose = 'armado';
      if (!prefersReducedMotion()) {
        row.dataset.armPhase = 'anticipate';
        st.armTimer = setTimeout(() => {
          delete row.dataset.armPhase;
          st.armTimer = null;
        }, 60);
      }
      if (navigator.vibrate) {
        try { navigator.vibrate(10); } catch {}
      }
    } else {
      delete row.dataset.armPhase;
      row.dataset.pose = Math.abs(st.visualX) > 0.5 ? 'revelando' : 'repouso';
    }
  }

  /* --------------------------------------------------------------------------
     MOLA AMORTECIDA INTERRUPTÍVEL (amortecimento ζ entre 0.72 e 0.82)
     -------------------------------------------------------------------------- */
  function animateSpringTo(row, targetX, opts = {}) {
    const st = getRowState(row);
    cancelSpring(row);

    if (prefersReducedMotion()) {
      row.dataset.animating = 'false';
      setArmedState(row, false);
      renderRowVisual(row, targetX, 1, 1, targetX === 0 ? 'repouso' : 'aberto');
      if (opts.onComplete) opts.onComplete();
      return;
    }

    // spring-snappy: ζ ≈ 0.76 | spring-standard: ζ ≈ 0.82
    const stiffness = opts.stiffness || 360;
    const damping = opts.damping || 29;
    let x = st.visualX;
    let v = (opts.initialVelPxPerSec != null) ? opts.initialVelPxPerSec : st.velX;
    let stretchAmp = opts.stretchAmp || 0; // ex: 0.01 no retorno cancelado, até 0.02 em velocidade
    let lastT = performance.now();

    row.dataset.animating = 'true';

    const step = (now) => {
      const dt = Math.min(0.032, Math.max(0.004, (now - lastT) / 1000));
      lastT = now;

      const force = -stiffness * (x - targetX);
      const accel = force - damping * v;
      v += accel * dt;
      x += v * dt;

      // Squash & stretch preservando volume (sy = 1 / sx)
      let sx = 1;
      let sy = 1;
      if (stretchAmp > 0.0005) {
        const speedNorm = clamp(Math.abs(v) / 1600, 0, 1);
        sx = 1 + stretchAmp * speedNorm;
        sy = 1 / sx;
        stretchAmp *= Math.pow(0.86, dt * 60);
      }

      st.velX = v;
      renderRowVisual(row, x, sx, sy);

      const settled = Math.abs(x - targetX) < 0.35 && Math.abs(v) < 8;
      if (settled) {
        st.rafId = null;
        st.velX = 0;
        row.dataset.animating = 'false';
        const finalPose = targetX === 0 ? 'repouso' : (Math.abs(targetX + LARGURA_ACAO) < 2 ? 'aberto' : 'revelando');
        renderRowVisual(row, targetX, 1, 1, finalPose);
        if (opts.onComplete) opts.onComplete();
        return;
      }

      st.rafId = requestAnimationFrame(step);
    };

    st.rafId = requestAnimationFrame(step);
  }

  function closeRow(row, immediate = false) {
    if (!row) return;
    const st = getRowState(row);
    setArmedState(row, false);
    if (openRow === row) openRow = null;

    if (immediate) {
      cancelSpring(row);
      row.dataset.animating = 'false';
      renderRowVisual(row, 0, 1, 1, 'repouso');
      return;
    }
    animateSpringTo(row, 0, { stiffness: 380, damping: 30, stretchAmp: 0.01 });
  }

  function closeOpenRow(exceptRow = null, immediate = false) {
    if (openRow && openRow !== exceptRow) {
      closeRow(openRow, immediate);
    }
  }

  function openRowToAction(row, initialVelPxPerSec = 0) {
    if (!row) return;
    closeOpenRow(row, false);
    openRow = row;
    setArmedState(row, false);
    const stretch = Math.abs(initialVelPxPerSec) > 500 ? 0.018 : 0.008;
    animateSpringTo(row, -LARGURA_ACAO, {
      stiffness: 380,
      damping: 30,
      initialVelPxPerSec,
      stretchAmp: stretch
    });
  }

  /* --------------------------------------------------------------------------
     HTML DO ITEM (CONFORME ANATOMIA: 2 CAMADAS, SEM CHIP NA POSOLOGIA)
     -------------------------------------------------------------------------- */
  function renderItemHTML(it, index, totalCount, animClass = '', delayStyle = '') {
    const medDisplay = formatMedName(it.med || 'Medicamento');
    const medEsc = escapeHtml(medDisplay);
    const rawPoso = String(it.poso || it.usage || '').trim().replace(/^uso:\s*/i,'');
    const posoEsc = escapeHtml(rawPoso);
    const isTabbable = index === clamp(focusedIndex, 0, Math.max(0, totalCount - 1));

    return `
      <div class="item-row${animClass}"${delayStyle}
           data-item="true"
           data-index="${index}"
           data-pose="repouso"
           role="listitem"
           tabindex="${isTabbable ? '0' : '-1'}"
           aria-label="${medEsc}${posoEsc ? ', ' + posoEsc : ''}">
        <div class="rx-item-action" aria-hidden="true">
          <button type="button"
                  class="rx-item-action-btn"
                  tabindex="-1"
                  aria-label="Excluir ${medEsc}">
            <span class="rx-item-action-content">
              <span class="rx-item-action-icon">${SVG.trash20}</span>
              <span class="rx-item-action-label">Segure</span>
            </span>
          </button>
        </div>
        <div class="rx-item-card item-row-content-v2">
          <div class="rx-drag-handle" aria-hidden="true" title="Arraste para reordenar">${SVG.grip}</div>
          <div class="rx-item-text" data-text title="${posoEsc || medEsc}">
            <span class="rx-item-name">${medEsc}</span>
            ${posoEsc ? `<span class="rx-item-poso">${posoEsc}</span>` : ''}
          </div>
          <div class="rx-item-controls" data-actions style="--rx-slots:${RESERVA_ACOES_PX}px">
            <div class="rx-item-hover-actions">
              <button type="button"
                      class="rx-icon-btn rx-act-edit"
                      title="Editar ${medEsc}"
                      aria-label="Editar ${medEsc}">${SVG.edit}</button>
              <button type="button"
                      class="rx-icon-btn rx-act-delete is-danger"
                      aria-describedby="rx-delete-help"
                      aria-label="Excluir ${medEsc}">${SVG.trash18}</button>
            </div>
            <button type="button"
                    class="rx-icon-btn rx-act-menu"
                    aria-haspopup="menu"
                    aria-expanded="false"
                    title="Mais ações para ${medEsc}"
                    aria-label="Mais ações para ${medEsc}">${SVG.more}</button>
          </div>
        </div>
      </div>
    `;
  }

  /* --------------------------------------------------------------------------
     FLIP PARA VIZINHOS (ZERO height/margin/top ANIMADOS — SOMENTE transform)
     -------------------------------------------------------------------------- */
  function captureRowPositions() {
    const listEl = getListEl();
    const map = new Map();
    if (!listEl || !window.App || !Array.isArray(window.App.items)) return map;
    listEl.querySelectorAll(':scope > .item-row[data-item]').forEach((row) => {
      const idx = parseInt(row.dataset.index, 10);
      const itemRef = window.App.items[idx];
      if (itemRef) {
        map.set(itemRef, row.getBoundingClientRect().top);
      }
    });
    return map;
  }

  function playFlipForSiblings(beforeTops, restoredItemRef = null, overlap=null) {
    if (prefersReducedMotion()) return;
    const listEl = getListEl();
    if (!listEl || !window.App || !Array.isArray(window.App.items)) return;

    const rows = Array.from(listEl.querySelectorAll(':scope > .item-row[data-item]'));
    rows.forEach((row) => {
      const idx = parseInt(row.dataset.index, 10);
      const itemRef = window.App.items[idx];
      if (!itemRef) return;

      if (restoredItemRef && (itemRef===restoredItemRef || (restoredItemRef instanceof Set && restoredItemRef.has(itemRef)))) {
        row.classList.remove('is-just-added');
        row.classList.add('rx-restored');
        setTimeout(()=>row.classList.remove('rx-restored'),600);
        // POSE 6: desfeito — assenta com spring-snappy (overshoot <= 4%)
        row.dataset.pose = 'desfeito';
        row.dataset.animating = 'true';
        const anim = row.animate([
          { opacity: 0, transform: 'translate3d(-24px, 0, 0) scale(0.97)' },
          { opacity: 1, transform: 'translate3d(2px, 0, 0) scale(1.01)', offset: 0.72 },
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' }
        ], {
          duration: 240,
          easing: 'cubic-bezier(0.22, 1.04, 0.36, 1)',
          fill: 'none'
        });
        anim.onfinish = () => {
          row.dataset.pose = 'repouso';
          row.dataset.animating = 'false';
        };
        return;
      }

      const prevTop = beforeTops.get(itemRef);
      if (prevTop == null) return;
      const newTop = row.getBoundingClientRect().top;
      // Retoma a mesma curva e o mesmo instante mesmo que o render recrie a linha.
      const prior = overlap?.get(itemRef);
      const deltaY = prior ? prior.top - newTop : prevTop - newTop;
      if (Math.abs(deltaY) < 0.5) return;

      row.dataset.animating = 'true';
      const anim = row.animate([
        { transform: `translate3d(0, ${deltaY.toFixed(1)}px, 0)` },
        { transform: 'translate3d(0, 0, 0)' }
      ], {
        duration:200,
        easing: ease('--ease-standard','cubic-bezier(0.2,0,0,1)'),
        fill: 'none'
      });
      if(prior?.anim.startTime!=null)anim.startTime=prior.anim.startTime;
      anim.onfinish = () => {
        row.dataset.animating = 'false';
      };
    });
  }

  /* --------------------------------------------------------------------------
     EXCLUSÃO REVERSÍVEL (TIER 1 <= 240ms + FLIP + DESFAZER 6s + CTRL+Z)
     -------------------------------------------------------------------------- */
  // A confirmação pertence ao item original, mesmo se a lista for reordenada.
  const OTHER_HOLD_MS = 650;
  const removalTargets = new WeakMap();
  let holding = null;
  let confirmedButton = null;
  let hintTimer;
  const hint = document.createElement('div');
  hint.className = 'rx-hold-hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = 'Segure para excluir';

  function bindRemoval(button, read, remove) {
    removalTargets.set(button, {read, remove});
    button.dataset.rxHold = 'true';
    button.title = 'Segure para excluir';
    button.setAttribute('aria-description', 'Mantenha pressionado por 0,65 segundo para excluir.');
  }

  function showHint(target, progress) {
    clearTimeout(hintTimer);
    hint.remove();
    hint.classList.toggle('in-progress', progress);
    hint.style.setProperty('--hold-time', OTHER_HOLD_MS + 'ms');
    document.body.appendChild(hint);
    const r = target.getBoundingClientRect();
    hint.style.left = clamp(r.left + r.width / 2 - hint.offsetWidth / 2, 8, innerWidth - hint.offsetWidth - 8) + 'px';
    hint.style.top = (r.top > 48 ? r.top - hint.offsetHeight - 7 : r.bottom + 7) + 'px';
    if (!progress) {
      announce(hint.textContent);
      hintTimer = setTimeout(() => hint.remove(), 1150);
    }
  }

  function cancelHold(explain = false) {
    if (!holding) return;
    const {button, timer} = holding;
    holding = null;
    clearTimeout(timer);
    button.classList.remove('rx-holding');
    hint.remove();
    if (explain && button.isConnected) showHint(button, false);
  }

  function startHold(button, e, action) {
    cancelHold();
    const item = action.read();
    if (!item || isReorderActive() || button.disabled) return;
    const state = {button, key:e.key, pointer:e.pointerId, x:e.clientX, y:e.clientY};
    holding = state;
    button.classList.add('rx-holding');
    showHint(button, true);
    state.timer = setTimeout(() => {
      if (holding !== state) return;
      cancelHold();
      if (document.hidden || !button.isConnected || !button.getClientRects().length ||
          button.disabled || action.read() !== item || isReorderActive()) return;
      if (state.key) {
        if (document.activeElement !== button) return;
      } else if (!button.contains(document.elementFromPoint(state.x, state.y))) return;
      confirmedButton = button;
      action.remove();
    }, OTHER_HOLD_MS);
  }

  function rowAction(row) {
    const index = Number(row.dataset.index);
    return {read:()=>window.App?.items?.[index], remove:()=>commitDeleteAtIndex(index,row)};
  }

  function bindHoldEvents() {
    const selector = '[data-rx-hold],.rx-act-delete,.rx-item-action-btn,[data-rx-preview],#rx-context-remove';
    function actionFor(button) {
      if (removalTargets.has(button)) return removalTargets.get(button);
      if (button.matches('[data-rx-preview],#rx-context-remove')) {
        const getIndex = () => button.id === 'rx-context-remove' ? window.App.editingIndex : Number(button.dataset.rxPreview);
        return {
          read:()=>window.App?.items?.[getIndex()],
          remove:()=>{const index=getIndex(); window.App.hideCtxMenus?.(); commitDeleteAtIndex(index);}
        };
      }
      const row = button.closest('.item-row[data-item]');
      return row && rowAction(row);
    }
    document.addEventListener('pointerdown', e => {
      confirmedButton = null;
      cancelHold();
      const button = e.target.closest(selector);
      if(isPrescription() && button?.matches(deleteSelector))return;
      if (!button || !e.isPrimary || e.button !== 0) return;
      const action = actionFor(button);
      if (action) startHold(button,e,action);
    },true);
    document.addEventListener('pointermove', e => {
      if (!holding || holding.pointer !== e.pointerId) return;
      holding.x = e.clientX;
      holding.y = e.clientY;
      if (!(e.buttons & 1) || !holding.button.contains(document.elementFromPoint(e.clientX,e.clientY))) cancelHold();
    },true);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      window.addEventListener(type,e=>{
        if (holding?.pointer === e.pointerId) cancelHold(type === 'pointerup');
      },true);
    }
    document.addEventListener('keydown', e => {
      if (!e.repeat) confirmedButton = null;
      if (e.key === 'Escape') {cancelHold(); hint.remove(); return;}
      const target = e.target;
      if(isPrescription() && target.matches?.(deleteSelector+',#ui-items-list .item-row[data-item]'))return;
      const rowKey = target.matches?.('#ui-items-list .item-row[data-item]') && ['Delete','Backspace'].includes(e.key);
      const buttonKey = target.matches?.(selector) && ['Enter',' '].includes(e.key);
      if (!rowKey && !buttonKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const action = rowKey ? rowAction(target) : actionFor(target);
      if (action) startHold(target,e,action);
    },true);
    window.addEventListener('keyup',e=>{if(holding?.key === e.key) cancelHold(true);},true);
    document.addEventListener('focusout',e=>{if(holding?.key && holding.button === e.target) cancelHold();},true);
    window.addEventListener('blur',()=>{cancelHold();hint.remove();});
    for (const type of ['scroll','resize','pagehide','visibilitychange']) {
      window.addEventListener(type,()=>{cancelHold();hint.remove();},true);
    }
    document.addEventListener('contextmenu',e=>{if(e.target.closest(selector)) e.preventDefault();},true);
    document.addEventListener('click',e=>{
      if (isPrescription() && e.target.closest(deleteSelector)) return;
      if (!confirmedButton?.contains(e.target) && !e.target.closest(selector)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },true);
  }

  // Poses independentes do swipe: repouso → armando → progresso → conclusão → saída.
  // Cancelamento volta ao repouso. Desfazer usa a pose desfeito e FLIP dos vizinhos.
  const deleteSelector = '#ui-items-list .rx-act-delete,#ui-items-list .rx-item-action-btn,#clear-all';
  const isPrescription = () => !document.body.matches('.ward-mode-active,.lme-mode-active');
  const motion = (el, frames, duration, easing='ease-out') =>
    !prefersReducedMotion() && el?.animate(frames,{duration,easing});
  const ease = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  const snappy = ease('--spring-snappy','cubic-bezier(.22,1.04,.36,1)');
  let press, tipTimer, tipTimeout, feedback, suppressHover=false;
  let mode = MODO_EXCLUIR_ITEM;
  try {
    const savedMode=localStorage.getItem('prescript_rx_delete');
    if(savedMode==='segurar' || savedMode==='clicar')mode=savedMode;
  } catch {}
  const tip = document.createElement('div');
  tip.className='rx-delete-tip';
  tip.dataset.tooltip='rx-delete';
  tip.setAttribute('aria-hidden','true');

  function setMode(value) {
    cancelPress();
    mode=value==='clicar'?'clicar':'segurar';
    try {localStorage.setItem('prescript_rx_delete',mode);} catch {}
    syncDescription();
  }
  function syncDescription(){
    const desc=document.getElementById('rx-delete-help');
    if(desc) desc.textContent=mode==='segurar' ? 'Segure por 0,6 segundo ou pressione Delete.' : 'Clique ou pressione Delete.';
    getListEl()?.querySelectorAll('.rx-item-action-label').forEach(el=>el.textContent=mode==='segurar'?'Segure':'Excluir');
  }
  function hideTip(){
    clearTimeout(tipTimer);clearTimeout(tipTimeout);tip.remove();
  }
  function showDeleteTip(btn, brief=false){
    hideTip();
    if(press || pending || !btn.isConnected || btn.disabled) return;
    const all=btn.id==='clear-all';
    const label=all?'Segure para excluir a lista':mode==='clicar'?'Excluir':'Segure para excluir';
    tip.innerHTML='<span>'+label+'</span>'+(all?'':'<small>Ou pressione <kbd>Del</kbd></small>');
    document.body.appendChild(tip);
    const rect=btn.getBoundingClientRect(), w=tip.offsetWidth, h=tip.offsetHeight;
    const first=all || btn.closest('[data-item]')===getListEl()?.querySelector('[data-item]');
    const obstacles=Array.from(document.querySelectorAll('button,[role=button],a,input,.card-items-header'))
      .filter(el=>el.offsetParent).map(el=>el.getBoundingClientRect());
    // Só a parte ocupada pelos caracteres impede a dica, não a coluna inteira.
    getListEl()?.querySelectorAll('[data-text]').forEach(text=>{
      const range=document.createRange();
      for(const line of text.children){
        range.selectNodeContents(line);
        obstacles.push(...range.getClientRects());
      }
    });
    const avoid=(x,y)=>obstacles.some(r=>r.left<=x+w+3 && r.right>=x-3 && r.top<=y+h+4 && r.bottom>=y-4);
    const sides=first?[1,-1]:[-1,1];
    for(const dx of [0,48,96,-144,-192,-240,144,192,-288]){
      for(const side of sides){
        const x=clamp(rect.right-w-dx,6,innerWidth-w-6);
        const y=side===1?rect.bottom+8:rect.top-h-8;
        if(y<6 || y+h>innerHeight-6 || avoid(x,y)) continue;
        tip.style.left=x+'px';tip.style.top=y+'px';
        tip.dataset.side=side===1?'below':'above';
        tip.style.setProperty('--arrow',clamp(rect.left+rect.width/2-x,10,w-10)+'px');
        if(brief)tipTimeout=setTimeout(hideTip,1750);
        return;
      }
    }
    tip.remove();
  }
  function buzz(ms){
    if(VIBRAR && !prefersReducedMotion() && navigator.vibrate) {
      try {navigator.vibrate(ms);} catch {}
    }
  }
  function endFeedback(){
    if(!feedback)return;
    const {btn,row,ring,wash,caption}=feedback;
    clearTimeout(feedback.cleanup);
    ring.remove();wash?.remove();caption?.remove();
    btn.classList.remove('rx-tension');btn.removeAttribute('data-press');
    row?.removeAttribute('data-delete-phase');
    btn.style.removeProperty('--rx-progress');
    row?.style.removeProperty('--rx-progress');
    feedback=null;
  }
  function paint(state,p){
    state.value=p;
    state.btn.classList.toggle('rx-tension',p>=.8 && p<1 && !state.reduced);
    if(state.row)state.row.style.setProperty('--rx-progress',p);
    state.arc.style.strokeDashoffset=String(100*(1-p));
    state.btn.style.setProperty('--rx-progress',p);
    if(state.wash)state.wash.style.transform='scaleX('+p+')';
  }
  function finishVisual(s,result){
    const {btn,row,ring,wash,arc}=s;
    const done=result==='conclusao', tap=result==='toque';
    btn.dataset.press=result;
    if(row)row.dataset.deletePhase=result;
    s.caption?.remove();
    if(done){
      paint(s,1);
      motion(ring,[{transform:'scale(1)',opacity:1},{transform:'scale(1.15)',opacity:1},{transform:'scale(1)',opacity:0}],120,ease('--spring-bouncy',snappy));
      motion(btn.querySelector('svg:not(.rx-ring)'),[{transform:'scale(1.06)'},{transform:'scale(1.16)'},{transform:'scale(1)'}],120,snappy);
      buzz(20);
    }else{
      if(tap){
        motion(btn.querySelector('svg:not(.rx-ring)'),[0,-3,3,-3,3,0].map(x=>({transform:'translateX('+x+'px)'})),160);
        motion(arc,[{strokeDashoffset:100},{strokeDashoffset:75},{strokeDashoffset:100}],360);
        showDeleteTip(btn,true);
      }else{
        motion(arc,[{strokeDashoffset:100*(1-s.value)},{strokeDashoffset:103},{strokeDashoffset:100}],160);
        motion(wash,[{transform:'scaleX('+s.value+')'},{transform:'scaleX(0)'}],160);
      }
      paint(s,0);
    }
    s.cleanup=setTimeout(()=>{if(feedback===s)endFeedback();},tap?365:160);
    if(s.reduced)endFeedback();
  }
  function stopPress(){
    const s=press;
    press=null;
    cancelAnimationFrame(s.raf);
    if(s.id!=null && s.btn.hasPointerCapture(s.id))s.btn.releasePointerCapture(s.id);
    return s;
  }
  function cancelPress(tap=false){
    if(press)finishVisual(stopPress(),tap===true?'toque':'cancelamento');
  }
  function validPress(s){
    return s.btn.isConnected && !s.btn.disabled && s.btn.offsetParent!==null && isPrescription() && !isReorderActive() &&
      s.patient===patientKey() && s.items.length===App.items.length && s.items.every((it,i)=>it===App.items[i]) &&
      (!s.row || Number(s.row.dataset.index)===s.index) && !document.hidden;
  }
  function tickPress(now){
    const s=press;
    if(!s)return;
    if(!validPress(s))return cancelPress();
    const elapsed=now-s.start;
    if(elapsed>=s.duration){
      stopPress();
      finishVisual(s,'conclusao');
      if(s.all)removeList();else commitDeleteAtIndex(s.index,s.row);
      return;
    }
    if(elapsed>=ARMANDO_MS){
      if(!s.started){
        s.started=true;s.btn.dataset.press='progresso';
        if(s.row)s.row.dataset.deletePhase='progresso';
        if(s.caption)document.body.appendChild(s.caption);
      }
      const t=(elapsed-ARMANDO_MS)/(s.duration-ARMANDO_MS);
      paint(s,s.reduced?t:t-.45*t*(1-t)**3);
      if(!s.haptic && elapsed>=s.duration/2){s.haptic=true;buzz(8);}
    }
    s.raf=requestAnimationFrame(()=>tickPress(performance.now()));
  }
  function syncTopEditIndex(nextIdx) {
    if (window.RxTopEdit && typeof window.RxTopEdit.syncEditingIndex === 'function') {
      try { window.RxTopEdit.syncEditingIndex(typeof nextIdx === 'number' ? nextIdx : -1); } catch (_) {}
    }
  }

  function startPress(e,btn){
    if(press){cancelPress();return;}
    if(pending || btn.disabled || !isPrescription() || isReorderActive() || !App.items.length)return;
    const all=btn.id==='clear-all',row=btn.closest('[data-item]');
    if(row?.classList.contains('is-being-edited'))return;
    if(!all && mode==='clicar')return;
    endFeedback();
    const ring=document.createElementNS('http://www.w3.org/2000/svg','svg');
    ring.setAttribute('viewBox','0 0 48 48');ring.setAttribute('aria-hidden','true');
    ring.classList.add('rx-ring');
    ring.innerHTML='<circle cx="24" cy="24" r="22"/><circle cx="24" cy="24" r="22" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" stroke-linecap="round"/>';
    const box=btn.getBoundingClientRect();
    const wash=document.createElement('span');
    wash.className='rx-delete-wash';
    wash.setAttribute('aria-hidden','true');
    (row || btn).appendChild(wash);
    btn.appendChild(ring);
    const caption=all?document.createElement('div'):null;
    if(all){
      caption.className='rx-clear-progress';
      const n=App.items.length;
      caption.textContent='Excluindo '+n+(n===1?' item…':' itens…');
      caption.style.top=box.bottom+6+'px';caption.style.left=Math.max(6,box.right-180)+'px';
    }
    if(e.pointerId!=null && e.isTrusted){
      try{btn.setPointerCapture(e.pointerId);}
      catch{ring.remove();wash.remove();return;}
    }
    const nowTs = performance.now();
    const state=press=feedback={btn,row,all,box,ring,wash,caption,arc:ring.lastElementChild,
      index:Number(row?.dataset.index), items:App.items.slice(),patient:patientKey(),id:e.pointerId,
      key:e.key,start:nowTs,duration:all?HOLD_MS_LISTA:HOLD_MS,
      reduced:prefersReducedMotion(),value:0};
    btn.dataset.press='armando';
    if(row)row.dataset.deletePhase='armando';
    tickPress(nowTs);
  }
  function setupRecipeDeletion(){
    const help=document.createElement('span');
    help.id='rx-delete-help';help.className='rx-sr-only';
    document.body.appendChild(help);
    syncDescription();
    const clear=document.getElementById('clear-all');
    document.getElementById('patient-name')?.addEventListener('input',()=>{
      if(batch && patientKey()!==batch.patient)dismissUndo();
    });
    // O toast e o atalho pertencem à receita exibida, nunca a outra área do app.
    new MutationObserver(()=>{
      if(!batch && !press && !tip.isConnected)return;
      if(!isPrescription() || !getListEl()?.getClientRects().length){
        dismissUndo();hideTip();cancelPress();
      }
    }).observe(document.body,{attributes:true,attributeFilter:['class']});
    clear?.removeAttribute('title');
    clear?.setAttribute('aria-label','Segure por 0,9 segundo para excluir a lista');
    document.addEventListener('pointerover',e=>{
      const btn=e.target.closest(deleteSelector);
      if(suppressHover || !btn || btn.contains(e.relatedTarget) || e.pointerType==='touch' || !isPrescription())return;
      hideTip();tipTimer=setTimeout(()=>showDeleteTip(btn),ATRASO_TOOLTIP_MS);
    });
    document.addEventListener('pointerout',e=>{
      const btn=e.target.closest(deleteSelector);
      if(btn && !btn.contains(e.relatedTarget))hideTip();
    });
    document.addEventListener('focusin',e=>{
      if(press && e.target!==press.btn)cancelPress();
      if(e.target.matches(deleteSelector) && e.target.matches(':focus-visible') && isPrescription())showDeleteTip(e.target);
    });
    document.addEventListener('focusout',e=>{
      if(press?.btn===e.target)cancelPress();
      if(e.target.matches(deleteSelector))hideTip();
    });
    document.addEventListener('pointerdown',e=>{
      hideTip();
      if(press){cancelPress();return;}
      const btn=e.target.closest(deleteSelector);
      if(btn && e.button===0 && e.isPrimary)startPress(e,btn);
    },true);
    document.addEventListener('pointermove',e=>{
      suppressHover=false;
      if(!press || e.pointerId!==press.id)return;
      const b=press.box;
      const outside=Math.max(b.left-e.clientX,e.clientX-b.right,b.top-e.clientY,e.clientY-b.bottom);
      if(!(e.buttons&1) || (outside>TOLERANCIA_TREMOR_PX && outside>=TOLERANCIA_SAIDA_PX))cancelPress();
    },true);
    function release(e){
      if(!press || e.pointerId!==press.id || e.key!==press.key)return;
      const nowTs = performance.now();
      const dt = nowTs - press.start;
      if(dt>=press.duration)tickPress(nowTs);
      else cancelPress(dt<ARMANDO_MS);
    }
    window.addEventListener('pointerup',release,true);
    window.addEventListener('keyup',release,true);
    for(const type of ['pointercancel','lostpointercapture'])window.addEventListener(type,e=>{
      if(press && press.id===e.pointerId)cancelPress();
    },true);
    for(const type of ['blur','pagehide','resize','scroll','visibilitychange'])window.addEventListener(type,()=>{
      cancelPress();hideTip();
    },type!=='blur');
    document.addEventListener('contextmenu',e=>{if(e.target.closest(deleteSelector))e.preventDefault();},true);
    document.addEventListener('click',e=>{
      const btn=e.target.closest(deleteSelector);
      if(!btn || !isPrescription())return;
      e.preventDefault();e.stopImmediatePropagation();
      if(btn.id==='clear-all')return;
      const row=btn.closest('[data-item]');
      if(row?.classList.contains('is-being-edited'))return;
      if(mode==='clicar' || (e.detail===0 && e.isTrusted)){
        commitDeleteAtIndex(Number(row.dataset.index),row);
      }
    },true);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){cancelPress();hideTip();return;}
      if(!isPrescription() || e.ctrlKey || e.altKey || e.metaKey)return;
      const btn=e.target.closest(deleteSelector);
      const row=e.target.closest('#ui-items-list [data-item]');
      if(row?.classList.contains('is-being-edited'))return;
      const activate=btn && ['Enter',' '].includes(e.key);
      const del=row && (e.target===row || btn) && ['Delete','Backspace'].includes(e.key);
      if(!activate && !del)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      hideTip();cancelPress();
      if(btn?.id==='clear-all')startPress(e,btn);
      else commitDeleteAtIndex(Number(row.dataset.index),row);
    },true);
  }
  // Um lote só vale para a receita atual. Reposição na ordem inversa das remoções.
  let batch=null, pending=0;
  function patientKey(){
    return [window.App?.currentProfile?.name,document.getElementById('patient-name')?.value,
      document.getElementById('sidebar-current-unit')?.textContent].join('|');
  }
  function dismissUndo(){
    const prev = batch;
    batch = null;
    if (!prev) return;
    if (typeof prev.toast?._dismissToast === 'function') prev.toast._dismissToast(true, 'api');
    else prev.toast?.remove();
    prev.clock?.cancel?.();
  }
  function recipeContext(){
    return {key:patientKey(),patient:App.DOM.patientInput?.value,dates:App.pageDateStates,
      ward:App.includeWardSheet,page:App.currentPage};
  }
  function restoreContext(ctx, restorePatient = false){
    if(!ctx)return;
    if(restorePatient && App.DOM.patientInput){
      App.DOM.patientInput.value=ctx.patient || '';
      if(typeof App.updatePatientLiveBadge==='function')App.updatePatientLiveBadge(ctx.patient || '');
    }
    App.pageDateStates=ctx.dates;App.includeWardSheet=ctx.ward;App.currentPage=ctx.page;
  }
  // A prévia reagrupa os mesmos objetos em um novo array a cada renderização.
  function sameItems(a,b){
    return a.length===b.length && a.every((item,i)=>item===b[i]);
  }
  function recordUndo(entry,ctx,previous){
    if(!App.items.length)entry.emptyContext=ctx;
    const now=performance.now();
    const entries=batch && batch.patient===ctx.key && sameItems(batch.list,previous) &&
      now-batch.last<=AGREGAR_TOASTS_MS ? batch.entries : [];
    dismissUndo();
    entries.push(entry);
    const n=entries.reduce((sum,part)=>sum+part.values.length,0);
    const label=n===1?formatMedName(entry.values[0].med||'Medicamento')+' removido':n+' itens removidos';
    const notify=window.PrescriptNotify || window.App?.showNotification;
    let toast=null, clock=null;
    if(typeof notify==='function'){
      toast=notify(label,'info',{
        title:n===1?'Item removido':'Itens removidos',
        actionLabel:'Desfazer',
        duration:TEMPO_DESFAZER_MS,
        pauseOnHover:true,
        onAction:()=>undoLastDelete(),
        onDismiss:(reason)=>{
          if(reason!=='action' && batch?.toast===toast) batch=null;
        }
      });
    }
    batch={entries,toast,clock,patient:patientKey(),list:App.items.slice(),last:now};
    announce(label+'. Desfazer disponível por 6 segundos.');
  }

  function lmeSnapshot(){
    const studio=window.LmeStudio;
    const props=['state','editingMedIdx','expandedMonths','addMedOpen','medSelectedValue','patientExtrasOpen',
      'autoAnamneseCid','_lastAutoCidPatient','_cidAutoFilledFromPatient','previewPageIdx','touched','dirty','_ignoredPatientAfterClear'];
    let draft;
    if (!window.PrescriptRealtimeSync?.isCloudActive?.()) {
      try {draft=localStorage.getItem('prescript_lme_draft_v1');}catch{}
    }
    return {draft,studio:studio && Object.fromEntries(props.map(k=>[k,studio[k]])),
      app:{lmeData:App.lmeData,lmeTempItems:App.lmeTempItems,lmeIsAutoImported:App.lmeIsAutoImported}};
  }
  function restoreLme(saved){
    if(!saved)return;
    Object.assign(App,saved.app);
    if(saved.studio && window.LmeStudio){
      Object.assign(window.LmeStudio,saved.studio);
      if(document.getElementById('lme-inline-panel')){
        LmeStudio.syncInputsFromState(); LmeStudio.renderMeds(); LmeStudio.renderSelectedCidChip();
      }
    }
    if(saved.draft!=null && !window.PrescriptRealtimeSync?.isCloudActive?.())try{localStorage.setItem('prescript_lme_draft_v1',saved.draft);}catch{}
  }
  function removeList(){
    if(!App.items.length || !isPrescription() || pending)return;
    suppressHover=true;
    const before=App.items, editing=App.editingIndex, lme=lmeSnapshot();
    const entry={index:0,values:before.slice(),lme,clearedPatient:true},ctx=recipeContext();
    try {
      App.editingIndex=-1;
      syncTopEditIndex(-1);
      window.ProntuarioPanel.confirmClearListInline({silent:true,clearPatient:true});
      recordUndo(entry,ctx,before);
      animateCount();
    }catch(err){
      App.items=before;App.editingIndex=editing;syncTopEditIndex(editing);restoreContext(ctx,true);restoreLme(lme);
      failedDelete(err);
    }
  }
  function failedDelete(err){
    console.error('[Prescript] exclusão revertida',err);
    try {ProntuarioPanel._lastRenderedItemsSig=null;App.render({rxImmediate:true});}catch{}
    const message='Não foi possível excluir. Tente novamente.';
    window.ProntuarioPanel?.showToast(message,null);
    announce(message);
  }
  function animateCount(){
    const count=document.getElementById('items-count-badge');
    count?.classList.remove('is-popping');
    motion(count,[{transform:'translateY(-5px)',opacity:.3},{transform:'translateY(0)',opacity:1}],80);
    motion(getListEl()?.querySelector('.empty-list-placeholder'),[{opacity:0},{opacity:1}],160);
  }
  function undoLastDelete(){
    if(!batch || pending || press)return false;
    if(patientKey()!==batch.patient || !sameItems(App.items,batch.list) || !isPrescription()){
      dismissUndo();return false;
    }
    const before=captureRowPositions(), restored=new Set();
    const snapshot=App.items.slice(),editing=App.editingIndex,ctx=recipeContext();
    const prior=batch.entries.some(e=>e.lme)?lmeSnapshot():null;
    try{
      for(const entry of batch.entries.slice().reverse()){
        const i=clamp(entry.index,0,App.items.length);
        App.items.splice(i,0,...entry.values);
        if(App.editingIndex>=i)App.editingIndex+=entry.values.length;
        entry.values.forEach(it=>restored.add(it));
        restoreContext(entry.emptyContext, Boolean(entry.clearedPatient));restoreLme(entry.lme);
        focusedIndex=i;
      }
      App.render({rxImmediate:true});
      syncTopEditIndex(App.editingIndex);
    }catch(err){
      App.items=snapshot;App.editingIndex=editing;syncTopEditIndex(editing);restoreContext(ctx);
      restoreLme(prior);
      try{App.render();}catch{}
      announce('Não foi possível restaurar. Tente novamente.');
      return false;
    }
    const returnFocus=Boolean(batch.toast?.contains?.(document.activeElement));
    dismissUndo();
    playFlipForSiblings(before,restored);
    if(returnFocus)getListEl()?.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
    animateCount();
    announce(restored.size===1?'Item restaurado':restored.size+' itens restaurados');
    return true;
  }

  function commitDeleteAtIndex(index,rowEl=null){
    const app=window.App, item=app?.items?.[index];
    if(!item || pending || isReorderActive())return;
    const fromRecipe=isPrescription();
    suppressHover=true;
    const row=rowEl || getListEl()?.querySelector('[data-item][data-index="'+index+'"]');
    if(row?.dataset.deleting==='true' || row?.classList.contains('is-being-edited'))return;
    const patient=patientKey(), list=app.items.slice();
    hideTip();closeRowMenu(false);
    if(openRow===row)openRow=null;
    markSwipeSeen();
    const wasFocused=row?.contains(document.activeElement);
    const reduced=prefersReducedMotion();
    const start=++sessionDeleteCount<=ANTICIPATION_APENAS_N_PRIMEIRAS?60:0;
    if(row){
      cancelSpring(row);
      row.dataset.deleting='true';row.dataset.pose='saindo';row.dataset.animating='true';
      if(reduced)row.animate([{opacity:1},{opacity:0}],{duration:120,fill:'forwards'});
      else{
        const keyframes=[{transform:'scale(1)',opacity:1,offset:0}];
        if(start)keyframes.push({transform:'scale(.985)',opacity:1,offset:start/(start+180)});
        keyframes.push({transform:'translateX(-24px) scale(1.015,.97)',opacity:0});
        keyframes[keyframes.length-2].easing=ease('--ease-accel','cubic-bezier(.32,0,.67,0)');
        row.animate(keyframes,{duration:start+180,fill:'forwards'});
      }
    }
    // Os vizinhos iniciam a subida 60 ms antes da troca de DOM.
    const moves=new Map();
    if(row && !reduced)setTimeout(()=>{
      if(!row.isConnected || !sameItems(list,app.items) || patientKey()!==patient)return;
      const next=row.nextElementSibling;
      if(!next)return;
      const dy=row.offsetTop-next.offsetTop;
      for(let sibling=next;sibling;sibling=sibling.nextElementSibling){
        const top=sibling.getBoundingClientRect().top;
        const anim=sibling.animate([{transform:'translateY(0)'},{transform:'translateY('+dy+'px)'}],
          {duration:200,easing:ease('--ease-standard','cubic-bezier(.2,0,0,1)')});
        moves.set(list[Number(sibling.dataset.index)],{top,anim});
      }
    },start+120);
    pending=setTimeout(()=>{
      pending=0;
      if(fromRecipe!==isPrescription() || patient!==patientKey() || !sameItems(app.items,list) || (row && !row.isConnected) || isReorderActive()){
        if(row?.isConnected){row.getAnimations().forEach(a=>a.cancel());delete row.dataset.deleting;row.dataset.pose='repouso';row.dataset.animating='false';}
        return;
      }
      const before=captureRowPositions(), prevEditing=app.editingIndex;
      const ctx=recipeContext();
      app.items.splice(index,1);
      if(prevEditing===index)app.editingIndex=-1;
      else if(prevEditing>index)app.editingIndex--;
      focusedIndex=clamp(index,0,Math.max(0,app.items.length-1));
      try{app.render({rxImmediate:true}); syncTopEditIndex(app.editingIndex);}catch(err){
        app.items=list;app.editingIndex=prevEditing;syncTopEditIndex(prevEditing);restoreContext(ctx);
        if(row){row.getAnimations().forEach(a=>a.cancel());delete row.dataset.deleting;row.dataset.pose='repouso';row.dataset.animating='false';}
        failedDelete(err);return;
      }
      recordUndo({index,values:[item]},ctx,list);
      playFlipForSiblings(before,null,moves);
      animateCount();
      if(wasFocused)getListEl()?.querySelector('[data-item][tabindex="0"]')?.focus({preventScroll:true});
    },row?(reduced?120:start+180):0);
  }

  /* --------------------------------------------------------------------------
     AÇÕES AUXILIARES: EDITAR, DUPLICAR, MOVER CIMA/BAIXO (COM FLIP + ARIA-LIVE)
     -------------------------------------------------------------------------- */
  function editItem(index) {
    closeRowMenu(false);
    closeOpenRow(null, false);
    if (window.App && typeof window.App.loadItemForEdit === 'function') {
      window.App.loadItemForEdit(index);
    }
  }

  function duplicateItem(index) {
    closeRowMenu(false);
    closeOpenRow(null, false);
    if (!window.App || !Array.isArray(window.App.items) || !window.App.items[index]) return;
    const beforeTops = captureRowPositions();
    const copy = JSON.parse(JSON.stringify(window.App.items[index]));
    const insertIdx = index + 1;
    window.App.items.splice(insertIdx, 0, copy);
    if (typeof window.App.editingIndex === 'number' && window.App.editingIndex >= insertIdx) {
      window.App.editingIndex++;
    }
    focusedIndex = insertIdx;
    if (typeof window.App.render === 'function') window.App.render();
    syncTopEditIndex(window.App.editingIndex);
    playFlipForSiblings(beforeTops, copy);
    announce(`${formatMedName(copy.med)} duplicado na posição ${insertIdx + 1} de ${window.App.items.length}`);
  }

  function moveItem(index, delta, restoreFocusToRow = false) {
    closeRowMenu(false);
    closeOpenRow(null, false);
    if (!window.App || !Array.isArray(window.App.items)) return false;
    const target = index + delta;
    if (target < 0 || target >= window.App.items.length) return false;

    const beforeTops = captureRowPositions();
    const editedRef = (typeof window.App.editingIndex === 'number' && window.App.editingIndex >= 0)
      ? window.App.items[window.App.editingIndex]
      : null;
    const [moved] = window.App.items.splice(index, 1);
    window.App.items.splice(target, 0, moved);
    if (editedRef) {
      window.App.editingIndex = window.App.items.indexOf(editedRef);
    }
    focusedIndex = target;

    if (typeof window.App.render === 'function') {
      window.App.render();
    }
    syncTopEditIndex(window.App.editingIndex);
    playFlipForSiblings(beforeTops);

    const total = window.App.items.length;
    announce(`Item movido para a posição ${target + 1} de ${total}`);

    if (restoreFocusToRow) {
      requestAnimationFrame(() => {
        const listEl = getListEl();
        const movedRow = listEl ? listEl.querySelector(`:scope > .item-row[data-item][data-index="${target}"]`) : null;
        if (movedRow) movedRow.focus();
      });
    }
    return true;
  }

  /* --------------------------------------------------------------------------
     MENU "..." POPOVER (ACESSÍVEL POR MOUSE, TOQUE E TECLADO)
     -------------------------------------------------------------------------- */
  function closeRowMenu(restoreFocus = false) {
    if (!activeMenu) return;
    const { menuEl, triggerBtn, onOutside, onKey } = activeMenu;
    activeMenu = null;
    document.removeEventListener('pointerdown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    if (triggerBtn) {
      triggerBtn.setAttribute('aria-expanded', 'false');
      if (restoreFocus && triggerBtn.isConnected) triggerBtn.focus();
    }
    if (menuEl && menuEl.parentNode) menuEl.remove();
  }

  function openRowMenu(index, triggerBtn) {
    if (activeMenu && activeMenu.triggerBtn === triggerBtn) {
      closeRowMenu(true);
      return;
    }
    closeRowMenu(false);
    closeOpenRow(null, false);

    if (!window.App || !Array.isArray(window.App.items) || !window.App.items[index]) return;
    const total = window.App.items.length;
    const medName = formatMedName(window.App.items[index].med);

    const menuEl = document.createElement('div');
    menuEl.className = 'rx-row-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.setAttribute('aria-label', `Ações para ${medName}`);
    menuEl.innerHTML = `
      <button type="button" class="rx-row-menu-item" role="menuitem" data-act="edit">${SVG.edit}<span>Editar</span></button>
      <button type="button" class="rx-row-menu-item" role="menuitem" data-act="duplicate">${SVG.copy}<span>Duplicar</span></button>
      <div class="rx-row-menu-sep" role="separator"></div>
      <button type="button" class="rx-row-menu-item" role="menuitem" data-act="up" ${index === 0 ? 'disabled' : ''}>${SVG.arrowUp}<span>Mover para cima</span></button>
      <button type="button" class="rx-row-menu-item" role="menuitem" data-act="down" ${index >= total - 1 ? 'disabled' : ''}>${SVG.arrowDown}<span>Mover para baixo</span></button>
      <div class="rx-row-menu-sep" role="separator"></div>
      <button type="button" class="rx-row-menu-item is-danger" role="menuitem" data-act="delete">${SVG.trash18}<span>${isPrescription()?'Excluir':'Segure para excluir'}</span></button>
    `;

    document.body.appendChild(menuEl);
    const original = window.App.items[index];
    if(!isPrescription())bindRemoval(menuEl.querySelector('[data-act="delete"]'),
      () => triggerBtn.isConnected && window.App.items[index] === original ? original : null,
      () => commitDeleteAtIndex(index));
    triggerBtn.setAttribute('aria-expanded', 'true');

    // Posiciona sem sair da viewport
    const tr = triggerBtn.getBoundingClientRect();
    const mr = menuEl.getBoundingClientRect();
    const top = (tr.bottom + mr.height + 12 > window.innerHeight)
      ? Math.max(8, tr.top - mr.height - 6)
      : tr.bottom + 6;
    const left = clamp(tr.right - mr.width, 8, window.innerWidth - mr.width - 8);
    menuEl.style.top = `${Math.round(top)}px`;
    menuEl.style.left = `${Math.round(left)}px`;

    const items = Array.from(menuEl.querySelectorAll('[role="menuitem"]:not(:disabled)'));
    if (items[0]) items[0].focus();

    menuEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      if(act==='delete' && isPrescription() && triggerBtn.isConnected && window.App.items[index]===original)commitDeleteAtIndex(index);
      else if (act === 'edit') editItem(index);
      else if (act === 'duplicate') duplicateItem(index);
      else if (act === 'up') moveItem(index, -1, true);
      else if (act === 'down') moveItem(index, 1, true);

    });

    const onOutside = (e) => {
      if (!menuEl.contains(e.target) && !triggerBtn.contains(e.target)) {
        closeRowMenu(false);
      }
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeRowMenu(true);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = items.indexOf(document.activeElement);
        const next = e.key === 'ArrowDown'
          ? (idx + 1) % items.length
          : (idx - 1 + items.length) % items.length;
        if (items[next]) items[next].focus();
      } else if (e.key === 'Tab') {
        closeRowMenu(false);
      }
    };

    document.addEventListener('pointerdown', onOutside, true);
    document.addEventListener('keydown', onKey, true);
    activeMenu = { menuEl, triggerBtn, onOutside, onKey };
  }

  /* --------------------------------------------------------------------------
     GESTO SWIPE TO DELETE — POINTER EVENTS + setPointerCapture + POSTEL 25°
     -------------------------------------------------------------------------- */
  function isReorderActive() {
    const listEl = getListEl();
    return Boolean(listEl && listEl.classList.contains('rx-is-reordering'));
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    if (prefersReducedMotion()) return;
    if (isReorderActive()) return;

    const listEl = getListEl();
    if (!listEl || !listEl.contains(e.target)) return;

    // Alça de reordenar pertence exclusivamente ao rx-reorder.js
    if (e.target.closest('.rx-drag-handle')) return;
    // Botões de hover / menu / camada de ação tratam seus próprios cliques
    if (e.target.closest('button, .rx-item-action')) return;

    const row = e.target.closest('.item-row[data-item]');
    if (!row || row.parentElement !== listEl) return;
    if (row.classList.contains('is-being-edited')) return;

    const st = getRowState(row);
    if (st.deleting || row.dataset.deleting) return;

    // Fecha outra linha aberta (sempre apenas UMA linha aberta por vez)
    closeOpenRow(row, false);
    closeRowMenu(false);

    const card = row.querySelector(':scope > .rx-item-card');
    if (!card) return;

    // Interrompe qualquer mola em andamento mantendo posição atual (interrompível!)
    cancelSpring(row);
    const currentVisualLeft = Math.max(0, -st.visualX);
    const baseRawLeft = mapVisualToRawLeft(currentVisualLeft);

    activeDrag = {
      pointerId: e.pointerId,
      row,
      card,
      startX: e.clientX,
      startY: e.clientY,
      baseRawLeft,
      decided: false,
      isHorizontal: false,
      wasOpenAtStart: currentVisualLeft >= LARGURA_ACAO * 0.5,
      samples: [{ x: e.clientX, t: performance.now() }],
      cardW: Math.max(200, row.getBoundingClientRect().width || 340)
    };
  }

  function onPointerMove(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    if (isReorderActive()) {
      activeDrag = null;
      return;
    }

    const d = activeDrag;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;

    if (!d.decided) {
      const dist = Math.hypot(dx, dy);
      if (dist < DRAG_THRESHOLD_PX) return;

      const angleDeg = Math.atan2(Math.abs(dy), Math.abs(dx)) * (180 / Math.PI);
      // Tolerância de 25° da horizontal (Postel): acima disso é rolagem vertical
      if (angleDeg > TOLERANCIA_ANGULO) {
        activeDrag = null;
        return;
      }

      // Só desliza para a ESQUERDA (ou para a direita para fechar uma linha aberta)
      if (dx > 0 && d.baseRawLeft <= 1) {
        activeDrag = null;
        return;
      }

      d.decided = true;
      d.isHorizontal = true;
      d.row.dataset.dragging = 'true';
      d.row.dataset.animating = 'true';
      try { d.card.setPointerCapture(e.pointerId); } catch {}
    }

    if (!d.isHorizontal) return;
    if (e.cancelable) e.preventDefault();

    const now = performance.now();
    d.samples.push({ x: e.clientX, t: now });
    while (d.samples.length > 2 && now - d.samples[0].t > 90) {
      d.samples.shift();
    }

    // Direita -> esquerda: dx negativo aumenta rawLeft
    const rawLeft = Math.max(0, d.baseRawLeft - dx);
    const visualLeft = mapRawToVisualLeft(rawLeft);
    setArmedState(d.row, false);
    renderRowVisual(d.row, -visualLeft, 1, 1);
  }

  function finishPointerDrag(e, isCancel) {
    if (!activeDrag || (e && e.pointerId !== activeDrag.pointerId)) return;
    const d = activeDrag;
    activeDrag = null;

    delete d.row.dataset.dragging;
    try {
      if (d.card.hasPointerCapture && d.card.hasPointerCapture(d.pointerId)) {
        d.card.releasePointerCapture(d.pointerId);
      }
    } catch {}

    // Toque simples no cartão quando a linha já estava aberta fecha
    if (!d.decided) {
      if (d.wasOpenAtStart && !isCancel) {
        closeRow(d.row, false);
      }
      return;
    }

    // Cancelamento seguro em pointercancel (Postel)
    if (isCancel) {
      closeRow(d.row, false);
      return;
    }

    // Velocidade horizontal para a esquerda (px/ms, positiva para a esquerda)
    const first = d.samples[0];
    const last = d.samples[d.samples.length - 1];
    const dt = Math.max(1, last.t - first.t);
    const vLeft = (first.x - last.x) / dt; // px/ms (> 0 = esquerda)
    const initialVelPxPerSec = -vLeft * 1000;

    const dx = last.x - d.startX;
    const rawLeft = Math.max(0, d.baseRawLeft - dx);
    markSwipeSeen();

    // Estado 2: ABERTO (solta com >= 40% de 96px OU velocidade > 0.5 px/ms)
    const shouldOpen = (rawLeft >= LIMIAR_ABRIR * LARGURA_ACAO && vLeft >= -0.25) || vLeft > VELOCIDADE_ABRIR;
    if (shouldOpen) {
      openRowToAction(d.row, initialVelPxPerSec);
      return;
    }

    // Estado 4: CANCELADO -> volta a 0 com spring-snappy + leve stretch
    closeRow(d.row, false);
  }

  /* --------------------------------------------------------------------------
     SWIPE POR TRACKPAD (wheel deltaX horizontal, sem interferir na navegação)
     -------------------------------------------------------------------------- */
  function onListWheel(e) {
    if (!SWIPE_TRACKPAD || prefersReducedMotion() || isReorderActive()) return;
    const listEl = getListEl();
    if (!listEl || !listEl.contains(e.target)) return;

    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);
    if (absX < 2 || absX <= absY * 1.45) {
      // Rolagem vertical fecha linha aberta
      if (absY > 6 && openRow) closeOpenRow(null, false);
      return;
    }

    const row = e.target.closest('.item-row[data-item]');
    if (!row || row.parentElement !== listEl) return;
    if (row.classList.contains('is-being-edited')) return;
    const st = getRowState(row);
    if (st.deleting) return;

    // deltaX > 0 no trackpad = dois dedos deslizando para a esquerda
    if (e.deltaX < 0 && Math.abs(st.visualX) < 1) return;

    e.preventDefault();
    closeOpenRow(row, false);
    cancelSpring(row);

    const cardW = Math.max(200, row.getBoundingClientRect().width || 340);
    if (!wheelState || wheelState.row !== row) {
      wheelState = {
        row,
        rawLeft: mapVisualToRawLeft(Math.max(0, -st.visualX)),
        cardW,
        timer: null
      };
    }

    wheelState.rawLeft = Math.max(0, wheelState.rawLeft + e.deltaX * 0.9);
    const visualLeft = mapRawToVisualLeft(wheelState.rawLeft);
    row.dataset.dragging = 'true';
    row.dataset.animating = 'true';
    setArmedState(row, false);
    renderRowVisual(row, -visualLeft, 1, 1);

    if (wheelState.timer) clearTimeout(wheelState.timer);
    wheelState.timer = setTimeout(() => {
      const ws = wheelState;
      wheelState = null;
      if (!ws || !ws.row.isConnected) return;
      delete ws.row.dataset.dragging;
      markSwipeSeen();
      if (ws.rawLeft >= LIMIAR_ABRIR * LARGURA_ACAO) {
        openRowToAction(ws.row, 0);
      } else {
        closeRow(ws.row, false);
      }
    }, 140);
  }

  /* --------------------------------------------------------------------------
     DESCOBERTA DO GESTO: PEEK ÚNICO (-28px e volta, 600ms, spring-standard)
     -------------------------------------------------------------------------- */
  function maybeRunDiscoveryPeek() {
    if (!PEEK_DESCOBERTA || prefersReducedMotion() || hasSeenSwipe()) return;
    const listEl = getListEl();
    if (!listEl) return;
    const firstRow = listEl.querySelector(':scope > .item-row[data-item]');
    if (!firstRow) return;

    peekPlayedThisSession = true;
    markSwipeSeen();

    setTimeout(() => {
      if (!firstRow.isConnected || activeDrag || openRow || press || pending || firstRow.matches(':hover,:focus-within') || isReorderActive()) return;
      const st = getRowState(firstRow);
      if (st.deleting) return;

      firstRow.dataset.animating = 'true';
      animateSpringTo(firstRow, -28, {
        stiffness: 220,
        damping: 24,
        onComplete: () => {
          setTimeout(() => {
            if (!firstRow.isConnected || activeDrag || openRow === firstRow) return;
            animateSpringTo(firstRow, 0, { stiffness: 220, damping: 24 });
          }, 160);
        }
      });
    }, 450);
  }

  /* --------------------------------------------------------------------------
     DELEGAÇÃO DE CLIQUES, EXPANSÃO DE POSOLOGIA E TECLADO (ROVING TABINDEX)
     -------------------------------------------------------------------------- */
  function updateRovingFocus(nextIdx) {
    const listEl = getListEl();
    if (!listEl) return;
    const rows = Array.from(listEl.querySelectorAll(':scope > .item-row[data-item]'));
    if (!rows.length) return;
    const clamped = clamp(nextIdx, 0, rows.length - 1);
    focusedIndex = clamped;
    rows.forEach((r, i) => r.setAttribute('tabindex', i === clamped ? '0' : '-1'));
    rows[clamped].focus();
  }

  function onListClick(e) {
    const listEl = getListEl();
    if (!listEl || !listEl.contains(e.target)) return;
    const row = e.target.closest('.item-row[data-item]');
    if (!row || row.parentElement !== listEl) return;
    if (row.classList.contains('is-being-edited')) return;
    const idx = parseInt(row.dataset.index, 10);
    if (Number.isNaN(idx)) return;

    // 2. Botão Editar (hover/focus)
    if (e.target.closest('.rx-act-edit')) {
      e.preventDefault();
      e.stopPropagation();
      editItem(idx);
      return;
    }

    // 4. Botão Menu "..."
    const menuBtn = e.target.closest('.rx-act-menu');
    if (menuBtn) {
      e.preventDefault();
      e.stopPropagation();
      openRowMenu(idx, menuBtn);
      return;
    }

    // 5. Clique no texto: se linha aberta, fecha; senão expande/recolhe posologia cortada
    if (e.target.closest('.rx-item-text')) {
      if (openRow === row) {
        closeRow(row, false);
        return;
      }
      const posoEl = row.querySelector('.rx-item-poso');
      if (posoEl) {
        const isClamped = posoEl.scrollHeight > posoEl.clientHeight + 1;
        if (isClamped || row.classList.contains('is-expanded')) {
          row.classList.toggle('is-expanded');
        }
      }
    }
  }

  function onListKeyDown(e) {
    const listEl = getListEl();
    if (!listEl || !listEl.contains(e.target)) return;
    const row = e.target.closest('.item-row[data-item]');
    if (!row || row.parentElement !== listEl) return;
    if (row.classList.contains('is-being-edited')) return;
    const idx = parseInt(row.dataset.index, 10);
    if (Number.isNaN(idx)) return;

    // Só intercepta atalhos de linha quando o foco está na própria linha (não dentro de botões filhos)
    const isRowFocused = e.target === row;

    if (e.key === 'Escape') {
      if (openRow) {
        e.preventDefault();
        closeOpenRow(null, false);
      }
      return;
    }

    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      e.stopPropagation();
      moveItem(idx, e.key === 'ArrowUp' ? -1 : 1, true);
      return;
    }

    if (!isRowFocused) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      updateRovingFocus(idx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      updateRovingFocus(idx - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      updateRovingFocus(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      const total = listEl.querySelectorAll(':scope > .item-row[data-item]').length;
      updateRovingFocus(total - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      editItem(idx);
    }
  }

  function onGlobalKeyDown(e) {
    // Esc fecha linha aberta
    if (e.key === 'Escape' && openRow && !activeMenu) {
      closeOpenRow(null, false);
      return;
    }

    // Ctrl+Z / Cmd+Z desfaz a última exclusão (sem roubar Undo de campos de texto focados)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
      if (!batch || !isPrescription() || !getListEl()?.getClientRects().length || pending || press) return;
      const ae = document.activeElement;
      const isTextField = ae && (
        ae.tagName === 'INPUT' ||
        ae.tagName === 'TEXTAREA' ||
        ae.isContentEditable
      );
      if (isTextField) return;
      e.preventDefault();
      undoLastDelete();
    }
  }

  function onGlobalPointerDown(e) {
    if (openRow && !openRow.contains(e.target)) {
      closeOpenRow(null, false);
    }
  }

  /* --------------------------------------------------------------------------
     INICIALIZAÇÃO E API PÚBLICA
     -------------------------------------------------------------------------- */
  let boundListEl = null;

  function bindListElement() {
    const listEl = getListEl();
    if (!listEl) return;
    listEl.setAttribute('role', 'list');
    listEl.setAttribute('aria-label', 'Itens da receita');

    if (boundListEl === listEl) return;
    boundListEl = listEl;

    listEl.addEventListener('pointerdown', onPointerDown, { passive: true });
    listEl.addEventListener('click', onListClick);
    listEl.addEventListener('keydown', onListKeyDown);
    listEl.addEventListener('wheel', onListWheel, { passive: false });
    listEl.addEventListener('scroll', () => {
      if (openRow) closeOpenRow(null, false);
    }, { passive: true });
  }

  function init() {
    ensureLiveRegion();
    setupRecipeDeletion();
    bindHoldEvents();
    bindListElement();
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', (e) => finishPointerDrag(e, false), true);
    window.addEventListener('pointercancel', (e) => finishPointerDrag(e, true), true);
    document.addEventListener('pointerdown', onGlobalPointerDown, true);
    document.addEventListener('keydown', onGlobalKeyDown);
  }

  window.RxSwipeItem = {
    CONSTANTS: {
      LARGURA_ACAO,
      LIMIAR_ABRIR,
      LIMIAR_ARMAR,
      VELOCIDADE_ABRIR,
      VELOCIDADE_ARMAR,
      TOLERANCIA_ANGULO,
      RESISTENCIA_ELASTICA,
      TEMPO_DESFAZER_MS, HOLD_MS, HOLD_MS_LISTA, ARMANDO_MS, ATRASO_TOOLTIP_MS,
      MODO_EXCLUIR_ITEM, TOLERANCIA_TREMOR_PX, TOLERANCIA_SAIDA_PX, AGREGAR_TOASTS_MS,
      ANTICIPATION_APENAS_N_PRIMEIRAS, RESERVA_ACOES_PX, VIBRAR,
      SWIPE_TRACKPAD,
      PEEK_DESCOBERTA,
      ALTURA_MIN_LINHA
    },
    renderItemHTML,
    afterListRendered() {
      bindListElement();
      openRow = null;
      syncDescription();
      maybeRunDiscoveryPeek();
    },
    bindRemoval, setMode, getMode:()=>mode,
    deleteItem(index) {
      const row = getListEl()?.querySelector('.item-row[data-index="' + index + '"]');
      if (row) {openRowToAction(row);showHint(row,false);}
    },
    undoLastDelete,
    moveItem,
    duplicateItem,
    closeOpenRow,
    announce,
    isGestureActive() {
      return Boolean(activeDrag && activeDrag.decided);
    },
    getOpenRow() {
      return openRow;
    },
    getUndoStackLength() {
      return batch?.entries.length || 0;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
