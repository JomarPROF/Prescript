'use strict';

async function syncStatus() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_BRIDGE_STATUS' }).catch(() => null);
  const dot = document.getElementById('pop-dot');
  const txt = document.getElementById('pop-status-text');
  if (!dot || !txt) return;

  if (res && res.hasExport && res.exportMeta) {
    dot.classList.add('is-ready');
    const count = res.exportMeta.medsCount || 0;
    txt.textContent = `Receita pronta p/ colar · ${count} ${count === 1 ? 'item' : 'itens'}`;
  } else {
    dot.classList.remove('is-ready');
    txt.textContent = 'Ponte ativa · nenhuma receita em memória';
  }
}

async function syncShortcutLabels() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_IDS_SHORTCUT' }).catch(() => null);
  const key = String(res?.key || 'S').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1) || 'S';
  const btnP = document.getElementById('btn-open-prescript');
  const btnI = document.getElementById('btn-open-ids');
  if (btnP) btnP.textContent = `Abrir Prescript (Alt+${key})`;
  if (btnI) btnI.textContent = `Abrir IDS Saúde (Alt+${key})`;
}

document.getElementById('btn-open-both-tabs')?.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'OPEN_PRESCRIPT_AND_IDS_TABS' }).catch(() => {});
  window.close();
});

document.getElementById('btn-split-both')?.addEventListener('click', async () => {
  const scr = window.screen || {};
  await chrome.runtime.sendMessage({
    type: 'SPLIT_IDS_WINDOWS',
    action: 'split',
    screen: {
      availLeft: Number.isFinite(scr.availLeft) ? scr.availLeft : 0,
      availTop: Number.isFinite(scr.availTop) ? scr.availTop : 0,
      availWidth: Number(scr.availWidth || 1366),
      availHeight: Number(scr.availHeight || 768)
    }
  }).catch(() => {});
  window.close();
});

document.getElementById('btn-open-prescript')?.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'FOCUS_PRESCRIPT_TAB' }).catch(() => {});
  window.close();
});

document.getElementById('btn-open-ids')?.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'FOCUS_IDS_TAB' }).catch(() => {});
  window.close();
});

document.getElementById('btn-clear-mem')?.addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'CLEAR_BRIDGE_MEMORY' }).catch(() => {});
  await syncStatus();
});

syncStatus();
syncShortcutLabels();
