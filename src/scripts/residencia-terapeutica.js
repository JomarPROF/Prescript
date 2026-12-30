/**
 * ============================================================================
 * PRESCRIPT — RESIDÊNCIAS TERAPÊUTICAS (RT 01 e RT 02 · CAPS III)
 * ----------------------------------------------------------------------------
 * MODELO DE DADOS (integrado ao Prontuário / App.db sem duplicar pacientes):
 * - Morador (vínculo ao paciente do Prontuário):
 *   { id, pacienteKey, nome, casa: 'RT 01'|'RT 02'|string, ordem: number }
 * - Item de Plano:
 *   {
 *     id, pacienteId, medicamentoId, nome, concentracao, apresentacao,
 *     tipo: 'psicotropica'|'clinica', tipoOrigem: 'auto'|'manual',
 *     posologia: { manha, tarde, noite, seNecessario },
 *     textoPosologia, embalagem, observacao,
 *     status: 'ativo'|'suspenso', motivoSuspensao,
 *     criadoPor, criadoEm, atualizadoPor, atualizadoEm
 *   }
 * - Impressão:
 *   { id, pacienteId, itens[], emitidaEm, emitidaPor, receitasGeradas }
 * - Histórico de Alterações:
 *   { id, pacienteId, autor, em, acao, detalhe }
 * ============================================================================
 */

(function (global) {
  'use strict';

  /* ---------------- AJUSTES (CONSTANTES NO TOPO) ---------------- */
  const LARGURA_LISTA = 304;
  const ALTURA_LINHA_LISTA = 48;
  const ALTURA_LINHA_PLANO = 52;
  const CICLO_RENOVACAO_DIAS = 30;
  const DIAS_ALERTA_RENOVACAO = 7;
  const AUTOCOLAPSAR_BARRA = true;
  const REGISTRAR_NO_PRONTUARIO = true;
  const INATIVIDADE_MIN = 5;
  const PRESETS_POSOLOGIA = ['1-0-0', '0-0-1', '1-0-1', '1-1-1', 'SOS'];
  const CASAS = ['RT 01', 'RT 02'];

  /**
   * Tabela de divisão automática por tipo de receita (Portaria SVS/MS 344/98).
   * Permanece null até ser configurada e validada por farmacêutico / RT da unidade.
   * Sem a tabela, NÃO divide automaticamente e exibe aviso discreto para controlados.
   */
  const TABELA_DIVISAO_RECEITAS = null;

  const STORAGE_KEY = 'prescript_rt_store_v2';
  const LEGACY_KEY = 'prescript_rt_regimens_v1';
  const LAST_RES_KEY = 'prescript_rt_last_resident_v2';

  // Bug #20 (LGPD): Lista inicial vazia — moradores devem vir do Firestore da unidade ou cadastro autorizado (nunca nomes pessoais hardcoded no bundle público).
  const DEFAULT_RESIDENTS = [];

  const EMBALAGENS = [
    'Uso contínuo', 'Caixa(s)', 'Frasco(s)', 'Frasco(s)-Ampola(s)', 'Ampola(s)',
    'Comprimido(s)', 'Cápsula(s)', 'Bisnaga(s)', 'Tubo(s)', 'Sachê(s)',
    'Envelope(s)', 'Cartela(s)', 'Frasco(s) Conta-Gotas'
  ];

  const PSY_KEYWORDS = [
    'HALOPERIDOL', 'RISPERIDONA', 'OLANZAPINA', 'QUETIAPINA', 'CLOZAPINA', 'CLORPROMAZINA',
    'LEVOMEPROMAZINA', 'ZUCLOPENTIXOL', 'ARIPIPRAZOL', 'AMISSULPRIDA', 'PALIPERIDONA',
    'CLONAZEPAM', 'DIAZEPAM', 'ALPRAZOLAM', 'LORAZEPAM', 'BROMAZEPAM', 'MIDAZOLAM', 'NITRAZEPAM',
    'ZOLPIDEM', 'ZOPICLONA', 'FLUNITRAZEPAM', 'CLOBAZAM',
    'LITIO', 'VALPROATO', 'ACIDO VALPROICO', 'DIVALPROATO', 'CARBAMAZEPINA', 'OXCARBAZEPINA',
    'LAMOTRIGINA', 'TOPIRAMATO', 'FENOBARBITAL', 'FENITOINA', 'PREGABALINA', 'GABAPENTINA',
    'FLUOXETINA', 'SERTRALINA', 'ESCITALOPRAM', 'CITALOPRAM', 'PAROXETINA', 'VENLAFAXINA',
    'DESVENLAFAXINA', 'DULOXETINA', 'MIRTAZAPINA', 'TRAZODONA', 'BUPROPIONA', 'AMITRIPTILINA',
    'NORTRIPTILINA', 'CLOMIPRAMINA', 'IMIPRAMINA', 'BIPERIDENO', 'PROMETAZINA', 'METILFENIDATO',
    'LISDEXANFETAMINA', 'DECANOATO'
  ];

  const ICO = {
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    print: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    more: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
    chevDown: '<svg class="rt-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    grip: '<svg width="12" height="14" viewBox="0 0 12 16" fill="currentColor"><circle cx="3" cy="3" r="1.2"/><circle cx="9" cy="3" r="1.2"/><circle cx="3" cy="8" r="1.2"/><circle cx="9" cy="8" r="1.2"/><circle cx="3" cy="13" r="1.2"/><circle cx="9" cy="13" r="1.2"/></svg>',
    pill: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>',
    back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    x: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
  };

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function norm(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  function toTitleCase(name) {
    const low = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
    return String(name || '').trim().split(/\s+/).map((w, i) => {
      const l = w.toLowerCase();
      return (i > 0 && low.has(l)) ? l : (l.charAt(0).toUpperCase() + l.slice(1));
    }).join(' ');
  }

  function initials(name) {
    const p = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return 'RT';
    return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[p.length - 1][0]).toUpperCase();
  }

  function parseMedParts(raw) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ');
    const m = clean.match(/^(.*?)(\s+\d[\d.,/\s]*(?:MG|MCG|G|ML|UI|U|%|MG\/ML|MCG\/ML).*)$/i);
    const base = (m ? m[1] : clean).trim().toLowerCase();
    const nome = base ? base.charAt(0).toUpperCase() + base.slice(1) : clean;
    const conc = m ? m[2].trim()
      .replace(/\bMG\/ML\b/gi, 'mg/mL').replace(/\bMCG\/ML\b/gi, 'mcg/mL')
      .replace(/\bMG\b/gi, 'mg').replace(/\bMCG\b/gi, 'mcg')
      .replace(/\bML\b/gi, 'mL').replace(/\bUI\b/gi, 'UI').replace(/\bG\b/gi, 'g') : '';
    return { nome, conc, full: conc ? `${nome} ${conc}` : nome };
  }

  function inferMedType(rawMed) {
    const n = norm(rawMed).toUpperCase();
    // 1. Consulta Manual de Medicamentos (lista de controle especial) se disponível
    if (global.PrescriptManual && PrescriptManual.dataset && Array.isArray(PrescriptManual.dataset.substancias)) {
      const match = PrescriptManual.dataset.substancias.find((s) => n.includes(norm(s.nome).toUpperCase()));
      if (match && match.flags && match.flags.controladoLista) return 'psicotropica';
    }
    // 2. Verifica Receita Azul / Psicotrópicos conhecidos
    if (global.App && typeof App.isReceitaAzul === 'function' && App.isReceitaAzul(rawMed)) return 'psicotropica';
    if (PSY_KEYWORDS.some((k) => n.includes(k))) return 'psicotropica';
    return 'clinica';
  }

  function isControlledMed(rawMed) {
    return inferMedType(rawMed) === 'psicotropica';
  }

  function fmtDateBr(isoOrDate) {
    if (!isoOrDate) return '';
    const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('pt-BR');
  }

  function fmtShortDate(iso) {
    const s = fmtDateBr(iso);
    return s ? s.slice(0, 5) : '';
  }

  function daysBetween(isoA, dateB) {
    const a = new Date(isoA);
    if (isNaN(a.getTime())) return null;
    return Math.floor((dateB.getTime() - a.getTime()) / 86400000);
  }

  function fmtDosePill(v) {
    const n = parseFloat(String(v ?? 0).replace(',', '.'));
    if (isNaN(n) || n <= 0) return '0';
    if (n === 0.25) return '¼';
    if (n === 0.5) return '½';
    if (n === 0.75) return '¾';
    return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
  }

  function buildPosologyText(rawMed, poso, obs) {
    const m = parseFloat(poso?.manha || 0) || 0;
    const t = parseFloat(poso?.tarde || 0) || 0;
    const n = parseFloat(poso?.noite || 0) || 0;
    const sn = Boolean(poso?.seNecessario);
    const custom = poso?.textoLivre ? String(poso.textoLivre).trim() : '';
    const obsClean = obs ? String(obs).trim() : '';
    const appendObs = (txt) => {
      if (!obsClean) return /[.!]$/.test(txt) ? txt : `${txt}.`;
      const base = txt.replace(/\.$/, '');
      if (base.toUpperCase().includes(obsClean.toUpperCase())) return `${base}.`;
      return `${base} — ${obsClean}.`;
    };

    // Bug #08: texto livre SEMPRE preserva a observação separada
    if (custom) {
      const base = /^uso:\s*/i.test(custom) ? custom : `Uso: ${custom}`;
      return appendObs(base);
    }

    // Bug #08: SOS sem quantidade explícita NUNCA fabrica "01 comprimido" (especialmente para gotas, solução ou injetável)
    if (sn && !m && !t && !n) {
      const medUp = String(rawMed || '').toUpperCase();
      const isInject = /\b(INJET[AÁ]VEL|AMPOLA|AMP|DECANOATO|DEPOT|IM|IV|EV|SC|SUBCUT[AÂ]NEA|INTRAVENOSA|INTRAMUSCULAR)\b/i.test(medUp);
      const base = isInject
        ? 'Uso: Administrar conforme dose e via prescritas, se necessário (pendente definição de dose)'
        : 'Uso: Utilizar conforme dose prescrita, se necessário (pendente definição de dose)';
      return appendObs(base);
    }

    if (global.App && typeof App.calcPoso === 'function') {
      const medUp = String(rawMed || '').toUpperCase();
      const type = typeof App.getMedType === 'function' ? App.getMedType(medUp) : 'PILL';
      let txt = App.calcPoso(m, t, n, medUp, type);
      if (sn && !/necess/i.test(txt)) txt = txt.replace(/\.$/, '') + ', se necessário.';
      return appendObs(txt);
    }
    const parts = [];
    if (m > 0) parts.push(`${fmtDosePill(m)} pela manhã`);
    if (t > 0) parts.push(`${fmtDosePill(t)} pela tarde`);
    if (n > 0) parts.push(`${fmtDosePill(n)} à noite`);
    let txt = parts.length ? `Uso: Utilizar ${parts.join(' e ')}` : 'Uso: Conforme orientação médica';
    if (sn && !/necess/i.test(txt)) txt += ', se necessário';
    return appendObs(txt);
  }

  function highlightMatch(text, query) {
    const safe = esc(text);
    const qN = norm(query);
    if (!qN) return safe;
    const lowerNoAcc = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const idx = lowerNoAcc.indexOf(qN);
    if (idx < 0) return safe;
    return `${esc(text.slice(0, idx))}<mark>${esc(text.slice(idx, idx + qN.length))}</mark>${esc(text.slice(idx + qN.length))}`;
  }

  const PrescriptRT = {
    active: false,
    mounted: false,
    store: null,
    houseFilter: 'ALL',
    onlyRenewal: false,
    searchQuery: '',
    batchMode: false,
    batchSelectedIds: new Set(),
    selectedResidentId: null,
    checkedPlanIds: new Set(),
    collapsedSections: new Set(['suspensas']),
    inlineOpen: false,
    editingItemId: null,
    inlineDraft: null,
    lastAddedId: null,
    lastUndoSnapshot: null,
    undoTimer: null,
    inactivityTimer: null,
    privacyLocked: false,
    sidebarWasExpanded: false,
    openPopoverEl: null,
    syncQueue: [],

    /* ---------------- Permissões (respeita perfis existentes) ---------------- */
    canPrescribe() {
      const role = global.App?.currentProfile?.role || 'medico';
      return role !== 'assistente';
    },

    currentAuthor() {
      const p = global.App?.currentProfile;
      if (!p) return 'Profissional local';
      return p.crm ? `${p.name} (${p.crm})` : (p.name || 'Profissional local');
    },

    /* ---------------- Persistência & Migração ---------------- */
    isProtectedLocalStorageMode() {
      if (global.PrescriptRealtimeSync?.isCloudActive?.()) return true;
      if (global.App && !global.App.isLoggedIn) return true;
      return false;
    },

    loadStore() {
      if (this.store) return this.store;
      let parsed = null;
      if (!this.isProtectedLocalStorageMode()) {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw) parsed = JSON.parse(raw);
        } catch {}
      }

      if (!parsed || !Array.isArray(parsed.moradores)) {
        parsed = {
          config: { cicloDias: CICLO_RENOVACAO_DIAS, casas: [...CASAS] },
          moradores: DEFAULT_RESIDENTS.map((r, i) => ({
            id: r.id,
            pacienteKey: r.nome.toUpperCase(),
            nome: r.nome,
            casa: r.casa,
            ordem: i
          })),
          planos: {},
          impressoes: {},
          historico: {}
        };

        // Migra dados da v1 caso já existam medicações salvas (apenas em modo local autenticado)
        if (!this.isProtectedLocalStorageMode()) {
          try {
            const legRaw = localStorage.getItem(LEGACY_KEY);
            if (legRaw) {
              const leg = JSON.parse(legRaw);
              for (const [resId, list] of Object.entries(leg || {})) {
                if (!Array.isArray(list)) continue;
                parsed.planos[resId] = list.map((m) => {
                  const parts = parseMedParts(m.med);
                  const pos = {
                    manha: parseFloat(m.m) || 0,
                    tarde: parseFloat(m.t) || 0,
                    noite: parseFloat(m.n) || 0,
                    seNecessario: false,
                    textoLivre: m.customPoso || ''
                  };
                  return {
                    id: m.id || ('rti_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
                    pacienteId: resId,
                    medicamentoId: String(m.med || '').toUpperCase(),
                    nome: parts.nome,
                    concentracao: parts.conc,
                    apresentacao: '',
                    tipo: m.category === 'psicotropica' ? 'psicotropica' : inferMedType(m.med),
                    tipoOrigem: 'auto',
                    posologia: pos,
                    textoPosologia: buildPosologyText(m.med, pos, m.obs || ''),
                    embalagem: m.usage || 'Uso contínuo',
                    observacao: m.obs || '',
                    status: 'ativo',
                    motivoSuspensao: '',
                    criadoPor: 'Migração local',
                    criadoEm: new Date().toISOString(),
                    atualizadoPor: 'Migração local',
                    atualizadoEm: new Date().toISOString()
                  };
                });
              }
            }
          } catch {}
        }
      }

      this.store = parsed;
      this.saveStore(false);
      this.updateSidebarBadge();
      return this.store;
    },

    applyRemoteStore(residenciasList) {
      const list = Array.isArray(residenciasList) ? residenciasList : [];
      const mainDoc = list.find((d) => d && d.id === 'store_main') || list.find((d) => d && Array.isArray(d.moradores)) || null;
      const perResDocs = list.filter((d) => d && d.id && d.id !== 'store_main' && d.resident && d.resident.id);

      if (mainDoc && Array.isArray(mainDoc.moradores)) {
        const merged = {
          config: mainDoc.config || { cicloDias: CICLO_RENOVACAO_DIAS, casas: [...CASAS] },
          moradores: Array.isArray(mainDoc.moradores) ? mainDoc.moradores.slice() : [],
          planos: { ...(mainDoc.planos || {}) },
          impressoes: { ...(mainDoc.impressoes || {}) },
          historico: { ...(mainDoc.historico || {}) }
        };
        // Mescla documentos granulares por morador (evita perda em edições concorrentes entre RT 01 e RT 02 — T06.3)
        perResDocs.forEach((doc) => {
          const rid = doc.resident.id;
          const idx = merged.moradores.findIndex((m) => m && m.id === rid);
          if (idx >= 0) {
            const curTs = Date.parse(merged.moradores[idx].atualizadoEm || 0) || 0;
            const docTs = Date.parse(doc.atualizadoEm || doc.resident.atualizadoEm || 0) || 0;
            if (docTs >= curTs) merged.moradores[idx] = { ...merged.moradores[idx], ...doc.resident };
          } else {
            merged.moradores.push(doc.resident);
          }
          if (Array.isArray(doc.plano)) merged.planos[rid] = doc.plano;
          if (Array.isArray(doc.impressoes)) merged.impressoes[rid] = doc.impressoes;
          if (Array.isArray(doc.historico)) merged.historico[rid] = doc.historico;
        });
        this.store = merged;
      } else if (perResDocs.length > 0) {
        const merged = {
          config: { cicloDias: CICLO_RENOVACAO_DIAS, casas: [...CASAS] },
          moradores: [],
          planos: {},
          impressoes: {},
          historico: {}
        };
        perResDocs.forEach((doc) => {
          const rid = doc.resident.id;
          merged.moradores.push(doc.resident);
          if (Array.isArray(doc.plano)) merged.planos[rid] = doc.plano;
          if (Array.isArray(doc.impressoes)) merged.impressoes[rid] = doc.impressoes;
          if (Array.isArray(doc.historico)) merged.historico[rid] = doc.historico;
        });
        this.store = merged;
      } else if (list.length === 0) {
        this.store = {
          config: { cicloDias: CICLO_RENOVACAO_DIAS, casas: [...CASAS] },
          moradores: DEFAULT_RESIDENTS.map((r, i) => ({
            id: r.id,
            pacienteKey: r.nome.toUpperCase(),
            nome: r.nome,
            casa: r.casa,
            ordem: i
          })),
          planos: {},
          impressoes: {},
          historico: {}
        };
      }
      if (this.selectedResidentId && !this.getActiveResidents().some((r) => r.id === this.selectedResidentId)) {
        this.selectedResidentId = this.getActiveResidents()[0]?.id || null;
      }
      this.updateSidebarBadge();
      // T06.3: usa propriedades/métodos reais (this.active, renderLeftList, renderRightPlan)
      if (this.active) {
        try {
          this.renderLeftList(false);
          this.renderRightPlan();
        } catch {}
      }
    },

    saveStore(queueSync = true, changedResidentId = null) {
      if (!this.store) return;
      if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
        if (queueSync) {
          // Salva documento granular do morador alterado (merge concorrente seguro) + resumo store_main
          const targetRid = changedResidentId || this.selectedResidentId;
          const resObj = targetRid ? (this.store.moradores || []).find((m) => m && m.id === targetRid) : null;
          if (resObj) {
            const nowIso = new Date().toISOString();
            resObj.atualizadoEm = nowIso;
            global.PrescriptRealtimeSync.saveResidencia({
              id: `res_${resObj.id}`,
              resident: resObj,
              plano: this.store.planos[resObj.id] || [],
              impressoes: this.store.impressoes[resObj.id] || [],
              historico: this.store.historico[resObj.id] || [],
              atualizadoEm: nowIso
            });
          }
          global.PrescriptRealtimeSync.saveResidencia({
            id: 'store_main',
            config: this.store.config,
            moradores: this.store.moradores,
            planos: this.store.planos,
            impressoes: this.store.impressoes,
            historico: this.store.historico
          });
        }
        this.updateSidebarBadge();
        return;
      }
      if (this.isProtectedLocalStorageMode()) {
        this.updateSidebarBadge();
        return;
      }
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.store)); } catch {}
      if (queueSync) {
        if (navigator.onLine === false) {
          this.syncQueue.push(Date.now());
        } else if (global.App && typeof App.syncToCloud === 'function') {
          try { App.syncToCloud(); } catch {}
        }
      }
      this.updateSidebarBadge();
    },

    getActiveResidents() {
      return (this.store?.moradores || []).filter((m) => m && m.status !== 'arquivado');
    },

    getCycleDays() {
      return Number(this.store?.config?.cicloDias) || CICLO_RENOVACAO_DIAS;
    },

    getHouses() {
      return (this.store?.config?.casas && this.store.config.casas.length) ? this.store.config.casas : CASAS;
    },

    getResident(id) {
      const list = this.getActiveResidents();
      return list.find((m) => m.id === id) || list[0] || null;
    },

    getPlan(residentId) {
      const list = this.store?.planos?.[residentId];
      return Array.isArray(list) ? list.filter((it) => it && it.status !== 'cancelado' && it.status !== 'arquivado') : [];
    },

    getAllPlanWithHistory(residentId) {
      const list = this.store?.planos?.[residentId];
      return Array.isArray(list) ? list : [];
    },

    getLastPrint(residentId) {
      const list = this.store?.impressoes?.[residentId];
      return (Array.isArray(list) && list.length) ? list[0] : null;
    },

    /* ---------------- Estado de Renovação & Pendências ---------------- */
    getResidentStatus(residentId) {
      const activeMeds = this.getPlan(residentId).filter((i) => i.status === 'ativo');
      if (!activeMeds.length) return { code: 'empty', label: 'Sem plano', pending: false, daysLeft: null };

      const last = this.getLastPrint(residentId);
      const cycle = this.getCycleDays();
      if (!last || !last.emitidaEm) {
        return { code: 'soon', label: 'A imprimir', pending: true, daysLeft: 0 };
      }
      const elapsed = daysBetween(last.emitidaEm, new Date());
      const daysLeft = cycle - (elapsed || 0);
      if (daysLeft < 0) return { code: 'overdue', label: 'Vencida', pending: true, daysLeft };
      if (daysLeft <= DIAS_ALERTA_RENOVACAO) return { code: 'soon', label: `Renovar em ${daysLeft} d`, pending: true, daysLeft };
      return { code: 'ok', label: 'Em dia', pending: false, daysLeft };
    },

    getPendingCount() {
      if (!this.store) this.loadStore();
      return this.getActiveResidents().filter((r) => this.getResidentStatus(r.id).pending).length;
    },

    getPrintedInCycleCount() {
      const cycle = this.getCycleDays();
      const now = new Date();
      return this.getActiveResidents().filter((r) => {
        const last = this.getLastPrint(r.id);
        if (!last?.emitidaEm) return false;
        const d = daysBetween(last.emitidaEm, now);
        return d !== null && d <= cycle;
      }).length;
    },

    updateSidebarBadge() {
      const pending = this.getPendingCount();
      if (global.PrescriptSidebarNav && typeof global.PrescriptSidebarNav.setBadge === 'function') {
        global.PrescriptSidebarNav.setBadge('nav-item-renewals', pending);
      } else {
        const pill = document.getElementById('renewals-sidebar-counter') || document.getElementById('rt-sidebar-counter');
        if (pill) {
          if (pending > 0) {
            pill.textContent = String(pending);
            pill.classList.remove('hidden');
          } else {
            pill.textContent = '0';
            pill.classList.add('hidden');
          }
        }
      }
    },

    /* ---------------- Diff desde a última receita impressa (inclui alterações de dose/posologia — T06.9) ---------------- */
    getChangesSinceLastPrint(residentId) {
      const last = this.getLastPrint(residentId);
      if (!last || !Array.isArray(last.itens)) return null;
      const posoSig = (it) => {
        if (!it) return '';
        if (it.posoSig) return String(it.posoSig);
        const p = it.posologia || {};
        return norm(`${p.manha || 0}-${p.tarde || 0}-${p.noite || 0}|${p.seNecessario ? 1 : 0}|${p.textoLivre || ''}|${it.textoPosologia || ''}`);
      };
      const prevKeys = new Map(last.itens.map((it) => [norm(`${it.nome} ${it.concentracao}`), it]));
      const currActive = this.getPlan(residentId).filter((i) => i.status === 'ativo');
      const currKeys = new Map(currActive.map((it) => [norm(`${it.nome} ${it.concentracao}`), it]));

      const added = [];
      const removed = [];
      const changed = [];
      for (const [k, it] of currKeys.entries()) {
        if (!prevKeys.has(k)) {
          added.push(`${it.nome}${it.concentracao ? ' ' + it.concentracao : ''}`);
        } else {
          const prevIt = prevKeys.get(k);
          if (prevIt && (prevIt.posoSig || prevIt.textoPosologia || prevIt.posologia)) {
            if (posoSig(prevIt) !== posoSig(it)) {
              changed.push(`${it.nome}${it.concentracao ? ' ' + it.concentracao : ''} (dose)`);
            }
          }
        }
      }
      for (const [k, it] of prevKeys.entries()) {
        if (!currKeys.has(k)) removed.push(`${it.nome}${it.concentracao ? ' ' + it.concentracao : ''}`);
      }
      if (!added.length && !removed.length && !changed.length) return null;
      return { dateShort: fmtShortDate(last.emitidaEm), added, removed, changed };
    },

    /* ---------------- Log de Alterações + Desfazer (6 s) ---------------- */
    recordAudit(residentId, acao, detalhe) {
      if (!this.store.historico[residentId]) this.store.historico[residentId] = [];
      this.store.historico[residentId].unshift({
        id: 'rth_' + Date.now(),
        pacienteId: residentId,
        autor: this.currentAuthor(),
        em: new Date().toISOString(),
        acao,
        detalhe
      });
      this.store.historico[residentId] = this.store.historico[residentId].slice(0, 80);
    },

    showToast(msg, allowUndo = false) {
      // LGPD: nunca expor nomes de pacientes nas notificações
      clearTimeout(this.undoTimer);
      const notify = global.PrescriptNotify || global.App?.showNotification;
      if (typeof notify === 'function') {
        notify(
          msg,
          'success',
          allowUndo
            ? {
                actionLabel: 'Desfazer',
                duration: 6000,
                onAction: () => {
                  if (this.lastUndoSnapshot) {
                    this.store.planos[this.lastUndoSnapshot.residentId] = this.lastUndoSnapshot.planCopy;
                    this.saveStore();
                    this.syncSelectionForResident(this.lastUndoSnapshot.residentId);
                    this.renderLeftList();
                    this.renderRightPlan();
                    this.lastUndoSnapshot = null;
                  }
                }
              }
            : { duration: 4000 }
        );
        if (allowUndo) {
          this.undoTimer = setTimeout(() => { this.lastUndoSnapshot = null; }, 6200);
        }
      }
    },

    captureUndo(residentId) {
      this.lastUndoSnapshot = {
        residentId,
        planCopy: JSON.parse(JSON.stringify(this.getPlan(residentId)))
      };
    },

    /* ---------------- Prontuário & Catálogo de Medicamentos ---------------- */
    getCatalogMeds() {
      if (!global.App || typeof App.getAllMeds !== 'function') return [];
      const out = [];
      for (const list of Object.values(App.getAllMeds() || {})) {
        for (const m of list || []) out.push(m);
      }
      return [...new Set(out)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    },

    getHouseFavorites(casa) {
      const freq = new Map();
      for (const r of this.getActiveResidents()) {
        if (casa && r.casa !== casa) continue;
        for (const it of this.getPlan(r.id)) {
          if (it.status !== 'ativo') continue;
          const label = it.concentracao ? `${it.nome} ${it.concentracao}` : it.nome;
          freq.set(label, (freq.get(label) || 0) + 1);
        }
      }
      return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
    },

    findProntuarioRecipes(resident) {
      if (!global.App?.db || !resident) return [];
      const target = norm(resident.nome);
      const collected = [];
      for (const [k, recs] of Object.entries(App.db)) {
        const cleanK = String(k || '')
          .replace(/\s*\(CNS[^)]*\)\s*$/i, '')
          .replace(/\s*\[PRONT\.[^\]]*\]\s*$/i, '')
          .trim();
        if ((norm(k) === target || norm(cleanK) === target) && Array.isArray(recs)) {
          recs.forEach((r) => {
            if (!r || r.status === 'cancelado' || r.status === 'cancelada' || r.status === 'arquivado') return;
            if (Array.isArray(r.items) && r.items.length > 0) collected.push(r);
          });
        }
      }
      return collected;
    },

    /* ---------------- Conversão para pipeline oficial A4 da Prescrição ---------------- */
    toAppItem(it) {
      const rawMed = (it.medicamentoId || `${it.nome} ${it.concentracao}`).trim().toUpperCase();
      let posoText = it.textoPosologia || buildPosologyText(rawMed, it.posologia, it.observacao);
      const obsClean = String(it.observacao || '').trim();
      if (obsClean && !posoText.toUpperCase().includes(obsClean.toUpperCase())) {
        posoText = posoText.replace(/\.$/, '') + ` — ${obsClean}.`;
      }
      const isSos = Boolean(it.posologia?.seNecessario);
      const isFree = Boolean(it.posologia?.textoLivre || (isSos && !it.posologia?.manha && !it.posologia?.tarde && !it.posologia?.noite));
      const type = (global.App && typeof App.getMedType === 'function') ? App.getMedType(rawMed) : 'PILL';
      return {
        med: rawMed,
        poso: posoText,
        usage: it.embalagem || 'Uso contínuo',
        data: isFree
          ? { type: 'CUSTOM_POSO', isCustomPoso: true, customPoso: posoText.replace(/^Uso:\s*/i, ''), sos: isSos, m: 0, t: 0, n: 0 }
          : { type, sos: isSos, m: it.posologia?.manha || 0, t: it.posologia?.tarde || 0, n: it.posologia?.noite || 0 }
      };
    },

    /* ---------------- Isolamento seguro do estado da Prescrição principal (T06.2) ---------------- */
    captureMainAppState() {
      const patInput = document.getElementById('patient-name');
      const obsInput = document.getElementById('obs-input') || global.App?.DOM?.obsInput;
      return {
        patInput,
        obsInput,
        patient: patInput ? patInput.value : '',
        obs: obsInput ? obsInput.value : '',
        items: Array.isArray(global.App?.items) ? [...global.App.items] : [],
        selectedExams: global.App?.selectedExams instanceof Set ? new Set(global.App.selectedExams) : new Set(),
        examJustification: global.App?.examJustification || '',
        lmeData: global.App?.lmeData || null,
        includeWardSheet: Boolean(global.App?.includeWardSheet),
        currentPage: global.App?.currentPage || 0
      };
    },

    applyIsolatedResidentState(snap, residentName, appItems) {
      if (!global.App) return;
      // NUNCA dispara 'input' em #patient-name para não sobrescrever o rascunho em nuvem do médico
      if (snap.patInput) snap.patInput.value = residentName;
      if (snap.obsInput) snap.obsInput.value = '';
      global.App.items = appItems;
      global.App.selectedExams = new Set();
      global.App.examJustification = '';
      global.App.lmeData = null;
      global.App.includeWardSheet = false;
      global.App.currentPage = 0;
      if (typeof global.App.render === 'function') global.App.render();
    },

    restoreMainAppState(snap) {
      if (!global.App || !snap) return;
      if (snap.patInput) snap.patInput.value = snap.patient;
      if (snap.obsInput) snap.obsInput.value = snap.obs;
      global.App.items = snap.items;
      global.App.selectedExams = snap.selectedExams;
      global.App.examJustification = snap.examJustification;
      global.App.lmeData = snap.lmeData;
      global.App.includeWardSheet = snap.includeWardSheet;
      global.App.currentPage = snap.currentPage;
      if (typeof global.App.render === 'function') global.App.render();
    },

    async registerPrintInDB(resident, items, dateBrOverride) {
      const nowIso = new Date().toISOString();
      const dateStr = dateBrOverride || fmtDateBr(nowIso);
      const appItems = items.map((it) => this.toAppItem(it));

      // Registra no Prontuário primeiro; em nuvem, valida retorno antes de avançar ciclo de 30 dias (T06.2)
      if (REGISTRAR_NO_PRONTUARIO && global.App) {
        const key = resident.pacienteKey || resident.nome.toUpperCase();
        if (global.PrescriptRealtimeSync?.isCloudActive?.()) {
          const res = await global.PrescriptRealtimeSync.savePrescription({
            pacienteNome: key,
            itens: appItems,
            obs: `Residência Terapêutica — ${resident.casa || ''}`,
            tipo: 'residencia'
          });
          if (res && res.ok === false) {
            this.showToast('Falha ao registrar receita na nuvem. O ciclo de renovação não foi alterado.');
            return { ok: false };
          }
        } else {
          if (!App.db) App.db = {};
          if (!Array.isArray(App.db[key])) App.db[key] = [];
          App.db[key].unshift({
            id: 'rec_rt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            d: `${dateStr} ${new Date().toTimeString().slice(0, 5)}`,
            createdAt: nowIso,
            unitName: (App.UnitsDB?.getActiveUnit?.()?.name) || App.config?.title || 'CAPS III',
            doctorName: this.currentAuthor(),
            status: 'Impressa',
            residencia: resident.casa,
            items: appItems
          });
          if (!this.isProtectedLocalStorageMode()) {
            try { localStorage.setItem('caps_pro_master_db', JSON.stringify(App.db)); } catch {}
          }
          if (global.ProntuarioPanel && typeof ProntuarioPanel.rebuildIndex === 'function') {
            try { ProntuarioPanel.rebuildIndex(); } catch {}
          }
        }
      }

      // Registra no ciclo de renovação da RT com assinatura de posologia para diff preciso (T06.9)
      if (!this.store.impressoes[resident.id]) this.store.impressoes[resident.id] = [];
      this.store.impressoes[resident.id].unshift({
        id: 'rtpr_' + Date.now(),
        pacienteId: resident.id,
        itens: items.map((it) => {
          const p = it.posologia || {};
          return {
            id: it.id,
            nome: it.nome,
            concentracao: it.concentracao,
            tipo: it.tipo,
            textoPosologia: it.textoPosologia || '',
            posoSig: norm(`${p.manha || 0}-${p.tarde || 0}-${p.noite || 0}|${p.seNecessario ? 1 : 0}|${p.textoLivre || ''}|${it.textoPosologia || ''}`)
          };
        }),
        emitidaEm: nowIso,
        emitidaPor: this.currentAuthor(),
        receitasGeradas: 1
      });
      this.store.impressoes[resident.id] = this.store.impressoes[resident.id].slice(0, 40);
      this.saveStore(true, resident.id);
      return { ok: true };
    },

    confirmPostPrintRegistration(entries, dateBrOverride) {
      const count = entries.length;
      const summary = count === 1
        ? `Registrar emissão da receita de ${toTitleCase(entries[0].resident.nome)} no prontuário e atualizar o ciclo de renovação?`
        : `Registrar emissão das ${count} receitas do lote no prontuário e atualizar os ciclos de renovação?`;
      this.openModal({
        title: 'Confirmar conclusão da impressão',
        bodyHtml: `<div style="font-size:13.5px;color:rgba(226,232,240,0.85);line-height:1.5;">${esc(summary)}</div><div style="font-size:12px;color:rgba(226,232,240,0.58);">Se você cancelou o diálogo de impressão, clique em "Não registrar" para manter o ciclo pendente.</div>`,
        footerHtml: `
          <button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Não registrar</button>
          <button type="button" class="rt-btn rt-btn-primary" id="rt-postprint-reg-btn">${ICO.check}<span>Confirmar e registrar</span></button>
        `,
        onMount: (modal, close) => {
          const btn = modal.querySelector('#rt-postprint-reg-btn');
          btn?.addEventListener('click', async () => {
            btn.disabled = true;
            let okCount = 0;
            for (const ent of entries) {
              const res = await this.registerPrintInDB(ent.resident, ent.items, dateBrOverride);
              if (res && res.ok) okCount++;
            }
            close();
            this.renderLeftList();
            this.renderRightPlan();
            if (okCount > 0) {
              this.showToast(okCount === 1 ? 'Receita registrada e ciclo atualizado.' : `${okCount} receitas registradas e ciclos atualizados.`);
            }
          });
        }
      });
    },

    /* ---------------- IMPRESSÃO INDIVIDUAL (META A: 3 CLIQUES) ---------------- */
    printResident(residentId, opts = {}) {
      if (!this.canPrescribe()) return;
      const resident = this.getResident(residentId || this.selectedResidentId);
      if (!resident) return;

      const activeItems = this.getPlan(resident.id).filter((i) => i.status === 'ativo');
      const selected = opts.items || activeItems.filter((i) => this.checkedPlanIds.has(i.id));
      if (!selected.length) {
        this.showToast('Nenhuma medicação ativa selecionada para imprimir.');
        return;
      }

      if (!global.App) return;

      // Garante que ProntuarioPanel não bloqueie App.render() (T06.1)
      if (global.ProntuarioPanel?.close) global.ProntuarioPanel.close();

      // Isola completamente estado da receita principal (obs, exames, LME, sem disparar 'input' — T06.2)
      const snap = this.captureMainAppState();
      this.applyIsolatedResidentState(snap, resident.nome, selected.map((it) => this.toAppItem(it)));

      let restored = false;
      let fallbackTimer = null;
      const finishPrint = () => {
        if (restored) return;
        restored = true;
        if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
        window.removeEventListener('afterprint', finishPrint);
        window.removeEventListener('focus', onFocusReturn);
        this.restoreMainAppState(snap);
        if (opts.register !== false) {
          this.confirmPostPrintRegistration([{ resident, items: selected }], opts.dateBr);
        }
      };
      const onFocusReturn = () => { setTimeout(finishPrint, 250); };
      window.addEventListener('afterprint', finishPrint);
      window.addEventListener('focus', onFocusReturn);
      fallbackTimer = setTimeout(finishPrint, 30000);
      setTimeout(() => window.print(), 100);
    },

    /* ---------------- IMPRESSÃO EM LOTE DA CASA (META B: 3 CLIQUES) ---------------- */
    openBatchPrintModal(residentIds, titleLabel) {
      if (!this.canPrescribe()) return;
      const targets = (residentIds || []).map((id) => this.getResident(id)).filter(Boolean);
      const withPlan = [];
      const skipped = [];
      let totalMeds = 0;

      for (const r of targets) {
        const activeMeds = this.getPlan(r.id).filter((i) => i.status === 'ativo');
        if (activeMeds.length > 0) {
          withPlan.push({ resident: r, items: activeMeds });
          totalMeds += activeMeds.length;
        } else {
          skipped.push(r);
        }
      }

      const hasControlled = withPlan.some((e) => e.items.some((i) => isControlledMed(i.medicamentoId || i.nome)));

      this.openModal({
        title: titleLabel || 'Imprimir receitas em lote',
        bodyHtml: `
          <div style="font-size:14px;font-weight:600;color:#fff;">
            ${withPlan.length} ${withPlan.length === 1 ? 'morador' : 'moradores'} · ${withPlan.length} ${withPlan.length === 1 ? 'receita' : 'receitas'} · ${totalMeds} ${totalMeds === 1 ? 'medicação' : 'medicações'}
          </div>
          ${skipped.length ? `
            <div style="padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.09);font-size:12.5px;color:rgba(226,232,240,0.72);">
              <strong style="color:#fff;">Pulados por não terem plano ativo (${skipped.length}):</strong> ${esc(skipped.map((s) => s.nome).join(', '))}
            </div>
          ` : ''}
          ${hasControlled && !TABELA_DIVISAO_RECEITAS ? `
            <div style="padding:10px 12px;border-radius:12px;background:rgba(124,200,255,0.10);border:1px solid rgba(124,200,255,0.24);font-size:12.5px;color:#bae6fd;">
              Confira o tipo de receita exigido para medicamentos controlados. O app não substitui a Notificação de Receita numerada quando ela for exigida.
            </div>
          ` : ''}
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="rt-batch-reg-chk" class="rt-chk" ${REGISTRAR_NO_PRONTUARIO ? 'checked' : ''}>
            <span>Registrar receitas emitidas no prontuário e atualizar ciclo de renovação</span>
          </label>
          <div id="rt-batch-prog-wrap" style="display:none;flex-direction:column;gap:6px;">
            <div id="rt-batch-prog-label" style="font-size:12px;color:#7cc8ff;">Preparando páginas A4…</div>
            <div style="height:4px;border-radius:999px;background:rgba(255,255,255,0.1);overflow:hidden;">
              <div id="rt-batch-prog-bar" style="height:100%;width:0%;background:#7cc8ff;transition:width 160ms ease;"></div>
            </div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Cancelar</button>
          <button type="button" class="rt-btn rt-btn-primary" id="rt-batch-confirm-btn" ${withPlan.length === 0 ? 'disabled' : ''}>${ICO.print}<span>Confirmar e imprimir (${withPlan.length})</span></button>
        `,
        onMount: (modal, close) => {
          modal.querySelector('#rt-batch-confirm-btn')?.addEventListener('click', () => {
            if (!withPlan.length || !global.App) return;
            const shouldReg = Boolean(modal.querySelector('#rt-batch-reg-chk')?.checked);
            const progWrap = modal.querySelector('#rt-batch-prog-wrap');
            const progBar = modal.querySelector('#rt-batch-prog-bar');
            const progLbl = modal.querySelector('#rt-batch-prog-label');
            if (progWrap) progWrap.style.display = 'flex';

            const previewCont = document.getElementById('preview-container');
            if (global.ProntuarioPanel?.close) global.ProntuarioPanel.close();
            const snap = this.captureMainAppState();
            const combinedFrag = document.createDocumentFragment();

            withPlan.forEach((entry, idx) => {
              if (progBar) progBar.style.width = `${Math.round(((idx + 1) / withPlan.length) * 100)}%`;
              if (progLbl) progLbl.textContent = `Gerando receita ${idx + 1} de ${withPlan.length}…`;

              this.applyIsolatedResidentState(snap, entry.resident.nome, entry.items.map((it) => this.toAppItem(it)));

              if (previewCont) {
                Array.from(previewCont.querySelectorAll('.a4-page, .a4-page-pro')).forEach((pg) => {
                  const clone = pg.cloneNode(true);
                  clone.classList.remove('hidden', 'page-inactive-pro', 'skip-print-page');
                  combinedFrag.appendChild(clone);
                });
              }
            });

            if (previewCont) {
              previewCont.innerHTML = '';
              previewCont.appendChild(combinedFrag);
            }

            close();
            this.batchMode = false;
            this.batchSelectedIds.clear();
            this.renderLeftList();
            this.renderRightPlan();

            let restored = false;
            let fallbackTimer = null;
            const finishBatchPrint = () => {
              if (restored) return;
              restored = true;
              if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
              window.removeEventListener('afterprint', finishBatchPrint);
              window.removeEventListener('focus', onFocusReturn);
              this.restoreMainAppState(snap);
              if (shouldReg) {
                this.confirmPostPrintRegistration(withPlan);
              }
            };
            const onFocusReturn = () => { setTimeout(finishBatchPrint, 250); };
            window.addEventListener('afterprint', finishBatchPrint);
            window.addEventListener('focus', onFocusReturn);
            fallbackTimer = setTimeout(finishBatchPrint, 30000);
            setTimeout(() => window.print(), 140);
          });
        }
      });
    },

    /* ---------------- PRÉ-VISUALIZAR FOLHA A4 REAL (SOMENTE LEITURA) ---------------- */
    openPreviewModal() {
      const resident = this.getResident(this.selectedResidentId);
      if (!resident || !global.App) return;
      const active = this.getPlan(resident.id).filter((i) => i.status === 'ativo');
      const selected = active.filter((i) => this.checkedPlanIds.has(i.id));
      const omittedCount = (this.getPlan(resident.id).length) - selected.length;
      if (!selected.length) return;

      if (global.ProntuarioPanel?.close) global.ProntuarioPanel.close();
      const snap = this.captureMainAppState();
      this.applyIsolatedResidentState(snap, resident.nome, selected.map((it) => this.toAppItem(it)));
      const previewHtml = document.getElementById('preview-container')?.innerHTML || '';
      this.restoreMainAppState(snap);

      const todayIso = new Date().toISOString().slice(0, 10);
      const hasControlled = selected.some((i) => isControlledMed(i.medicamentoId || i.nome));

      this.openModal({
        title: `Pré-visualização A4 · ${resident.casa}`,
        wide: true,
        bodyHtml: `
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
            <div style="font-size:12.5px;color:rgba(226,232,240,0.72);">
              ${selected.length} ${selected.length === 1 ? 'medicação incluída' : 'medicações incluídas'}${omittedCount > 0 ? ` · ${omittedCount} não incluído${omittedCount > 1 ? 's' : ''}` : ''}
            </div>
            <label style="display:inline-flex;align-items:center;gap:8px;font-size:12.5px;color:rgba(226,232,240,0.82);">
              <span>Data da receita:</span>
              <input type="date" id="rt-preview-date" value="${todayIso}" style="height:32px;padding:0 8px;border-radius:8px;background:rgba(7,13,28,0.72);border:1px solid rgba(255,255,255,0.16);color:#fff;font-size:12.5px;">
            </label>
          </div>
          ${hasControlled && !TABELA_DIVISAO_RECEITAS ? `
            <div style="padding:8px 12px;border-radius:10px;background:rgba(124,200,255,0.10);border:1px solid rgba(124,200,255,0.22);font-size:12px;color:#bae6fd;">
              Confira o tipo de receita exigido para medicamentos controlados. O app não substitui a Notificação de Receita numerada quando ela for exigida.
            </div>
          ` : ''}
          <div class="rt-a4-preview-stage" id="rt-a4-stage">${previewHtml}</div>
        `,
        footerHtml: `
          <button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Fechar</button>
          ${this.canPrescribe() ? `<button type="button" class="rt-btn rt-btn-primary" id="rt-preview-print-btn">${ICO.print}<span>Imprimir</span></button>` : ''}
        `,
        onMount: (modal, close) => {
          modal.querySelector('#rt-preview-print-btn')?.addEventListener('click', () => {
            const dVal = modal.querySelector('#rt-preview-date')?.value;
            const dateBr = dVal ? dVal.split('-').reverse().join('/') : fmtDateBr(new Date());
            close();
            this.printResident(resident.id, { items: selected, dateBr });
          });
        }
      });
    },

    /* ---------------- ABRIR NA PRESCRIÇÃO (EDIÇÃO PONTUAL) ---------------- */
    openInPrescription() {
      if (!this.canPrescribe() || !global.App) return;
      const resident = this.getResident(this.selectedResidentId);
      if (!resident) return;
      const selected = this.getPlan(resident.id).filter((i) => i.status === 'ativo' && this.checkedPlanIds.has(i.id));
      if (!selected.length) return;

      const patInput = document.getElementById('patient-name');
      if (patInput) {
        patInput.value = resident.nome;
        patInput.dispatchEvent(new Event('input', { bubbles: true }));
        if (typeof App.updatePatientLiveBadge === 'function') App.updatePatientLiveBadge(resident.nome);
      }
      App.items = selected.map((it) => this.toAppItem(it));
      App.currentPage = 0;
      if (typeof App.render === 'function') App.render();

      this.close();
      if (window.location.hash.startsWith('#/residencia')) window.history.pushState(null, '', '#/');
      if (typeof App.focusPrescription === 'function') App.focusPrescription();
      this.showToast(`${selected.length} ${selected.length === 1 ? 'medicação carregada' : 'medicações carregadas'} na Prescrição.`);
    },

    /* ---------------- CRIAR A PARTIR DA ÚLTIMA RECEITA DO PRONTUÁRIO ---------------- */
    openImportFromRecipeModal() {
      const resident = this.getResident(this.selectedResidentId);
      if (!resident) return;
      const recs = this.findProntuarioRecipes(resident);
      if (!recs.length) {
        this.showToast('Nenhuma receita anterior encontrada no prontuário para este morador.');
        return;
      }
      const latest = recs[0];
      this.openModal({
        title: `Criar plano a partir da receita (${latest.d || 'Prontuário'})`,
        bodyHtml: `
          <div style="font-size:12.5px;color:rgba(226,232,240,0.68);">Selecione as medicações da última receita para incluir no plano fixo:</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${latest.items.map((it, idx) => {
              const p = parseMedParts(it.med);
              return `
                <label style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);cursor:pointer;">
                  <input type="checkbox" class="rt-chk" data-imp-idx="${idx}" checked>
                  <div style="min-width:0;flex:1;">
                    <div style="font-size:13.5px;font-weight:500;">${esc(p.full)}</div>
                    <div style="font-size:12px;color:rgba(226,232,240,0.60);">${esc(it.poso || '')}</div>
                  </div>
                </label>
              `;
            }).join('')}
          </div>
        `,
        footerHtml: `
          <button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Cancelar</button>
          <button type="button" class="rt-btn rt-btn-primary" id="rt-imp-confirm">Importar selecionadas</button>
        `,
        onMount: (modal, close) => {
          modal.querySelector('#rt-imp-confirm')?.addEventListener('click', () => {
            const chosenIdxs = [...modal.querySelectorAll('[data-imp-idx]:checked')].map((c) => parseInt(c.dataset.impIdx, 10));
            if (!chosenIdxs.length) return;
            this.captureUndo(resident.id);
            const plan = [...this.getPlan(resident.id)];
            const nowIso = new Date().toISOString();
            const author = this.currentAuthor();
            chosenIdxs.forEach((idx) => {
              const it = latest.items[idx];
              if (!it?.med) return;
              const parts = parseMedParts(it.med);
              const pos = {
                manha: parseFloat(it.data?.m) || 0,
                tarde: parseFloat(it.data?.t) || 0,
                noite: parseFloat(it.data?.n) || 0,
                seNecessario: false,
                textoLivre: (!it.data?.m && !it.data?.t && !it.data?.n) ? (it.poso || '') : ''
              };
              const newItem = {
                id: 'rti_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                pacienteId: resident.id,
                medicamentoId: String(it.med).toUpperCase(),
                nome: parts.nome,
                concentracao: parts.conc,
                apresentacao: '',
                tipo: inferMedType(it.med),
                tipoOrigem: 'auto',
                posologia: pos,
                textoPosologia: it.poso || buildPosologyText(it.med, pos, ''),
                embalagem: it.usage || 'Uso contínuo',
                observacao: '',
                status: 'ativo',
                motivoSuspensao: '',
                criadoPor: author,
                criadoEm: nowIso,
                atualizadoPor: author,
                atualizadoEm: nowIso
              };
              plan.push(newItem);
              this.checkedPlanIds.add(newItem.id);
            });
            this.store.planos[resident.id] = plan;
            this.recordAudit(resident.id, 'Importou do prontuário', `${chosenIdxs.length} medicações`);
            this.saveStore();
            close();
            this.renderLeftList();
            this.renderRightPlan();
            this.showToast(`${chosenIdxs.length} medicações importadas para o plano.`, true);
          });
        }
      });
    },

    /* ---------------- COPIAR PLANO DE/PARA OUTRO MORADOR ---------------- */
    openCopyPlanModal(direction = 'from') {
      const curr = this.getResident(this.selectedResidentId);
      if (!curr) return;
      const others = this.getActiveResidents().filter((r) => r.id !== curr.id);
      const candidates = direction === 'from'
        ? others.filter((r) => this.getPlan(r.id).some((i) => i.status === 'ativo'))
        : others;

      this.openModal({
        title: direction === 'from' ? 'Copiar plano de outro morador' : 'Copiar plano para outro morador',
        bodyHtml: candidates.length ? `
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${candidates.map((r) => {
              const cnt = this.getPlan(r.id).filter((i) => i.status === 'ativo').length;
              return `
                <button type="button" class="rt-popover-item" data-pick-copy-res="${esc(r.id)}" style="justify-content:space-between;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.03);">
                  <span>${esc(toTitleCase(r.nome))}</span>
                  <span style="font-size:11.5px;color:#7cc8ff;">${esc(r.casa)} · ${cnt} ativas</span>
                </button>
              `;
            }).join('')}
          </div>
        ` : '<div style="font-size:13px;color:rgba(226,232,240,0.65);">Nenhum outro morador com plano ativo disponível.</div>',
        footerHtml: '<button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Fechar</button>',
        onMount: (modal, close) => {
          modal.querySelectorAll('[data-pick-copy-res]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const otherId = btn.dataset.pickCopyRes;
              const srcId = direction === 'from' ? otherId : curr.id;
              const dstId = direction === 'from' ? curr.id : otherId;
              const srcItems = this.getPlan(srcId).filter((i) => i.status === 'ativo');
              if (!srcItems.length) return;
              this.captureUndo(dstId);
              const nowIso = new Date().toISOString();
              const author = this.currentAuthor();
              const cloned = srcItems.map((it) => ({
                ...JSON.parse(JSON.stringify(it)),
                id: 'rti_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                pacienteId: dstId,
                criadoPor: author,
                criadoEm: nowIso,
                atualizadoPor: author,
                atualizadoEm: nowIso
              }));
              this.store.planos[dstId] = [...this.getPlan(dstId), ...cloned];
              this.recordAudit(dstId, 'Copiou plano', `${cloned.length} medicações copiadas`);
              this.saveStore();
              if (dstId === this.selectedResidentId) {
                cloned.forEach((c) => this.checkedPlanIds.add(c.id));
              }
              close();
              this.renderLeftList();
              this.renderRightPlan();
              this.showToast(`${cloned.length} medicações copiadas.`, true);
            });
          });
        }
      });
    },

    /* ---------------- APLICAR MEDICAÇÃO A VÁRIOS MORADORES ---------------- */
    openApplyToManyModal(item) {
      const curr = this.getResident(this.selectedResidentId);
      const others = this.getActiveResidents().filter((r) => r.id !== curr?.id);
      this.openModal({
        title: `Aplicar "${item.nome}${item.concentracao ? ' ' + item.concentracao : ''}" a vários moradores`,
        bodyHtml: `
          <div style="font-size:12.5px;color:rgba(226,232,240,0.68);">Marque os moradores que receberão esta medicação no plano ativo:</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:320px;overflow-y:auto;">
            ${others.map((r) => `
              <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:10px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);cursor:pointer;">
                <span style="display:flex;align-items:center;gap:10px;">
                  <input type="checkbox" class="rt-chk" data-apply-res="${esc(r.id)}">
                  <span style="font-size:13px;">${esc(toTitleCase(r.nome))}</span>
                </span>
                <span style="font-size:11px;color:#7cc8ff;">${esc(r.casa)}</span>
              </label>
            `).join('')}
          </div>
        `,
        footerHtml: `
          <button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Cancelar</button>
          <button type="button" class="rt-btn rt-btn-primary" id="rt-apply-confirm">Aplicar</button>
        `,
        onMount: (modal, close) => {
          modal.querySelector('#rt-apply-confirm')?.addEventListener('click', () => {
            const ids = [...modal.querySelectorAll('[data-apply-res]:checked')].map((c) => c.dataset.applyRes);
            if (!ids.length) return;
            const nowIso = new Date().toISOString();
            const author = this.currentAuthor();
            ids.forEach((rid) => {
              const clone = {
                ...JSON.parse(JSON.stringify(item)),
                id: 'rti_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                pacienteId: rid,
                status: 'ativo',
                criadoPor: author,
                criadoEm: nowIso,
                atualizadoPor: author,
                atualizadoEm: nowIso
              };
              if (!this.store.planos[rid]) this.store.planos[rid] = [];
              this.store.planos[rid].push(clone);
              this.recordAudit(rid, 'Medicação aplicada em lote', `${item.nome} ${item.concentracao}`.trim());
            });
            this.saveStore();
            close();
            this.renderLeftList();
            this.showToast(`Medicação aplicada a ${ids.length} ${ids.length === 1 ? 'morador' : 'moradores'}.`);
          });
        }
      });
    },

    /* ---------------- HISTÓRICO DE ALTERAÇÕES ---------------- */
    openHistoryModal() {
      const resident = this.getResident(this.selectedResidentId);
      if (!resident) return;
      const logs = this.store.historico?.[resident.id] || [];
      this.openModal({
        title: 'Histórico de alterações do plano',
        bodyHtml: logs.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${logs.map((l) => `
              <div style="padding:10px 12px;border-radius:12px;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);">
                <div style="display:flex;justify-content:space-between;gap:8px;font-size:13px;font-weight:500;">
                  <span>${esc(l.acao)}</span>
                  <span style="font-size:11.5px;color:rgba(226,232,240,0.58);font-variant-numeric:tabular-nums;">${esc(fmtDateBr(l.em))} ${esc(new Date(l.em).toTimeString().slice(0, 5))}</span>
                </div>
                <div style="font-size:12px;color:rgba(226,232,240,0.66);margin-top:3px;">${esc(l.detalhe)} · por ${esc(l.autor)}</div>
              </div>
            `).join('')}
          </div>
        ` : '<div style="font-size:13px;color:rgba(226,232,240,0.62);">Nenhuma alteração registrada ainda.</div>',
        footerHtml: '<button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Fechar</button>'
      });
    },

    /* ---------------- GERENCIAR MORADORES (SEM SAIR DA ABA) ---------------- */
    openManageResidentsModal() {
      const houses = this.getHouses();
      const prontNames = Object.keys(global.App?.db || {}).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      this.openModal({
        title: 'Gerenciar moradores das residências',
        wide: true,
        bodyHtml: `
          <div style="display:grid;grid-template-columns:1fr 140px auto;gap:8px;align-items:end;">
            <div class="rt-field-wrap">
              <label class="rt-field-label" for="rt-mgmt-name">Adicionar morador (ou escolher do prontuário)</label>
              <input type="text" id="rt-mgmt-name" class="rt-field-input" data-field="rt-mgmt-name" list="rt-pront-datalist" placeholder="Nome completo…">
              <datalist id="rt-pront-datalist">${prontNames.map((n) => `<option value="${esc(toTitleCase(n))}">`).join('')}</datalist>
            </div>
            <div class="rt-field-wrap">
              <label class="rt-field-label">Casa</label>
              <button type="button" class="rt-custom-select-btn" id="rt-mgmt-house-btn" data-val="${esc(houses[0])}"><span>${esc(houses[0])}</span>${ICO.chevDown}</button>
            </div>
            <button type="button" class="rt-btn rt-btn-primary" id="rt-mgmt-add-btn" style="height:44px;">${ICO.plus}<span>Adicionar</span></button>
          </div>
          <div id="rt-mgmt-list" style="display:flex;flex-direction:column;gap:6px;max-height:360px;overflow-y:auto;margin-top:6px;">
            ${this.getActiveResidents().map((r) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.08);">
                <span style="font-size:13.5px;font-weight:500;">${esc(toTitleCase(r.nome))}</span>
                <div style="display:flex;align-items:center;gap:6px;">
                  <button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" data-swap-house="${esc(r.id)}" title="Trocar de casa">${esc(r.casa)}</button>
                  <button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" data-rm-res="${esc(r.id)}" style="color:#e29aad;">Remover</button>
                </div>
              </div>
            `).join('')}
          </div>
        `,
        footerHtml: '<button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Concluir</button>',
        onMount: (modal, close) => {
          const hBtn = modal.querySelector('#rt-mgmt-house-btn');
          hBtn?.addEventListener('click', () => {
            const idx = (houses.indexOf(hBtn.dataset.val) + 1) % houses.length;
            hBtn.dataset.val = houses[idx];
            hBtn.querySelector('span').textContent = houses[idx];
          });
          modal.querySelector('#rt-mgmt-add-btn')?.addEventListener('click', () => {
            const nameVal = (modal.querySelector('#rt-mgmt-name')?.value || '').trim();
            if (!nameVal) return;
            const casa = hBtn?.dataset.val || houses[0];
            const newRes = {
              id: 'rt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
              pacienteKey: nameVal.toUpperCase(),
              nome: nameVal,
              casa,
              ordem: (this.store.moradores || []).length
            };
            this.store.moradores.push(newRes);
            this.saveStore();
            this.selectedResidentId = newRes.id;
            close();
            this.renderLeftList();
            this.renderRightPlan();
            this.showToast('Morador adicionado à residência.');
          });
          modal.querySelectorAll('[data-swap-house]').forEach((b) => {
            b.addEventListener('click', () => {
              const r = this.getResident(b.dataset.swapHouse);
              if (!r) return;
              const nextIdx = (houses.indexOf(r.casa) + 1) % houses.length;
              r.casa = houses[nextIdx];
              b.textContent = r.casa;
              this.saveStore();
              this.renderLeftList();
              this.renderRightPlan();
            });
          });
          modal.querySelectorAll('[data-rm-res]').forEach((b) => {
            b.addEventListener('click', () => {
              const rid = b.dataset.rmRes;
              const runRm = () => {
                // Soft Delete obrigatório (LGPD/CFM — T06.9): preserva histórico de planos e impressões
                const targetRes = (this.store.moradores || []).find((x) => x && x.id === rid);
                if (targetRes) {
                  targetRes.status = 'arquivado';
                  targetRes.arquivadoEm = new Date().toISOString();
                  targetRes.arquivadoPor = this.currentAuthor();
                  this.recordAudit(rid, 'Arquivou morador', `Morador arquivado de ${targetRes.casa || 'RT'}`);
                  global.PrescriptAudit?.log('arquivou_paciente', {
                    entidade: 'residencia_morador',
                    entidadeId: String(rid),
                    detalhesResumidos: 'Morador arquivado via Soft Delete nas Residências Terapêuticas'
                  });
                }
                if (this.selectedResidentId === rid) {
                  this.selectedResidentId = this.getActiveResidents()[0]?.id || null;
                }
                this.saveStore(true, rid);
                close();
                this.renderLeftList();
                this.renderRightPlan();
                this.showToast('Morador arquivado da casa (histórico preservado).');
              };
              if (global.PrescriptAdminGuard) {
                PrescriptAdminGuard.requireAuth('Arquivar morador da residência terapêutica', runRm);
              } else {
                runRm();
              }
            });
          });
        }
      });
    },

    /* ---------------- CRIAR LEMBRETE NA AGENDA (1 CLIQUE) ---------------- */
    createAgendaReminder() {
      const resident = this.getResident(this.selectedResidentId);
      if (!resident) return;
      const status = this.getResidentStatus(resident.id);
      const targetDate = new Date();
      const addDays = (status.daysLeft !== null && status.daysLeft > 0) ? status.daysLeft : this.getCycleDays();
      targetDate.setDate(targetDate.getDate() + addDays);
      const isoDate = targetDate.toISOString().slice(0, 10);

      if (global.PrescriptAgenda?.core?.addEvent) {
        PrescriptAgenda.core.addEvent({
          titulo: `Renovar receita · ${resident.casa}`,
          data: isoDate,
          inicio: '09:00',
          fim: '09:30',
          paciente: resident.nome,
          observacao: `Renovação de plano terapêutico (${resident.casa})`
        });
        this.showToast(`Lembrete de renovação criado na Agenda para ${fmtDateBr(targetDate)}.`);
      } else {
        this.showToast('Módulo de Agenda indisponível nesta sessão.');
      }
    },

    /* ---------------- CONFIGURAR CICLO DE RENOVAÇÃO ---------------- */
    openCycleConfigModal() {
      const curr = this.getCycleDays();
      this.openModal({
        title: 'Ciclo de renovação de receitas',
        bodyHtml: `
          <div style="font-size:12.5px;color:rgba(226,232,240,0.68);">Ajuste o intervalo de renovação conforme protocolo validado pela equipe da unidade (padrão 30 dias):</div>
          <div class="rt-field-wrap">
            <label class="rt-field-label" for="rt-cycle-days-input">Dias por ciclo</label>
            <input type="number" min="7" max="180" id="rt-cycle-days-input" class="rt-field-input" data-field="rt-cycle" value="${curr}">
          </div>
        `,
        footerHtml: `
          <button type="button" class="rt-btn rt-btn-ghost" data-close-modal>Cancelar</button>
          <button type="button" class="rt-btn rt-btn-primary" id="rt-cycle-save">Salvar ciclo</button>
        `,
        onMount: (modal, close) => {
          modal.querySelector('#rt-cycle-save')?.addEventListener('click', () => {
            const val = parseInt(modal.querySelector('#rt-cycle-days-input')?.value, 10);
            if (!isNaN(val) && val >= 7 && val <= 180) {
              this.store.config.cicloDias = val;
              this.saveStore();
              close();
              this.renderLeftList();
              this.renderRightPlan();
              this.showToast(`Ciclo de renovação atualizado para ${val} dias.`);
            }
          });
        }
      });
    },

    /* ---------------- HELPER DE MODAL & POPOVER ---------------- */
    closePopover() {
      if (this.openPopoverEl) {
        this.openPopoverEl.remove();
        this.openPopoverEl = null;
      }
      if (this._popCleanup) {
        this._popCleanup();
        this._popCleanup = null;
      }
    },

    openPopover(anchorEl, items) {
      this.closePopover();
      const menu = document.createElement('div');
      menu.className = 'rt-popover-menu';
      menu.setAttribute('role', 'menu');
      menu.innerHTML = items.map((it, i) => `
        <button type="button" class="rt-popover-item ${it.danger ? 'is-danger' : ''}" role="menuitem" data-pop-idx="${i}">
          <span>${esc(it.label)}</span>
        </button>
      `).join('');
      document.body.appendChild(menu);
      this.openPopoverEl = menu;

      const ar = anchorEl.getBoundingClientRect();
      const mr = menu.getBoundingClientRect();
      let left = ar.right - mr.width;
      if (left < 12) left = Math.min(window.innerWidth - mr.width - 12, ar.left);
      let top = ar.bottom + 6;
      if (top + mr.height > window.innerHeight - 12) top = Math.max(12, ar.top - mr.height - 6);
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;

      menu.querySelectorAll('[data-pop-idx]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = parseInt(btn.dataset.popIdx, 10);
          this.closePopover();
          items[idx]?.onClick?.();
        });
      });

      const onDoc = (e) => { if (!menu.contains(e.target) && !anchorEl.contains(e.target)) this.closePopover(); };
      const onEsc = (e) => { if (e.key === 'Escape') this.closePopover(); };
      setTimeout(() => {
        document.addEventListener('mousedown', onDoc, true);
        document.addEventListener('keydown', onEsc, true);
      }, 0);
      this._popCleanup = () => {
        document.removeEventListener('mousedown', onDoc, true);
        document.removeEventListener('keydown', onEsc, true);
      };
    },

    openModal({ title, bodyHtml, footerHtml, wide = false, onMount }) {
      document.querySelectorAll('.rt-modal-overlay').forEach((m) => m.remove());
      const ov = document.createElement('div');
      ov.className = 'rt-modal-overlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = `
        <div class="rt-modal-card ${wide ? 'is-wide' : ''}">
          <div class="rt-modal-head">
            <h3 style="margin:0;font-size:16px;font-weight:600;">${esc(title)}</h3>
            <button type="button" class="rt-row-icon-btn" data-close-modal aria-label="Fechar">${ICO.x}</button>
          </div>
          <div class="rt-modal-body">${bodyHtml}</div>
          ${footerHtml ? `<div class="rt-modal-foot">${footerHtml}</div>` : ''}
        </div>
      `;
      document.body.appendChild(ov);
      const close = () => {
        document.removeEventListener('keydown', onEsc, true);
        ov.remove();
      };
      const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
      document.addEventListener('keydown', onEsc, true);
      ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
      ov.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', close));
      if (typeof onMount === 'function') onMount(ov, close);
    },

    /* ---------------- EDIÇÃO INLINE (META C: 3 PASSOS) ---------------- */
    openInlineEditor(itemToEdit = null) {
      if (!this.canPrescribe()) return;
      this.inlineOpen = true;
      this.editingItemId = itemToEdit ? itemToEdit.id : null;
      this.inlineDraft = itemToEdit ? {
        rawMed: itemToEdit.medicamentoId || `${itemToEdit.nome} ${itemToEdit.concentracao}`.trim(),
        displayMed: `${itemToEdit.nome}${itemToEdit.concentracao ? ' ' + itemToEdit.concentracao : ''}`,
        preset: '',
        showSteppers: true,
        manha: itemToEdit.posologia?.manha || 0,
        tarde: itemToEdit.posologia?.tarde || 0,
        noite: itemToEdit.posologia?.noite || 0,
        seNecessario: Boolean(itemToEdit.posologia?.seNecessario),
        embalagem: itemToEdit.embalagem || 'Uso contínuo',
        observacao: itemToEdit.observacao || '',
        textoLivre: itemToEdit.posologia?.textoLivre || '',
        showObs: Boolean(itemToEdit.observacao || itemToEdit.posologia?.textoLivre)
      } : {
        rawMed: '',
        displayMed: '',
        preset: '0-0-1',
        showSteppers: false,
        manha: 0,
        tarde: 0,
        noite: 1,
        seNecessario: false,
        embalagem: 'Uso contínuo',
        observacao: '',
        textoLivre: '',
        showObs: false
      };
      this.renderRightPlan();
      setTimeout(() => document.getElementById('rt-inline-med-input')?.focus(), 30);
    },

    closeInlineEditor(returnFocus = true) {
      this.inlineOpen = false;
      this.editingItemId = null;
      this.inlineDraft = null;
      this.renderRightPlan();
      if (returnFocus) setTimeout(() => document.getElementById('rt-btn-open-add')?.focus(), 30);
    },

    applyPresetToDraft(preset) {
      if (!this.inlineDraft) return;
      this.inlineDraft.preset = preset;
      this.inlineDraft.textoLivre = '';
      if (preset === '1-0-0') { this.inlineDraft.manha = 1; this.inlineDraft.tarde = 0; this.inlineDraft.noite = 0; this.inlineDraft.seNecessario = false; this.inlineDraft.showSteppers = false; }
      else if (preset === '0-0-1') { this.inlineDraft.manha = 0; this.inlineDraft.tarde = 0; this.inlineDraft.noite = 1; this.inlineDraft.seNecessario = false; this.inlineDraft.showSteppers = false; }
      else if (preset === '1-0-1') { this.inlineDraft.manha = 1; this.inlineDraft.tarde = 0; this.inlineDraft.noite = 1; this.inlineDraft.seNecessario = false; this.inlineDraft.showSteppers = false; }
      else if (preset === '1-1-1') { this.inlineDraft.manha = 1; this.inlineDraft.tarde = 1; this.inlineDraft.noite = 1; this.inlineDraft.seNecessario = false; this.inlineDraft.showSteppers = false; }
      else if (preset === 'SOS') { this.inlineDraft.manha = 0; this.inlineDraft.tarde = 0; this.inlineDraft.noite = 0; this.inlineDraft.seNecessario = true; this.inlineDraft.showSteppers = false; }
      else if (preset === 'CUSTOM') { this.inlineDraft.showSteppers = true; }
      this.renderRightPlan();
    },

    commitInlineDraft() {
      const resident = this.getResident(this.selectedResidentId);
      if (!resident || !this.inlineDraft) return;
      const medInput = document.getElementById('rt-inline-med-input');
      const val = (this.inlineDraft.rawMed || medInput?.value || '').trim();
      if (!val) {
        medInput?.focus();
        return;
      }

      const parts = parseMedParts(val);
      const pos = {
        manha: this.inlineDraft.manha || 0,
        tarde: this.inlineDraft.tarde || 0,
        noite: this.inlineDraft.noite || 0,
        seNecessario: Boolean(this.inlineDraft.seNecessario),
        textoLivre: (this.inlineDraft.textoLivre || '').trim()
      };
      // Bug #08: exige dose explícita ou texto livre ao selecionar SOS (não permite salvar item ambíguo)
      const hasQty = (pos.manha > 0) || (pos.tarde > 0) || (pos.noite > 0);
      if (!hasQty && !pos.textoLivre) {
        if (global.App && typeof App.showNotification === 'function') {
          App.showNotification('⚠️ Informe a dose explícita (ou a instrução completa em texto livre) antes de salvar no plano.', 'warning');
        }
        this.inlineDraft.showSteppers = true;
        this.renderRightPlan();
        return;
      }

      const obs = (this.inlineDraft.observacao || '').trim();
      const nowIso = new Date().toISOString();
      const author = this.currentAuthor();

      this.captureUndo(resident.id);
      const plan = [...this.getPlan(resident.id)];

      if (this.editingItemId) {
        const idx = plan.findIndex((x) => x.id === this.editingItemId);
        if (idx > -1) {
          plan[idx] = {
            ...plan[idx],
            medicamentoId: val.toUpperCase(),
            nome: parts.nome,
            concentracao: parts.conc,
            posologia: pos,
            textoPosologia: buildPosologyText(val, pos, obs),
            embalagem: this.inlineDraft.embalagem || 'Uso contínuo',
            observacao: obs,
            atualizadoPor: author,
            atualizadoEm: nowIso
          };
          this.lastAddedId = plan[idx].id;
          this.recordAudit(resident.id, 'Editou medicação', parts.full);
        }
        this.editingItemId = null;
        this.inlineOpen = false;
        this.inlineDraft = null;
      } else {
        const newItem = {
          id: 'rti_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          pacienteId: resident.id,
          medicamentoId: val.toUpperCase(),
          nome: parts.nome,
          concentracao: parts.conc,
          apresentacao: '',
          tipo: inferMedType(val),
          tipoOrigem: 'auto',
          posologia: pos,
          textoPosologia: buildPosologyText(val, pos, obs),
          embalagem: this.inlineDraft.embalagem || 'Uso contínuo',
          observacao: obs,
          status: 'ativo',
          motivoSuspensao: '',
          criadoPor: author,
          criadoEm: nowIso,
          atualizadoPor: author,
          atualizadoEm: nowIso
        };
        plan.push(newItem);
        this.checkedPlanIds.add(newItem.id);
        this.lastAddedId = newItem.id;
        this.recordAudit(resident.id, 'Adicionou medicação', parts.full);

        // Mantém linha de edição aberta para adicionar outro rapidamente até Esc
        this.inlineDraft = {
          rawMed: '', displayMed: '', preset: '0-0-1', showSteppers: false,
          manha: 0, tarde: 0, noite: 1, seNecessario: false,
          embalagem: 'Uso contínuo', observacao: '', textoLivre: '', showObs: false
        };
      }

      this.store.planos[resident.id] = plan;
      this.saveStore();
      this.renderLeftList();
      this.renderRightPlan();
      this.showToast('Plano atualizado.', true);

      if (this.inlineOpen) {
        setTimeout(() => document.getElementById('rt-inline-med-input')?.focus(), 40);
      }
      setTimeout(() => { this.lastAddedId = null; }, 650);
    },

    /* ---------------- SELEÇÃO & RENDERIZAÇÃO ---------------- */
    syncSelectionForResident(residentId) {
      const active = this.getPlan(residentId).filter((i) => i.status === 'ativo');
      this.checkedPlanIds = new Set(active.map((i) => i.id));
    },

    selectResident(id, fromMobile = false) {
      const body = document.getElementById('rt-plan-body');
      if (body) body.classList.add('is-switching');
      this.selectedResidentId = id;
      this.inlineOpen = false;
      this.editingItemId = null;
      this.inlineDraft = null;
      this.syncSelectionForResident(id);
      if (!this.isProtectedLocalStorageMode()) {
        try { localStorage.setItem(LAST_RES_KEY, id); } catch {}
      }

      if (fromMobile) {
        document.getElementById('rt-workspace')?.classList.add('is-mobile-detail');
      }

      const targetHash = `#/residencia/${encodeURIComponent(id)}`;
      if (this.active && window.location.hash !== targetHash) {
        window.history.replaceState({ view: 'rt', residentId: id }, '', targetHash);
      }

      this.updateActiveResidentRowInPlace(id);
      setTimeout(() => {
        this.renderRightPlan();
        document.getElementById('rt-plan-body')?.classList.remove('is-switching');
      }, 60);
    },

    updateActiveResidentRowInPlace(activeId) {
      const listEl = document.getElementById('rt-residents-list');
      if (!listEl) return;
      listEl.querySelectorAll('.rt-res-row[data-res-id]').forEach((btn) => {
        const isAct = btn.dataset.resId === activeId;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
    },

    updateBatchBarUI() {
      const batchBar = document.getElementById('rt-batch-bar');
      if (!batchBar) return;
      if (this.batchMode) {
        const cnt = this.batchSelectedIds.size;
        batchBar.style.setProperty('display', 'flex', 'important');
        batchBar.innerHTML = `
          <span style="font-size:12.5px;color:rgba(226,232,240,0.72);font-variant-numeric:tabular-nums;">${cnt} selecionado${cnt === 1 ? '' : 's'}</span>
          <button type="button" class="rt-btn rt-btn-primary" id="rt-btn-batch-print-go" style="height:38px;" ${cnt === 0 ? 'disabled' : ''}>${ICO.print}<span>Imprimir ${cnt} ${cnt === 1 ? 'morador' : 'moradores'}</span></button>
        `;
        batchBar.querySelector('#rt-btn-batch-print-go')?.addEventListener('click', () => {
          this.openBatchPrintModal([...this.batchSelectedIds], `Imprimir lote (${this.batchSelectedIds.size})`);
        });
      } else {
        batchBar.style.setProperty('display', 'none', 'important');
        batchBar.innerHTML = '';
      }
    },

    getFilteredResidents() {
      const q = norm(this.searchQuery);
      return this.getActiveResidents().filter((r) => {
        if (this.houseFilter !== 'ALL' && r.casa !== this.houseFilter) return false;
        if (this.onlyRenewal && !this.getResidentStatus(r.id).pending) return false;
        if (!q) return true;
        if (norm(r.nome).includes(q) || norm(r.casa).includes(q)) return true;
        return this.getPlan(r.id).some((m) => norm(`${m.nome} ${m.concentracao}`).includes(q));
      });
    },

    mountDOM() {
      if (this.mounted && document.getElementById('rt-workspace')) return;
      const appInterface = document.getElementById('app-interface');
      if (!appInterface) return;

      document.documentElement.style.setProperty('--rt-list-w', `${LARGURA_LISTA}px`);
      document.documentElement.style.setProperty('--rt-row-list-h', `${ALTURA_LINHA_LISTA}px`);
      document.documentElement.style.setProperty('--rt-row-plan-h', `${ALTURA_LINHA_PLANO}px`);

      const ws = document.createElement('section');
      ws.id = 'rt-workspace';
      ws.className = 'rt-workspace';
      ws.setAttribute('aria-label', 'Residências terapêuticas');
      ws.innerHTML = `
        <div class="rt-zone rt-zone-left" id="rt-zone-left">
          <div class="rt-left-head" id="rt-left-head"></div>
          <div class="rt-residents-scroll" id="rt-residents-list" role="listbox" aria-label="Moradores das residências terapêuticas"></div>
          <div class="rt-batch-bar" id="rt-batch-bar" style="display:none;"></div>
        </div>

        <div class="rt-zone rt-zone-right" id="rt-zone-right">
          <div class="rt-offline-strip hidden" id="rt-offline-strip">Offline · mostrando dados salvos</div>
          <div class="rt-mobile-picker-bar" id="rt-mobile-picker-bar"></div>
          <header class="rt-plan-header" id="rt-plan-header"></header>
          <div id="rt-diff-slot"></div>
          <div class="rt-plan-body" id="rt-plan-body"></div>
          <div class="rt-bottom-bar" id="rt-bottom-bar" style="display:none;"></div>
        </div>
        <div class="rt-privacy-veil" id="rt-privacy-veil" role="dialog" aria-modal="true" aria-label="Tela protegida por inatividade" style="position:absolute;inset:0;z-index:40;">
          <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;">
            <div style="font-size:15px;font-weight:600;color:#fff;">Tela protegida por inatividade (LGPD)</div>
            <button type="button" class="rt-btn rt-btn-primary" id="rt-unlock-privacy">Retomar visualização</button>
          </div>
        </div>
        <div id="rt-aria-live" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;"></div>
      `;

      appInterface.appendChild(ws);
      this.mounted = true;

      const setZonesInert = (locked) => {
        ['rt-zone-left', 'rt-zone-right'].forEach((zid) => {
          const z = document.getElementById(zid);
          if (!z) return;
          if (locked) {
            z.setAttribute('inert', '');
            z.setAttribute('aria-hidden', 'true');
          } else {
            z.removeAttribute('inert');
            z.removeAttribute('aria-hidden');
          }
        });
      };
      this._setZonesInert = setZonesInert;

      ws.querySelector('#rt-unlock-privacy')?.addEventListener('click', () => {
        this.privacyLocked = false;
        ws.classList.remove('is-privacy-locked');
        setZonesInert(false);
        this.resetInactivityTimer();
      });

      const resetIdle = () => { if (this.active && !this.privacyLocked) this.resetInactivityTimer(); };
      ['mousemove', 'keydown', 'mousedown', 'touchstart'].forEach((ev) => ws.addEventListener(ev, resetIdle, { passive: true }));
      window.addEventListener('online', () => this.syncOfflineStrip());
      window.addEventListener('offline', () => this.syncOfflineStrip());
    },

    syncOfflineStrip() {
      const strip = document.getElementById('rt-offline-strip');
      if (strip) strip.classList.toggle('hidden', navigator.onLine !== false);
    },

    resetInactivityTimer() {
      clearTimeout(this.inactivityTimer);
      if (!INATIVIDADE_MIN || INATIVIDADE_MIN <= 0) return;
      this.inactivityTimer = setTimeout(() => {
        if (this.active) {
          this.privacyLocked = true;
          const ws = document.getElementById('rt-workspace');
          ws?.classList.add('is-privacy-locked');
          if (typeof this._setZonesInert === 'function') this._setZonesInert(true);
          document.getElementById('rt-unlock-privacy')?.focus({ preventScroll: true });
        }
      }, INATIVIDADE_MIN * 60000);
    },

    renderLeftList(withStagger = false) {
      const head = document.getElementById('rt-left-head');
      const listEl = document.getElementById('rt-residents-list');
      const batchBar = document.getElementById('rt-batch-bar');
      if (!head || !listEl) return;

      const allRes = this.getActiveResidents();
      const houses = this.getHouses();
      const rt1Count = allRes.filter((r) => r.casa === houses[0]).length;
      const rt2Count = allRes.filter((r) => r.casa === houses[1]).length;
      const pendingCount = this.getPendingCount();
      const printedCycle = this.getPrintedInCycleCount();
      const pct = allRes.length ? Math.round((printedCycle / allRes.length) * 100) : 0;

      // Renderiza cabeçalho esquerdo (preservando foco se o input já existir)
      const prevSearch = document.getElementById('rt-search-input');
      const hadSearchFocus = prevSearch && document.activeElement === prevSearch;
      const selStart = hadSearchFocus ? prevSearch.selectionStart : null;

      head.innerHTML = `
        <div class="rt-left-title-row">
          <h2 class="rt-page-title">Residências terapêuticas</h2>
          <div class="rt-left-head-actions">
            ${this.canPrescribe() ? `<button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" id="rt-btn-select-mode">${this.batchMode ? 'Cancelar' : 'Selecionar'}</button>` : ''}
            <button type="button" class="rt-btn rt-btn-sm rt-btn-ghost rt-btn-icon" id="rt-btn-left-more" aria-label="Mais opções das residências" title="Imprimir casa e gerenciar moradores">${ICO.more}</button>
          </div>
        </div>

        <div class="rt-search-field">
          ${ICO.search}
          <input type="text" id="rt-search-input" data-field="rt-search" value="${esc(this.searchQuery)}" placeholder="Buscar morador ou medicação…" autocomplete="off">
        </div>

        <div class="rt-segmented" role="tablist" aria-label="Filtrar casa">
          <button type="button" class="rt-seg-btn ${this.houseFilter === 'ALL' ? 'is-active' : ''}" data-house="ALL" role="tab" aria-selected="${this.houseFilter === 'ALL'}">Todos</button>
          <button type="button" class="rt-seg-btn ${this.houseFilter === houses[0] ? 'is-active' : ''}" data-house="${esc(houses[0])}" role="tab" aria-selected="${this.houseFilter === houses[0]}">${esc(houses[0])} (${rt1Count})</button>
          <button type="button" class="rt-seg-btn ${this.houseFilter === houses[1] ? 'is-active' : ''}" data-house="${esc(houses[1])}" role="tab" aria-selected="${this.houseFilter === houses[1]}">${esc(houses[1])} (${rt2Count})</button>
        </div>

        <div class="rt-filter-row">
          <button type="button" class="rt-chip-toggle ${this.onlyRenewal ? 'is-active' : ''}" id="rt-chip-renewal">A renovar (${pendingCount})</button>
          ${this.batchMode ? `
            <button type="button" class="rt-batch-house-btn" id="rt-btn-select-house">Selecionar ${this.houseFilter === 'ALL' ? 'casa' : esc(this.houseFilter)}</button>
          ` : (this.canPrescribe() ? `
            <button type="button" class="rt-batch-house-btn" id="rt-btn-print-house" title="Imprimir todas as receitas da casa em lote">Imprimir casa</button>
          ` : '')}
        </div>

        <div class="rt-cycle-bar-wrap">
          <div class="rt-cycle-text">${printedCycle} de ${allRes.length} receitas impressas neste ciclo</div>
          <div class="rt-cycle-track"><div class="rt-cycle-fill" style="width:${pct}%"></div></div>
        </div>
      `;

      const searchEl = head.querySelector('#rt-search-input');
      if (hadSearchFocus && searchEl) {
        searchEl.focus();
        if (selStart !== null) searchEl.setSelectionRange(selStart, selStart);
      }

      searchEl?.addEventListener('input', (e) => {
        this.searchQuery = e.target.value || '';
        this.renderResidentsRows();
      });

      head.querySelectorAll('[data-house]').forEach((b) => {
        b.addEventListener('click', () => {
          this.houseFilter = b.dataset.house;
          this.renderLeftList();
        });
      });

      head.querySelector('#rt-chip-renewal')?.addEventListener('click', () => {
        this.onlyRenewal = !this.onlyRenewal;
        this.renderLeftList();
        const targetNavId = this.onlyRenewal ? 'nav-item-renewals' : 'nav-item-rt';
        if (global.PrescriptSidebar?.setActiveItem) {
          global.PrescriptSidebar.setActiveItem(targetNavId);
        } else {
          document.querySelectorAll('#prescript-nav-sidebar .sidebar-nav-item').forEach((el) => el.classList.remove('active'));
          document.getElementById(targetNavId)?.classList.add('active');
        }
      });

      head.querySelector('#rt-btn-select-mode')?.addEventListener('click', () => {
        this.batchMode = !this.batchMode;
        if (!this.batchMode) this.batchSelectedIds.clear();
        this.renderLeftList();
      });

      head.querySelector('#rt-btn-select-house')?.addEventListener('click', (e) => {
        if (this.houseFilter !== 'ALL') {
          allRes.filter((r) => r.casa === this.houseFilter).forEach((r) => this.batchSelectedIds.add(r.id));
          this.renderLeftList();
        } else {
          this.openPopover(e.currentTarget, houses.map((h) => ({
            label: `Selecionar ${h}`,
            onClick: () => {
              allRes.filter((r) => r.casa === h).forEach((r) => this.batchSelectedIds.add(r.id));
              this.renderLeftList();
            }
          })));
        }
      });

      // Meta B: "Imprimir casa" direto em 3 cliques!
      head.querySelector('#rt-btn-print-house')?.addEventListener('click', (e) => {
        if (this.houseFilter !== 'ALL') {
          const ids = allRes.filter((r) => r.casa === this.houseFilter).map((r) => r.id);
          this.openBatchPrintModal(ids, `Imprimir casa · ${this.houseFilter}`);
        } else {
          this.openPopover(e.currentTarget, houses.map((h) => ({
            label: `Imprimir ${h}`,
            onClick: () => {
              const ids = allRes.filter((r) => r.casa === h).map((r) => r.id);
              this.openBatchPrintModal(ids, `Imprimir casa · ${h}`);
            }
          })));
        }
      });

      head.querySelector('#rt-btn-left-more')?.addEventListener('click', (e) => {
        const items = [];
        if (this.canPrescribe()) {
          houses.forEach((h) => {
            items.push({
              label: `Imprimir casa ${h}`,
              onClick: () => this.openBatchPrintModal(allRes.filter((r) => r.casa === h).map((r) => r.id), `Imprimir casa · ${h}`)
            });
          });
          items.push({ label: 'Gerenciar moradores', onClick: () => this.openManageResidentsModal() });
          items.push({ label: `Ciclo de renovação (${this.getCycleDays()} d)`, onClick: () => this.openCycleConfigModal() });
        }
        this.openPopover(e.currentTarget, items);
      });

      this.renderResidentsRows(withStagger);
      this.updateBatchBarUI();
    },

    renderResidentsRows(withStagger = false) {
      const listEl = document.getElementById('rt-residents-list');
      if (!listEl) return;

      const allRes = this.store.moradores || [];
      if (!allRes.length) {
        this._lastResidentsSig = null;
        listEl.innerHTML = `
          <div class="rt-empty-card" style="margin:24px 8px;">
            <div class="rt-empty-ico">${ICO.pill}</div>
            <div style="font-size:14px;font-weight:600;">Nenhum morador cadastrado</div>
            ${this.canPrescribe() ? '<button type="button" class="rt-btn rt-btn-primary" id="rt-empty-add-res">Adicionar morador</button>' : ''}
          </div>
        `;
        listEl.querySelector('#rt-empty-add-res')?.addEventListener('click', () => this.openManageResidentsModal());
        return;
      }

      const filtered = this.getFilteredResidents();
      if (!filtered.length) {
        this._lastResidentsSig = null;
        listEl.innerHTML = `<div style="padding:24px 12px;text-align:center;font-size:13px;color:var(--rt-ink-60);">Nenhum morador encontrado.</div>`;
        return;
      }

      const showGroups = this.houseFilter === 'ALL';
      const houses = [...new Set(filtered.map((r) => r.casa))];
      const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      const renderSig = [
        this.houseFilter,
        this.onlyRenewal ? '1' : '0',
        this.batchMode ? '1' : '0',
        this.searchQuery,
        filtered.map((r) => {
          const st = this.getResidentStatus(r.id);
          return `${r.id}:${r.id === this.selectedResidentId ? 1 : 0}:${this.batchSelectedIds.has(r.id) ? 1 : 0}:${st.code}:${st.label || ''}`;
        }).join('|')
      ].join('::');

      if (!withStagger && this._lastResidentsSig === renderSig && listEl.querySelector('.rt-res-row')) {
        return;
      }
      this._lastResidentsSig = renderSig;

      const bindRowClick = (btn) => {
        if (!btn || btn.__rtClickBound) return;
        btn.__rtClickBound = true;
        btn.addEventListener('click', () => {
          const rid = btn.dataset.resId;
          if (this.batchMode) {
            if (this.batchSelectedIds.has(rid)) this.batchSelectedIds.delete(rid);
            else this.batchSelectedIds.add(rid);
            const chk = btn.querySelector('[data-batch-chk]');
            if (chk) chk.checked = this.batchSelectedIds.has(rid);
            this._lastResidentsSig = null;
            this.updateBatchBarUI();
            return;
          }
          this.selectResident(rid, window.innerWidth <= 700);
        });
      };

      const cleanupAnim = (el, cls, fallbackMs) => {
        if (!el) return;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          el.classList.remove(cls);
          el.style.removeProperty('animation-delay');
        };
        el.addEventListener('animationend', finish, { once: true });
        setTimeout(finish, fallbackMs);
      };

      const buildStatusHtml = (st) => {
        if (st.code === 'empty') return `<span class="rt-status-tag is-empty">Sem plano</span>`;
        if (st.code === 'soon') return `<span class="rt-status-tag is-soon">${esc(st.label)}</span>`;
        if (st.code === 'overdue') return `<span class="rt-status-tag is-overdue">Vencida</span>`;
        return '';
      };

      const buildRowHTML = (r, staggerIdx) => {
        const isAct = r.id === this.selectedResidentId;
        const st = this.getResidentStatus(r.id);
        const titleName = toTitleCase(r.nome);
        const statusHtml = buildStatusHtml(st);
        const delay = (staggerIdx >= 0 && staggerIdx < 8) ? ` style="animation-delay:${staggerIdx * 22}ms"` : '';
        const animCls = (staggerIdx >= 0 && staggerIdx < 8) ? ' is-entering' : '';

        return `
          <button type="button" class="rt-res-row${isAct ? ' is-active' : ''}${animCls}" data-res-id="${esc(r.id)}" role="option" aria-selected="${isAct}" title="${esc(titleName)}"${delay}>
            ${this.batchMode ? `<input type="checkbox" class="rt-chk" data-batch-chk="${esc(r.id)}" ${this.batchSelectedIds.has(r.id) ? 'checked' : ''} aria-label="Selecionar ${esc(titleName)}">` : ''}
            <span class="rt-avatar ${r.casa === 'RT 02' ? 'is-rt2' : ''}" aria-hidden="true">${esc(initials(r.nome))}</span>
            <span class="rt-res-name">${esc(titleName)}</span>
            ${statusHtml}
          </button>
        `;
      };

      // Captura nós existentes para reconciliação sem resetar animações!
      const existingMap = new Map();
      const prevTopMap = new Map();
      if (!withStagger) {
        listEl.querySelectorAll(':scope > .rt-res-row[data-res-id]').forEach((btn) => {
          const rid = btn.dataset.resId;
          if (!rid) return;
          existingMap.set(rid, btn);
          prevTopMap.set(rid, btn.getBoundingClientRect().top);
        });
      }

      if (!withStagger && existingMap.size > 0) {
        const frag = document.createDocumentFragment();
        const parser = document.createElement('div');
        const reused = [];
        const added = [];

        const appendResident = (r) => {
          const existing = existingMap.get(r.id);
          const isAct = r.id === this.selectedResidentId;
          const st = this.getResidentStatus(r.id);
          const titleName = toTitleCase(r.nome);

          if (existing) {
            existing.classList.remove('is-entering', 'is-soft-enter');
            existing.style.removeProperty('animation-delay');
            existing.classList.toggle('is-active', isAct);
            existing.setAttribute('aria-selected', isAct ? 'true' : 'false');

            // Sincroniza checkbox do modo lote no mesmo nó DOM
            const curChk = existing.querySelector('[data-batch-chk]');
            if (this.batchMode && !curChk) {
              const chk = document.createElement('input');
              chk.type = 'checkbox';
              chk.className = 'rt-chk';
              chk.dataset.batchChk = r.id;
              chk.checked = this.batchSelectedIds.has(r.id);
              chk.setAttribute('aria-label', `Selecionar ${titleName}`);
              existing.insertBefore(chk, existing.firstChild);
            } else if (!this.batchMode && curChk) {
              curChk.remove();
            } else if (this.batchMode && curChk) {
              curChk.checked = this.batchSelectedIds.has(r.id);
            }

            // Sincroniza selo de status sem recriar o botão
            const curTag = existing.querySelector('.rt-status-tag');
            const desiredHtml = buildStatusHtml(st);
            if (!desiredHtml && curTag) {
              curTag.remove();
            } else if (desiredHtml) {
              if (!curTag || curTag.outerHTML !== desiredHtml) {
                if (curTag) curTag.remove();
                existing.insertAdjacentHTML('beforeend', desiredHtml);
              }
            }

            bindRowClick(existing);
            frag.appendChild(existing);
            reused.push({ el: existing, rid: r.id });
          } else {
            parser.innerHTML = buildRowHTML(r, -1).trim();
            const fresh = parser.firstElementChild;
            if (fresh) {
              bindRowClick(fresh);
              if (!reducedMotion) {
                fresh.classList.add('is-soft-enter');
                added.push(fresh);
              }
              frag.appendChild(fresh);
            }
          }
        };

        if (showGroups) {
          for (const h of houses) {
            const inH = filtered.filter((r) => r.casa === h);
            const hd = document.createElement('div');
            hd.className = 'rt-group-hd';
            hd.innerHTML = `<span>${esc(h)}</span><span>${inH.length}</span>`;
            frag.appendChild(hd);
            inH.forEach(appendResident);
          }
        } else {
          filtered.forEach(appendResident);
        }

        listEl.replaceChildren(frag);

        // FLIP suave somente nas linhas que mudaram de posição vertical
        if (!reducedMotion && reused.length > 0 && reused.length <= 40) {
          const moves = [];
          reused.forEach(({ el, rid }) => {
            const oldTop = prevTopMap.get(rid);
            if (oldTop == null) return;
            const newTop = el.getBoundingClientRect().top;
            const dy = Math.round(oldTop - newTop);
            if (Math.abs(dy) >= 2 && Math.abs(dy) <= 420) {
              moves.push({ el, dy });
            }
          });
          if (moves.length > 0) {
            moves.forEach(({ el, dy }) => {
              el.style.transition = 'none';
              el.style.transform = `translate3d(0, ${dy}px, 0)`;
            });
            requestAnimationFrame(() => {
              moves.forEach(({ el }) => {
                el.style.transition = 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)';
                el.style.transform = 'translate3d(0, 0, 0)';
              });
              setTimeout(() => {
                moves.forEach(({ el }) => {
                  el.style.transition = '';
                  el.style.transform = '';
                });
              }, 230);
            });
          }
        }
        added.forEach((el) => cleanupAnim(el, 'is-soft-enter', 220));
        return;
      }

      // Abertura inicial (one-shot stagger com limpeza automática)
      let html = '';
      let rowIdx = 0;
      const allowStagger = withStagger && !reducedMotion;

      if (showGroups) {
        for (const h of houses) {
          const inH = filtered.filter((r) => r.casa === h);
          html += `<div class="rt-group-hd"><span>${esc(h)}</span><span>${inH.length}</span></div>`;
          html += inH.map((r) => buildRowHTML(r, allowStagger ? rowIdx++ : -1)).join('');
        }
      } else {
        html = filtered.map((r) => buildRowHTML(r, allowStagger ? rowIdx++ : -1)).join('');
      }

      listEl.innerHTML = html;
      listEl.querySelectorAll('.rt-res-row[data-res-id]').forEach((btn, idx) => {
        bindRowClick(btn);
        if (allowStagger && btn.classList.contains('is-entering')) {
          cleanupAnim(btn, 'is-entering', 280 + idx * 24);
        }
      });
    },

    renderRightPlan() {
      const mobileBar = document.getElementById('rt-mobile-picker-bar');
      const header = document.getElementById('rt-plan-header');
      const diffSlot = document.getElementById('rt-diff-slot');
      const body = document.getElementById('rt-plan-body');
      const bottom = document.getElementById('rt-bottom-bar');
      const liveEl = document.getElementById('rt-aria-live');
      if (!header || !body) return;

      const resident = this.getResident(this.selectedResidentId);
      if (!resident) {
        header.innerHTML = '';
        diffSlot.innerHTML = '';
        bottom.style.display = 'none';
        body.innerHTML = `<div class="rt-empty-card"><div class="rt-empty-ico">${ICO.pill}</div><div style="font-size:15px;font-weight:600;">Selecione ou adicione um morador</div></div>`;
        return;
      }

      const canEdit = this.canPrescribe();
      const titleName = toTitleCase(resident.nome);
      const plan = this.getPlan(resident.id);
      const activeItems = plan.filter((i) => i.status === 'ativo');
      const suspendedItems = plan.filter((i) => i.status === 'suspenso');
      const selectedActive = activeItems.filter((i) => this.checkedPlanIds.has(i.id));
      const lastPrint = this.getLastPrint(resident.id);
      const status = this.getResidentStatus(resident.id);

      // Mobile/tablet picker bar
      if (mobileBar) {
        mobileBar.innerHTML = `
          <button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" id="rt-mobile-back">${ICO.back}<span>Moradores</span></button>
          <span style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(titleName)} · ${esc(resident.casa)}</span>
        `;
        mobileBar.querySelector('#rt-mobile-back')?.addEventListener('click', (e) => {
          if (window.innerWidth <= 700) {
            document.getElementById('rt-workspace')?.classList.remove('is-mobile-detail');
          } else {
            this.openPopover(e.currentTarget, (this.store.moradores || []).map((r) => ({
              label: `${toTitleCase(r.nome)} (${r.casa})`,
              onClick: () => this.selectResident(r.id)
            })));
          }
        });
      }

      // Context line
      const ctxParts = [
        activeItems.length ? `${activeItems.length} ${activeItems.length === 1 ? 'medicação ativa' : 'medicações ativas'}` : 'Sem plano ativo'
      ];
      if (lastPrint?.emitidaEm) ctxParts.push(`Última receita em ${fmtDateBr(lastPrint.emitidaEm)}`);
      if (status.code === 'soon') ctxParts.push(status.label);
      else if (status.code === 'overdue') ctxParts.push('Receita vencida');

      const isPartial = selectedActive.length > 0 && selectedActive.length < activeItems.length;
      const printLabel = isPartial ? `Imprimir ${selectedActive.length}` : 'Imprimir';
      const nothingToPrint = selectedActive.length === 0;

      header.innerHTML = `
        <div class="rt-plan-id">
          <span class="rt-avatar rt-avatar-lg ${resident.casa === 'RT 02' ? 'is-rt2' : ''}" aria-hidden="true">${esc(initials(resident.nome))}</span>
          <div style="min-width:0;">
            <div class="rt-plan-name-row">
              <h1 class="rt-plan-name">${esc(titleName)}</h1>
              <span class="rt-house-pill">${esc(resident.casa)}</span>
              ${!canEdit ? '<span class="rt-pack-chip">Modo leitura</span>' : ''}
            </div>
            <p class="rt-plan-context">${esc(ctxParts.join(' · '))}</p>
          </div>
        </div>

        <div class="rt-plan-actions">
          ${nothingToPrint ? `<span class="rt-disabled-reason">${activeItems.length === 0 ? 'Sem medicações ativas' : 'Nenhuma selecionada'}</span>` : ''}
          ${activeItems.length > 0 ? `<button type="button" class="rt-btn rt-btn-ghost" id="rt-btn-preview" ${nothingToPrint ? 'disabled' : ''}>${ICO.eye}<span>Pré-visualizar</span></button>` : ''}
          ${canEdit ? `<button type="button" class="rt-btn rt-btn-primary" id="rt-btn-print-main" ${nothingToPrint ? 'disabled' : ''}>${ICO.print}<span>${printLabel}</span></button>` : ''}
          <button type="button" class="rt-btn rt-btn-ghost rt-btn-icon" id="rt-btn-plan-more" aria-label="Mais ações do plano">${ICO.more}</button>
        </div>
      `;

      header.querySelector('#rt-btn-print-main')?.addEventListener('click', () => this.printResident(resident.id));
      header.querySelector('#rt-btn-preview')?.addEventListener('click', () => this.openPreviewModal());
      header.querySelector('#rt-btn-plan-more')?.addEventListener('click', (e) => {
        const items = [];
        if (canEdit && selectedActive.length > 0) {
          items.push({ label: 'Abrir na Prescrição', onClick: () => this.openInPrescription() });
          items.push({ label: 'Copiar plano para outro morador', onClick: () => this.openCopyPlanModal('to') });
        }
        items.push({ label: 'Criar lembrete na Agenda', onClick: () => this.createAgendaReminder() });
        items.push({ label: 'Histórico de alterações', onClick: () => this.openHistoryModal() });
        if (canEdit && activeItems.length > 0) {
          items.push({
            label: 'Suspender todas',
            danger: true,
            onClick: () => {
              this.captureUndo(resident.id);
              const nowIso = new Date().toISOString();
              this.store.planos[resident.id] = plan.map((it) => ({ ...it, status: 'suspenso', atualizadoPor: this.currentAuthor(), atualizadoEm: nowIso }));
              this.checkedPlanIds.clear();
              this.recordAudit(resident.id, 'Suspendeu todas', `${activeItems.length} medicações`);
              this.saveStore();
              this.renderLeftList();
              this.renderRightPlan();
              this.showToast('Medicações suspensas.', true);
            }
          });
        }
        this.openPopover(e.currentTarget, items);
      });

      // Aviso condicional de alterações desde última receita (adições, remoções e mudanças de dose — T06.9)
      const diff = this.getChangesSinceLastPrint(resident.id);
      if (diff) {
        const summaryParts = [
          ...diff.added.slice(0, 2).map((n) => `+ ${n}`),
          ...(diff.changed || []).slice(0, 2).map((n) => `~ ${n}`),
          ...diff.removed.slice(0, 2).map((n) => `- ${n}`)
        ];
        diffSlot.innerHTML = `
          <div class="rt-diff-strip">
            <span>Alterado desde ${esc(diff.dateShort)}: ${esc(summaryParts.join(' · '))}</span>
            <button type="button" class="rt-diff-link" id="rt-diff-details">Ver detalhes</button>
          </div>
        `;
        diffSlot.querySelector('#rt-diff-details')?.addEventListener('click', () => this.openHistoryModal());
      } else {
        diffSlot.innerHTML = '';
      }

      // Corpo principal: se sem plano e sem editor aberto, mostra cartão compacto de 3 ações
      const recipesInPront = this.findProntuarioRecipes(resident);
      if (plan.length === 0 && !this.inlineOpen) {
        bottom.style.display = 'none';
        body.innerHTML = `
          <div class="rt-empty-card">
            <div class="rt-empty-ico">${ICO.pill}</div>
            <div style="font-size:15px;font-weight:600;color:#fff;">Sem plano de medicações</div>
            ${canEdit ? `
              <div class="rt-empty-actions">
                <button type="button" class="rt-btn rt-btn-primary" id="rt-empty-from-rec" style="width:100%;" ${recipesInPront.length === 0 ? 'title="Nenhuma receita anterior encontrada no prontuário"' : ''}>Criar a partir da última receita${recipesInPront.length ? ` (${recipesInPront[0].d?.slice(0, 10) || 'Prontuário'})` : ''}</button>
                <button type="button" class="rt-btn rt-btn-ghost" id="rt-empty-copy-other" style="width:100%;">Copiar plano de outro morador</button>
                <button type="button" class="rt-btn rt-btn-ghost" id="rt-empty-add-med" style="width:100%;">Adicionar medicação</button>
              </div>
            ` : ''}
          </div>
        `;
        body.querySelector('#rt-empty-from-rec')?.addEventListener('click', () => this.openImportFromRecipeModal());
        body.querySelector('#rt-empty-copy-other')?.addEventListener('click', () => this.openCopyPlanModal('from'));
        body.querySelector('#rt-empty-add-med')?.addEventListener('click', () => this.openInlineEditor(null));
        return;
      }

      // Plano existente ou editor aberto
      const psyActive = activeItems.filter((i) => i.tipo === 'psicotropica');
      const clinActive = activeItems.filter((i) => i.tipo !== 'psicotropica');

      const buildSection = (secKey, label, items, isSuspended = false) => {
        if (!items.length) return '';
        const isOpen = !this.collapsedSections.has(secKey);
        return `
          <div class="rt-section-block" data-sec-key="${secKey}">
            <button type="button" class="rt-section-toggle" data-toggle-sec="${secKey}" aria-expanded="${isOpen}">
              <span>${esc(label)} (${items.length})</span>
              ${ICO.chevDown}
            </button>
            ${isOpen ? `
              <table class="rt-plan-table">
                <caption>${esc(label)}</caption>
                <thead>
                  <tr>
                    <th scope="col" style="width:52px;"></th>
                    <th scope="col">Medicação</th>
                    <th scope="col" style="width:118px;">Posologia</th>
                    <th scope="col" style="width:128px;">Embalagem</th>
                    <th scope="col" style="width:150px;">Observação</th>
                    <th scope="col" style="width:106px;"></th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((it) => {
                    const checked = !isSuspended && this.checkedPlanIds.has(it.id);
                    const isNew = this.lastAddedId === it.id;
                    const p = it.posologia || {};
                    const isSosOnly = p.seNecessario && !p.manha && !p.tarde && !p.noite;
                    const mtnHtml = p.textoLivre
                      ? '<span class="rt-pack-chip">Livre</span>'
                      : (isSosOnly
                        ? '<span class="rt-pack-chip">Se nec.</span>'
                        : `<span class="rt-mtn-pills" aria-label="Manhã ${fmtDosePill(p.manha)}, Tarde ${fmtDosePill(p.tarde)}, Noite ${fmtDosePill(p.noite)}">
                             <span class="rt-mtn-pill ${p.manha > 0 ? 'is-on' : ''}">${fmtDosePill(p.manha)}</span>
                             <span class="rt-mtn-pill ${p.tarde > 0 ? 'is-on' : ''}">${fmtDosePill(p.tarde)}</span>
                             <span class="rt-mtn-pill ${p.noite > 0 ? 'is-on' : ''}">${fmtDosePill(p.noite)}</span>
                           </span>`);
                    return `
                      <tr class="${(!isSuspended && !checked) ? 'is-unchecked' : ''} ${isNew ? 'is-new-flash' : ''}" data-plan-row="${esc(it.id)}" draggable="${canEdit && !isSuspended ? 'true' : 'false'}">
                        <td>
                          <div style="display:flex;align-items:center;gap:4px;">
                            ${canEdit && !isSuspended ? `<span class="rt-drag-handle" title="Arrastar para reordenar" aria-hidden="true">${ICO.grip}</span>` : ''}
                            ${!isSuspended ? `<input type="checkbox" class="rt-chk" data-plan-chk="${esc(it.id)}" ${checked ? 'checked' : ''} aria-label="Incluir ${esc(it.nome)} ${esc(it.concentracao)} nesta impressão">` : ''}
                          </div>
                        </td>
                        <td data-row-edit="${esc(it.id)}" style="cursor:${canEdit ? 'pointer' : 'default'};">
                          <div class="rt-med-cell-title">
                            <span class="rt-med-main-name">${esc(it.nome)}</span>
                            ${it.concentracao ? `<span class="rt-med-conc">${esc(it.concentracao)}</span>` : ''}
                            <button type="button" class="rt-type-chip-sm" data-flip-type="${esc(it.id)}" title="Clique para alternar entre Psicotrópica e Clínica">Tipo: ${it.tipo === 'psicotropica' ? 'Psicotrópica' : 'Clínica'}</button>
                          </div>
                          <div class="rt-med-extenso" title="${esc(it.textoPosologia)}">${esc(it.textoPosologia)}</div>
                        </td>
                        <td>${mtnHtml}</td>
                        <td><span class="rt-pack-chip">${esc(it.embalagem || 'Uso contínuo')}</span></td>
                        <td><div class="rt-obs-cell" title="${esc(it.observacao || it.motivoSuspensao || '')}">${esc(it.observacao || (isSuspended && it.motivoSuspensao ? `Motivo: ${it.motivoSuspensao}` : '—'))}</div></td>
                        <td>
                          <div class="rt-row-actions">
                            ${canEdit ? `
                              <button type="button" class="rt-row-icon-btn" data-act-edit="${esc(it.id)}" title="Editar" aria-label="Editar ${esc(it.nome)}">${ICO.edit}</button>
                              <button type="button" class="rt-row-icon-btn" data-act-suspend="${esc(it.id)}" title="${isSuspended ? 'Reativar' : 'Suspender'}" aria-label="${isSuspended ? 'Reativar' : 'Suspender'} ${esc(it.nome)}">${isSuspended ? ICO.play : ICO.pause}</button>
                              <button type="button" class="rt-row-icon-btn" data-act-more="${esc(it.id)}" title="Mais ações" aria-label="Mais ações para ${esc(it.nome)}">${ICO.more}</button>
                            ` : ''}
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            ` : ''}
          </div>
        `;
      };

      body.innerHTML = `
        <div class="rt-plan-top-strip">
          ${canEdit ? `<button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" id="rt-btn-open-add">${ICO.plus}<span>Adicionar medicação</span></button>` : '<span></span>'}
          ${canEdit && recipesInPront.length ? `<button type="button" class="rt-link-btn" id="rt-btn-import-inline">Importar da última receita</button>` : ''}
        </div>
        ${this.inlineOpen ? this.renderInlineEditorHtml(resident) : ''}
        ${buildSection('psicotropicas', 'Psicotrópicas', psyActive, false)}
        ${buildSection('clinicas', 'Clínicas', clinActive, false)}
        ${buildSection('suspensas', 'Suspensas', suspendedItems, true)}
      `;

      // Bindings do corpo
      body.querySelector('#rt-btn-open-add')?.addEventListener('click', () => {
        if (this.inlineOpen && !this.editingItemId) this.closeInlineEditor(true);
        else this.openInlineEditor(null);
      });
      body.querySelector('#rt-btn-import-inline')?.addEventListener('click', () => this.openImportFromRecipeModal());

      if (this.inlineOpen) this.bindInlineEditorEvents(body);

      body.querySelectorAll('[data-toggle-sec]').forEach((b) => {
        b.addEventListener('click', () => {
          const k = b.dataset.toggleSec;
          if (this.collapsedSections.has(k)) this.collapsedSections.delete(k);
          else this.collapsedSections.add(k);
          this.renderRightPlan();
        });
      });

      body.querySelectorAll('[data-plan-chk]').forEach((cb) => {
        cb.addEventListener('change', () => {
          const id = cb.dataset.planChk;
          if (cb.checked) this.checkedPlanIds.add(id);
          else this.checkedPlanIds.delete(id);
          this.renderRightPlan();
        });
      });

      body.querySelectorAll('[data-flip-type]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (!canEdit) return;
          const id = b.dataset.flipType;
          this.captureUndo(resident.id);
          const item = plan.find((x) => x.id === id);
          if (!item) return;
          item.tipo = item.tipo === 'psicotropica' ? 'clinica' : 'psicotropica';
          item.tipoOrigem = 'manual';
          item.atualizadoPor = this.currentAuthor();
          item.atualizadoEm = new Date().toISOString();
          this.recordAudit(resident.id, 'Alterou classificação', `${item.nome} → ${item.tipo}`);
          this.saveStore();
          this.renderRightPlan();
          this.showToast('Classificação atualizada.', true);
        });
      });

      body.querySelectorAll('[data-row-edit]').forEach((td) => {
        td.addEventListener('click', () => {
          if (!canEdit) return;
          const item = plan.find((x) => x.id === td.dataset.rowEdit);
          if (item) this.openInlineEditor(item);
        });
      });

      body.querySelectorAll('[data-act-edit]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const item = plan.find((x) => x.id === b.dataset.actEdit);
          if (item) this.openInlineEditor(item);
        });
      });

      body.querySelectorAll('[data-act-suspend]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const item = plan.find((x) => x.id === b.dataset.actSuspend);
          if (!item) return;
          this.captureUndo(resident.id);
          const nextStatus = item.status === 'suspenso' ? 'ativo' : 'suspenso';
          item.status = nextStatus;
          item.atualizadoPor = this.currentAuthor();
          item.atualizadoEm = new Date().toISOString();
          if (nextStatus === 'suspenso') this.checkedPlanIds.delete(item.id);
          else this.checkedPlanIds.add(item.id);
          this.recordAudit(resident.id, nextStatus === 'suspenso' ? 'Suspendeu medicação' : 'Reativou medicação', `${item.nome} ${item.concentracao}`.trim());
          this.saveStore();
          this.renderLeftList();
          this.renderRightPlan();
          this.showToast(nextStatus === 'suspenso' ? 'Medicação suspensa.' : 'Medicação reativada.', true);
        });
      });

      body.querySelectorAll('[data-act-more]').forEach((b) => {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          const item = plan.find((x) => x.id === b.dataset.actMore);
          if (!item) return;
          this.openPopover(b, [
            {
              label: 'Aplicar a vários moradores',
              onClick: () => this.openApplyToManyModal(item)
            },
            {
              label: 'Copiar (00-00-00)',
              onClick: () => {
                const appIt = this.toAppItem(item);
                const txt = global.App?.formatItemForCopy ? App.formatItemForCopy(appIt) : `${item.nome} ${item.concentracao}`;
                if (global.App?.copyToClipboard) App.copyToClipboard(txt).then(() => this.showToast(`Copiado: ${txt}`));
              }
            },
            {
              label: 'Excluir do plano',
              danger: true,
              onClick: () => {
                const runDel = () => {
                  this.captureUndo(resident.id);
                  // Soft Delete obrigatório (LGPD/CFM — T06.9): preserva item cancelado no plano com trilha de auditoria
                  const allPlan = this.getAllPlanWithHistory(resident.id);
                  const target = allPlan.find((x) => x && x.id === item.id);
                  if (target) {
                    target.status = 'cancelado';
                    target.canceladoEm = new Date().toISOString();
                    target.canceladoPor = this.currentAuthor();
                  }
                  this.store.planos[resident.id] = allPlan;
                  this.checkedPlanIds.delete(item.id);
                  this.recordAudit(resident.id, 'Cancelou medicação do plano', `${item.nome} ${item.concentracao}`.trim());
                  global.PrescriptAudit?.log('cancelou_receita', {
                    entidade: 'residencia_item',
                    entidadeId: String(item.id),
                    detalhesResumidos: 'Medicação cancelada via Soft Delete no plano da Residência Terapêutica'
                  });
                  this.saveStore(true, resident.id);
                  this.renderLeftList();
                  this.renderRightPlan();
                  this.showToast('Medicação removida do plano ativo (histórico preservado).', true);
                };
                if (global.PrescriptAdminGuard) {
                  PrescriptAdminGuard.requireAuth(`Excluir "${item.nome}" do plano terapêutico`, runDel);
                } else {
                  runDel();
                }
              }
            }
          ]);
        });
      });

      // Drag-and-drop reordenação dentro da seção
      let dragId = null;
      body.querySelectorAll('tr[draggable="true"]').forEach((tr) => {
        tr.addEventListener('dragstart', () => { dragId = tr.dataset.planRow; });
        tr.addEventListener('dragover', (e) => e.preventDefault());
        tr.addEventListener('drop', (e) => {
          e.preventDefault();
          const targetId = tr.dataset.planRow;
          if (!dragId || dragId === targetId) return;
          const list = [...this.getPlan(resident.id)];
          const fromIdx = list.findIndex((x) => x.id === dragId);
          const toIdx = list.findIndex((x) => x.id === targetId);
          if (fromIdx < 0 || toIdx < 0 || list[fromIdx].tipo !== list[toIdx].tipo) return;
          const [moved] = list.splice(fromIdx, 1);
          list.splice(toIdx, 0, moved);
          this.store.planos[resident.id] = list;
          this.saveStore();
          this.renderRightPlan();
        });
      });

      // Barra inferior fixa
      if (activeItems.length > 0) {
        const hasControlled = selectedActive.some((i) => isControlledMed(i.medicamentoId || i.nome));
        const notIncl = plan.length - selectedActive.length;
        const centerMsg = TABELA_DIVISAO_RECEITAS
          ? `Serão geradas ${hasControlled ? 2 : 1} receitas conforme tabela validada`
          : (hasControlled
            ? `Confira o tipo de receita exigido para controlados${notIncl > 0 ? ` · ${notIncl} não incluído${notIncl > 1 ? 's' : ''}` : ''}`
            : (notIncl > 0 ? `${notIncl} não incluído${notIncl > 1 ? 's' : ''}` : 'Receita única A4'));

        const allSel = selectedActive.length === activeItems.length;
        bottom.style.display = 'flex';
        bottom.innerHTML = `
          <div class="rt-bottom-left">
            <span>${selectedActive.length} de ${activeItems.length} selecionadas</span>
            <button type="button" class="rt-link-btn" id="rt-toggle-all-plan">${allSel ? 'Desmarcar todas' : 'Selecionar todas'}</button>
          </div>
          <div class="rt-bottom-center">${esc(centerMsg)}</div>
          <div class="rt-bottom-right" id="rt-bottom-actions">
            <button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" id="rt-bot-preview" ${nothingToPrint ? 'disabled' : ''}>Pré-visualizar</button>
            ${canEdit ? `<button type="button" class="rt-btn rt-btn-primary" style="height:38px;" id="rt-bot-print" ${nothingToPrint ? 'disabled' : ''}>${ICO.print}<span>${printLabel}</span></button>` : ''}
          </div>
        `;
        bottom.querySelector('#rt-toggle-all-plan')?.addEventListener('click', () => {
          if (allSel) this.checkedPlanIds.clear();
          else activeItems.forEach((i) => this.checkedPlanIds.add(i.id));
          this.renderRightPlan();
        });
        bottom.querySelector('#rt-bot-preview')?.addEventListener('click', () => this.openPreviewModal());
        bottom.querySelector('#rt-bot-print')?.addEventListener('click', () => this.printResident(resident.id));

        // Oculta botões repetidos na barra inferior se a lista não rolar
        requestAnimationFrame(() => {
          const actBox = document.getElementById('rt-bottom-actions');
          if (actBox && body) {
            actBox.style.display = body.scrollHeight > body.clientHeight + 8 ? 'flex' : 'none';
          }
        });
      } else {
        bottom.style.display = 'none';
      }

      if (liveEl) {
        liveEl.textContent = `${selectedActive.length} de ${activeItems.length} selecionadas`;
      }
    },

    renderInlineEditorHtml(resident) {
      const d = this.inlineDraft;
      const favs = this.getHouseFavorites(resident.casa);
      return `
        <div class="rt-inline-editor" id="rt-inline-editor">
          ${favs.length && !this.editingItemId ? `
            <div class="rt-presets-row" aria-label="Favoritos da casa">
              <span style="font-size:11px;color:var(--rt-ink-55);">Usadas em ${esc(resident.casa)}:</span>
              ${favs.map((f) => `<button type="button" class="rt-preset-chip" data-house-fav="${esc(f)}">${esc(f)}</button>`).join('')}
            </div>
          ` : ''}

          <div class="rt-inline-row-1">
            <div class="rt-field-wrap">
              <label class="rt-field-label" for="rt-inline-med-input">Medicamento (lista do app)</label>
              <input type="text" id="rt-inline-med-input" class="rt-field-input" data-field="rt-med" value="${esc(d.displayMed)}" placeholder="Buscar medicação…" autocomplete="off">
              <div class="rt-ac-menu" id="rt-inline-ac-menu" role="listbox"></div>
            </div>
            <div class="rt-field-wrap">
              <label class="rt-field-label">Embalagem</label>
              <button type="button" class="rt-custom-select-btn" id="rt-inline-pack-btn" aria-haspopup="listbox">
                <span>${esc(d.embalagem)}</span>${ICO.chevDown}
              </button>
            </div>
          </div>

          <div class="rt-presets-row" role="group" aria-label="Presets de posologia">
            ${PRESETS_POSOLOGIA.map((pr) => `
              <button type="button" class="rt-preset-chip ${d.preset === pr ? 'is-active' : ''}" data-poso-preset="${pr}">${pr === 'SOS' ? 'Se necessário' : pr}</button>
            `).join('')}
            <button type="button" class="rt-preset-chip ${d.showSteppers ? 'is-active' : ''}" data-poso-preset="CUSTOM">Personalizar</button>
          </div>

          ${d.showSteppers ? `
            <div class="rt-steppers-grid">
              ${[['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']].map(([k, lbl]) => `
                <div class="rt-stepper-box">
                  <span class="rt-field-label">${lbl}</span>
                  <div class="rt-stepper-ctrl">
                    <button type="button" class="rt-step-btn" data-step-k="${k}" data-step-d="-0.5" aria-label="Diminuir ${lbl}">−</button>
                    <span class="rt-step-val">${fmtDosePill(d[k])}</span>
                    <button type="button" class="rt-step-btn" data-step-k="${k}" data-step-d="0.5" aria-label="Aumentar ${lbl}">+</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : ''}

          ${d.showObs ? `
            <div class="rt-field-wrap">
              <label class="rt-field-label" for="rt-inline-obs">${(!d.manha && !d.tarde && !d.noite && d.textoLivre) ? 'Posologia livre' : 'Observação ou posologia livre'}</label>
              <input type="text" id="rt-inline-obs" class="rt-field-input" data-field="rt-obs" value="${esc(d.textoLivre && d.observacao && d.textoLivre !== d.observacao ? `${d.textoLivre} — ${d.observacao}` : (d.textoLivre || d.observacao))}" placeholder="Ex: tomar após o jantar, 1 ampola IM a cada 30 dias…">
            </div>
          ` : ''}

          <div class="rt-inline-footer">
            <button type="button" class="rt-link-btn" id="rt-toggle-obs">${d.showObs ? 'Ocultar observação' : 'Observação ou posologia livre'}</button>
            <div style="display:flex;gap:8px;">
              <button type="button" class="rt-btn rt-btn-sm rt-btn-ghost" id="rt-inline-cancel">Cancelar (Esc)</button>
              <button type="button" class="rt-btn rt-btn-primary" style="height:36px;" id="rt-inline-commit">${ICO.check}<span>${this.editingItemId ? 'Salvar' : 'Adicionar'} (Enter)</span></button>
            </div>
          </div>
        </div>
      `;
    },

    bindInlineEditorEvents(body) {
      const medIn = body.querySelector('#rt-inline-med-input');
      const acMenu = body.querySelector('#rt-inline-ac-menu');
      const catalog = this.getCatalogMeds();
      let acIdx = 0;
      let acMatches = [];

      const renderAc = () => {
        if (!acMenu || !medIn) return;
        const q = medIn.value.trim();
        const qN = norm(q);
        if (!qN) { acMenu.classList.remove('is-open'); return; }
        acMatches = catalog
          .filter((m) => norm(m).includes(qN))
          .sort((a, b) => {
            const pa = parseMedParts(a);
            const pb = parseMedParts(b);
            const cmp = norm(pa.nome).localeCompare(norm(pb.nome), 'pt-BR');
            if (cmp !== 0) return cmp;
            const na = parseFloat((pa.conc.match(/\d+(?:[.,]\d+)?/) || ['0'])[0].replace(',', '.')) || 0;
            const nb = parseFloat((pb.conc.match(/\d+(?:[.,]\d+)?/) || ['0'])[0].replace(',', '.')) || 0;
            return na - nb;
          })
          .slice(0, 12);
        acIdx = 0;

        let html = acMatches.map((raw, i) => {
          const p = parseMedParts(raw);
          const tipo = inferMedType(raw) === 'psicotropica' ? 'Psicotrópica' : 'Clínica';
          return `<button type="button" class="rt-ac-item ${i === 0 ? 'is-active' : ''}" data-ac-pick="${esc(raw)}"><span>${highlightMatch(p.full, q)}</span><span style="font-size:11px;color:#7cc8ff;">${tipo}</span></button>`;
        }).join('');

        if (!acMatches.length) {
          html = `<button type="button" class="rt-ac-item is-active" data-ac-free="${esc(q)}"><span>Adicionar "${esc(q)}" como item livre</span><span style="font-size:11px;color:#7cc8ff;">Livre</span></button>`;
        }

        acMenu.innerHTML = html;
        acMenu.classList.add('is-open');

        acMenu.querySelectorAll('[data-ac-pick]').forEach((b) => {
          b.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const raw = b.dataset.acPick;
            const p = parseMedParts(raw);
            this.inlineDraft.rawMed = raw;
            this.inlineDraft.displayMed = p.full;
            medIn.value = p.full;
            acMenu.classList.remove('is-open');
          });
        });
        acMenu.querySelector('[data-ac-free]')?.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const free = e.currentTarget.dataset.acFree;
          this.inlineDraft.rawMed = free;
          this.inlineDraft.displayMed = free;
          acMenu.classList.remove('is-open');
        });
      };

      medIn?.addEventListener('input', () => {
        this.inlineDraft.rawMed = '';
        this.inlineDraft.displayMed = medIn.value;
        renderAc();
      });
      medIn?.addEventListener('blur', () => setTimeout(() => acMenu?.classList.remove('is-open'), 150));
      medIn?.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.closeInlineEditor(true);
          return;
        }
        if (acMenu?.classList.contains('is-open')) {
          const items = [...acMenu.querySelectorAll('.rt-ac-item')];
          if (e.key === 'ArrowDown' && items.length) {
            e.preventDefault();
            acIdx = (acIdx + 1) % items.length;
            items.forEach((el, i) => el.classList.toggle('is-active', i === acIdx));
            return;
          }
          if (e.key === 'ArrowUp' && items.length) {
            e.preventDefault();
            acIdx = (acIdx - 1 + items.length) % items.length;
            items.forEach((el, i) => el.classList.toggle('is-active', i === acIdx));
            return;
          }
          if (e.key === 'Enter' && items[acIdx]) {
            e.preventDefault();
            items[acIdx].dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            return;
          }
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          this.commitInlineDraft();
        }
      });

      body.querySelectorAll('[data-house-fav]').forEach((b) => {
        b.addEventListener('click', () => {
          this.inlineDraft.rawMed = b.dataset.houseFav;
          this.inlineDraft.displayMed = b.dataset.houseFav;
          if (medIn) medIn.value = b.dataset.houseFav;
        });
      });

      body.querySelectorAll('[data-poso-preset]').forEach((b) => {
        b.addEventListener('click', () => this.applyPresetToDraft(b.dataset.posoPreset));
      });

      body.querySelectorAll('[data-step-k]').forEach((b) => {
        b.addEventListener('click', () => {
          const k = b.dataset.stepK;
          const d = parseFloat(b.dataset.stepD);
          this.inlineDraft[k] = Math.max(0, Math.round(((this.inlineDraft[k] || 0) + d) * 100) / 100);
          this.inlineDraft.preset = 'CUSTOM';
          this.renderRightPlan();
        });
      });

      body.querySelector('#rt-inline-pack-btn')?.addEventListener('click', (e) => {
        this.openPopover(e.currentTarget, EMBALAGENS.map((emb) => ({
          label: emb,
          onClick: () => {
            this.inlineDraft.embalagem = emb;
            this.renderRightPlan();
          }
        })));
      });

      body.querySelector('#rt-toggle-obs')?.addEventListener('click', () => {
        this.inlineDraft.showObs = !this.inlineDraft.showObs;
        this.renderRightPlan();
        if (this.inlineDraft.showObs) setTimeout(() => document.getElementById('rt-inline-obs')?.focus(), 30);
      });

      const obsIn = body.querySelector('#rt-inline-obs');
      obsIn?.addEventListener('input', () => {
        const hasStructuredDose = (this.inlineDraft.manha || 0) > 0 || (this.inlineDraft.tarde || 0) > 0 || (this.inlineDraft.noite || 0) > 0;
        if (!hasStructuredDose) {
          // Edição em modo texto livre: evita duplicação entre textoLivre e observacao (T06.8)
          this.inlineDraft.textoLivre = obsIn.value;
          this.inlineDraft.observacao = '';
        } else {
          this.inlineDraft.observacao = obsIn.value;
          this.inlineDraft.textoLivre = '';
        }
      });
      obsIn?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); this.commitInlineDraft(); }
        if (e.key === 'Escape') { e.preventDefault(); this.closeInlineEditor(true); }
      });

      body.querySelector('#rt-inline-cancel')?.addEventListener('click', () => this.closeInlineEditor(true));
      body.querySelector('#rt-inline-commit')?.addEventListener('click', () => this.commitInlineDraft());
    },

    /* ---------------- ABERTURA, FECHAMENTO, ROTA E ATALHOS ---------------- */
    open(options = {}) {
      this.loadStore();
      this.mountDOM();

      if (global.LmeStudio?.isActive?.()) global.LmeStudio.exitMode({ silent: true });
      if (global.PrescriptInternamento?.isActive?.()) global.PrescriptInternamento.exitMode(true);
      if (global.PrescriptAgenda?.ui?.close) PrescriptAgenda.ui.close();
      if (global.PrescriptManual?.close) PrescriptManual.close();
      if (global.ProntuarioPanel?.close) ProntuarioPanel.close();

      // Auto-colapsar barra abaixo de 1500px
      const sb = document.getElementById('prescript-nav-sidebar');
      if (AUTOCOLAPSAR_BARRA && window.innerWidth < 1500 && sb && !sb.classList.contains('is-collapsed')) {
        this.sidebarWasExpanded = true;
        if (global.PrescriptSidebar?.collapse) PrescriptSidebar.collapse();
        else sb.classList.add('is-collapsed');
      }

      if (!this.selectedResidentId) {
        const lastSaved = this.isProtectedLocalStorageMode() ? null : (() => { try { return localStorage.getItem(LAST_RES_KEY); } catch { return null; } })();
        this.selectedResidentId = options.residentId || (this.getResident(lastSaved)?.id) || this.getActiveResidents()[0]?.id || null;
      } else if (options.residentId && this.getResident(options.residentId)) {
        this.selectedResidentId = options.residentId;
      }

      if (this.selectedResidentId) this.syncSelectionForResident(this.selectedResidentId);

      if (typeof options.onlyRenewal === 'boolean') {
        this.onlyRenewal = options.onlyRenewal;
      }

      this.active = true;
      this.privacyLocked = false;
      document.body.classList.add('rt-mode-active');
      document.getElementById('rt-workspace')?.classList.remove('is-privacy-locked');
      if (typeof this._setZonesInert === 'function') this._setZonesInert(false);

      const activeNavId = this.onlyRenewal ? 'nav-item-renewals' : 'nav-item-rt';
      if (global.PrescriptSidebar?.setActiveItem) {
        global.PrescriptSidebar.setActiveItem(activeNavId);
      } else {
        document.querySelectorAll('#prescript-nav-sidebar .sidebar-nav-item').forEach((el) => el.classList.remove('active'));
        document.getElementById(activeNavId)?.classList.add('active');
      }

      this.syncOfflineStrip();
      this.renderLeftList(true);
      this.renderRightPlan();
      this.resetInactivityTimer();

      const targetHash = this.onlyRenewal
        ? '#/renovacoes'
        : (this.selectedResidentId ? `#/residencia/${encodeURIComponent(this.selectedResidentId)}` : '#/residencia');
      if (!options.skipHistory && window.location.hash !== targetHash) {
        window.history.pushState(
          { view: this.onlyRenewal ? 'renewals' : 'rt', residentId: this.selectedResidentId, onlyRenewal: this.onlyRenewal },
          this.onlyRenewal ? 'Renovações · Prescript' : 'Residências terapêuticas · Prescript',
          targetHash
        );
      }
    },

    close(options = {}) {
      const wasActive = !!(this.active || document.body.classList.contains('rt-mode-active'));
      if (!wasActive) return;
      this.active = false;
      clearTimeout(this.inactivityTimer);
      this.closePopover();
      document.body.classList.remove('rt-mode-active');
      document.getElementById('nav-item-rt')?.classList.remove('active');
      document.getElementById('nav-item-renewals')?.classList.remove('active');

      if (!options.keepHash && /^#\/(residencia|renovacoes)/i.test(window.location.hash || '')) {
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (_) {}
      }

      if (this.sidebarWasExpanded) {
        this.sidebarWasExpanded = false;
        if (global.PrescriptSidebar?.expand) PrescriptSidebar.expand();
        else document.getElementById('prescript-nav-sidebar')?.classList.remove('is-collapsed');
      }
    },

    // T06.6: limpeza integral de RAM, DOM, timers e storage no logout (LGPD)
    resetForLogout() {
      clearTimeout(this.inactivityTimer);
      clearTimeout(this.undoTimer);
      this.inactivityTimer = null;
      this.undoTimer = null;
      this.closePopover();
      document.querySelectorAll('.rt-modal-overlay').forEach((m) => m.remove());
      this.close();
      this.store = null;
      this.selectedResidentId = null;
      this.checkedPlanIds.clear();
      this.batchSelectedIds.clear();
      this.batchMode = false;
      this.inlineOpen = false;
      this.editingItemId = null;
      this.inlineDraft = null;
      this.lastUndoSnapshot = null;
      this.privacyLocked = false;
      this.searchQuery = '';
      if (typeof this._setZonesInert === 'function') this._setZonesInert(false);
      ['rt-residents-list', 'rt-plan-header', 'rt-plan-body', 'rt-diff-slot'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = '';
      });
      try {
        localStorage.removeItem(LAST_RES_KEY);
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {}
      this.updateSidebarBadge();
    },

    bindNavigationAndShortcuts() {
      const navRt = document.getElementById('nav-item-rt');
      if (navRt && !navRt.__rtBound) {
        navRt.__rtBound = true;
        navRt.addEventListener('click', (e) => {
          e.preventDefault();
          this.open({ onlyRenewal: false });
        });
      }

      const navRenewals = document.getElementById('nav-item-renewals');
      if (navRenewals && !navRenewals.__rtRenewBound) {
        navRenewals.__rtRenewBound = true;
        navRenewals.addEventListener('click', (e) => {
          e.preventDefault();
          this.open({ onlyRenewal: true });
        });
      }

      // Qualquer item de navegação de tela na barra lateral encerra a aba Residências imediatamente em capture phase
      const exitNavIds = new Set([
        'nav-item-prescription',
        'nav-item-patients',
        'nav-item-lme',
        'nav-item-internamento',
        'nav-item-agenda',
        'nav-item-meds'
      ]);
      const sidebar = document.getElementById('prescript-nav-sidebar');
      if (sidebar && !sidebar.__rtExitDelegated) {
        sidebar.__rtExitDelegated = true;
        sidebar.addEventListener('click', (e) => {
          const btn = e.target && e.target.closest ? e.target.closest('.sidebar-nav-item') : null;
          if (!btn || btn.id === 'nav-item-rt' || btn.id === 'nav-item-renewals') return;
          if (!exitNavIds.has(btn.id)) return;
          if (this.active || document.body.classList.contains('rt-mode-active')) {
            this.close();
          }
        }, true);
      }

      const syncHash = () => {
        const h = window.location.hash || '';
        if (h.startsWith('#/renovacoes')) {
          this.open({ onlyRenewal: true, skipHistory: true });
        } else if (h.startsWith('#/residencia')) {
          const parts = h.split('/');
          const residentId = parts[2] ? decodeURIComponent(parts[2]) : null;
          this.open({ onlyRenewal: false, residentId, skipHistory: true });
        } else if (this.active) {
          this.close();
          if (h === '#/agenda' && global.PrescriptAgenda?.ui) PrescriptAgenda.ui.open();
          else if (/^#\/(medicamentos|minhas-medicacoes|guia)/i.test(h) && global.PrescriptManual) PrescriptManual.open({ skipHistory: true });
          else if (h.includes('prontuario') && global.ProntuarioPanel) ProntuarioPanel.open();
          else if (global.App && typeof App.focusPrescription === 'function') App.focusPrescription();
        }
      };
      window.addEventListener('popstate', syncHash);
      window.addEventListener('hashchange', syncHash);

      // Atalhos: Alt+M global; dentro da aba: ↑/↓, P, A, /, Ctrl+A
      document.addEventListener('keydown', (e) => {
        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'm') {
          e.preventDefault();
          this.open();
          return;
        }
        if (!this.active) return;

        const tag = (document.activeElement?.tagName || '').toUpperCase();
        const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !inField) {
          e.preventDefault();
          const active = this.getPlan(this.selectedResidentId).filter((i) => i.status === 'ativo');
          active.forEach((i) => this.checkedPlanIds.add(i.id));
          this.renderRightPlan();
          return;
        }
        if (inField) return;

        if (e.key === '/') {
          e.preventDefault();
          document.getElementById('rt-search-input')?.focus();
        } else if (e.key.toLowerCase() === 'a' && !e.ctrlKey && !e.altKey && this.canPrescribe()) {
          e.preventDefault();
          this.openInlineEditor(null);
        } else if (e.key.toLowerCase() === 'p' && !e.ctrlKey && !e.altKey && this.canPrescribe()) {
          e.preventDefault();
          this.printResident(this.selectedResidentId);
        } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const list = this.getFilteredResidents();
          if (!list.length) return;
          e.preventDefault();
          const currIdx = list.findIndex((r) => r.id === this.selectedResidentId);
          const nextIdx = e.key === 'ArrowDown'
            ? (currIdx + 1) % list.length
            : (currIdx - 1 + list.length) % list.length;
          this.selectResident(list[nextIdx].id);
        }
      });

      if ((window.location.hash || '').startsWith('#/residencia')) {
        setTimeout(syncHash, 350);
      }
    }
  };

  function boot() {
    PrescriptRT.loadStore();
    PrescriptRT.bindNavigationAndShortcuts();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  global.PrescriptRT = PrescriptRT;
  global.ResidenciaTerapeutica = PrescriptRT;
  global.RT_RESIDENTS = DEFAULT_RESIDENTS;
})(window);
