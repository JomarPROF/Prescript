/* ============================================================================
   PRESCRIPT — CENTRAL DE IMPRESSÃO SIMPLIFICADA (print-hub-pro.js)
   Substitui o visual complexo da Central de Impressão por um fluxo intuitivo
   em Liquid Glass (conferir folhas → marcar/desmarcar ou ampliar → imprimir),
   com exportação Word (.docx) e Web (.html) acessível em 1 clique no rodapé.
   Preserva 100% das funções clínicas (executePrintAction, executeDocxExport,
   executeHtmlExport, atalhos de teclado e isolamento por aba).
   ============================================================================ */
(function () {
  'use strict';

  const ICO = {
    printer: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    check: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    zoomIn: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><line x1="20.5" y1="20.5" x2="16.5" y2="16.5"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>`,
    download: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
    chevronUp: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>`,
    chevronLeft: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>`,
    chevronRight: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`,
    doc: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
    globe: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    info: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`
  };

  function isWardOnlyItem(it) {
    if (!it) return false;
    const t = it.data && it.data.type;
    if (t === 'SOS' || t === 'CONDUTA' || it.usage === 'SOS' || it.usage === 'CONDUTA') return true;
    const med = String(it.med || '');
    return /\b(CONTENÇÃO|CONTENCAO|MECÂNICA|MECANICA|SINAIS VITAIS|SSVV|DIETA LIVRE|GLICEMIA CAPILAR|SOS|SE APM)\b/i.test(med);
  }

  function classifyPage(pageEl) {
    if (pageEl.classList.contains('ward-print-wrapper')) {
      return { title: 'Folha de internamento', short: 'Internamento', mode: 'full-a4' };
    }
    if (pageEl.classList.contains('vsg-a4-page')) {
      return { title: 'Guia de horários', short: 'Guia', mode: 'full-a4' };
    }
    if (pageEl.classList.contains('lme-bg-page')) {
      return { title: 'Laudo LME (SUS)', short: 'Laudo LME', mode: 'full-a4' };
    }
    if (pageEl.innerHTML.includes('Qtd para 6 meses')) {
      return { title: 'Receita semestral', short: '6 meses', mode: 'single-via' };
    }
    if (pageEl.innerHTML.includes('SOLICITAÇÃO DE EXAMES') || pageEl.classList.contains('exams-pro-wrapper')) {
      return { title: 'Pedido de exames', short: 'Exames', mode: 'full-a4' };
    }
    return { title: 'Receituário', short: 'Receituário', mode: 'single-via' };
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const PrintHubPro = {
    exportMenuOpen: false,

    upgradeShellDOM() {
      const modal = document.getElementById('print-hub-modal');
      if (!modal || modal.dataset.phProUpgraded === '1') return;
      modal.dataset.phProUpgraded = '1';
      modal.classList.add('ph-pro-v2');

      modal.innerHTML = `
        <div class="print-hub-container" role="dialog" aria-modal="true" aria-labelledby="ph-pro-title">
          <header class="ph-header">
            <div class="ph-header-left">
              <span class="ph-brand-dot" aria-hidden="true"></span>
              <h2 class="ph-title" id="ph-pro-title">Conferir e imprimir</h2>
              <span class="ph-meta-pill" id="ph-patient-meta">Paciente</span>
            </div>
            <div class="ph-header-right">
              <button type="button" class="ph-toggle-all-btn hidden" id="ph-btn-toggle-all">Desmarcar todas</button>
              <button type="button" class="ph-close-btn" id="ph-btn-close" title="Fechar (Esc)" aria-label="Fechar">${ICO.close}</button>
            </div>
          </header>

          <div class="ph-stage-wrapper">
            <button type="button" class="ph-nav-arrow ph-arrow-prev" id="ph-btn-prev" title="Folha anterior" aria-label="Folha anterior">
              ${ICO.chevronLeft}
            </button>
            <div class="ph-horizontal-track" id="ph-horizontal-track"></div>
            <button type="button" class="ph-nav-arrow ph-arrow-next" id="ph-btn-next" title="Próxima folha" aria-label="Próxima folha">
              ${ICO.chevronRight}
            </button>
          </div>

          <div class="ph-filmstrip-bar" id="ph-filmstrip-bar">
            <div class="ph-filmstrip-inner" id="ph-filmstrip-track"></div>
          </div>

          <footer class="ph-footer">
            <div class="ph-footer-left-slot">
              <div class="ph-footer-hint" id="ph-footer-hint">
                ${ICO.info}
                <span id="ph-footer-hint-text">Confira a receita acima e clique em imprimir</span>
              </div>
              <button type="button" class="ph-lme-followup-pill hidden" id="ph-lme-followup-toggle" aria-pressed="false" title="Ao confirmar a impressão, registrar a receita e abrir o Alto-Custo (LME) já preenchido">
                <span class="ph-lme-check" aria-hidden="true">${ICO.check}</span>
                <span class="ph-lme-followup-text" id="ph-lme-followup-text">Abrir Alto-Custo (LME) após imprimir</span>
              </button>
            </div>
            <div class="ph-footer-right">
              <div class="ph-export-wrap" id="ph-export-wrap">
                <div class="ph-export-popover hidden" id="ph-export-popover" role="menu">
                  <button type="button" class="ph-export-opt" id="ph-opt-docx" role="menuitem">
                    ${ICO.doc}
                    <span class="ph-export-opt-copy">
                      <span class="ph-export-opt-title">Baixar em Word (.docx)</span>
                      <span class="ph-export-opt-sub">Documento editável</span>
                    </span>
                  </button>
                  <button type="button" class="ph-export-opt" id="ph-opt-html" role="menuitem">
                    ${ICO.globe}
                    <span class="ph-export-opt-copy">
                      <span class="ph-export-opt-title">Salvar página Web (.html)</span>
                      <span class="ph-export-opt-sub">Abrir no navegador</span>
                    </span>
                  </button>
                </div>
                <button type="button" class="ph-btn-export" id="ph-btn-export" aria-haspopup="menu" aria-expanded="false">
                  ${ICO.download}<span>Exportar</span>${ICO.chevronUp}
                </button>
              </div>
              <button type="button" class="ph-btn-cancel" id="ph-btn-cancel">Voltar</button>
              <button type="button" class="ph-btn-action" id="ph-main-action-btn">
                <span class="ph-btn-action-icon">${ICO.printer}</span>
                <span class="ph-btn-action-text" id="ph-action-label">Imprimir folha</span>
                <kbd class="ph-kbd-hint" aria-hidden="true">Enter</kbd>
              </button>
            </div>
          </footer>
        </div>
      `;

      // Clique no scrim fecha o modal
      modal.addEventListener('mousedown', (e) => {
        if (e.target === modal) window.App?.closePrintHub?.();
      });

      modal.querySelector('#ph-btn-close')?.addEventListener('click', () => {
        if (window.App) window.App._pendingAutoLmeAfterPrint = false;
        window.App?.closePrintHub?.();
      });
      modal.querySelector('#ph-btn-cancel')?.addEventListener('click', () => {
        if (window.App) window.App._pendingAutoLmeAfterPrint = false;
        window.App?.closePrintHub?.();
      });
      modal.querySelector('#ph-lme-followup-toggle')?.addEventListener('click', (e) => {
        const btn = e.currentTarget;
        const next = btn.getAttribute('aria-pressed') !== 'true';
        btn.setAttribute('aria-pressed', next ? 'true' : 'false');
        btn.classList.toggle('is-active', next);
        if (window.App) window.App._pendingAutoLmeAfterPrint = next;
      });
      modal.querySelector('#ph-btn-prev')?.addEventListener('click', () => window.App?.prevPrintHubPage?.());
      modal.querySelector('#ph-btn-next')?.addEventListener('click', () => window.App?.nextPrintHubPage?.());
      modal.querySelector('#ph-main-action-btn')?.addEventListener('click', () => {
        this.closeExportMenu();
        if (window.App) {
          window.App.printHubFormat = 'print';
          window.App.executePrintHubAction();
        }
      });

      modal.querySelector('#ph-btn-toggle-all')?.addEventListener('click', () => {
        const App = window.App;
        if (!App) return;
        const pages = this.getSourcePages();
        const allSelected = pages.length > 0 && App.printHubSelectedPages && App.printHubSelectedPages.size === pages.length;
        App.selectAllPrintHubPages(!allSelected);
      });

      // Popover Exportar
      const expBtn = modal.querySelector('#ph-btn-export');
      expBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleExportMenu();
      });

      modal.querySelector('#ph-opt-docx')?.addEventListener('click', () => {
        this.closeExportMenu();
        if (window.App) {
          window.App.printHubFormat = 'docx';
          window.App.executePrintHubAction();
        }
      });

      modal.querySelector('#ph-opt-html')?.addEventListener('click', () => {
        this.closeExportMenu();
        if (window.App) {
          window.App.printHubFormat = 'html';
          window.App.executePrintHubAction();
        }
      });

      document.addEventListener('mousedown', (e) => {
        if (!this.exportMenuOpen) return;
        const wrap = document.getElementById('ph-export-wrap');
        if (wrap && !wrap.contains(e.target)) this.closeExportMenu();
      });

      // Esc hierárquico: fecha primeiro Lightbox, depois popover Exportar, depois o modal
      if (!document._phProEscBound) {
        document._phProEscBound = true;
        document.addEventListener('keydown', (e) => {
          if (e.key !== 'Escape') return;
          const lb = document.getElementById('ph-lightbox-modal');
          if (lb) {
            e.preventDefault();
            e.stopImmediatePropagation();
            lb.remove();
            return;
          }
          if (this.exportMenuOpen) {
            e.preventDefault();
            e.stopImmediatePropagation();
            this.closeExportMenu();
          }
        }, true);
      }
    },

    toggleExportMenu() {
      const pop = document.getElementById('ph-export-popover');
      const btn = document.getElementById('ph-btn-export');
      if (!pop || !btn) return;
      this.exportMenuOpen = !this.exportMenuOpen;
      pop.classList.toggle('hidden', !this.exportMenuOpen);
      btn.setAttribute('aria-expanded', this.exportMenuOpen ? 'true' : 'false');
    },

    closeExportMenu() {
      this.exportMenuOpen = false;
      const pop = document.getElementById('ph-export-popover');
      const btn = document.getElementById('ph-btn-export');
      if (pop) pop.classList.add('hidden');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    },

    getSourcePages() {
      const container = document.getElementById('preview-container');
      if (!container) return [];
      return Array.from(container.querySelectorAll(':scope > .a4-page, :scope > .lme-bg-page, :scope > .a4-page-pro, :scope > .ward-print-wrapper'));
    },

    openZoomLightbox(pageEl, title) {
      const existing = document.getElementById('ph-lightbox-modal');
      if (existing) existing.remove();
      const meta = classifyPage(pageEl);
      const lb = document.createElement('div');
      lb.id = 'ph-lightbox-modal';
      lb.className = 'ph-pro-lightbox';
      lb.innerHTML = `
        <div class="ph-lb-bar ${meta.mode === 'single-via' ? 'is-single-via' : 'is-full-a4'}">
          <span>${escapeHtml(title)}</span>
          <button type="button" class="ph-lb-close" id="ph-lb-close-btn">Fechar ampliação</button>
        </div>
        <div class="ph-lb-paper ${meta.mode === 'single-via' ? 'is-single-via' : 'is-full-a4'}" id="ph-lb-paper"></div>
      `;

      const clone = pageEl.cloneNode(true);
      clone.classList.remove('hidden', 'page-inactive-pro', 'skip-print-page');
      if (clone.style.display === 'none') clone.style.removeProperty('display');
      clone.style.visibility = 'visible';
      clone.style.opacity = '1';
      clone.style.position = 'relative';
      lb.querySelector('#ph-lb-paper').appendChild(clone);

      const close = () => lb.remove();
      lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
      lb.querySelector('#ph-lb-close-btn')?.addEventListener('click', close);
      document.body.appendChild(lb);
    },

    renderPages() {
      this.upgradeShellDOM();
      this.closeExportMenu();

      const App = window.App;
      const modal = document.getElementById('print-hub-modal');
      const track = document.getElementById('ph-horizontal-track');
      const filmstrip = document.getElementById('ph-filmstrip-track');
      if (!App || !modal || !track) return;

      const pageEls = this.getSourcePages();
      const countMode = pageEls.length <= 1 ? '1' : (pageEls.length === 2 ? '2' : 'many');
      modal.setAttribute('data-page-count', countMode);

      track.innerHTML = '';
      if (filmstrip) filmstrip.innerHTML = '';

      // Atualiza resumo limpo no cabeçalho (contando apenas itens da receita normal fora do internamento)
      const inWard = !!(window.PrescriptInternamento && typeof window.PrescriptInternamento.isActive === 'function' && window.PrescriptInternamento.isActive());
      const pName = (document.getElementById('patient-name')?.value || 'Paciente').trim();
      const medCount = Array.isArray(App.items)
        ? (inWard ? App.items.length : App.items.filter((it) => !isWardOnlyItem(it)).length)
        : 0;
      const examCount = (!inWard && App.selectedExams && typeof App.selectedExams.size === 'number') ? App.selectedExams.size : 0;
      const metaParts = [];
      if (pName) metaParts.push(pName.toUpperCase());
      if (medCount > 0) metaParts.push(`${medCount} ${medCount === 1 ? 'medicamento' : 'medicamentos'}`);
      if (examCount > 0) metaParts.push(`${examCount} ${examCount === 1 ? 'exame' : 'exames'}`);
      metaParts.push(`${pageEls.length} ${pageEls.length === 1 ? 'folha' : 'folhas'}`);
      const metaEl = document.getElementById('ph-patient-meta');
      if (metaEl) metaEl.textContent = metaParts.join(' · ');

      const hintWrap = document.getElementById('ph-footer-hint');
      const hintEl = document.getElementById('ph-footer-hint-text');
      const lmeToggle = document.getElementById('ph-lme-followup-toggle');
      const lmeToggleText = document.getElementById('ph-lme-followup-text');
      const hasLmeSheet = pageEls.some((p) => p.classList.contains('lme-bg-page'));
      const hcSnap = (!inWard && !hasLmeSheet && typeof App.getPrescriptionHighCostSnapshot === 'function')
        ? App.getPrescriptionHighCostSnapshot()
        : null;

      if (lmeToggle) {
        App._pendingAutoLmeAfterPrint = false;
        lmeToggle.setAttribute('aria-pressed', 'false');
        lmeToggle.classList.remove('is-active');
        if (hcSnap) {
          const rec = hcSnap.latestLme?.recency || null;
          const statusTitle = rec && rec.isRecent
            ? `LME vigente (faltam ${rec.daysRemaining}d para 6 meses)`
            : (rec ? 'LME anterior pronto para renovar' : 'Sem LME anterior');
          if (lmeToggleText) {
            lmeToggleText.textContent = `Seguir p/ Alto-Custo (${hcSnap.items.length})`;
          }
          lmeToggle.title = `Após imprimir e registrar a receita, abrir Alto-Custo (LME) já preenchido · ${statusTitle}`;
          lmeToggle.classList.remove('hidden');
          if (hintWrap) hintWrap.classList.add('hidden');
        } else {
          lmeToggle.classList.add('hidden');
          if (hintWrap) hintWrap.classList.remove('hidden');
        }
      }
      if (hintEl) {
        hintEl.textContent = pageEls.length > 1
          ? 'Toque em uma folha para incluir ou retirar da impressão'
          : 'Confira a receita e clique em imprimir';
      }

      pageEls.forEach((pageEl, idx) => {
        const isSelected = App.printHubSelectedPages.has(idx);
        const info = classifyPage(pageEl);
        const slideTitle = pageEls.length > 1 ? `${info.title} ${idx + 1}` : info.title;

        const slide = document.createElement('div');
        slide.className = `ph-slide ${isSelected ? 'is-selected' : 'is-unselected'}`;
        slide.id = `ph-slide-${idx}`;
        slide.dataset.index = String(idx);
        slide.style.animationDelay = `${Math.min(idx, 5) * 45}ms`;

        const ctrlBar = document.createElement('div');
        ctrlBar.className = 'ph-slide-control-bar';
        ctrlBar.innerHTML = `
          <div class="ph-slide-meta">
            <span class="ph-slide-num">${idx + 1}</span>
            <span class="ph-slide-badge">${escapeHtml(slideTitle)}</span>
          </div>
          <div class="ph-slide-actions-right">
            <button type="button" class="ph-btn-zoom-slide" data-ph-zoom="${idx}" title="Ampliar para conferir" aria-label="Ampliar ${escapeHtml(slideTitle)}">
              ${ICO.zoomIn}
            </button>
            <button type="button" class="ph-slide-toggle-btn ${isSelected ? 'btn-active' : 'btn-inactive'}" id="ph-btn-toggle-${idx}" aria-pressed="${isSelected ? 'true' : 'false'}">
              <span class="ph-check-dot">${ICO.check}</span>
              <span class="ph-toggle-lbl">${isSelected ? 'Imprimir' : 'Retirada'}</span>
            </button>
          </div>
        `;

        ctrlBar.querySelector('[data-ph-zoom]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openZoomLightbox(pageEl, slideTitle);
        });
        ctrlBar.querySelector('.ph-slide-toggle-btn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          App.togglePrintHubPage(idx, e);
        });
        slide.appendChild(ctrlBar);

        const viewport = document.createElement('div');
        viewport.className = 'ph-slide-viewport';
        viewport.title = isSelected ? 'Clique para retirar esta folha' : 'Clique para incluir esta folha';
        viewport.addEventListener('click', (e) => {
          if (e.target.closest('button')) return;
          App.togglePrintHubPage(idx, e);
        });

        const paperFrame = document.createElement('div');
        paperFrame.className = `ph-paper-frame ${info.mode === 'single-via' ? 'is-single-via' : 'is-full-a4'}`;
        const clone = pageEl.cloneNode(true);
        clone.classList.remove('hidden', 'page-inactive-pro', 'skip-print-page');
        if (clone.style.display === 'none') clone.style.removeProperty('display');
        clone.style.visibility = 'visible';
        clone.style.opacity = '1';
        clone.style.position = 'relative';
        paperFrame.appendChild(clone);
        viewport.appendChild(paperFrame);

        const overlay = document.createElement('div');
        overlay.className = 'ph-unselected-overlay';
        overlay.innerHTML = `
          <div class="ph-unselected-box">
            <span class="ph-unselected-title">Não será impressa</span>
            <span class="ph-unselected-subtitle">Esta folha foi retirada da impressão atual.</span>
            <button type="button" class="ph-btn-reselect">${ICO.check}<span>Incluir novamente</span></button>
          </div>
        `;
        overlay.querySelector('.ph-btn-reselect')?.addEventListener('click', (e) => {
          e.stopPropagation();
          App.togglePrintHubPage(idx, e);
        });
        viewport.appendChild(overlay);

        slide.appendChild(viewport);
        track.appendChild(slide);

        if (filmstrip) {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = `ph-thumb-pill ${idx === (App.printHubCurrentIndex || 0) ? 'is-active' : ''} ${isSelected ? 'is-selected' : 'is-unselected'}`;
          pill.id = `ph-thumb-${idx}`;
          pill.innerHTML = `<span>Folha ${idx + 1}</span><span>·</span><span>${escapeHtml(info.short)}</span>`;
          pill.addEventListener('click', () => App.goToPrintHubPage(idx));
          filmstrip.appendChild(pill);
        }
      });

      if (!track._phProWheelBound) {
        track._phProWheelBound = true;
        track.addEventListener('wheel', (e) => {
          if (track.scrollWidth <= track.clientWidth + 4) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.shiftKey) {
            e.preventDefault();
            track.scrollLeft += e.deltaY * 1.4;
          }
        }, { passive: false });
      }

      if (!track._phProScrollBound) {
        track._phProScrollBound = true;
        let t = null;
        track.addEventListener('scroll', () => {
          clearTimeout(t);
          t = setTimeout(() => App.onPrintHubTrackScroll?.(), 40);
        }, { passive: true });
      }

      App.updatePrintHubStage?.();
      this.syncSummary();
    },

    syncSlideState(idx, isSelected) {
      const slide = document.getElementById(`ph-slide-${idx}`);
      if (slide) {
        slide.classList.toggle('is-selected', isSelected);
        slide.classList.toggle('is-unselected', !isSelected);
        const btn = slide.querySelector('.ph-slide-toggle-btn');
        if (btn) {
          btn.classList.toggle('btn-active', isSelected);
          btn.classList.toggle('btn-inactive', !isSelected);
          btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
          const lbl = btn.querySelector('.ph-toggle-lbl');
          if (lbl) lbl.textContent = isSelected ? 'Imprimir' : 'Retirada';
        }
        const vp = slide.querySelector('.ph-slide-viewport');
        if (vp) vp.title = isSelected ? 'Clique para retirar esta folha' : 'Clique para incluir esta folha';
      }
      const pill = document.getElementById(`ph-thumb-${idx}`);
      if (pill) {
        pill.classList.toggle('is-selected', isSelected);
        pill.classList.toggle('is-unselected', !isSelected);
      }
    },

    syncSummary() {
      const App = window.App;
      if (!App) return;
      const pages = this.getSourcePages();
      const total = pages.length;
      const count = App.printHubSelectedPages ? App.printHubSelectedPages.size : 0;

      const toggleAllBtn = document.getElementById('ph-btn-toggle-all');
      if (toggleAllBtn) {
        toggleAllBtn.classList.toggle('hidden', total <= 1);
        toggleAllBtn.textContent = (count === total) ? 'Desmarcar todas' : 'Selecionar todas';
      }

      const labelEl = document.getElementById('ph-action-label');
      if (labelEl) {
        if (count === 0) {
          labelEl.textContent = 'Selecione uma folha';
        } else if (total === 1) {
          labelEl.textContent = 'Imprimir folha';
        } else if (count === total) {
          labelEl.textContent = `Imprimir ${count} folhas`;
        } else {
          labelEl.textContent = `Imprimir ${count} de ${total} folhas`;
        }
      }

      const actionBtn = document.getElementById('ph-main-action-btn');
      if (actionBtn) {
        actionBtn.disabled = count === 0;
        actionBtn.style.opacity = '';
        actionBtn.style.cursor = '';
      }

      const exportBtn = document.getElementById('ph-btn-export');
      if (exportBtn) {
        exportBtn.disabled = count === 0;
        exportBtn.style.opacity = count === 0 ? '0.45' : '';
      }
    },

    attachToApp() {
      const App = window.App;
      if (!App) return false;
      this.upgradeShellDOM();

      if (!App.renderPrintHubPages?.__phProV2) {
        const fn = () => this.renderPages();
        fn.__phProV2 = true;
        App.renderPrintHubPages = fn;
      }

      if (!App.togglePrintHubPage?.__phProV2) {
        const fn = function (idx, event) {
          if (event) event.stopPropagation();
          if (!this.printHubSelectedPages) this.printHubSelectedPages = new Set();
          if (this.printHubSelectedPages.has(idx)) this.printHubSelectedPages.delete(idx);
          else this.printHubSelectedPages.add(idx);
          PrintHubPro.syncSlideState(idx, this.printHubSelectedPages.has(idx));
          PrintHubPro.syncSummary();
        };
        fn.__phProV2 = true;
        App.togglePrintHubPage = fn;
      }

      if (!App.selectAllPrintHubPages?.__phProV2) {
        const fn = function (selectAll) {
          const pages = PrintHubPro.getSourcePages();
          if (selectAll) this.printHubSelectedPages = new Set(pages.map((_, i) => i));
          else this.printHubSelectedPages = new Set();
          pages.forEach((_, idx) => PrintHubPro.syncSlideState(idx, this.printHubSelectedPages.has(idx)));
          PrintHubPro.syncSummary();
        };
        fn.__phProV2 = true;
        App.selectAllPrintHubPages = fn;
      }

      if (!App.updatePrintHubSummary?.__phProV2) {
        const fn = () => this.syncSummary();
        fn.__phProV2 = true;
        App.updatePrintHubSummary = fn;
      }

      if (!App.setPrintHubFormat?.__phProV2) {
        const fn = function (format) {
          this.printHubFormat = format || 'print';
          PrintHubPro.syncSummary();
        };
        fn.__phProV2 = true;
        App.setPrintHubFormat = fn;
      }

      if (!App.closePrintHub?.__phProV2) {
        const origClose = App.closePrintHub;
        const fn = function (...args) {
          PrintHubPro.closeExportMenu();
          return origClose ? origClose.apply(this, args) : undefined;
        };
        fn.__phProV2 = true;
        App.closePrintHub = fn;
      }

      return true;
    }
  };

  window.PrescriptPrintHubPro = PrintHubPro;

  function boot() {
    if (!PrintHubPro.attachToApp()) {
      setTimeout(boot, 120);
      return;
    }
    [700, 2200, 4800].forEach((ms) => setTimeout(() => PrintHubPro.attachToApp(), ms));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
