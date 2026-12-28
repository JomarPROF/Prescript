/* ============================================================================
   PRESCRIPT CLOUD — SHIMMER SKELETON CONTROLLER (1:1 GEOMETRY MAPPED)
   Mapeia cada bloco do esqueleto shimmer diretamente sobre a geometria real
   (getBoundingClientRect) dos elementos no:
     1) Menu Inicial (#prescript-login-card — apenas Estado A)
     2) Menu Lateral (#prescript-nav-sidebar)
     3) Gerenciador de Receituários (#prescription-pro-sidebar + .preview-pane)
   Garante 0px de desalinhamento em qualquer resolução de tela na transição.
   ============================================================================ */
(function () {
  'use strict';

  const DEFAULT_MENU_MS = 640;
  const DEFAULT_WORKSPACE_MS = 640;
  const DEFAULT_REFRESH_MS = 460;
  const EXIT_TRANSITION_MS = 400;
  const WORKSPACE_STAGGER_MS = 95;

  const prefersReducedMotion = () =>
    window.PrescriptMotion
      ? window.PrescriptMotion.isReduced()
      : !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const activeControllers = new WeakMap();

  let lastLoginVisible = false;
  let lastAppVisible = false;
  let lastLoginState = null;

  /* --------------------------------------------------------------------------
     MOTOR GENÉRICO DE MAPEAMENTO GEOMÉTRICO 1:1 (0px DE DESVIO)
     -------------------------------------------------------------------------- */
  function createMapper(container) {
    const hostRect = container.getBoundingClientRect();
    const parts = [];

    const isVisibleRect = (r) => r && r.width > 1 && r.height > 1 &&
      r.bottom > hostRect.top && r.top < hostRect.bottom &&
      r.right > hostRect.left && r.left < hostRect.right;

    const addRect = (r, opts = {}) => {
      if (!isVisibleRect(r)) return false;
      const w = Math.round(opts.width || r.width);
      const h = Math.round(opts.height || r.height);
      const left = opts.centerX
        ? Math.round((r.left - hostRect.left) + (r.width - w) / 2)
        : Math.round(r.left - hostRect.left) + (opts.offsetX || 0);
      const top = opts.centerY
        ? Math.round((r.top - hostRect.top) + (r.height - h) / 2)
        : Math.round(r.top - hostRect.top) + (opts.offsetY || 0);
      const radius = opts.radius || '8px';
      const baseCls = opts.frame ? 'ps-skel-frame ps-bone--abs' : 'ps-bone ps-bone--abs';
      const cls = `${baseCls} ${opts.extraClass || ''}`.trim();
      const extraStyle = opts.opacity ? `opacity:${opts.opacity};` : '';
      parts.push(
        `<div class="${cls}" style="left:${left}px;top:${top}px;width:${w}px;height:${h}px;border-radius:${radius};${extraStyle}"></div>`
      );
      return true;
    };

    const addEl = (elOrSel, opts = {}) => {
      const el = typeof elOrSel === 'string' ? container.querySelector(elOrSel) : elOrSel;
      if (!el) return false;
      const cs = window.getComputedStyle(el);
      if (cs.display === 'none' || el.classList.contains('hidden')) return false;
      const r = el.getBoundingClientRect();
      const radius = opts.radius || (cs.borderRadius && cs.borderRadius !== '0px' ? cs.borderRadius : '8px');
      return addRect(r, { ...opts, radius });
    };

    return { hostRect, parts, addEl, addRect };
  }

  /* --------------------------------------------------------------------------
     1. MENU INICIAL (#prescript-login-card — Estado A)
     -------------------------------------------------------------------------- */
  function buildLoginSkeletonHTML(card) {
    if (card) {
      const m = createMapper(card);
      if (m.hostRect.width > 120 && m.hostRect.height > 200) {
        m.addEl('.brand-icon-wrapper', { extraClass: 'ps-bone--strong ps-delay-1' });
        m.addEl('.portal-eyebrow-tag', { width: 112, height: 10, centerX: true, centerY: true, radius: '999px', extraClass: 'ps-delay-1', opacity: '0.82' });
        m.addEl('.login-header-glass h2', { width: 168, height: 24, centerX: true, centerY: true, radius: '8px', extraClass: 'ps-bone--strong ps-delay-2' });
        m.addEl('#login-card-subtitle', { width: 256, height: 12, centerX: true, centerY: true, radius: '6px', extraClass: 'ps-delay-2', opacity: '0.88' });
        m.addEl('#btn-google-login', { extraClass: 'ps-bone--strong ps-delay-3' });
        m.addEl('#btn-local-profiles', { extraClass: 'ps-bone--accent ps-delay-4' });
        m.addEl('.portal-subtle-divider', { width: 118, height: 9, centerX: true, centerY: true, radius: '999px', extraClass: 'ps-delay-4', opacity: '0.62' });
        m.addEl('#btn-quick-login', { extraClass: 'ps-delay-5' });
        m.addEl('#liquid-switch-track', { radius: '999px', extraClass: 'ps-bone--accent ps-delay-5' });
        m.addEl('#wrap-keep-connected .keep-text', { height: 12, centerY: true, radius: '6px', extraClass: 'ps-delay-5' });
        m.addEl('#wrap-cloud-security', { width: 184, height: 11, centerX: true, centerY: true, radius: '6px', extraClass: 'ps-delay-6', opacity: '0.72' });
        m.addEl('#lgpd-login-institutional-note', { extraClass: 'ps-delay-6', opacity: '0.72' });

        if (m.parts.length >= 6) {
          return `<div class="ps-skel-mapped" aria-hidden="true">${m.parts.join('')}</div>`;
        }
      }
    }

    return `
      <div class="ps-skel-login-a" aria-hidden="true">
        <div class="ps-bone ps-bone--strong ps-skel-login-logo ps-delay-1"></div>
        <div class="ps-bone ps-bone--strong ps-skel-login-title ps-delay-1"></div>
        <div class="ps-bone ps-skel-login-sub ps-delay-2"></div>
        <div class="ps-skel-login-actions">
          <div class="ps-bone ps-bone--strong ps-skel-login-btn ps-delay-2" style="border-radius:14px;"></div>
          <div class="ps-bone ps-bone--accent ps-skel-login-btn ps-delay-3" style="border-radius:14px;"></div>
          <div class="ps-bone ps-skel-login-btn ps-delay-4" style="border-radius:14px;"></div>
        </div>
        <div class="ps-skel-login-toggle">
          <div class="ps-bone ps-bone--pill ps-bone--accent ps-skel-login-switch ps-delay-5"></div>
          <div class="ps-bone ps-skel-login-toggle-txt ps-delay-5"></div>
        </div>
        <div class="ps-bone ps-skel-login-foot ps-delay-6"></div>
      </div>
    `;
  }

  /* --------------------------------------------------------------------------
     2. MENU LATERAL (#prescript-nav-sidebar) — MAPEADO 1:1
     -------------------------------------------------------------------------- */
  function buildNavSkeletonHTML(nav, opts = {}) {
    if (nav) {
      const m = createMapper(nav);
      if (m.hostRect.width > 56 && m.hostRect.height > 200) {
        // Cabeçalho (preservado real se o dock Bézier do logo Px estiver pousando)
        if (!opts.preserveHeader) {
          m.addEl('#sidebar-logo-tile', { extraClass: 'ps-bone--strong ps-delay-1' });
          m.addEl('#sidebar-brand-text', { height: 16, centerY: true, radius: '6px', extraClass: 'ps-bone--strong ps-delay-1' });
          m.addEl('#sidebar-collapse-btn', { extraClass: 'ps-delay-2' });
        }
        m.addEl('.sidebar-header-divider', { frame: true, height: 1, radius: '0px', extraClass: 'ps-skel-divider' });

        // Unidade e Busca
        m.addEl('.sidebar-unit-label', { width: 48, height: 9, centerY: true, radius: '5px', extraClass: 'ps-delay-1', opacity: '0.75' });
        m.addEl('#sidebar-unit-btn', { extraClass: 'ps-bone--strong ps-delay-2' });
        m.addEl('.sidebar-search-box', { extraClass: 'ps-delay-2' });

        // Todos os títulos de seção visíveis (Principal, Recursos, Sistema)
        nav.querySelectorAll('.sidebar-nav-section-title').forEach((titleEl, sIdx) => {
          m.addEl(titleEl, { width: 56, height: 9, centerY: true, radius: '5px', extraClass: `ps-delay-${(sIdx % 3) + 2}`, opacity: '0.72' });
        });

        // Itens de navegação visíveis (ignora subitens recolhidos em #ps-tools[inert])
        const navItems = nav.querySelectorAll('.sidebar-nav-item');
        let visIdx = 0;
        navItems.forEach((item) => {
          if (item.closest('#ps-tools[inert]')) return;
          const ir = item.getBoundingClientRect();
          if (ir.height < 12 || ir.width < 12) return;
          const delay = `ps-delay-${(visIdx % 6) + 1}`;
          visIdx++;
          const isActive = item.classList.contains('active');
          if (isActive) {
            m.addEl(item, { frame: true, extraClass: 'ps-skel-frame--accent' });
          }
          const ico = item.querySelector('.sidebar-nav-icon');
          const txt = item.querySelector('.sidebar-nav-text');
          const badge = item.querySelector('.sidebar-counter-pill:not(.hidden), .sidebar-nav-badge');
          if (ico) m.addEl(ico, { radius: '6px', extraClass: `${isActive ? 'ps-bone--accent' : ''} ${delay}` });
          if (txt) m.addEl(txt, { height: 12, centerY: true, radius: '6px', extraClass: `${isActive ? 'ps-bone--strong' : ''} ${delay}` });
          if (badge) m.addEl(badge, { extraClass: `${badge.classList.contains('sidebar-counter-pill') ? 'ps-bone--accent' : ''} ${delay}` });
        });

        // Rodapé do perfil
        m.addEl('#sidebar-profile-card', { frame: true, extraClass: 'ps-skel-frame--card' });
        m.addEl('#sidebar-profile-avatar', { radius: '50%', extraClass: 'ps-bone--accent ps-delay-5' });
        m.addEl('#sidebar-profile-name', { height: 12, centerY: true, radius: '6px', extraClass: 'ps-bone--strong ps-delay-5' });
        m.addEl('#sidebar-profile-crm', { height: 9, centerY: true, radius: '5px', extraClass: 'ps-delay-6', opacity: '0.75' });

        if (m.parts.length >= 6) {
          return `<div class="ps-skel-mapped" aria-hidden="true">${m.parts.join('')}</div>`;
        }
      }
    }
    return `<div class="ps-skel-mapped" aria-hidden="true"></div>`;
  }

  /* --------------------------------------------------------------------------
     3. PAINEL DO GERENCIADOR DE RECEITUÁRIOS (#prescription-pro-sidebar) — 1:1
     -------------------------------------------------------------------------- */
  function buildProSidebarSkeletonHTML(pro) {
    if (pro) {
      const m = createMapper(pro);
      if (m.hostRect.width > 200 && m.hostRect.height > 200) {
        // Cabeçalho
        m.addEl('#panel-header-title', { height: 20, centerY: true, radius: '7px', extraClass: 'ps-bone--strong ps-delay-1' });
        m.addEl('#panel-header-date', { height: 12, centerY: true, radius: '6px', extraClass: 'ps-delay-2', opacity: '0.8' });

        // Região A: Paciente + Lote / Frações / Data
        m.addEl('label[for="patient-name"]', { width: 58, height: 11, centerY: true, radius: '5px', extraClass: 'ps-delay-1', opacity: '0.8' });
        m.addEl('#patient-name', { extraClass: 'ps-bone--strong ps-delay-2' });

        pro.querySelectorAll('#pro-mode-segmented .pro-segment-item').forEach((seg, idx) => {
          const cb = seg.querySelector('input[type="checkbox"]');
          const isChecked = !!(cb && cb.checked);
          m.addEl(seg, { extraClass: `${isChecked ? 'ps-bone--accent' : ''} ps-delay-${idx + 2}` });
        });

        // Região B: Caixa do compositor de medicação
        m.addEl('#region-medication-box', { frame: true, extraClass: 'ps-skel-frame--card' });
        m.addEl('#med-search-field', { extraClass: 'ps-bone--strong ps-delay-2' });

        // Doses (Manhã / Tarde / Noite)
        pro.querySelectorAll('#panel-standard .pro-col').forEach((col, idx) => {
          const lbl = col.querySelector('.pro-label');
          const spin = col.querySelector('.custom-spin-wrapper');
          if (lbl) m.addEl(lbl, { width: 58, height: 11, centerY: true, radius: '5px', extraClass: `ps-delay-${idx + 2}`, opacity: '0.8' });
          if (spin) m.addEl(spin, { extraClass: `ps-delay-${idx + 3}` });
        });

        // Embalagem e Observação
        const packLabel = pro.querySelector('label[for="pack-type"]');
        if (packLabel) m.addEl(packLabel, { width: 72, height: 11, centerY: true, radius: '5px', extraClass: 'ps-delay-3', opacity: '0.8' });
        const packTarget = pro.querySelector('#pack-wrapper .apple-select-trigger')
          || pro.querySelector('#pack-wrapper .custom-select-trigger')
          || pro.querySelector('#pack-type');
        if (packTarget) {
          m.addEl(packTarget, { extraClass: 'ps-delay-4' });
        }

        const obsLabel = pro.querySelector('label[for="med-obs"]');
        if (obsLabel) m.addEl(obsLabel, { width: 76, height: 11, centerY: true, radius: '5px', extraClass: 'ps-delay-4', opacity: '0.8' });
        m.addEl('#med-obs', { extraClass: 'ps-delay-5' });

        // Botão + Adicionar medicamento
        m.addEl('#add-btn', { extraClass: 'ps-bone--strong ps-delay-5' });

        // Região C: Itens da receita
        const itemsTitle = pro.querySelector('#card-items .card-items-title-group');
        if (itemsTitle) m.addEl(itemsTitle, { width: 124, height: 15, centerY: true, radius: '6px', extraClass: 'ps-bone--strong ps-delay-4' });
        m.addEl('#items-count-badge', { radius: '999px', extraClass: 'ps-bone--accent ps-delay-5' });
        m.addEl('#btn-visual-guide-toggle', { radius: '999px', extraClass: 'ps-delay-5' });
        m.addEl('#btn-copy-prescription', { extraClass: 'ps-delay-5' });
        m.addEl('#clear-all', { extraClass: 'ps-delay-6' });

        const itemRows = pro.querySelectorAll('#ui-items-list > .item-row');
        if (itemRows.length > 0) {
          itemRows.forEach((row, idx) => {
            if (idx < 4) m.addEl(row, { extraClass: `ps-bone--strong ps-delay-${(idx % 4) + 3}` });
          });
        } else {
          const emptyBox = pro.querySelector('#ui-items-list .empty-list-placeholder') || pro.querySelector('#ui-items-list');
          if (emptyBox) {
            m.addEl(emptyBox, { frame: true, radius: '16px', extraClass: 'ps-skel-frame--card' });
            const er = emptyBox.getBoundingClientRect();
            if (er.height > 70) {
              const cx = er.left + er.width / 2;
              const cy = er.top + er.height / 2;
              m.addRect({ left: cx - 14, top: cy - 34, width: 28, height: 30, right: cx + 14, bottom: cy - 4 }, { radius: '8px', extraClass: 'ps-delay-4' });
              m.addRect({ left: cx - 96, top: cy + 6, width: 192, height: 13, right: cx + 96, bottom: cy + 19 }, { radius: '6px', extraClass: 'ps-bone--strong ps-delay-5' });
              m.addRect({ left: cx - 114, top: cy + 26, width: 228, height: 10, right: cx + 114, bottom: cy + 36 }, { radius: '5px', extraClass: 'ps-delay-6', opacity: '0.75' });
            }
          }
        }

        // Rodapé fixo: Imprimir e registrar
        m.addEl('#btn-print', { frame: true, extraClass: 'ps-skel-frame--card' });
        m.addEl('#btn-print .btn-print-icon-box', { extraClass: 'ps-bone--strong ps-delay-5' });
        m.addEl('#btn-print .btn-print-title', { width: 136, height: 13, centerY: true, radius: '6px', extraClass: 'ps-bone--strong ps-delay-5' });
        m.addEl('#btn-print-count', { width: 176, height: 10, centerY: true, radius: '5px', extraClass: 'ps-delay-6', opacity: '0.75' });
        m.addEl('#btn-print .btn-shortcut-chip', { radius: '8px', extraClass: 'ps-delay-6' });

        if (m.parts.length >= 6) {
          return `<div class="ps-skel-mapped" aria-hidden="true">${m.parts.join('')}</div>`;
        }
      }
    }
    return `<div class="ps-skel-mapped" aria-hidden="true"></div>`;
  }

  /* --------------------------------------------------------------------------
     4. FOLHA A4 + BARRA DE ZOOM (.preview-pane) — MAPEADO 1:1
     -------------------------------------------------------------------------- */
  function buildPreviewSkeletonHTML(pane) {
    let paperStyle = '';
    let toolbarStyle = '';

    if (pane) {
      const paneRect = pane.getBoundingClientRect();
      const realPaper = pane.querySelector('#preview-container .page, #preview-container .recipe-sheet, #preview-container .paper, #preview-container > div');
      const realHud = pane.querySelector('#pz-hud');

      if (realPaper) {
        const pr = realPaper.getBoundingClientRect();
        if (pr.width > 120 && pr.height > 180) {
          const left = Math.round(pr.left - paneRect.left);
          const top = Math.round(pr.top - paneRect.top);
          const w = Math.round(pr.width);
          const h = Math.round(pr.height);
          const cs = window.getComputedStyle(realPaper);
          const rad = cs.borderRadius && cs.borderRadius !== '0px' ? cs.borderRadius : '4px';
          paperStyle = `position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;border-radius:${rad};`;
        }
      }

      if (realHud) {
        const hr = realHud.getBoundingClientRect();
        if (hr.width > 120 && hr.height > 20) {
          const left = Math.round(hr.left - paneRect.left);
          const top = Math.round(hr.top - paneRect.top);
          const w = Math.round(hr.width);
          const h = Math.round(hr.height);
          toolbarStyle = `position:absolute;left:${left}px;top:${top}px;width:${w}px;height:${h}px;`;
        }
      }
    }

    const mappedClass = paperStyle ? 'ps-skel-mapped' : 'ps-skel-preview-fallback';

    return `
      <div class="${mappedClass}" aria-hidden="true">
        <div class="ps-skel-paper" style="${paperStyle}">
          <div class="ps-skel-paper-header">
            <div class="ps-bone ps-bone--paper-strong ps-delay-1" style="width:74px;height:34px;border-radius:6px;"></div>
            <div class="ps-skel-paper-inst">
              <div class="ps-bone ps-bone--paper-strong ps-delay-2" style="width:78%;height:11px;"></div>
              <div class="ps-bone ps-bone--paper ps-delay-2" style="width:64%;height:9px;"></div>
              <div class="ps-bone ps-bone--paper ps-delay-3" style="width:72%;height:9px;"></div>
            </div>
            <div class="ps-bone ps-bone--circle ps-bone--paper-strong ps-delay-3" style="width:38px;height:38px;"></div>
          </div>

          <div class="ps-skel-paper-body">
            <div class="ps-skel-paper-patient">
              <div class="ps-bone ps-bone--paper-strong ps-delay-2" style="width:62%;height:12px;"></div>
              <div class="ps-bone ps-bone--paper ps-delay-3" style="width:46%;height:11px;"></div>
              <div class="ps-bone ps-bone--paper-strong ps-delay-3" style="width:28px;height:14px;margin-top:4px;"></div>
            </div>

            <div class="ps-skel-paper-rx-list">
              <div class="ps-skel-paper-rx-item">
                <div class="ps-bone ps-bone--paper-strong ps-delay-3" style="width:76%;height:12px;"></div>
                <div class="ps-bone ps-bone--paper ps-delay-4" style="width:58%;height:10px;"></div>
              </div>
              <div class="ps-skel-paper-rx-item">
                <div class="ps-bone ps-bone--paper-strong ps-delay-4" style="width:68%;height:12px;"></div>
                <div class="ps-bone ps-bone--paper ps-delay-5" style="width:52%;height:10px;"></div>
              </div>
              <div class="ps-skel-paper-rx-item">
                <div class="ps-bone ps-bone--paper-strong ps-delay-5" style="width:72%;height:12px;"></div>
                <div class="ps-bone ps-bone--paper ps-delay-6" style="width:48%;height:10px;"></div>
              </div>
            </div>
          </div>

          <div class="ps-skel-paper-footer">
            <div class="ps-bone ps-bone--paper ps-skel-paper-date ps-delay-5" style="width:176px;height:11px;"></div>
            <div class="ps-skel-paper-sig">
              <div class="ps-bone ps-bone--paper-strong ps-delay-5" style="width:220px;height:2px;"></div>
              <div class="ps-bone ps-bone--paper ps-delay-6" style="width:112px;height:9px;"></div>
            </div>
          </div>
        </div>

        <div class="ps-skel-preview-toolbar" style="${toolbarStyle}">
          <div class="ps-bone ps-delay-2" style="width:24px;height:24px;border-radius:7px;"></div>
          <div class="ps-bone ps-bone--strong ps-delay-3" style="width:94px;height:12px;"></div>
          <div class="ps-bone ps-bone--pill ps-bone--accent ps-delay-4" style="width:66px;height:24px;"></div>
          <div class="ps-bone ps-bone--pill ps-delay-5" style="width:110px;height:28px;"></div>
        </div>
      </div>
    `;
  }

  /* --------------------------------------------------------------------------
     MOTOR DE MONTAGEM & REVELAÇÃO POR CONTAINER
     -------------------------------------------------------------------------- */
  function mountOverlay(container, modifierClass, htmlBuilder, options = {}) {
    if (!container) return;

    const existing = activeControllers.get(container);
    const buildHTML = () => (typeof htmlBuilder === 'function' ? htmlBuilder(container, options) : htmlBuilder);

    if (options.preserveHeader) {
      container.setAttribute('data-ps-preserve-header', 'true');
    } else {
      container.removeAttribute('data-ps-preserve-header');
    }

    // Transição contínua de hold -> liberação temporizada: reutiliza o overlay já montado (0 piscadas)
    if (existing && !existing.isReleasing && existing.overlay && existing.overlay.isConnected && existing.modifierClass === modifierClass) {
      clearTimeout(existing.releaseTimer);
      clearTimeout(existing.failsafeTimer);
      if (typeof htmlBuilder === 'function' && options.resyncAfterFrame) {
        requestAnimationFrame(() => {
          if (!activeControllers.has(container) || activeControllers.get(container).isReleasing) return;
          const fresh = buildHTML();
          if (fresh) existing.overlay.innerHTML = fresh;
        });
      }
      const rawDur = typeof options.duration === 'number' ? options.duration : DEFAULT_WORKSPACE_MS;
      const duration = prefersReducedMotion() ? Math.min(rawDur, 280) : rawDur;
      existing.failsafeTimer = setTimeout(() => {
        releaseOverlay(container, options.onDone);
      }, Math.max(duration + 4500, 5000));
      if (!options.hold) {
        existing.releaseTimer = setTimeout(() => {
          releaseOverlay(container, options.onDone);
        }, duration);
      }
      return;
    }

    if (existing) {
      clearTimeout(existing.releaseTimer);
      clearTimeout(existing.removeTimer);
      clearTimeout(existing.failsafeTimer);
      if (existing.overlay && existing.overlay.parentNode) {
        existing.overlay.remove();
      }
      activeControllers.delete(container);
    }

    const cs = window.getComputedStyle(container);
    if (cs.position === 'static') {
      container.style.position = 'relative';
    }

    const html = buildHTML();
    const overlay = document.createElement('div');
    overlay.className = `ps-skel-overlay ${modifierClass}`;
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('data-ps-skel-overlay', modifierClass);
    overlay.innerHTML = html;

    container.setAttribute('data-ps-skeleton', 'active');
    container.appendChild(overlay);

    // Re-sincroniza no próximo frame se a geometria mudou (ex: preview-zoom posicionando a A4)
    if (typeof htmlBuilder === 'function' && options.resyncAfterFrame) {
      requestAnimationFrame(() => {
        if (!activeControllers.has(container) || activeControllers.get(container).isReleasing) return;
        const fresh = buildHTML();
        if (fresh) overlay.innerHTML = fresh;
      });
    }

    const ctrl = {
      overlay,
      modifierClass,
      releaseTimer: null,
      removeTimer: null,
      failsafeTimer: null,
      isReleasing: false
    };
    activeControllers.set(container, ctrl);

    const rawDur = typeof options.duration === 'number' ? options.duration : DEFAULT_WORKSPACE_MS;
    const duration = prefersReducedMotion() ? Math.min(rawDur, 280) : rawDur;

    ctrl.failsafeTimer = setTimeout(() => {
      releaseOverlay(container, options.onDone);
    }, Math.max(duration + 4500, 5000));

    if (!options.hold) {
      ctrl.releaseTimer = setTimeout(() => {
        releaseOverlay(container, options.onDone);
      }, duration);
    }
  }

  function releaseOverlay(container, onDone) {
    if (!container) return;
    const ctrl = activeControllers.get(container);
    if (!ctrl) {
      container.removeAttribute('data-ps-skeleton');
      container.removeAttribute('data-ps-preserve-header');
      return;
    }
    if (ctrl.isReleasing) return;
    ctrl.isReleasing = true;

    clearTimeout(ctrl.releaseTimer);
    clearTimeout(ctrl.failsafeTimer);

    void ctrl.overlay.offsetWidth;

    requestAnimationFrame(() => {
      // T09.21: garante que este rAF/timer pertence ao mesmo controlador ainda ativo
      if (activeControllers.get(container) !== ctrl) return;
      container.setAttribute('data-ps-skeleton', 'revealing');
      ctrl.overlay.classList.add('is-exiting');

      clearTimeout(ctrl.removeTimer);
      ctrl.removeTimer = setTimeout(() => {
        if (ctrl.overlay && ctrl.overlay.parentNode) {
          ctrl.overlay.remove();
        }
        if (activeControllers.get(container) === ctrl) {
          container.removeAttribute('data-ps-skeleton');
          container.removeAttribute('data-ps-preserve-header');
          activeControllers.delete(container);
        }
        if (typeof onDone === 'function') onDone();
      }, EXIT_TRANSITION_MS);
    });
  }

  /* --------------------------------------------------------------------------
     API PÚBLICA — window.PrescriptSkeleton
     -------------------------------------------------------------------------- */
  const PrescriptSkeleton = {
    showMenu(options = {}) {
      const card = document.getElementById('prescript-login-card');
      if (!card) return;
      const state = options.state || card.getAttribute('data-state') || 'A';
      if (state === 'B') {
        this.hideMenu();
        return;
      }
      mountOverlay(
        card,
        'ps-skel-overlay--login',
        buildLoginSkeletonHTML,
        {
          duration: typeof options.duration === 'number' ? options.duration : DEFAULT_MENU_MS,
          hold: !!options.hold,
          onDone: options.onDone
        }
      );
    },

    hideMenu() {
      const card = document.getElementById('prescript-login-card');
      if (card) releaseOverlay(card);
    },

    showWorkspace(options = {}) {
      const targets = options.targets || ['nav', 'pro', 'preview'];
      const duration = typeof options.duration === 'number' ? options.duration : DEFAULT_WORKSPACE_MS;
      const hold = !!options.hold;

      const map = {
        nav: {
          el: document.getElementById('prescript-nav-sidebar'),
          cls: 'ps-skel-overlay--nav',
          builder: buildNavSkeletonHTML
        },
        pro: {
          el: document.getElementById('prescription-pro-sidebar'),
          cls: 'ps-skel-overlay--pro',
          builder: buildProSidebarSkeletonHTML
        },
        preview: {
          el: document.querySelector('.preview-pane'),
          cls: 'ps-skel-overlay--preview',
          builder: buildPreviewSkeletonHTML
        }
      };

      targets.forEach((key, idx) => {
        const entry = map[key];
        if (!entry || !entry.el) return;
        const staggerDuration = hold ? duration : duration + idx * WORKSPACE_STAGGER_MS;
        mountOverlay(entry.el, entry.cls, entry.builder, {
          duration: staggerDuration,
          hold,
          preserveHeader: key === 'nav' && !!options.preserveSidebarHeader,
          resyncAfterFrame: true,
          onDone: key === 'pro' ? () => {
            if (options.focusPatientAfter) {
              const patientInput = document.getElementById('patient-name');
              if (patientInput && document.activeElement !== patientInput) {
                try { patientInput.focus({ preventScroll: true }); } catch {}
              }
            }
          } : undefined
        });
      });
    },

    hideWorkspace(options = {}) {
      const delay = typeof options.delay === 'number' ? options.delay : 0;
      const targets = [
        document.getElementById('prescript-nav-sidebar'),
        document.getElementById('prescription-pro-sidebar'),
        document.querySelector('.preview-pane')
      ];

      targets.forEach((el, idx) => {
        if (!el) return;
        const releaseDelay = delay + idx * WORKSPACE_STAGGER_MS;
        if (releaseDelay <= 0) {
          releaseOverlay(el);
        } else {
          setTimeout(() => releaseOverlay(el), releaseDelay);
        }
      });
    },

    refreshPrescription(duration = DEFAULT_REFRESH_MS) {
      this.showWorkspace({
        targets: ['pro', 'preview'],
        duration
      });
    }
  };

  window.PrescriptSkeleton = PrescriptSkeleton;

  /* --------------------------------------------------------------------------
     OBSERVADORES DE CICLO DE VIDA
     -------------------------------------------------------------------------- */
  function isElementVisible(el) {
    if (!el) return false;
    if (el.classList.contains('hidden')) return false;
    const cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity || '1') > 0.05;
  }

  function isLoadingScreenOpen() {
    const loader = document.getElementById('loading-screen');
    if (!loader) return false;
    return loader.classList.contains('is-open') &&
      !loader.classList.contains('hidden') &&
      !loader.classList.contains('is-closing');
  }

  function checkScreenTransitions() {
    const bootReady = document.documentElement.getAttribute('data-boot') === 'ready';
    const loginScreen = document.getElementById('login-screen');
    const appInterface = document.getElementById('app-interface');
    const loginCard = document.getElementById('prescript-login-card');

    // 1. Menu Inicial (#login-screen — apenas Estado A; nunca no seletor de usuários nem no retorno do logout)
    const loginVisible = bootReady && isElementVisible(loginScreen) && !document.body.classList.contains('logged-in');
    if (loginVisible && !lastLoginVisible) {
      lastLoginState = loginCard ? (loginCard.getAttribute('data-state') || 'A') : 'A';
      if (lastLoginState !== 'B' && !(window.App && App._isLoggingOut) && !window._prescriptSplashHandoff) {
        PrescriptSkeleton.showMenu({ duration: DEFAULT_MENU_MS, state: 'A' });
      }
    }
    lastLoginVisible = loginVisible;

    // 2. Gerenciador de Receituários (#app-interface)
    const appVisible = bootReady && appInterface && !appInterface.classList.contains('hidden');
    // A assinatura já cobre a montagem. Só use esqueleto nas entradas sem ela.
    if (appVisible && !lastAppVisible && !isLoadingScreenOpen() && !window._prescriptSplashHandoff) {
      PrescriptSkeleton.showWorkspace({ duration: DEFAULT_WORKSPACE_MS, focusPatientAfter: true });
    }
    lastAppVisible = !!appVisible;
  }

  function initObservers() {
    const obsConfig = { attributes: true, attributeFilter: ['class', 'style', 'data-boot', 'data-screen', 'data-state'] };

    const rootObserver = new MutationObserver(() => checkScreenTransitions());
    rootObserver.observe(document.documentElement, obsConfig);
    if (document.body) {
      rootObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    const loginScreen = document.getElementById('login-screen');
    if (loginScreen) rootObserver.observe(loginScreen, obsConfig);

    const appInterface = document.getElementById('app-interface');
    if (appInterface) rootObserver.observe(appInterface, obsConfig);

    const loadingScreen = document.getElementById('loading-screen');
    if (loadingScreen) rootObserver.observe(loadingScreen, obsConfig);

    const loginCard = document.getElementById('prescript-login-card');
    if (loginCard) {
      lastLoginState = loginCard.getAttribute('data-state') || 'A';
      const cardObserver = new MutationObserver(() => {
        const nextState = loginCard.getAttribute('data-state') || 'A';
        if (nextState !== lastLoginState) {
          lastLoginState = nextState;
          if (nextState === 'B') {
            PrescriptSkeleton.hideMenu();
          }
        }
      });
      cardObserver.observe(loginCard, { attributes: true, attributeFilter: ['data-state'] });
    }

    // T09.26: método real em App.UnitsDB é setActive(id) (com fallback para setActiveUnit se existir)
    const attachUnitHook = () => {
      if (!window.App || !App.UnitsDB) return;
      const methodName = typeof App.UnitsDB.setActive === 'function'
        ? 'setActive'
        : (typeof App.UnitsDB.setActiveUnit === 'function' ? 'setActiveUnit' : null);
      if (methodName && !App.UnitsDB[methodName].__psSkelWrapped) {
        const orig = App.UnitsDB[methodName].bind(App.UnitsDB);
        const wrapped = function (...args) {
          const res = orig(...args);
          if (document.body.classList.contains('logged-in')) {
            PrescriptSkeleton.refreshPrescription(DEFAULT_REFRESH_MS);
          }
          return res;
        };
        wrapped.__psSkelWrapped = true;
        App.UnitsDB[methodName] = wrapped;
      }
    };

    attachUnitHook();
    setTimeout(attachUnitHook, 900);
    setTimeout(attachUnitHook, 2500);

    checkScreenTransitions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObservers, { once: true });
  } else {
    initObservers();
  }
})();
