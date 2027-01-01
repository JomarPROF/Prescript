/* ============================================================================
   IDS SAÚDE CONTENT BRIDGE — LEITURA SEGURA DE PACIENTE & COLAGEM DE EVOLUÇÃO
   Injetado exclusivamente em https://feira.voipy.com.br/* (all_frames: true).
   Painel flutuante minimalista monta apenas no top frame; captura/colagem opera
   tanto no documento principal quanto em iframes/framesets da mesma origem.
   ============================================================================ */
(() => {
  'use strict';

  const IS_TOP = window === window.top;
  let lastFocusedEditable = null;
  let currentExport = null;

  // Rastreia o último campo editável focado pelo médico em qualquer frame do IDS Saúde
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (isEditableField(el)) {
      lastFocusedEditable = el;
      if (!IS_TOP) {
        try { window.top.__prescriptLastIdsEditable = el; } catch (_) {}
      } else {
        window.__prescriptLastIdsEditable = el;
      }
    }
  }, true);

  function isEditableField(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.tagName === 'TEXTAREA') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 24) return false;
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
  }

  function collectAccessibleDocs(rootWin) {
    const docs = [];
    const visit = (win) => {
      try {
        if (!win || !win.document) return;
        docs.push(win.document);
        for (let i = 0; i < win.frames.length; i++) {
          visit(win.frames[i]);
        }
      } catch (_) {}
    };
    visit(rootWin);
    return docs;
  }

  function getSelectedTextAcrossDocs(docs) {
    for (const doc of docs) {
      try {
        const sel = doc.defaultView?.getSelection?.()?.toString?.() || '';
        if (sel.trim().length >= 4) return sel.trim();
      } catch (_) {}
    }
    return '';
  }

  function cleanName(raw) {
    let s = String(raw || '').trim();
    s = s.replace(/^\d+\s*[-–—]\s*/, '').trim();
    s = s.replace(/\s*(?:[-–—|•]|(?:cns|cpf|rg|idade|nasc|prontu[aá]rio|sexo)\s*[:\-]?).*$/i, '').trim();
    s = s.replace(/[^\p{L}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length < 4 || s.length > 90 || /\d/.test(s)) return '';
    if (/^(?:dr|dra|dr\(a\)|caps|ubs|hospital|secretaria|prefeitura|ids|sistema|paciente|nome|usu[aá]rio|evolu[cç][aã]o)$/i.test(s)) return '';
    return s;
  }

  function extractFromIdsDom() {
    const docs = collectAccessibleDocs(window.top);
    const selectedText = getSelectedTextAcrossDocs(docs);

    let patientName = '';
    let cns = '';
    let cidCode = '';
    let bestTextareaText = '';
    let bestTextareaScore = 0;

    for (const doc of docs) {
      // 1. Campos de input/select/label rotulados para Paciente, CNS e CID
      const inputs = doc.querySelectorAll('input[type="text"], input:not([type]), textarea');
      for (const inp of inputs) {
        if (!isVisible(inp)) continue;
        const val = String(inp.value || '').trim();
        if (!val) continue;
        const meta = [
          inp.id, inp.name, inp.placeholder, inp.getAttribute('aria-label'),
          inp.closest('label')?.textContent,
          inp.closest('td')?.previousElementSibling?.textContent,
          inp.previousElementSibling?.textContent
        ].filter(Boolean).join(' ').toLowerCase();

        if (!patientName && /(?:paciente|nome|usu[aá]rio|cidadao|cidad[aã]o)/i.test(meta) && !/(?:m[aã]e|pai|m[eé]dico|profissional|unidade|login|usu[aá]rio\s+do\s+sistema)/i.test(meta)) {
          const c = cleanName(val);
          if (c) patientName = c;
        }
        if (!cns && /(?:cns|cart[aã]o|sus)/i.test(meta)) {
          const digits = val.replace(/\D/g, '');
          if (digits.length === 15 && /^[12789]/.test(digits)) cns = digits;
        }
        if (!cidCode && /\bcid\b/i.test(meta)) {
          const m = val.match(/\b([A-Z]\d{2}(?:\.\d)?)\b/i);
          if (m) cidCode = m[1].toUpperCase();
        }
        if (inp.tagName === 'TEXTAREA' && val.length >= 12) {
          const rect = inp.getBoundingClientRect();
          let score = rect.width * rect.height + val.length * 40;
          if (/(?:evolu|conduta|prescri|receit|medic|hist)/i.test(meta)) score += 100000;
          if (inp === window.__prescriptLastIdsEditable) score += 250000;
          if (score > bestTextareaScore) {
            bestTextareaScore = score;
            bestTextareaText = val;
          }
        }
      }

      // 2. Fallback: células de tabela / cabeçalho do prontuário no IDSSaude.dll (ex.: "Paciente: MARIA SILVA")
      if (!patientName || !cns || !cidCode) {
        const bodyText = String(doc.body?.innerText || '').slice(0, 14000);
        if (!patientName) {
          const pm = bodyText.match(/(?:^|\n)\s*(?:paciente|nome\s+do\s+paciente|usu[aá]ri[oa])\s*[:\-]\s*([^\n]{4,90})/i);
          if (pm) {
            const c = cleanName(pm[1]);
            if (c) patientName = c;
          }
        }
        if (!cns) {
          const cm = bodyText.match(/(?:cns|cart[aã]o\s+(?:nacional|sus))\s*[:\-]?\s*([12789][\d\s.-]{13,20})/i);
          if (cm) {
            const d = cm[1].replace(/\D/g, '');
            if (d.length === 15) cns = d;
          }
        }
        if (!cidCode) {
          const cidM = bodyText.match(/\bcid(?:-?10)?\s*[:\-]?\s*([A-Z]\d{2}(?:\.\d)?)\b/i);
          if (cidM) cidCode = cidM[1].toUpperCase();
        }
      }
    }

    return {
      patientName,
      cns,
      cidCode,
      medsText: selectedText || '',
      evolutionText: selectedText || bestTextareaText || ''
    };
  }

  function findBestTargetEditable() {
    const remembered = window.__prescriptLastIdsEditable || lastFocusedEditable;
    if (remembered && remembered.isConnected && isEditableField(remembered) && isVisible(remembered)) {
      return remembered;
    }

    const docs = collectAccessibleDocs(window.top);
    let best = null;
    let bestScore = 0;

    for (const doc of docs) {
      const fields = doc.querySelectorAll('textarea, [contenteditable="true"]');
      for (const el of fields) {
        if (!isEditableField(el) || !isVisible(el)) continue;
        const rect = el.getBoundingClientRect();
        const meta = [
          el.id, el.name, el.placeholder, el.getAttribute('aria-label'),
          el.closest('td')?.previousElementSibling?.textContent
        ].filter(Boolean).join(' ').toLowerCase();
        let score = rect.width * rect.height;
        if (/(?:evolu|conduta|prescri|descricao|descri[cç][aã]o|observa|prontu|atend)/i.test(meta)) score += 120000;
        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }
    }
    return best;
  }

  function insertTextIntoField(el, text) {
    if (!el || !text) return false;
    try {
      el.focus();
      if (el.tagName === 'TEXTAREA') {
        const cur = el.value || '';
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : cur.length;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : cur.length;
        const needsLead = start > 0 && !cur.slice(0, start).endsWith('\n\n') && cur.slice(0, start).trim().length > 0;
        const prefix = needsLead ? (cur.slice(0, start).endsWith('\n') ? '\n' : '\n\n') : '';
        const nextVal = cur.slice(0, start) + prefix + text + cur.slice(end);
        el.value = nextVal;
        const caret = start + prefix.length + text.length;
        try { el.setSelectionRange(caret, caret); } catch (_) {}
      } else if (el.isContentEditable) {
        const cur = el.innerText || '';
        el.innerText = cur.trim() ? `${cur.trimEnd()}\n\n${text}` : text;
      }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.classList.add('prescript-ids-flash-ok');
      setTimeout(() => el.classList.remove('prescript-ids-flash-ok'), 900);
      return true;
    } catch (_) {
      return false;
    }
  }

  // Somente o top frame monta o widget flutuante minimalista
  if (!IS_TOP) return;

  function showWidgetToast(msg, tone = 'info') {
    const old = document.getElementById('prescript-ids-mini-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = 'prescript-ids-mini-toast';
    t.className = `prescript-ids-toast is-${tone}`;
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => {
      t.classList.add('is-out');
      setTimeout(() => t.remove(), 220);
    }, 3400);
  }

  function updatePasteButtonUI() {
    const pasteBtn = document.getElementById('pids-btn-paste');
    const pasteLabel = document.getElementById('pids-paste-label');
    const dot = document.getElementById('pids-live-dot');
    const clearBtn = document.getElementById('pids-btn-clear');
    if (!pasteBtn || !pasteLabel) return;

    if (currentExport && currentExport.pepText) {
      const shortName = currentExport.patientName
        ? currentExport.patientName.split(/\s+/).slice(0, 2).join(' ')
        : 'Receita pronta';
      const badge = currentExport.medsCount > 0 ? ` (${currentExport.medsCount})` : '';
      pasteLabel.textContent = `Colar · ${shortName}${badge}`;
      pasteBtn.title = `Colar evolução de ${currentExport.patientName || 'paciente'} no campo de evolução do IDS Saúde`;
      pasteBtn.disabled = false;
      pasteBtn.classList.add('has-data');
      if (dot) dot.classList.add('is-ready');
      if (clearBtn) clearBtn.hidden = false;
    } else {
      pasteLabel.textContent = 'Colar evolução';
      pasteBtn.title = 'Nenhuma receita recente na memória do Prescript';
      pasteBtn.disabled = true;
      pasteBtn.classList.remove('has-data');
      if (dot) dot.classList.remove('is-ready');
      if (clearBtn) clearBtn.hidden = true;
    }
  }

  function mountFloatingDock() {
    if (document.getElementById('prescript-ids-dock')) return;
    const dock = document.createElement('aside');
    dock.id = 'prescript-ids-dock';
    dock.className = 'prescript-ids-dock';
    dock.setAttribute('aria-label', 'Ponte Prescript para IDS Saúde');

    const collapsedSaved = (() => {
      try { return sessionStorage.getItem('prescript_ids_dock_min') === '1'; } catch (_) { return false; }
    })();
    if (collapsedSaved) dock.classList.add('is-collapsed');

    dock.innerHTML = `
      <button type="button" class="pids-brand-pill" id="pids-btn-toggle" title="Expandir / recolher barra Prescript">
        <span class="pids-dot" id="pids-live-dot" aria-hidden="true"></span>
        <span class="pids-brand-txt">Px</span>
      </button>
      <div class="pids-actions">
        <button type="button" class="pids-btn pids-btn-send" id="pids-btn-send" title="Lê o paciente e texto/receita aberta no IDS Saúde e abre no Prescript">
          <span>Enviar p/ Prescript</span>
        </button>
        <button type="button" class="pids-btn pids-btn-paste" id="pids-btn-paste" disabled>
          <span id="pids-paste-label">Colar evolução</span>
        </button>
        <button type="button" class="pids-btn-icon" id="pids-btn-clear" title="Limpar memória da ponte (LGPD)" aria-label="Limpar memória" hidden>×</button>
      </div>
    `;
    document.body.appendChild(dock);

    dock.querySelector('#pids-btn-toggle')?.addEventListener('click', () => {
      const next = dock.classList.toggle('is-collapsed');
      try { sessionStorage.setItem('prescript_ids_dock_min', next ? '1' : '0'); } catch (_) {}
    });

    dock.querySelector('#pids-btn-send')?.addEventListener('click', async () => {
      const extracted = extractFromIdsDom();
      const res = await chrome.runtime.sendMessage({ type: 'SEND_IDS_TO_PRESCRIPT', payload: extracted }).catch(() => null);
      if (res && res.ok) {
        const info = extracted.patientName
          ? `Enviado "${extracted.patientName}" para o Prescript.`
          : 'Prescript aberto! Se selecionou uma evolução, ela será extraída automaticamente.';
        showWidgetToast(info, 'success');
      } else {
        showWidgetToast('Não foi possível comunicar com o Prescript.', 'warning');
      }
    });

    dock.querySelector('#pids-btn-paste')?.addEventListener('click', async () => {
      const fresh = await chrome.runtime.sendMessage({ type: 'GET_PRESCRIPT_EXPORT' }).catch(() => null);
      const data = fresh?.payload || currentExport;
      if (!data || !data.pepText) {
        currentExport = null;
        updatePasteButtonUI();
        showWidgetToast('Nenhuma prescrição pronta na memória do Prescript.', 'warning');
        return;
      }

      const target = findBestTargetEditable();
      if (target && insertTextIntoField(target, data.pepText)) {
        showWidgetToast(`Evolução inserida (${data.medsCount || 1} item/ns).`, 'success');
        return;
      }

      try {
        await navigator.clipboard.writeText(data.pepText);
        showWidgetToast('Copiado! Clique no campo de evolução do IDS e pressione Ctrl+V.', 'info');
      } catch (_) {
        showWidgetToast('Abra o campo de evolução do IDS Saúde antes de colar.', 'warning');
      }
    });

    dock.querySelector('#pids-btn-clear')?.addEventListener('click', async () => {
      await chrome.runtime.sendMessage({ type: 'CLEAR_BRIDGE_MEMORY' }).catch(() => {});
      currentExport = null;
      updatePasteButtonUI();
      showWidgetToast('Memória da ponte limpa (LGPD).', 'info');
    });

    updatePasteButtonUI();
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'PRESCRIPT_EXPORT_UPDATED') {
      currentExport = msg.payload || null;
      updatePasteButtonUI();
    }
  });

  function refreshExportState() {
    chrome.runtime.sendMessage({ type: 'GET_PRESCRIPT_EXPORT' })
      .then((res) => {
        currentExport = res?.payload || null;
        updatePasteButtonUI();
      })
      .catch(() => {});
  }

  mountFloatingDock();
  refreshExportState();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshExportState();
  });
})();
