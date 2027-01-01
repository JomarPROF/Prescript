/* ============================================================================
   IDS SAÚDE CONTENT BRIDGE (v1.2.0) — LEITURA UNIVERSAL DAS TELAS & COLAGEM
   Injetado exclusivamente em https://feira.voipy.com.br/* (all_frames: true).
   100% independente de classes CSS do framework (ExtJS / UniGUI / jQuery / iframe):
     1. Lê inputs desabilitados/somente-leitura + banners "CODIGO - NOME - DD/MM/AAAA"
     2. Localiza "Histórico de Atendimentos de Consultas" pelo título/conteúdo (em
        qualquer modal, div ou iframe — inclusive iframes isolados via postMessage)
     3. Extrai apenas o atendimento visível (Anamnese / Conduta / Prescrições)
     4. Lê C.N.S., CID e linha selecionada da fila de Usuários
     5. Cola a evolução pronta do Prescript em 1 clique no campo ativo.
   100% local (zero servidores externos, LGPD-safe).
   ============================================================================ */
(() => {
  'use strict';

  const IS_TOP = window === window.top;
  const VERSION = (typeof chrome !== 'undefined' && chrome.runtime?.getManifest?.().version) || '1.2.0';
  const FRAME_MSG_CH = 'prescript-ids-frame-collect-v1';

  let lastFocusedEditable = null;
  let currentExport = null;

  // Assinatura inequívoca do paciente no IDS Saúde (Prints 02, 03 e 04):
  // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000"
  // "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês"
  const IDS_PATIENT_BANNER_RE = /(?:^|[\s\n])(\d{2,12})\s*[-–—]\s*([A-ZÀ-Ýa-zà-ý][A-ZÀ-Ýa-zà-ý\s'.]{3,90}?)\s*[-–—]\s*(\d{2}\/\d{2}\/\d{4})(?:\s*[-–—]\s*(\d{3}\.?\d{3}\.?\d{3}-?\d{2}))?/;

  const MED_LINE_HINT_RE = /(?:\b\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG|MCG|µG|UG|G|UI|%|ML)\b|\b\d{1,2}\s*[-xX]\s*\d{1,2}\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b)/i;

  const NON_PATIENT_VALUES_RE = /^(?:dr|dra|dr\(a\)|caps|ubs|hospital|secretaria|prefeitura|ids|sistema|paciente|nome|usu[aá]rio|evolu[cç][aã]o|m[eé]dico|psiquiatra|enfermeir|psic[oó]log|assistente|consulta|relat[oó]rio|renova[cç][aã]o|atendimento|todas|nenhuma|eletivo|urg[eê]ncia|adulto|feminino|masculino|data|hor[aá]rio|per[ií]odo|situa[cç][aã]o|interna[cç][aã]o|fat|setor|digite\s+o\s+filtro)/i;

  const EXCLUDED_LABEL_RE = /(?:m[aã]e|pai|profissional|m[eé]dico|especialidade|unidade|un\.\s*sa[uú]de|setor|motivo|car[aá]ter|procedimento|conv[eê]nio|natureza|estratif|login|usu[aá]rio\s+do\s+sistema|respons[aá]vel\s+t[eé]cnico)/i;

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (isEditableField(el)) {
      lastFocusedEditable = el;
      try { window.top.__prescriptLastIdsEditable = el; } catch (_) {}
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

  function isVisible(el, minW = 8, minH = 8) {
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
    // Primeiro tenta o padrão inequívoco do IDS Saúde: "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000"
    const bannerM = s.match(IDS_PATIENT_BANNER_RE);
    if (bannerM && bannerM[2]) {
      s = bannerM[2].trim();
    } else {
      s = s.replace(/^\d{2,12}\s*[-–—]\s*/, '').trim();
      s = s.replace(/\s*(?:[-–—|•]|\b(?:cns|cpf|rg|idade|data\s+de\s+nasc(?:imento)?|dt\.?\s*nasc\.?|nasc\.?|prontu[aá]rio|sexo)\s*[:\-]|\b\d{2}\/\d{2}\/\d{4}\b).*$/i, '').trim();
    }
    s = s.replace(/[^\p{L}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (s.length < 4 || s.length > 90 || /\d/.test(s)) return '';
    // Exige ao menos 2 palavras para JAMAIS capturar rótulos de 1 palavra ("Data", "Todas", "Adulto")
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
        const safeId = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(el.id) : el.id;
        const lbl = el.ownerDocument.querySelector(`label[for="${safeId}"]`);
        if (lbl?.textContent) parts.push(lbl.textContent);
      } catch (_) {}
    }
    const xField = el.closest?.('.x-field, .x-form-item, .x-form-fieldcontainer, .form-group, .field');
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

  function readInputVal(inp) {
    if (!inp) return '';
    return String(inp.value || inp.getAttribute?.('value') || '').trim();
  }

  /* ──────────────────────────────────────────────────────────────────────────
     1. LOCALIZAÇÃO UNIVERSAL DO MODAL "HISTÓRICO DE ATENDIMENTOS DE CONSULTAS"
        Funciona sem depender de nenhuma classe CSS (.x-window, .modal, iframe...)
     ────────────────────────────────────────────────────────────────────────── */

  function findTopmostHistoryScope(docs) {
    let best = null;
    let bestScore = -1;

    for (const doc of docs) {
      if (!doc || !doc.body) continue;

      // 1a. Se o próprio documento (ex.: dentro de um iframe do modal) já é o Histórico
      const docBodyTxt = String(doc.body.innerText || doc.body.textContent || '');
      if (doc !== (window.top?.document || document) && /(?:hist[oó]rico\s+de\s+atendimentos|resumo\s+dos\s+atendimentos|queixas?\s+principais?|anamnese)/i.test(docBodyTxt)) {
        const sc = 80000 + (MED_LINE_HINT_RE.test(docBodyTxt) ? 30000 : 0);
        if (sc > bestScore) {
          bestScore = sc;
          best = doc.body;
        }
      }

      // 1b. Localiza pelo TEXTO visível do título "Histórico de Atendimentos" e sobe até o container real do modal!
      const titleEls = doc.querySelectorAll('div, span, header, h1, h2, h3, h4, td, th, label, p');
      for (const el of titleEls) {
        if (!isVisible(el, 80, 12)) continue;
        const t = String(el.textContent || '').trim();
        if (t.length < 18 || t.length > 70) continue;
        if (!/hist[oó]rico\s+de\s+atendimentos/i.test(t)) continue;

        // Sobe na árvore DOM até encontrar o container completo do modal (>= 480x260px)
        let cur = el.parentElement;
        while (cur && cur !== doc.body && cur !== doc.documentElement) {
          const r = cur.getBoundingClientRect();
          if (r.width >= 480 && r.height >= 260) {
            const cTxt = String(cur.innerText || cur.textContent || '');
            const hasContent = /(?:anamnese|conduta|profissional\s*:|queixas?\s+principais?|resumo\s+dos\s+atendimentos|todas\s+as\s+fats)/i.test(cTxt)
              || Boolean(cur.querySelector('iframe, frame'));
            if (hasContent) {
              const z = getZIndex(cur);
              const sc = 100000 + z * 50 + (MED_LINE_HINT_RE.test(cTxt) ? 25000 : 0);
              if (sc > bestScore) {
                bestScore = sc;
                best = cur;
              }
              break;
            }
          }
          cur = cur.parentElement;
        }
      }
    }

    return best;
  }

  /* ──────────────────────────────────────────────────────────────────────────
     2. EXTRAÇÃO DE PACIENTE, C.N.S. E CID (PRIORIDADE AO MAIOR Z-INDEX)
     ────────────────────────────────────────────────────────────────────────── */

  function extractPatientFromScope(scopeEl) {
    if (!scopeEl) return { patientName: '', cns: '', cidCode: '' };
    let bestBannerName = '';
    let bestBannerZ = -1;
    let labeledName = '';
    let labeledZ = -1;
    let cns = '';
    let cidCode = '';

    // 1. TODOS os inputs (inclusive disabled e readOnly — Usuário e C.N.S. são desabilitados no IDS!)
    const inputs = scopeEl.querySelectorAll('input, textarea');
    for (const inp of inputs) {
      if (!isVisible(inp, 10, 8)) continue;
      const val = readInputVal(inp);
      if (!val || /^digite\s+o\s+filtro/i.test(val)) continue;
      const z = getZIndex(inp);

      // 1a. Assinatura inequívoca "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000" (0% dependente de label!)
      const fromBanner = extractBannerName(val);
      if (fromBanner && z >= bestBannerZ) {
        bestBannerName = fromBanner;
        bestBannerZ = z;
      }

      const label = getFieldLabelText(inp);

      // 1b. Campo rotulado como Usuário / Paciente (nunca Mãe, Pai ou Profissional)
      if (/(?:^|\b)(?:usu[aá]ri[oa]|paciente|nome\s+do\s+(?:usu[aá]rio|paciente)|cidad[aã]o)\b/i.test(label) && !EXCLUDED_LABEL_RE.test(label)) {
        const c = cleanName(val);
        if (c && z >= labeledZ) {
          labeledName = c;
          labeledZ = z;
        }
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

    // 2. Banner de texto visível (ex.: Print 02 topo: "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês")
    if (!bestBannerName) {
      const els = scopeEl.querySelectorAll('div, span, label, td, b, strong, h1, h2, h3, h4, p');
      for (const el of els) {
        if (!isVisible(el, 30, 8)) continue;
        const txt = String(el.textContent || '').trim();
        if (txt.length < 18 || txt.length > 220) continue;
        const fromBanner = extractBannerName(txt);
        if (fromBanner) {
          const z = getZIndex(el);
          if (z >= bestBannerZ) {
            bestBannerName = fromBanner;
            bestBannerZ = z;
          }
        }
      }
    }

    return {
      patientName: bestBannerName || labeledName,
      cns,
      cidCode
    };
  }

  /* ──────────────────────────────────────────────────────────────────────────
     3. LEITURA DAS SEÇÕES CLÍNICAS DO ATENDIMENTO VISÍVEL (PRINT 03)
     ────────────────────────────────────────────────────────────────────────── */

  function extractClinicalSectionsFromAttendance(rawBlock) {
    const text = String(rawBlock || '').replace(/\r\n/g, '\n').trim();
    if (!text) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    let cidCode = '';
    const cidM = text.match(/\bcid(?:-?10)?[ \t]*[:\-]?[ \t]*([A-Z]\d{2}(?:\.\d)?)\b/i)
      || text.match(/(?:hip[oó]tese\s+diagn[oó]stica|diagn[oó]stico)[\s\S]{0,120}?\b([FG]\d{2}(?:\.\d)?)\b/i)
      || text.match(/\b([FG]\d{2}\.\d)\b/);
    if (cidM) cidCode = cidM[1].toUpperCase();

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

    const priorityKeys = ['prescricoes', 'conduta', 'anamnese', 'observacoes'];
    const collected = [];
    for (const k of priorityKeys) {
      if (sections[k] && sections[k].length > 0) collected.push(...sections[k]);
    }

    const finalLines = collected.length > 0
      ? collected
      : lines.filter((l) => !/^(?:profissional|especialidade|unidade\s+de\s+sa[uú]de|setor)\s*:/i.test(l));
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

    const chunks = clean
      .split(/(?=(?:^|\n)\s*Profissional\s*:)/i)
      .map((c) => c.trim())
      .filter((c) => c.length >= 20 && /profissional\s*:|anamnese|conduta|prescri/i.test(c));

    if (chunks.length <= 1) return chunks[0] || clean;

    const startIdx = scrollRatio > 0.08
      ? Math.min(chunks.length - 1, Math.floor(scrollRatio * chunks.length))
      : 0;

    const active = chunks[startIdx];
    if (MED_LINE_HINT_RE.test(active)) return active;
    if (startIdx === 0) {
      const firstWithMeds = chunks.find((c) => MED_LINE_HINT_RE.test(c));
      if (firstWithMeds) return firstWithMeds;
    }
    return active;
  }

  function extractAttendanceFromContainer(scopeEl) {
    if (!scopeEl) return { clinicalText: '', cidCode: '', medHintCount: 0 };

    // 1. Verifica iframes embutidos dentro do modal/escopo
    const subRoots = [];
    try {
      const iframes = scopeEl.querySelectorAll('iframe, frame');
      for (const fr of iframes) {
        if (!isVisible(fr, 140, 100)) continue;
        try {
          if (fr.contentDocument?.body) subRoots.push(fr.contentDocument.body);
        } catch (_) {}
      }
    } catch (_) {}

    let bestContainer = null;
    let bestScore = -1;
    const scopeRect = scopeEl.getBoundingClientRect ? scopeEl.getBoundingClientRect() : { left: 0, width: 1000 };

    const checkList = subRoots.length > 0
      ? subRoots
      : [scopeEl, ...Array.from(scopeEl.querySelectorAll('div, section, article, td, main'))];

    for (const el of checkList) {
      if (subRoots.length === 0 && el !== scopeEl && !isVisible(el, 180, 100)) continue;
      const txt = String(el.innerText || el.textContent || '');
      if (txt.length < 30) continue;
      const hasClinical = /(?:anamnese|conduta|prescri[cç][oõ]es?|queixas?\s+principais?|exame\s+f[ií]sico)/i.test(txt);
      if (!hasClinical) continue;

      const r = el.getBoundingClientRect ? el.getBoundingClientRect() : scopeRect;
      const includesLeftNav = /carregar\s+mais\s+25|resumo\s+dos\s+atendimentos|todas\s+as\s+fats/i.test(txt);
      const isRightSide = subRoots.length > 0 || (r.left >= scopeRect.left + scopeRect.width * 0.20);
      const isScrollable = el.scrollHeight > el.clientHeight + 10;

      let score = 10000;
      if (isRightSide) score += 20000;
      if (!includesLeftNav) score += 40000;
      if (isScrollable) score += 8000;
      if (MED_LINE_HINT_RE.test(txt)) score += 18000;
      score -= Math.min(9000, txt.length / 4);

      if (score > bestScore) {
        bestScore = score;
        bestContainer = el;
      }
    }

    if (!bestContainer) {
      const block = pickActiveAttendanceFromTimelineText(scopeEl.innerText || scopeEl.textContent || '', 0);
      return extractClinicalSectionsFromAttendance(block);
    }

    // 2. Se houver múltiplos cards DOM de atendimento no container, seleciona exatamente o visível no viewport
    const containerRect = bestContainer.getBoundingClientRect();
    const cardCandidates = Array.from(bestContainer.querySelectorAll('div, section, article, table, li')).filter((child) => {
      if (child === bestContainer || !isVisible(child, 160, 50)) return false;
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

    const maxScroll = Math.max(1, (bestContainer.scrollHeight || 0) - (bestContainer.clientHeight || 0));
    const scrollRatio = bestContainer.scrollTop ? Math.min(1, bestContainer.scrollTop / maxScroll) : 0;
    const rawTimeline = String(bestContainer.innerText || bestContainer.textContent || '');
    const activeBlock = pickActiveAttendanceFromTimelineText(rawTimeline, scrollRatio);
    return extractClinicalSectionsFromAttendance(activeBlock);
  }

  /* ──────────────────────────────────────────────────────────────────────────
     4. GRADE DE USUÁRIOS (PRINT 01 — LINHA SELECIONADA)
     ────────────────────────────────────────────────────────────────────────── */

  function extractSelectedRowPatientFromGrid(docs) {
    for (const doc of docs) {
      const selectedRows = doc.querySelectorAll('.x-grid-item-selected, .x-grid-row-selected, tr[aria-selected="true"], tr.selected, tr.active');
      for (const row of selectedRows) {
        if (!isVisible(row, 120, 14)) continue;
        const cells = Array.from(row.querySelectorAll('td, .x-grid-cell')).map((c) => String(c.innerText || c.textContent || '').trim());
        if (cells.length < 3) continue;

        const grid = row.closest('.x-grid, .x-panel, table');
        if (grid) {
          const headers = Array.from(grid.querySelectorAll('.x-column-header-text, th')).map((h) => String(h.innerText || h.textContent || '').trim());
          const nameColIdx = headers.findIndex((h) => /nome\s+do\s+usu[aá]rio|nome\s+do\s+paciente|^paciente$/i.test(h));
          if (nameColIdx >= 0 && cells[nameColIdx]) {
            const c = cleanName(cells[nameColIdx]);
            if (c) return c;
          }
        }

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
     5. ORQUESTRADOR SÍNCRONO + COLETA EM IFRAMES ISOLADOS (POSTMESSAGE)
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

    // PASSO 1 (Prints 03 e 04): Modal/Iframe "Histórico de Atendimentos de Consultas"
    const historyScope = findTopmostHistoryScope(docs);
    if (historyScope) {
      sourceScreen = 'ids_history_modal';
      const modalMeta = extractPatientFromScope(historyScope);
      if (modalMeta.patientName) patientName = modalMeta.patientName;
      if (modalMeta.cns) cns = modalMeta.cns;
      if (modalMeta.cidCode) cidCode = modalMeta.cidCode;

      if (!selectedText) {
        const att = extractAttendanceFromContainer(historyScope);
        if (att.clinicalText) historyText = att.clinicalText;
        if (!cidCode && att.cidCode) cidCode = att.cidCode;
        medHintCount = att.medHintCount;
      }
    }

    // PASSO 2 (Print 02 + fallback universal): todos os documentos acessíveis
    for (const doc of docs) {
      if (!doc.body) continue;
      const docMeta = extractPatientFromScope(doc.body);
      if (!patientName && docMeta.patientName) {
        patientName = docMeta.patientName;
        if (sourceScreen === 'ids_generic') sourceScreen = 'ids_consultation';
      }
      if (!cns && docMeta.cns) cns = docMeta.cns;
      if (!cidCode && docMeta.cidCode) cidCode = docMeta.cidCode;

      // Fallback universal de leitura de histórico mesmo se o cabeçalho do modal tiver texto diferente
      if (!historyText && !selectedText) {
        const bodyTxt = String(doc.body.innerText || '');
        if (/profissional\s*:/i.test(bodyTxt) && /(?:anamnese|conduta|prescri[cç][oõ]es?)/i.test(bodyTxt)) {
          const att = extractAttendanceFromContainer(doc.body);
          if (att.clinicalText && att.medHintCount > 0) {
            historyText = att.clinicalText;
            medHintCount = att.medHintCount;
            if (!cidCode && att.cidCode) cidCode = att.cidCode;
            if (sourceScreen === 'ids_generic') sourceScreen = 'ids_history_body';
          }
        }
      }

      // Textareas clínicas visíveis (quando não estamos lendo o Histórico)
      if (!historyText && !selectedText) {
        const areas = doc.querySelectorAll('textarea');
        for (const ta of areas) {
          if (!isVisible(ta, 60, 24)) continue;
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

    // PASSO 4: Fallback textual seguro (APENAS espaço horizontal [ \t]* após ":" — NUNCA cruza quebra de linha!)
    if (!patientName || !cns || !cidCode) {
      for (const doc of docs) {
        const bodyText = String(doc.body?.innerText || '').slice(0, 22000);
        if (!patientName) {
          const bName = extractBannerName(bodyText);
          if (bName) patientName = bName;
        }
        if (!patientName) {
          const pm = bodyText.match(/(?:^|\n)[ \t]*(?:paciente|nome\s+do\s+(?:paciente|usu[aá]rio)|usu[aá]ri[oa])[ \t]*[:\-][ \t]*([^\n]{5,100})/i);
          if (pm) {
            const c = cleanName(pm[1]);
            if (c) patientName = c;
          }
        }
        if (!cns) {
          const cm = bodyText.match(/(?:c\.?n\.?s\.?|cart[aã]o\s+(?:nacional|sus))[ \t]*[:\-]?[ \t]*([12789][\d .\-]{13,20})/i);
          if (cm) {
            const d = cm[1].replace(/\D/g, '');
            if (d.length === 15) cns = d;
          }
        }
        if (!cidCode) {
          const cidM = bodyText.match(/\bcid(?:-?10)?[ \t]*[:\-]?[ \t]*([A-Z]\d{2}(?:\.\d)?)\b/i);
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

  // Coleta assíncrona adicional em iframes isolados/sandboxed via postMessage (zero permissões extras)
  async function extractAcrossAllFrames() {
    const base = extractFromIdsDom(window.top);
    // Se já encontrou nome + medicações na mesma origem, retorna instantaneamente!
    if (base.patientName && base.medHintCount > 0) return base;

    const reqId = 'f_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const replies = [];

    return new Promise((resolve) => {
      const onMsg = (ev) => {
        const d = ev.data;
        if (!d || d.channel !== FRAME_MSG_CH || d.type !== 'RES' || d.reqId !== reqId) return;
        if (d.payload) replies.push(d.payload);
      };
      window.addEventListener('message', onMsg);

      // Dispara pedido para todos os iframes filhos visíveis
      const fanOut = (win) => {
        try {
          for (let i = 0; i < win.frames.length; i++) {
            try { win.frames[i].postMessage({ channel: FRAME_MSG_CH, type: 'REQ', reqId }, '*'); } catch (_) {}
          }
        } catch (_) {}
      };
      fanOut(window.top);

      setTimeout(() => {
        window.removeEventListener('message', onMsg);
        const merged = { ...base };
        for (const r of replies) {
          if (!merged.patientName && r.patientName) merged.patientName = r.patientName;
          if (!merged.cns && r.cns) merged.cns = r.cns;
          if (!merged.cidCode && r.cidCode) merged.cidCode = r.cidCode;
          if ((r.medHintCount || 0) > (merged.medHintCount || 0) && r.evolutionText) {
            merged.evolutionText = r.evolutionText;
            merged.medHintCount = r.medHintCount;
            merged.sourceScreen = r.sourceScreen || merged.sourceScreen;
          } else if (!merged.evolutionText && r.evolutionText) {
            merged.evolutionText = r.evolutionText;
            merged.medHintCount = r.medHintCount || 0;
          }
        }
        resolve(merged);
      }, 120);
    });
  }

  // Frames filhos respondem a pedidos do top frame e encaminham para sub-iframes aninhados
  if (!IS_TOP) {
    window.addEventListener('message', (ev) => {
      const d = ev.data;
      if (!d || d.channel !== FRAME_MSG_CH || d.type !== 'REQ' || !d.reqId) return;
      try {
        const local = extractFromIdsDom(window);
        window.top.postMessage({ channel: FRAME_MSG_CH, type: 'RES', reqId: d.reqId, payload: local }, '*');
      } catch (_) {}
      try {
        for (let i = 0; i < window.frames.length; i++) {
          try { window.frames[i].postMessage(d, '*'); } catch (_) {}
        }
      } catch (_) {}
    });
  }

  function findBestTargetEditable() {
    const remembered = (() => { try { return window.top.__prescriptLastIdsEditable; } catch (_) { return null; } })() || lastFocusedEditable;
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

  window.__PrescriptIdsDomExtractor = {
    VERSION,
    extractFromIdsDom,
    extractAcrossAllFrames,
    extractBannerName,
    extractClinicalSectionsFromAttendance,
    pickActiveAttendanceFromTimelineText,
    cleanName
  };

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
    }, 3800);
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
      <button type="button" class="pids-brand-pill" id="pids-btn-toggle" title="Prescript ↔ IDS Saúde v${VERSION} (clique para expandir/recolher)">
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
      const extracted = await extractAcrossAllFrames();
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
