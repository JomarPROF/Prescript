'use strict';

(() => {
  const api = window.prescriptChrome;
  if (!api) return;

  const tabPrescript = document.getElementById('tab-prescript');
  const tabIds = document.getElementById('tab-ids');
  const idsBadge = document.getElementById('ids-ready-badge');
  const btnReload = document.getElementById('btn-reload');
  const bridgePill = document.getElementById('bridge-pill');
  const bridgeText = document.getElementById('bridge-text');
  const dragSpacer = document.getElementById('drag-spacer');
  const winMin = document.getElementById('win-min');
  const winMax = document.getElementById('win-max');
  const winMaxIcon = document.getElementById('win-max-icon');
  const winClose = document.getElementById('win-close');
  const layoutBtns = Array.from(document.querySelectorAll('.seg-btn[data-layout]'));

  function renderState(st) {
    if (!st) return;
    const isSplit = st.layout === 'split';
    const isDrawer = st.layout === 'drawer';

    tabPrescript.classList.toggle('is-active', st.activeTab === 'prescript' || isSplit || (isDrawer && !st.drawerOpen));
    tabIds.classList.toggle('is-active', st.activeTab === 'ids' && !isSplit && !isDrawer);
    tabIds.classList.toggle('is-secondary-visible', isSplit || (isDrawer && st.drawerOpen));

    tabPrescript.classList.toggle('is-loading', Boolean(st.prescriptLoading));
    tabIds.classList.toggle('is-loading', Boolean(st.idsLoading));

    for (const b of layoutBtns) {
      b.classList.toggle('is-active', b.dataset.layout === st.layout);
      b.setAttribute('aria-pressed', String(b.dataset.layout === st.layout));
    }

    if (st.exportSummary && st.exportSummary.medsCount > 0) {
      idsBadge.hidden = false;
      idsBadge.textContent = `${st.exportSummary.medsCount}`;
      bridgePill.classList.add('has-export');
      const firstName = (st.exportSummary.patientName || '').split(/\s+/)[0] || '';
      bridgeText.textContent = firstName ? `Pronta · ${firstName}` : 'Receita pronta';
    } else {
      idsBadge.hidden = true;
      bridgePill.classList.remove('has-export');
      bridgeText.textContent = 'Ponte ativa';
    }

    if (st.isMaximized) {
      winMax.title = 'Restaurar tamanho';
      winMaxIcon.innerHTML = '<rect x="3.5" y="2" width="6.5" height="6.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M2 4.2V9a1 1 0 0 0 1 1h4.8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>';
    } else {
      winMax.title = 'Maximizar';
      winMaxIcon.innerHTML = '<rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.25"/>';
    }
  }

  tabPrescript.addEventListener('click', () => api.selectTab('prescript'));
  tabIds.addEventListener('click', () => api.selectTab('ids'));
  btnReload.addEventListener('click', (e) => api.reloadActive(e.shiftKey ? 'ids' : 'active'));

  for (const b of layoutBtns) {
    b.addEventListener('click', () => api.setLayout(b.dataset.layout));
  }

  dragSpacer.addEventListener('dblclick', () => api.windowControl('toggle-maximize'));
  winMin.addEventListener('click', () => api.windowControl('minimize'));
  winMax.addEventListener('click', () => api.windowControl('toggle-maximize'));
  winClose.addEventListener('click', () => api.windowControl('close'));

  api.onStateChange(renderState);
  api.getState().then(renderState).catch(() => {});
})();
