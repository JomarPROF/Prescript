'use strict';

async function syncStatus() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_BRIDGE_STATUS' }).catch(() => null);
  const dot = document.getElementById('pop-dot');
  const txt = document.getElementById('pop-status-text');
  if (!dot || !txt) return;

  if (res && res.hasExport && res.exportMeta) {
    dot.classList.add('is-ready');
    const name = res.exportMeta.patientName || 'Paciente';
    const count = res.exportMeta.medsCount || 0;
    txt.textContent = `Pronta p/ colar: ${name} (${count} ${count === 1 ? 'item' : 'itens'})`;
  } else {
    dot.classList.remove('is-ready');
    txt.textContent = 'Ponte ativa · nenhuma receita em memória';
  }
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
