/* ============================================================================
   IDS SAÚDE CONTENT BRIDGE (v1.1.0) — LEITURA INTELIGENTE DAS TELAS & COLAGEM
   Injetado exclusivamente em https://feira.voipy.com.br/* (all_frames: true).
   Compatível com as 4 telas reais do IDSSaude.dll (Delphi UniGUI / ExtJS):
     1. Fila de Usuários (Atendimento de Consultas -> linha selecionada)
     2. Tela de Consulta (cabeçalho/Usuário + C.N.S. + CID + abas clínicas)
     3. Modal "Histórico de Atendimentos de Consultas" (leitura direta da
        Anamnese / Conduta / Prescrições do atendimento visível + Usuário)
     4. Colagem da evolução pronta do Prescript em 1 clique no campo ativo.
   100% local (zero servidores externos, LGPD-safe).
   ============================================================================ */
(() => {
  'use strict';

  const IS_TOP = window === window.top;
  let lastFocusedEditable = null;
  let currentExport = null;

  // Assinatura exata do paciente no IDS Saúde:
  // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000"
  // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês"
  const IDS_PATIENT_BANNER_RE = /(?:^|[\s\n])(\d{2,12})\s*[-–—]\s*([A-ZÀ-Ýa-zà-ý][A-ZÀ-Ýa-zà-ý\s'.]{3,90}?)\s*[-–—]\s*(\d{2}\/\d{2}\/\d{4})(?:\s*[-–—]\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}))?/;

  const MED_LINE_HINT_RE = /(?:\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG|MCG|µG|UG|G|UI|%|ML)\b|\b\d{1,2}\s*[-xX]\s*\d{1,2}\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b)/i;

  const NON_PATIENT_VALUES_RE = /^(?:dr|dra|dr\(a\)|caps|ubs|hospital|secretaria|prefeitura|ids|sistema|paciente|nome|usu[aá]rio|evolu[cç][aã]o|m[eé]dico|psiquiatra|enfermeir|psic[oó]log|assistente|consulta|relat[oó]rio|renova[cç][aã]o|atendimento|todas|nenhuma|eletivo|urg[eê]ncia|adulto|feminino|masculino|digite\s+o\s+filtro)/i;

  const EXCLUDED_LABEL_RE = /(?:m[aã]e|pai|profissional|m[eé]dico|especialidade|unidade|un\.\s*sa[uú]de|setor|motivo|car[aá]ter|procedimento|conv[eê]nio|natureza|estratif|login|usu[aá]rio\s+do\s+sistema|respons[aá]vel\s+t[eé]cnico)/i;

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

  function isInsideOwnWidget(el) {
    if (!el || !el.closest) return false;
    return Boolean(el.closest('#prescript-ids-dock, #prescript-ids-mini-toast'));
  }

  function isVisible(el, minW = 12, minH = 10) {
    if (!el || !el.getBoundingClientRect || isInsideOwnWidget(el)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < minW || rect.height < minH) return false;
    try {
      const view = el.ownerDocument?.defaultView || window;
      const st = view.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity || '1') <= 0.05) return false;
    } catch (_) {}
    return true;
  }

  function collectAccessibleDocs(rootWin) {
    const docs = [];
    const seen = new Set();
    const visitDoc = (doc) => {
      if (!doc || seen.has(doc)) return;
      seen.add(doc);
      docs.push(doc);
      try {
        const frames = doc.querySelectorAll('iframe, frame');
        for (const f of frames) {
          try {
            if (f.contentDocument) visitDoc(f.contentDocument);
          } catch (_) {}
        }
      } catch (_) {}
      try {
        const win = doc.defaultView;
        if (win && win.frames) {
          for (let i = 0; i < win.frames.length; i++) {
            try {
              if (win.frames[i]?.document) visitDoc(win.frames[i].document);
            } catch (_) {}
          }
        }
      } catch (_) {}
    };
    try {
      if (rootWin && rootWin.document) visitDoc(rootWin.document);
    } catch (_) {}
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
    if (!s) return '';
    // Primeiro tenta o padrão exato do IDS Saúde: "941287 - NOME DO PACIENTE - DD/MM/AAAA..."
    const bannerM = s.match(IDS_PATIENT_BANNER_RE);
    if (bannerM && bannerM[2]) {
      s = bannerM[2].trim();
    } else {
      s = s.replace(/^\d{2,12}\s*[-–—]\s*/, '').trim();
      s = s.replace(/\s*(?:[-–—|•]|\b(?:cns|cpf|rg|idade|data\s+de\s+nasc(?:imento)?|dt\.?\s*nasc\.?|nasc\.?|prontu[aá]rio|sexo)\s*[:\-]|\b\d{2}\/\d{2}\/\d{4}\b).*$/i, '').trim();
    }
    s = s.replace(/[^\p{L}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length < 4 || s.length > 90 || /\d/.test(s)) return '';
    // Exige ao menos 2 palavras para evitar capturar rótulos soltos ("Adulto", "Todas", "Consulta")
    if (s.split(/\s+/).length < 2) return '';
    if (NON_PATIENT_VALUES_RE.test(s)) return '';
    return s;
  }

  function extractBannerName(raw) {
    const m = String(raw || '').match(IDS_PATIENT_BANNER_RE);
    if (!m || !m[2]) return '';
    return cleanName(m[2]);
  }

  function getFieldLabelText(el) {
    if (!el || !el.ownerDocument) return '';
    const parts = [];
    if (el.id) {
      try {
        const lbl = el.ownerDocument.querySelector(`label[for="${CSS.escape ? CSS.escape(el.id) : el.id}"]`);
        if (lbl?.textContent) parts.push(lbl.textContent);
      } catch (_) {}
    }
    // Estrutura padrão ExtJS / Delphi UniGUI: .x-field / .x-form-item contém <label class="x-form-item-label">
    const xField = el.closest?.('.x-field, .x-form-item, .x-form-fieldcontainer');
    if (xField) {
      const xLbl = xField.querySelector('label, .x-form-item-label, .x-form-item-label-text, .x-form-item-label-inner');
      if (xLbl?.textContent) parts.push(xLbl.textContent);
    }
    const td = el.closest?.('td');
    if (td && td.previousElementSibling?.textContent) {
      parts.push(td.previousElementSibling.textContent);
    }
    if (el.previousElementSibling?.textContent) {
      parts.push(el.previousElementSibling.textContent);
    }
    if (el.getAttribute?.('aria-label')) parts.push(el.getAttribute('aria-label'));
    if (el.placeholder) parts.push(el.placeholder);
    if (el.name) parts.push(el.name);
    if (el.id) parts.push(el.id);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  function getZIndex(el) {
    let cur = el;
    let maxZ = 0;
    while (cur && cur.nodeType === 1) {
      try {
        const z = parseInt((cur.ownerDocument?.defaultView || window).getComputedStyle(cur).zIndex, 10);
        if (!isNaN(z) && z > maxZ) maxZ = z;
      } catch (_) {}
      cur = cur.parentElement;
    }
    return maxZ;
  }

  /* ──────────────────────────────────────────────────────────────────────────
     1. MODAL "HISTÓRICO DE ATENDIMENTOS DE CONSULTAS" (PRINTS 03 E 04)
     ────────────────────────────────────────────────────────────────────────── */

  function findTopmostHistoryModal(docs) {
    let best = null;
    let bestScore = -1;

    for (const doc of docs) {
      const candidates = doc.querySelectorAll('.x-window, [role="dialog"], .x-layer, .modal, [class*="window"], [class*="dialog"]');
      for (const el of candidates) {
        if (!isVisible(el, 260, 180)) continue;
        const txt = String(el.innerText || el.textContent || '');
        const hasTitle = /hist[oó]rico\s+de\s+atendimentos|resumo\s+dos\s+atendimentos/i.test(txt);
        if (!hasTitle) continue;
        const rect = el.getBoundingClientRect();
        const z = getZIndex(el);
        // Prefere janela modal mais alta (z-index) e mais específica (não o <body> inteiro)
        const areaPenalty = rect.width * rect.height > 3000000 ? -5000 : 0;
        const score = z * 100 + (/hist[oó]rico\s+de\s+atendimentos/i.test(txt) ? 50000 : 10000) + areaPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = el;
        }
      }
    }
    return best;
  }

  function extractPatientFromScope(scopeEl) {
    if (!scopeEl) return { patientName: '', cns: '', cidCode: '' };
    let patientName = '';
    let cns = '';
    let cidCode = '';

    // IMPORTANTE: NÃO ignorar inputs disabled/readOnly! No IDS Saúde, o campo "Usuário:" e o "C.N.S.:" são desabilitados!
    const inputs = scopeEl.querySelectorAll('input, textarea');
    for (const inp of inputs) {
      if (!isVisible(inp, 16, 10)) continue;
      const val = String(inp.value || inp.getAttribute('value') || '').trim();
      if (!val || /^digite\s+o\s+filtro/i.test(val)) continue;
      const label = getFieldLabelText(inp);

      // 1a. Assinatura inequívoca "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000"
      if (!patientName) {
        const fromBanner = extractBannerName(val);
        if (fromBanner) patientName = fromBanner;
      }

      // 1b. Campo rotulado como Usuário / Paciente (nunca Mãe, Pai ou Profissional)
      if (!patientName && /(?:^|\b)(?:usu[aá]ri[oa]|paciente|nome\s+do\s+(?:usu[aá]rio|paciente)|cidad[aã]o)\b/i.test(label) && !EXCLUDED_LABEL_RE.test(label)) {
        const c = cleanName(val);
        if (c) patientName = c;
      }

      // 1c. C.N.S. (aceita pontuação do IDS: "704.8075.6291.7744")
      if (!cns && /(?:c\.?n\.?s\.?|cart[aã]o\s+(?:nacional|sus))/i.test(label)) {
        const digits = val.replace(/\D/g, '');
        if (digits.length === 15 && /^[12789]/.test(digits)) cns = digits;
      }

      // 1d. CID
      if (!cidCode && /\bcid\b/i.test(label)) {
        const m = val.match(/\b([A-Z]\d{2}(?:\.\d)?)\b/i);
        if (m) cidCode = m[1].toUpperCase();
      }
    }

    // 2. Banner de texto visível no topo da consulta (Print 02):
    // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês"
    if (!patientName) {
      const textNodes = scopeEl.querySelectorAll('div, span, label, td, b, strong, h1, h2, h3, h4, p');
      for (const el of textNodes) {
        if (!isVisible(el, 40, 10)) continue;
        // Só folhas/elementos compactos (evita varrer containers gigantes)
        const txt = String(el.textContent || '').trim();
        if (txt.length < 18 || txt.length > 180) continue;
        const fromBanner = extractBannerName(txt);
        if (fromBanner) {
          patientName = fromBanner;
          break;
        }
      }
    }

    return { patientName, cns, cidCode };
  }

  function extractClinicalSectionsFromAttendance(rawBlock) {
    const text = String(rawBlock || '').replace(/\r\n/g, '\n').trim();
    if (!text) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    // Extrai CID-10 do atendimento se presente
    let cidCode = '';
    const cidM = text.match(/\bcid(?:-?10)?\s*[:\-]?\s*([A-Z]\d{2}(?:\.\d)?)\b/i)
      || text.match(/(?:hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico)[\s\S]{0,120}?\b([FG]\d{2}(?:\.\d)?)\b/i)
      || text.match(/\b([FG]\d{2}\.\d)\b/);
    if (cidM) cidCode = cidM[1].toUpperCase();

    // Separa por cabeçalhos reais do IDS Saúde (Print 03)
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const sections = {};
    let currentSection = '_head';
    const HEADING_MAP = [
      { key: 'prescricoes', re: /^(?:prescri[cç][oõ]es?(?:\s+de)?\s+medicamentos?|prescri[cç][aã]o\s+m[eé]dica|receitu[aá]rio|medicamentos?\s+prescritos?)\s*:?$/i },
      { key: 'conduta', re: /^(?:condutas?|plano\s+terap[eê]utico|orienta[cç][oõ]es?)\s*:?$/i },
      { key: 'anamnese', re: /^(?:anamnese(?:s)?(?:\/hda'?s?)?|evolu[cç][aã]o(?:\s+m[eé]dica|\s+cl[ií]nica)?|hda|hist[oó]ria\s+da\s+doen[cç]a)\s*:?$/i },
      { key: 'queixas', re: /^(?:queixas?\s+principais?|motivo\s+da\s+consulta)\s*:?$/i },
      { key: 'exame', re: /^(?:exame\s+f[ií]sico|exame\s+ps[ií]quico|sinais\s+vitais|triagem|antropometria)\s*:?$/i },
      { key: 'hipotese', re: /^(?:hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico|cid(?:-?10)?|avalia[cç][aã]o)\s*:?$/i },
      { key: 'observacoes', re: /^(?:observa[cç][oõ]es?)\s*:?$/i }
    ];

    for (const line of lines) {
      // Pula linhas puramente de metadados do cabeçalho do atendimento no IDS Saúde
      if (/^(?:profissional|especialidade|unidade\s+de\s+sa[uú]de(?:\s+de\s+atendimento)?|setor|sem\s+queixas\s+informadas|n[aã]o\s+informad[oa]|sem\s+informa[cç][aã]o)\s*[:.]?/i.test(line)) {
        continue;
      }
      const matchedHeading = HEADING_MAP.find((h) => h.re.test(line));
      if (matchedHeading) {
        currentSection = matchedHeading.key;
        if (!sections[currentSection]) sections[currentSection] = [];
        continue;
      }
      if (!sections[currentSection]) sections[currentSection] = [];
      sections[currentSection].push(line);
    }

    // Prioriza seções clínicas que contêm receitas no IDS Saúde (Print 03: Anamnese + Conduta + Prescrições)
    const priorityKeys = ['prescricoes', 'conduta', 'anamnese', 'observacoes'];
    const collected = [];
    for (const k of priorityKeys) {
      if (sections[k] && sections[k].length > 0) {
        collected.push(...sections[k]);
      }
    }

    // Fallback: se o texto não tinha os cabeçalhos acima, usa todas as linhas filtradas
    const finalLines = collected.length > 0 ? collected : lines.filter((l) => !/^(?:profissional|especialidade|unidade\s+de\s+sa[uú]de|setor)\s*:/i.test(l));
    const medHintCount = finalLines.filter((l) => MED_LINE_HINT_RE.test(l)).length;

    return {
      clinicalText: finalLines.join('\n').trim(),
      cidCode,
      medHintCount
    };
  }

  function pickActiveAttendanceFromTimelineText(fullText, scrollRatio = 0) {
    const clean = String(fullText || '').replace(/\r\n/g, '\n').trim();
    if (!clean) return '';

    // Divide em atendimentos individuais pela marca "Profissional:" (sempre presente no topo de cada card do IDS Saúde, Print 03)
    const chunks = clean
      .split(/(?=(?:^|\n)\s*Profissional\s*:)/i)
      .map((c) => c.trim())
      .filter((c) => c.length >= 20 && /profissional\s*:|anamnese|conduta|prescri/i.test(c));

    if (chunks.length <= 1) return chunks[0] || clean;

    // Se o usuário rolou a linha do tempo, estima qual bloco está visível; senão começa do primeiro (mais recente)
    const startIdx = scrollRatio > 0.08
      ? Math.min(chunks.length - 1, Math.floor(scrollRatio * chunks.length))
      : 0;

    // Prefere o bloco atualmente visível; se ele não tiver medicações e estivermos no topo, procura o mais recente com medicações
    const active = chunks[startIdx];
    if (MED_LINE_HINT_RE.test(active)) return active;
    if (startIdx === 0) {
      const firstWithMeds = chunks.find((c) => MED_LINE_HINT_RE.test(c));
      if (firstWithMeds) return firstWithMeds;
    }
    return active;
  }

  function extractAttendanceFromHistoryModal(modal) {
    if (!modal) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    // 1. Verifica se existe iframe embutido dentro do modal "Histórico de Atendimentos"
    const subDocs = [];
    try {
      const iframes = modal.querySelectorAll('iframe, frame');
      for (const fr of iframes) {
        if (!isVisible(fr, 180, 120)) continue;
        try {
          if (fr.contentDocument?.body) subDocs.push({ root: fr.contentDocument.body, scrollEl: fr.contentDocument.documentElement || fr.contentDocument.body });
        } catch (_) {}
      }
    } catch (_) {}

    // 2. Procura o painel direito da linha do tempo dentro do próprio modal ExtJS (exclui barra esquerda com FATs e árvore)
    let bestContainer = null;
    let bestScore = -1;
    const modalRect = modal.getBoundingClientRect();

    const checkCandidates = subDocs.length > 0
      ? subDocs.map((s) => s.root)
      : Array.from(modal.querySelectorAll('div, section, article, td'));

    for (const el of checkCandidates) {
      if (subDocs.length === 0 && !isVisible(el, 220, 140)) continue;
      const txt = String(el.innerText || el.textContent || '');
      if (txt.length < 30) continue;
      const hasClinical = /(?:anamnese|conduta|prescri[cç][oõ]es?|queixas?\s+principais?|exame\s+f[ií]sico)/i.test(txt);
      if (!hasClinical) continue;

      const r = el.getBoundingClientRect();
      // Penaliza se englobar o painel esquerdo ("Carregar mais 25" / "Resumo dos Atendimentos")
      const includesLeftNav = /carregar\s+mais\s+25|resumo\s+dos\s+atendimentos|todas\s+as\s+fats/i.test(txt);
      const isRightSide = subDocs.length > 0 || (r.left >= modalRect.left + modalRect.width * 0.22);
      const isScrollable = el.scrollHeight > el.clientHeight + 10;

      // Prefere o container mais específico do painel direito (menor área que ainda contém Anamnese/Profissional)
      let score = 10000;
      if (isRightSide) score += 20000;
      if (!includesLeftNav) score += 40000;
      if (isScrollable) score += 8000;
      if (MED_LINE_HINT_RE.test(txt)) score += 15000;
      score -= Math.min(9000, txt.length / 4);

      if (score > bestScore) {
        bestScore = score;
        bestContainer = el;
      }
    }

    if (!bestContainer) {
      // Último recurso dentro do modal: texto do próprio modal
      const block = pickActiveAttendanceFromTimelineText(modal.innerText || modal.textContent || '', 0);
      return extractClinicalSectionsFromAttendance(block);
    }

    // 3. Se houver múltiplos cards DOM de atendimento dentro do container, escolhe exatamente o que está visível no viewport!
    const containerRect = bestContainer.getBoundingClientRect();
    const cardCandidates = Array.from(bestContainer.querySelectorAll('div, section, article, table, li')).filter((child) => {
      if (child === bestContainer || !isVisible(child, 180, 60)) return false;
      const t = String(child.innerText || child.textContent || '');
      const profMatches = t.match(/profissional\s*:/gi);
      return profMatches && profMatches.length === 1 && /(?:anamnese|conduta|prescri|queixas)/i.test(t);
    });

    const topLevelCards = cardCandidates.filter((card) => !cardCandidates.some((other) => other !== card && other.contains(card)));
    if (topLevelCards.length > 1) {
      let bestCard = null;
      let bestOverlap = -1;
      for (const card of topLevelCards) {
        const cr = card.getBoundingClientRect();
        const overlap = Math.max(0, Math.min(cr.bottom, containerRect.bottom) - Math.max(cr.top, containerRect.top));
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          bestCard = card;
        }
      }
      if (bestCard) {
        return extractClinicalSectionsFromAttendance(bestCard.innerText || bestCard.textContent || '');
      }
    }

    // 4. Texto plano / container único: calcula scrollRatio e isola o atendimento em exibição
    const maxScroll = Math.max(1, (bestContainer.scrollHeight || 0) - (bestContainer.clientHeight || 0));
    const scrollRatio = bestContainer.scrollTop ? Math.min(1, bestContainer.scrollTop / maxScroll) : 0;
    const rawTimeline = String(bestContainer.innerText || bestContainer.textContent || '');
    const activeBlock = pickActiveAttendanceFromTimelineText(rawTimeline, scrollRatio);
    return extractClinicalSectionsFromAttendance(activeBlock);
  }

  /* ──────────────────────────────────────────────────────────────────────────
     2. GRADE DE USUÁRIOS (PRINT 01 — LINHA SELECIONADA EM "ATENDIMENTO")
     ────────────────────────────────────────────────────────────────────────── */

  function extractSelectedRowPatientFromGrid(docs) {
    for (const doc of docs) {
      const selectedRows = doc.querySelectorAll('.x-grid-item-selected, .x-grid-row-selected, tr[aria-selected="true"]');
      for (const row of selectedRows) {
        if (!isVisible(row, 120, 14)) continue;
        const cells = Array.from(row.querySelectorAll('td, .x-grid-cell')).map((c) => String(c.innerText || c.textContent || '').trim());
        if (cells.length < 3) continue;

        // Tenta mapear índice da coluna "Nome do Usuário" a partir do cabeçalho da grade ExtJS
        const grid = row.closest('.x-grid, .x-panel, table');
        if (grid) {
          const headers = Array.from(grid.querySelectorAll('.x-column-header-text, th')).map((h) => String(h.innerText || h.textContent || '').trim());
          const nameColIdx = headers.findIndex((h) => /nome\s+do\s+usu[aá]rio|nome\s+do\s+paciente|^paciente$/i.test(h));
          if (nameColIdx >= 0 && cells[nameColIdx]) {
            const c = cleanName(cells[nameColIdx]);
            if (c) return c;
          }
        }

        // Fallback estrutural (Print 01): célula imediatamente após o código numérico do Usuário (ex.: "941287" -> "GRACE DE JESUS NASCIMENTO")
        for (let i = 0; i < cells.length - 1; i++) {
          if (/^\d{4,12}$/.test(cells[i])) {
            const next = cleanName(cells[i + 1]);
            if (next) return next;
          }
        }
      }
    }
    return '';
  }

  /* ──────────────────────────────────────────────────────────────────────────
     3. ORQUESTRADOR COMPLETO DAS 4 TELAS DO IDS SAÚDE
     ────────────────────────────────────────────────────────────────────────── */

  function extractFromIdsDom(rootWin = window.top) {
    const docs = collectAccessibleDocs(rootWin);
    const selectedText = getSelectedTextAcrossDocs(docs);

    let patientName = '';
    let cns = '';
    let cidCode = '';
    let historyText = '';
    let bestTextareaText = '';
    let bestTextareaScore = 0;
    let sourceScreen = 'ids_generic';
    let medHintCount = 0;

    // PASSO 1 (Print 03 / 04): Modal "Histórico de Atendimentos de Consultas" tem prioridade máxima
    const historyModal = findTopmostHistoryModal(docs);
    if (historyModal) {
      sourceScreen = 'ids_history_modal';
      const modalMeta = extractPatientFromScope(historyModal);
      if (modalMeta.patientName) patientName = modalMeta.patientName;
      if (modalMeta.cns) cns = modalMeta.cns;
      if (modalMeta.cidCode) cidCode = modalMeta.cidCode;

      if (!selectedText) {
        const att = extractAttendanceFromHistoryModal(historyModal);
        if (att.clinicalText) historyText = att.clinicalText;
        if (!cidCode && att.cidCode) cidCode = att.cidCode;
        medHintCount = att.medHintCount;
      }
    }

    // PASSO 2 (Print 02): Tela de Consulta (também enriquece C.N.S. e CID mesmo com o modal de Histórico aberto por cima!)
    for (const doc of docs) {
      if (!doc.body) continue;
      const docMeta = extractPatientFromScope(doc.body);
      if (!patientName && docMeta.patientName) {
        patientName = docMeta.patientName;
        if (sourceScreen === 'ids_generic') sourceScreen = 'ids_consultation';
      }
      if (!cns && docMeta.cns) cns = docMeta.cns;
      if (!cidCode && docMeta.cidCode) cidCode = docMeta.cidCode;

      // Textareas clínicas visíveis (quando não estamos lendo o modal de Histórico)
      if (!historyText && !selectedText) {
        const areas = doc.querySelectorAll('textarea');
        for (const ta of areas) {
          if (!isVisible(ta, 60, 28)) continue;
          const val = String(ta.value || '').trim();
          if (val.length < 8) continue;
          const meta = getFieldLabelText(ta).toLowerCase();
          const rect = ta.getBoundingClientRect();
          let score = rect.width * rect.height + val.length * 40;
          if (/(?:anamnese|evolu|conduta|prescri|receit|medic|observa|hist)/i.test(meta)) score += 100000;
          if (MED_LINE_HINT_RE.test(val)) score += 160000;
          if (ta === window.__prescriptLastIdsEditable) score += 250000;
          if (score > bestTextareaScore) {
            bestTextareaScore = score;
            bestTextareaText = val;
          }
        }
      }
    }

    // PASSO 3 (Print 01): Grade de Usuários em Atendimento (linha selecionada)
    if (!patientName) {
      const fromGrid = extractSelectedRowPatientFromGrid(docs);
      if (fromGrid) {
        patientName = fromGrid;
        sourceScreen = 'ids_queue_grid';
      }
    }

    // PASSO 4: Fallback de texto (evitando explicitamente "Nome da Mãe:" e "Profissional:")
    if (!patientName || !cns || !cidCode) {
      for (const doc of docs) {
        const bodyText = String(doc.body?.innerText || '').slice(0, 18000);
        if (!patientName) {
          const bName = extractBannerName(bodyText);
          if (bName) patientName = bName;
        }
        if (!patientName) {
          const pm = bodyText.match(/(?:^|\n)\s*(?:paciente|nome\s+do\s+(?:paciente|usu[aá]rio)|usu[aá]ri[oa])\s*[:\-]\s*([^\n]{4,100})/i);
          if (pm) {
            const c = cleanName(pm[1]);
            if (c) patientName = c;
          }
        }
        if (!cns) {
          const cm = bodyText.match(/(?:c\.?n\.?s\.?|cart[aã]o\s+(?:nacional|sus))\s*[:\-]?\s*([12789][\d\s.-]{13,20})/i);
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

    const evolutionText = selectedText || historyText || bestTextareaText || '';
    if (!medHintCount && evolutionText) {
      medHintCount = evolutionText.split('\n').filter((l) => MED_LINE_HINT_RE.test(l)).length;
    }

    return {
      patientName,
      cns,
      cidCode,
      medsText: selectedText || '',
      evolutionText,
      sourceScreen,
      medHintCount,
      autoFillPrescription: true
    };
  }

  function findBestTargetEditable() {
    const remembered = window.__prescriptLastIdsEditable || lastFocusedEditable;
    if (remembered && remembered.isConnected && isEditableField(remembered) && isVisible(remembered, 40, 24)) {
      return remembered;
    }

    const docs = collectAccessibleDocs(window.top);
    let best = null;
    let bestScore = 0;

    for (const doc of docs) {
      const fields = doc.querySelectorAll('textarea, [contenteditable="true"]');
      for (const el of fields) {
        if (!isEditableField(el) || !isVisible(el, 40, 24)) continue;
        const rect = el.getBoundingClientRect();
        const meta = getFieldLabelText(el).toLowerCase();
        let score = rect.width * rect.height;
        if (/(?:anamnese|evolu|conduta|prescri|descricao|descri[cç][aã]o|observa|prontu|atend)/i.test(meta)) score += 120000;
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

  // Expõe extrator para testes automatizados locais (sem expor dados pessoais)
  window.__PrescriptIdsDomExtractor = {
    extractFromIdsDom,
    extractBannerName,
    extractClinicalSectionsFromAttendance,
    pickActiveAttendanceFromTimelineText,
    cleanName
  };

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
    }, 3600);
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
        <button type="button" class="pids-btn pids-btn-send" id="pids-btn-send" title="Lê automaticamente paciente e medicações do histórico/consulta na tela e preenche o Prescript em 1 clique">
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
      const extracted = extractFromIdsDom(window.top);
      if (!extracted.patientName && !extracted.evolutionText) {
        showWidgetToast('Abra um paciente ou o Histórico de Atendimentos antes de enviar.', 'warning');
        return;
      }
      const res = await chrome.runtime.sendMessage({ type: 'SEND_IDS_TO_PRESCRIPT', payload: extracted }).catch(() => null);
      if (res && res.ok) {
        const medsPart = extracted.medHintCount > 0
          ? ` · ${extracted.medHintCount} ${extracted.medHintCount === 1 ? 'medicação' : 'medicações'}`
          : '';
        const info = extracted.patientName
          ? `Enviado "${extracted.patientName}"${medsPart} para o Prescript.`
          : `Histórico enviado${medsPart} para o Prescript.`;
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

  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage?.addListener((msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'PRESCRIPT_EXPORT_UPDATED') {
        currentExport = msg.payload || null;
        updatePasteButtonUI();
      }
    });

    const refreshExportState = () => {
      chrome.runtime.sendMessage({ type: 'GET_PRESCRIPT_EXPORT' })
        .then((res) => {
          currentExport = res?.payload || null;
          updatePasteButtonUI();
        })
        .catch(() => {});
    };

    mountFloatingDock();
    refreshExportState();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshExportState();
    });
  }
})();
