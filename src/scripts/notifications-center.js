/**
 * ============================================================================
 * PRESCRIPT CLOUD — CENTRAL DE NOTIFICAÇÕES CLÍNICAS EM TEMPO REAL
 * ============================================================================
 * Arquitetura de informação limpa (Dark Liquid Glass):
 *  - Separação estrita entre alertas clínicos reais, pendências do plantão e
 *    atividades do sistema (validações efêmeras de formulário ficam fora)
 *  - Lembretes rápidos de plantão em formato checklist (concluir/reabrir/excluir)
 *  - Calendário de Saúde do Mês (MS) em bloco informativo colapsável fora do
 *    contador de não lidas
 *  - Persistência isolada por ator/modo LGPD e proteção integral contra XSS
 * ============================================================================
 */
(function () {
  'use strict';

  const READ_KEY = 'prescript_notif_read_v1';
  const DISMISSED_KEY = 'prescript_notif_dismissed_v1';
  const REMINDERS_KEY = 'prescript_notif_reminders_v1';
  const ACTIVITY_KEY = 'prescript_notif_activity_v1';
  const CAMPAIGN_COLLAPSE_KEY = 'prescript_notif_campaign_open_v1';

  function getActorScope() {
    const uid = window.App?.userUID || window.__prescriptFirestoreBridge?.getCurrentUid?.() || '';
    if (uid) return `uid_${String(uid).replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const prof = window.App?.currentProfile;
    if (prof?.isAnonymous) return 'anon';
    const pname = String(prof?.name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32);
    return pname ? `prof_${pname}` : 'local';
  }

  function isProtectedStorageMode() {
    return Boolean(window.PrescriptRealtimeSync?.isCloudActive?.() || window.App?.currentProfile?.isAnonymous);
  }

  function scopedKey(baseKey) {
    return `${baseKey}_${getActorScope()}`;
  }

  function getReminderStorage() {
    return isProtectedStorageMode() ? sessionStorage : localStorage;
  }

  // Semântica rígida de ícones (SVG limpos, 16px, stroke 1.85)
  const ICONS = {
    calendar: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    campaign: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2.5"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 15.5l2 2 4-4"/></svg>',
    home: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    alert: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    rx: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    checkDouble: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>',
    checklist: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    bell: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    cloudOff: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    user: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    close: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    chevronDown: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>',
    dotRead: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/></svg>',
    dotUnread: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/></svg>'
  };

  // Mensagens efêmeras de validação de formulário / UI transitória que NÃO devem sujar a Central
  const EPHEMERAL_UI_NOISE_RE = new RegExp(
    [
      'adicione o nome do paciente',
      'preencha o nome do paciente',
      'informe o nome do paciente',
      'informe o paciente para imprimir',
      'digite o nome da medica',
      'digite primeiro',
      'digite o texto da forma de uso',
      'informe um nome para o protocolo',
      'informe a dose em pelo menos',
      'informe a quantidade de ampolas',
      'posologia incompleta',
      'est[aá] sem posologia',
      'marque ao menos um protocolo',
      'cole primeiro o texto',
      'adicione pelo menos um medicamento',
      'nenhuma medica[cç][aã]o na receita',
      'erro de sintaxe',
      'navegador n[aã]o suportado',
      'microfone ocupado',
      'nenhum som detectado',
      'nenhum microfone encontrado',
      'permiss[aã]o do microfone',
      'comando de voz',
      'prescri[cç][aã]o copiada',
      'copiad[ao] para a [aá]rea de transfer[eê]ncia',
      'sugest[aã]o cl[ií]nica aplicada',
      'folha limpa e pronta',
      'a tela j[aá] est[aá] limpa',
      'selecione pelo menos',
      'n[aã]o foi poss[ií]vel formatar'
    ].join('|'),
    'i'
  );

  // Critério estrito para reservar "Atenção clínica" apenas a alertas clínicos reais
  const REAL_CLINICAL_ALERT_RE = new RegExp(
    [
      'sobredos',
      'overdos',
      'dose acima',
      'teto (usual|m[aá]ximo|terap[eê]utico)',
      'clozapina',
      'hemograma',
      'duplicidade',
      'intera[cç][aã]o medicamentosa',
      'portaria 344',
      'lme.*(limite|6 apresenta|venc|renova|recente)',
      'alto[- ]custo.*(venc|renova|recente|6 meses)',
      'alergi',
      'contraindic',
      'atrasad[oa]s? na agenda',
      'receitas? vencidas?'
    ].join('|'),
    'i'
  );

  const SYNC_STATUS_RE = /unidade conectada|sincronizad[oa]s? em tempo real|sincroniza[cç][aã]o em tempo real/i;

  function esc(str) {
    if (window.PrescriptSanitize && typeof window.PrescriptSanitize.escapeHtml === 'function') {
      return window.PrescriptSanitize.escapeHtml(str);
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  function stripEmojis(str) {
    return String(str || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]/gu, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function normKey(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  // Horário relativo compacto com tabular-nums ("Agora", "1 min", "2 h", "30/12")
  function formatCompactRelTime(ts) {
    if (!ts) return 'Agora';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 45) return 'Agora';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} min`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} h`;
    const d = new Date(ts);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  }

  function loadSet(baseKey) {
    try {
      const store = isProtectedStorageMode() ? sessionStorage : localStorage;
      const arr = JSON.parse(store.getItem(scopedKey(baseKey)) || '[]');
      return new Set(Array.isArray(arr) ? arr.slice(-150) : []);
    } catch {
      return new Set();
    }
  }

  function saveSet(baseKey, set) {
    try {
      const store = isProtectedStorageMode() ? sessionStorage : localStorage;
      store.setItem(scopedKey(baseKey), JSON.stringify(Array.from(set).slice(-150)));
    } catch {}
  }

  function loadJson(storage, baseKey, fallback) {
    try {
      const val = JSON.parse(storage.getItem(scopedKey(baseKey)) || 'null');
      return val != null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJson(storage, baseKey, val) {
    try {
      storage.setItem(scopedKey(baseKey), JSON.stringify(val));
    } catch {}
  }

  function loadCampaignExpanded() {
    try {
      return sessionStorage.getItem(CAMPAIGN_COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  }

  const state = {
    activeTab: 'all', // 'all' | 'pending' | 'activity'
    actorScope: getActorScope(),
    readIds: loadSet(READ_KEY),
    dismissedIds: loadSet(DISMISSED_KEY),
    reminders: loadJson(getReminderStorage(), REMINDERS_KEY, []),
    activities: loadJson(sessionStorage, ACTIVITY_KEY, []),
    campaignExpanded: loadCampaignExpanded(),
    activeTriggerEl: null,
    lastRefreshAt: 0
  };

  function syncActorScopeIfChanged() {
    const curScope = getActorScope();
    if (curScope === state.actorScope) return;
    state.actorScope = curScope;
    state.readIds = loadSet(READ_KEY);
    state.dismissedIds = loadSet(DISMISSED_KEY);
    state.reminders = loadJson(getReminderStorage(), REMINDERS_KEY, []);
    state.activities = loadJson(sessionStorage, ACTIVITY_KEY, []);
  }

  function resetForLogout() {
    closePopover();
    const curScope = state.actorScope;
    state.readIds = new Set();
    state.dismissedIds = new Set();
    state.reminders = [];
    state.activities = [];
    state.activeTab = 'all';
    try {
      [READ_KEY, DISMISSED_KEY, REMINDERS_KEY, ACTIVITY_KEY].forEach((k) => {
        sessionStorage.removeItem(k);
        sessionStorage.removeItem(`${k}_${curScope}`);
        localStorage.removeItem(k);
        if (isProtectedStorageMode()) localStorage.removeItem(`${k}_${curScope}`);
      });
    } catch (_) {}
    refreshBadge();
  }

  function getTodayTag() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getAllNotificationTriggers() {
    const set = new Set();
    const navBtn = document.getElementById('nav-item-notifications');
    if (navBtn) set.add(navBtn);
    document.querySelectorAll('[data-notif-trigger], #top-notif-btn, #sidebar-top-notif-btn').forEach((el) => set.add(el));
    return Array.from(set);
  }

  function closePopover(opts = {}) {
    const pop = document.getElementById('sidebar-notifications-popover');
    const wasOpen = Boolean(pop && pop.classList.contains('active'));
    if (pop) {
      pop.classList.remove('active');
      pop.setAttribute('aria-hidden', 'true');
    }
    getAllNotificationTriggers().forEach((btn) => {
      btn.classList.remove('is-popover-open');
      btn.setAttribute('aria-expanded', 'false');
    });
    if (opts.restoreFocus && wasOpen && state.activeTriggerEl && document.contains(state.activeTriggerEl)) {
      try { state.activeTriggerEl.focus({ preventScroll: true }); } catch (_) {}
    }
  }

  function navigateTo(route, opts) {
    closePopover();
    if (route === 'agenda') {
      document.getElementById('nav-item-agenda')?.click();
    } else if (route === 'rt') {
      if (window.ResidenciaTerapeutica && opts && opts.onlyRenewal) {
        window.ResidenciaTerapeutica.onlyRenewal = true;
      }
      document.getElementById('nav-item-rt')?.click();
      if (window.ResidenciaTerapeutica && opts && opts.onlyRenewal) {
        setTimeout(() => {
          if (typeof window.ResidenciaTerapeutica.renderLeftList === 'function') {
            window.ResidenciaTerapeutica.renderLeftList();
          }
        }, 120);
      }
    } else if (route === 'prescription') {
      document.getElementById('nav-item-prescription')?.click();
      if (opts && opts.focusId) {
        setTimeout(() => {
          const target = document.getElementById(opts.focusId);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (typeof target.focus === 'function') target.focus();
          }
        }, 120);
      }
    } else if (route === 'profile') {
      if (window.App && typeof window.App.openMyProfilePro === 'function') {
        window.App.openMyProfilePro();
      }
    }
  }

  function getMonthlyHealthCampaign() {
    const agCore = window.PrescriptAgenda && window.PrescriptAgenda.core;
    if (!agCore || typeof agCore.campanhaDoMes !== 'function') return null;
    try {
      const camp = agCore.campanhaDoMes(new Date());
      if (!camp) return null;
      const monthName = new Date().toLocaleDateString('pt-BR', { month: 'long' });
      const monthCap = monthName.charAt(0).toUpperCase() + monthName.slice(1);
      return { text: String(camp).trim(), monthLabel: monthCap };
    } catch {
      return null;
    }
  }

  function collectLiveItems() {
    syncActorScopeIfChanged();
    const items = [];
    const today = getTodayTag();

    // 1. LEMBRETES RÁPIDOS DE PLANTÃO (checklist: pendentes primeiro, concluídos abaixo)
    (state.reminders || []).forEach((rem) => {
      if (!rem || !rem.id) return;
      const isDone = Boolean(rem.done);
      items.push({
        id: `rem:${rem.id}`,
        reminderId: rem.id,
        category: 'pending',
        priority: isDone ? 3.5 : 1,
        tone: isDone ? 'emerald' : 'checklist',
        icon: 'checklist',
        title: rem.text,
        desc: isDone ? 'Concluído no plantão' : 'Lembrete de plantão',
        time: formatCompactRelTime(rem.ts),
        ts: rem.ts || 0,
        countable: !isDone,
        isReminder: true,
        isDone
      });
    });

    // 2. SEGURANÇA CLÍNICA REAL DA PRESCRIÇÃO ATUAL (somente alertas clínicos reais, ex.: duplicidade)
    if (window.App && Array.isArray(window.App.items) && window.App.items.length > 0) {
      const seen = new Map();
      const dupes = [];
      for (const it of window.App.items) {
        const raw = (it && (it.name || it.med || it.medicamento || it.displayName || '')).trim();
        if (!raw) continue;
        const base = normKey(raw.split(/\s+\d/)[0] || raw);
        if (!base) continue;
        const count = (seen.get(base) || 0) + 1;
        seen.set(base, count);
        if (count === 2) dupes.push(raw);
      }
      if (dupes.length > 0) {
        const id = `rx-dup:${dupes.map(normKey).sort().join(',')}`;
        if (!state.dismissedIds.has(id)) {
          items.push({
            id,
            category: 'pending',
            priority: 0,
            tone: 'clinical',
            icon: 'alert',
            title: 'Possível duplicidade na receita',
            desc: `${dupes.slice(0, 2).join(', ')} aparece mais de uma vez nos itens atuais.`,
            time: 'Agora',
            countable: true,
            actionLabel: 'Revisar itens',
            onClick: () => navigateTo('prescription', { focusId: 'card-items' })
          });
        }
      }
    }

    // 3. AGENDA CLÍNICA (atrasados, compromissos de hoje e pendências)
    const agCore = window.PrescriptAgenda && window.PrescriptAgenda.core;
    if (agCore) {
      try {
        const overdue = typeof agCore.atrasados === 'function' ? agCore.atrasados() : [];
        if (overdue.length > 0) {
          const id = `ag-overdue:${today}:${overdue.length}`;
          if (!state.dismissedIds.has(id)) {
            const first = overdue[0]?.data?.titulo || 'Lembrete pendente';
            items.push({
              id,
              category: 'pending',
              priority: 0,
              tone: 'clinical',
              icon: 'alert',
              title: `${overdue.length} ${overdue.length === 1 ? 'lembrete atrasado' : 'lembretes atrasados'} na Agenda`,
              desc: overdue.length === 1 ? first : `${first} e mais ${overdue.length - 1}.`,
              time: 'Agenda',
              countable: true,
              actionLabel: 'Abrir Agenda',
              onClick: () => navigateTo('agenda')
            });
          }
        }

        const resumo = typeof agCore.hojeResumo === 'function' ? agCore.hojeResumo() : null;
        if (resumo && resumo.pendentes > 0) {
          const id = `ag-today:${today}:${resumo.pendentes}`;
          if (!state.dismissedIds.has(id)) {
            let desc = `${resumo.pendentes} ${resumo.pendentes === 1 ? 'compromisso pendente' : 'compromissos pendentes'} para hoje.`;
            if (resumo.proximo && resumo.proximo.start) {
              const hh = String(resumo.proximo.start.getHours()).padStart(2, '0');
              const mm = String(resumo.proximo.start.getMinutes()).padStart(2, '0');
              const ttl = resumo.proximo.data?.titulo || 'Próximo atendimento';
              desc = `Próximo às ${hh}:${mm} · ${ttl}`;
            }
            items.push({
              id,
              category: 'pending',
              priority: 1,
              tone: 'blue',
              icon: 'calendar',
              title: `${resumo.pendentes} ${resumo.pendentes === 1 ? 'compromisso hoje' : 'compromissos hoje'}`,
              desc,
              time: 'Hoje',
              countable: true,
              actionLabel: 'Ver Agenda',
              onClick: () => navigateTo('agenda')
            });
          }
        }

        const pends = typeof agCore.pendencias === 'function' ? agCore.pendencias() : [];
        if (pends.length > 0) {
          const id = `ag-pend:${today}:${pends.length}`;
          if (!state.dismissedIds.has(id)) {
            items.push({
              id,
              category: 'pending',
              priority: 2,
              tone: 'blue',
              icon: 'calendar',
              title: `${pends.length} ${pends.length === 1 ? 'pendência sem horário' : 'pendências sem horário'}`,
              desc: 'Itens aguardando encaixe na grade da Agenda.',
              time: 'Agenda',
              countable: true,
              actionLabel: 'Organizar',
              onClick: () => navigateTo('agenda')
            });
          }
        }
      } catch {}
    }

    // 4. RESIDÊNCIAS TERAPÊUTICAS (renovações vencidas / próximas — 100% LGPD-safe)
    const rt = window.ResidenciaTerapeutica;
    if (rt && typeof rt.getResidentStatus === 'function') {
      try {
        if (!rt.store && typeof rt.loadStore === 'function') rt.loadStore();
        const residents = (rt.store && Array.isArray(rt.store.moradores)) ? rt.store.moradores : [];
        let overdueCount = 0;
        let soonCount = 0;
        const overdueHouses = new Set();
        const soonHouses = new Set();

        for (const r of residents) {
          const st = rt.getResidentStatus(r.id);
          if (!st || !st.pending) continue;
          const house = r.casa || 'RT';
          if (st.code === 'overdue') {
            overdueCount++;
            overdueHouses.add(house);
          } else if (st.code === 'soon') {
            soonCount++;
            soonHouses.add(house);
          }
        }

        if (overdueCount > 0) {
          const id = `rt-overdue:${today}:${overdueCount}`;
          if (!state.dismissedIds.has(id)) {
            items.push({
              id,
              category: 'pending',
              priority: 0,
              tone: 'clinical',
              icon: 'home',
              title: `${overdueCount} ${overdueCount === 1 ? 'receita vencida' : 'receitas vencidas'} em RT`,
              desc: `Casas com renovação atrasada: ${Array.from(overdueHouses).join(', ')}.`,
              time: 'RT',
              countable: true,
              actionLabel: 'Renovar',
              onClick: () => navigateTo('rt', { onlyRenewal: true })
            });
          }
        }

        if (soonCount > 0) {
          const id = `rt-soon:${today}:${soonCount}`;
          if (!state.dismissedIds.has(id)) {
            items.push({
              id,
              category: 'pending',
              priority: 2,
              tone: 'blue',
              icon: 'home',
              title: `${soonCount} ${soonCount === 1 ? 'receita a renovar' : 'receitas a renovar'} em RT`,
              desc: `Ciclo próximo do vencimento (${Array.from(soonHouses).join(', ')}).`,
              time: 'RT',
              countable: true,
              actionLabel: 'Abrir RT',
              onClick: () => navigateTo('rt', { onlyRenewal: true })
            });
          }
        }
      } catch {}
    }

    // 5. CONEXÃO & PERFIL PROFISSIONAL
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      items.push({
        id: 'sys-offline',
        category: 'pending',
        priority: 0,
        tone: 'clinical',
        icon: 'cloudOff',
        title: 'Modo offline ativo',
        desc: 'Sem acesso à rede — alterações salvas neste dispositivo até reconectar.',
        time: 'Agora',
        countable: true
      });
    }

    const prof = window.App && window.App.currentProfile;
    if (prof && prof.name && !prof.crm && !prof.isAnonymous) {
      const id = `profile-no-crm:${normKey(prof.name)}`;
      if (!state.dismissedIds.has(id)) {
        items.push({
          id,
          category: 'pending',
          priority: 3,
          tone: 'blue',
          icon: 'user',
          title: 'CRM não preenchido no perfil',
          desc: 'Complete seu registro em Meus Dados para carimbo automático.',
          time: 'Perfil',
          countable: false,
          actionLabel: 'Completar',
          onClick: () => navigateTo('profile')
        });
      }
    }

    // 6. ATIVIDADES RECENTES DA SESSÃO (sem ruído de validação de formulário)
    (state.activities || []).forEach((act) => {
      if (!act || !act.id || state.dismissedIds.has(act.id)) return;
      if (EPHEMERAL_UI_NOISE_RE.test(act.desc || '')) return;
      const isAlert = act.type === 'error' || act.type === 'clinical';
      const isSuccess = act.type === 'success' || act.type === 'sync';
      items.push({
        id: act.id,
        category: act.type === 'clinical' ? 'pending' : 'activity',
        priority: act.type === 'clinical' ? 0 : 4,
        tone: isAlert ? 'clinical' : isSuccess ? 'emerald' : 'blue',
        icon: isAlert ? 'alert' : isSuccess ? 'check' : 'bell',
        title: act.title,
        desc: act.desc,
        time: formatCompactRelTime(act.ts),
        ts: act.ts,
        countable: act.type === 'error' || act.type === 'clinical',
        isActivity: true
      });
    });

    items.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return (b.ts || 0) - (a.ts || 0);
    });

    return items;
  }

  function isUnread(item) {
    if (!item) return false;
    if (item.isReminder) return !item.isDone;
    return !state.readIds.has(item.id);
  }

  function getUnreadBadgeCount(allItems) {
    const list = allItems || collectLiveItems();
    return list.filter((it) => it.countable && isUnread(it)).length;
  }

  function syncSidebarTriggers(badgeCount) {
    const pillText = badgeCount > 99 ? '99+' : String(badgeCount);
    const pills = new Set();
    const mainPill = document.getElementById('sidebar-notif-badge') ||
      document.querySelector('#nav-item-notifications .sidebar-counter-pill');
    if (mainPill) pills.add(mainPill);
    document.querySelectorAll('[data-notif-badge]').forEach((el) => pills.add(el));

    pills.forEach((pill) => {
      if (badgeCount > 0) {
        pill.textContent = pillText;
        pill.classList.remove('hidden');
        pill.style.display = '';
        pill.style.opacity = '';
        pill.style.transform = '';
      } else {
        pill.textContent = '0';
        pill.classList.add('hidden');
        pill.style.display = 'none';
      }
    });

    const ariaText = badgeCount > 0
      ? `Notificações (${badgeCount} ${badgeCount === 1 ? 'pendente' : 'pendentes'})`
      : 'Notificações';

    getAllNotificationTriggers().forEach((trigger) => {
      trigger.classList.toggle('has-unread', badgeCount > 0);
      trigger.setAttribute('data-unread-count', String(badgeCount));
      trigger.setAttribute('aria-label', ariaText);
    });
  }

  function refreshBadge() {
    const items = collectLiveItems();
    const badgeCount = getUnreadBadgeCount(items);
    syncSidebarTriggers(badgeCount);

    const pop = document.getElementById('sidebar-notifications-popover');
    if (pop && pop.classList.contains('active')) {
      renderPopover(pop, items, 'flip');
    }
  }

  function recordActivity(msg, type, opts) {
    const options = (opts && typeof opts === 'object') ? opts : {};
    if (options.ephemeral === true || options.recordInCenter === false) return;

    const clean = stripEmojis(msg);
    if (!clean) return;

    // 1. Bloqueia validações efêmeras de formulário (nunca entram na Central como "Atenção clínica")
    if (EPHEMERAL_UI_NOISE_RE.test(clean) && !options.clinical) {
      return;
    }

    const now = Date.now();
    // Evita duplicar evento idêntico em menos de 5 segundos
    const prev = state.activities[0];
    if (prev && prev.desc === clean && (now - prev.ts) < 5000) return;

    // 2. Status de sincronização em tempo real: título específico, sem duplicação e já lido
    if (SYNC_STATUS_RE.test(clean)) {
      const existingSyncIdx = state.activities.findIndex((a) => a && a.type === 'sync');
      const syncEntry = {
        id: existingSyncIdx >= 0 ? state.activities[existingSyncIdx].id : `act:sync:${now}`,
        title: 'Sincronização em tempo real',
        desc: clean,
        type: 'sync',
        ts: now
      };
      if (existingSyncIdx >= 0) {
        state.activities.splice(existingSyncIdx, 1);
      }
      state.activities.unshift(syncEntry);
      if (state.activities.length > 25) state.activities.length = 25;
      saveJson(sessionStorage, ACTIVITY_KEY, state.activities);
      state.readIds.add(syncEntry.id);
      saveSet(READ_KEY, state.readIds);
      refreshBadge();
      return;
    }

    // 3. Classificação semântica estrita: "Atenção clínica" SOMENTE para alertas clínicos reais
    let resolvedType = type || 'info';
    let title = 'Atualização';

    if (options.clinical === true || (resolvedType === 'warning' && REAL_CLINICAL_ALERT_RE.test(clean))) {
      resolvedType = 'clinical';
      title = options.title ? stripEmojis(options.title) : 'Atenção clínica';
    } else if (resolvedType === 'warning') {
      // Avisos de sistema não-clínicos (ex.: falha de rede, aviso operacional)
      title = options.title ? stripEmojis(options.title) : 'Aviso do sistema';
    } else if (resolvedType === 'error') {
      title = options.title ? stripEmojis(options.title) : 'Erro no sistema';
    } else if (resolvedType === 'success') {
      if (/lembrete conclu[ií]do/i.test(clean)) {
        title = 'Lembrete concluído';
      } else if (/salva|registrad|impress/i.test(clean)) {
        title = 'Registro concluído';
      } else {
        title = options.title ? stripEmojis(options.title) : 'Operação concluída';
      }
    } else if (options.title) {
      title = stripEmojis(options.title);
    }

    const entry = {
      id: `act:${now}:${Math.random().toString(36).slice(2, 6)}`,
      title,
      desc: clean,
      type: resolvedType,
      ts: now
    };
    state.activities.unshift(entry);
    if (state.activities.length > 25) state.activities.length = 25;
    saveJson(sessionStorage, ACTIVITY_KEY, state.activities);

    // Somente erros reais e alertas clínicos reais entram como não lidos no badge
    if (resolvedType !== 'error' && resolvedType !== 'clinical') {
      state.readIds.add(entry.id);
      saveSet(READ_KEY, state.readIds);
    }
    refreshBadge();
  }

  function addReminder(text) {
    syncActorScopeIfChanged();
    const clean = String(text || '').trim();
    if (!clean) return;
    state.reminders.unshift({
      id: `r_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      text: clean.slice(0, 120),
      ts: Date.now(),
      done: false
    });
    if (state.reminders.length > 25) state.reminders.length = 25;
    saveJson(getReminderStorage(), REMINDERS_KEY, state.reminders);
    refreshBadge();
  }

  function toggleReminder(remId) {
    syncActorScopeIfChanged();
    const rem = state.reminders.find((r) => r && r.id === remId);
    if (!rem) return;
    rem.done = !rem.done;
    rem.doneAt = rem.done ? Date.now() : null;
    saveJson(getReminderStorage(), REMINDERS_KEY, state.reminders);
    refreshBadge();
  }

  function deleteReminder(remId) {
    syncActorScopeIfChanged();
    const idx = state.reminders.findIndex((r) => r && r.id === remId);
    if (idx === -1) return;
    state.reminders.splice(idx, 1);
    saveJson(getReminderStorage(), REMINDERS_KEY, state.reminders);
    refreshBadge();
  }

  // Compatibilidade retroativa: marca/alterna lembrete como concluído
  function completeReminder(remId) {
    toggleReminder(remId);
  }

  function toggleReadState(itemId) {
    if (!itemId) return;
    if (state.readIds.has(itemId)) {
      state.readIds.delete(itemId);
    } else {
      state.readIds.add(itemId);
    }
    saveSet(READ_KEY, state.readIds);
    refreshBadge();
  }

  function dismissItem(itemId, isActivity, reminderId) {
    if (reminderId) {
      deleteReminder(reminderId);
      return;
    }
    if (isActivity) {
      state.activities = state.activities.filter((a) => a.id !== itemId);
      saveJson(sessionStorage, ACTIVITY_KEY, state.activities);
    }
    state.dismissedIds.add(itemId);
    state.readIds.add(itemId);
    saveSet(DISMISSED_KEY, state.dismissedIds);
    saveSet(READ_KEY, state.readIds);
    refreshBadge();
  }

  function markAllRead() {
    const items = collectLiveItems();
    items.forEach((it) => {
      if (!it.isReminder) state.readIds.add(it.id);
    });
    saveSet(READ_KEY, state.readIds);
    refreshBadge();
  }

  function clearActivities() {
    state.activities = [];
    saveJson(sessionStorage, ACTIVITY_KEY, state.activities);
    refreshBadge();
  }

  function positionPopover(popover, triggerEl) {
    if (!popover) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 14;
    const popW = Math.min(392, vw - margin * 2);

    const sidebar = document.getElementById('prescript-nav-sidebar');
    const trig = triggerEl || state.activeTriggerEl || document.getElementById('nav-item-notifications');
    const sbRect = sidebar ? sidebar.getBoundingClientRect() : null;
    const trigRect = trig ? trig.getBoundingClientRect() : null;

    // Ancoragem limpa junto à lateral da sidebar sem flutuar solta sobre o formulário
    let left = margin;
    if (sbRect && sbRect.right > 0 && sbRect.right + 10 + popW <= vw - margin) {
      left = Math.round(sbRect.right + 10);
    } else if (trigRect && trigRect.right + 10 + popW <= vw - margin) {
      left = Math.round(trigRect.right + 10);
    } else {
      left = Math.max(margin, Math.round(vw - popW - margin));
    }

    const isTopTrigger = Boolean(trigRect && trigRect.top < vh * 0.45);
    const maxH = Math.min(540, vh - margin * 2);

    popover.style.position = 'fixed';
    popover.style.width = `${popW}px`;
    popover.style.maxHeight = `${maxH}px`;
    popover.style.left = `${left}px`;
    popover.style.right = 'auto';
    popover.style.zIndex = '100500';

    if (isTopTrigger && trigRect) {
      const top = Math.max(margin, Math.min(Math.round(trigRect.bottom + 8), vh - maxH - margin));
      popover.style.top = `${top}px`;
      popover.style.bottom = 'auto';
      popover.dataset.anchor = 'top';
    } else {
      // Alinhado pela base do item "Notificações" em Sistema (ou da sidebar), sempre dentro da viewport
      const bottomEdge = trigRect ? Math.max(margin, Math.round(vh - trigRect.bottom)) : margin;
      const clampedBottom = Math.min(bottomEdge, Math.max(margin, vh - maxH - margin));
      popover.style.bottom = `${clampedBottom}px`;
      popover.style.top = 'auto';
      popover.dataset.anchor = 'bottom';
    }
  }

  function renderPopover(popover, precomputed, animMode = 'flip') {
    const AL = window.PrescriptAnimatedList;
    const prevListEl = popover.querySelector('#notif-list-container');
    const prevRects = (animMode === 'flip' && AL && !AL.isDisabled() && prevListEl)
      ? AL.capturePositions(prevListEl, ':scope > .notif-item', (el) => el.getAttribute('data-notif-id'))
      : null;

    const allItems = precomputed || collectLiveItems();
    const pendingItems = allItems.filter((it) => it.category === 'pending');
    const openPendingCount = pendingItems.filter((it) => !it.isDone).length;
    const activityItems = allItems.filter((it) => it.category === 'activity');
    const filtered = state.activeTab === 'pending'
      ? pendingItems
      : state.activeTab === 'activity'
        ? activityItems
        : allItems;

    const unreadCount = allItems.filter((it) => it.countable && isUnread(it)).length;
    const hasMarkable = allItems.some((it) => !it.isReminder && isUnread(it));
    const campaign = getMonthlyHealthCampaign();

    const listHtml = filtered.length > 0
      ? filtered.map((it) => {
          const unread = isUnread(it);
          const isRem = Boolean(it.isReminder);
          const isDone = Boolean(it.isDone);
          const actionChip = it.actionLabel
            ? `<span class="notif-action-chip">${esc(it.actionLabel)}</span>`
            : '';

          const leadingControl = isRem
            ? `<button type="button" class="notif-rem-checkbox${isDone ? ' is-checked' : ''}" role="checkbox" aria-checked="${isDone ? 'true' : 'false'}" data-toggle-rem="${esc(it.reminderId)}" title="${isDone ? 'Reabrir lembrete' : 'Concluir lembrete'}" aria-label="${isDone ? 'Desmarcar lembrete concluído' : 'Marcar lembrete como concluído'}">${isDone ? ICONS.check : ''}</button>`
            : `<div class="notif-icon-tile is-${esc(it.tone || 'blue')}">${ICONS[it.icon] || ICONS.bell}</div>`;

          const toggleReadBtn = !isRem
            ? `<button type="button" class="notif-hover-btn" data-toggle-read="${esc(it.id)}" title="${unread ? 'Marcar como lida' : 'Marcar como não lida'}" aria-label="${unread ? 'Marcar como lida' : 'Marcar como não lida'}">${unread ? ICONS.dotRead : ICONS.dotUnread}</button>`
            : '';

          return `
            <div class="notif-item${unread ? ' is-unread' : ''}${isRem ? ' is-reminder' : ''}${isDone ? ' is-done' : ''}" data-notif-id="${esc(it.id)}" data-is-act="${it.isActivity ? '1' : '0'}" data-rem-id="${esc(it.reminderId || '')}">
              ${leadingControl}
              <div class="notif-content">
                <div class="notif-head-row">
                  <span class="notif-title">${esc(it.title)}</span>
                  <div class="notif-head-right">
                    <span class="notif-time">${esc(it.time)}</span>
                    ${unread && !isRem ? '<span class="notif-unread-dot" aria-hidden="true"></span>' : ''}
                    <div class="notif-hover-actions">
                      ${toggleReadBtn}
                      <button type="button" class="notif-hover-btn is-danger" data-dismiss-id="${esc(it.id)}" title="${isRem ? 'Excluir lembrete' : 'Dispensar'}" aria-label="${isRem ? 'Excluir lembrete' : 'Dispensar notificação'}">${ICONS.close}</button>
                    </div>
                  </div>
                </div>
                <div class="notif-desc-row">
                  <span class="notif-desc">${esc(it.desc)}</span>
                  ${actionChip}
                </div>
              </div>
            </div>
          `;
        }).join('')
      : `
        <div class="notif-empty-state">
          <div class="notif-empty-icon">${state.activeTab === 'pending' ? ICONS.checklist : ICONS.check}</div>
          <div class="notif-empty-title">${
            state.activeTab === 'pending'
              ? 'Nenhuma pendência no plantão'
              : state.activeTab === 'activity'
                ? 'Nenhuma atividade registrada'
                : 'Tudo em dia no plantão'
          }</div>
          <div class="notif-empty-sub">${
            state.activeTab === 'activity'
              ? 'Eventos relevantes desta sessão aparecerão aqui.'
              : 'Adicione um lembrete rápido abaixo.'
          }</div>
        </div>
      `;

    const unreadPillHtml = unreadCount > 0
      ? `<span class="notif-badge-pill" id="notif-unread-count">${unreadCount} ${unreadCount === 1 ? 'nova' : 'novas'}</span>`
      : '';

    const secondaryHeaderAction = (state.activeTab === 'activity' && state.activities.length > 0)
      ? `<button type="button" class="notif-ghost-btn" data-notif-action="clear-act" title="Limpar atividades da sessão">Limpar</button>`
      : `<button type="button" class="notif-ghost-btn" data-notif-action="mark-read" ${hasMarkable ? '' : 'disabled'} title="Marcar todas as notificações como lidas">${ICONS.checkDouble}<span>Marcar lidas</span></button>`;

    const campaignFooterHtml = campaign
      ? `
        <div class="notif-campaign-strip${state.campaignExpanded ? ' is-expanded' : ''}" id="notif-campaign-strip">
          <button type="button" class="notif-campaign-toggle" data-notif-action="toggle-campaign" aria-expanded="${state.campaignExpanded ? 'true' : 'false'}">
            <span class="notif-campaign-ico">${ICONS.campaign}</span>
            <span class="notif-campaign-label">Calendário de Saúde · ${esc(campaign.monthLabel)}</span>
            <span class="notif-campaign-chevron">${ICONS.chevronDown}</span>
          </button>
          <div class="notif-campaign-body"${state.campaignExpanded ? '' : ' hidden'}>
            <span class="notif-campaign-text">${esc(campaign.text)}</span>
            <button type="button" class="notif-campaign-link" data-notif-action="open-agenda">Ver na Agenda</button>
          </div>
        </div>
      `
      : '';

    // Preserva rascunho digitado no input de lembrete rápido durante re-renders
    const prevInput = popover.querySelector('#notif-quick-rem-input');
    const draftVal = prevInput ? prevInput.value : '';
    const wasFocused = prevInput && document.activeElement === prevInput;
    const hasDraft = draftVal.trim().length > 0;

    popover.innerHTML = `
      <div class="notif-popover-header">
        <div class="notif-header-title-group">
          <span class="notif-header-title" id="notif-dialog-title">Notificações</span>
          ${unreadPillHtml}
        </div>
        <div class="notif-header-actions">
          ${secondaryHeaderAction}
          <button type="button" class="notif-close-btn" data-notif-action="close" title="Fechar (Esc)" aria-label="Fechar notificações">${ICONS.close}</button>
        </div>
      </div>

      <div class="notif-tabs" role="tablist" aria-label="Filtrar notificações">
        <button type="button" role="tab" class="notif-tab${state.activeTab === 'all' ? ' is-active' : ''}" data-notif-tab="all" aria-selected="${state.activeTab === 'all'}">
          <span>Todas</span><span class="notif-tab-count">${allItems.length}</span>
        </button>
        <button type="button" role="tab" class="notif-tab${state.activeTab === 'pending' ? ' is-active' : ''}" data-notif-tab="pending" aria-selected="${state.activeTab === 'pending'}">
          <span>Pendências</span><span class="notif-tab-count">${openPendingCount}</span>
        </button>
        <button type="button" role="tab" class="notif-tab${state.activeTab === 'activity' ? ' is-active' : ''}" data-notif-tab="activity" aria-selected="${state.activeTab === 'activity'}">
          <span>Atividades</span><span class="notif-tab-count">${activityItems.length}</span>
        </button>
      </div>

      <div class="notif-list" id="notif-list-container">${listHtml}</div>

      ${campaignFooterHtml}

      <form class="notif-quick-form" id="notif-quick-rem-form" autocomplete="off">
        <input type="text" id="notif-quick-rem-input" class="notif-quick-input" placeholder="Adicionar lembrete rápido de plantão..." maxlength="120" aria-label="Adicionar lembrete rápido de plantão" />
        <button type="submit" class="notif-quick-add-btn${hasDraft ? ' is-ready' : ''}" id="notif-quick-add-btn" title="Adicionar lembrete (Enter)" aria-label="Adicionar lembrete">${ICONS.plus}</button>
      </form>
    `;

    // Restaura valor do input via propriedade .value (nunca atributo HTML)
    const input = popover.querySelector('#notif-quick-rem-input');
    const addBtn = popover.querySelector('#notif-quick-add-btn');
    if (input) {
      input.value = draftVal;
      input.addEventListener('input', () => {
        if (addBtn) addBtn.classList.toggle('is-ready', input.value.trim().length > 0);
      });
    }

    // Bind tabs
    popover.querySelectorAll('[data-notif-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.activeTab = tabBtn.getAttribute('data-notif-tab') || 'all';
        renderPopover(popover, null, 'sequence');
      });
    });

    // Bind header & footer actions
    popover.querySelector('[data-notif-action="mark-read"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      markAllRead();
    });
    popover.querySelector('[data-notif-action="clear-act"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      clearActivities();
    });
    popover.querySelector('[data-notif-action="close"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closePopover({ restoreFocus: true });
    });
    popover.querySelector('[data-notif-action="toggle-campaign"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      state.campaignExpanded = !state.campaignExpanded;
      try { sessionStorage.setItem(CAMPAIGN_COLLAPSE_KEY, state.campaignExpanded ? '1' : '0'); } catch (_) {}
      const strip = popover.querySelector('#notif-campaign-strip');
      const btn = popover.querySelector('[data-notif-action="toggle-campaign"]');
      const body = strip ? strip.querySelector('.notif-campaign-body') : null;
      if (strip) strip.classList.toggle('is-expanded', state.campaignExpanded);
      if (btn) btn.setAttribute('aria-expanded', state.campaignExpanded ? 'true' : 'false');
      if (body) body.hidden = !state.campaignExpanded;
    });
    popover.querySelector('[data-notif-action="open-agenda"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      navigateTo('agenda');
    });

    // Bind quick reminder form (Enter + botão +)
    const form = popover.querySelector('#notif-quick-rem-form');
    if (form && input) {
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const val = input.value.trim();
        if (!val) return;
        input.value = '';
        if (addBtn) addBtn.classList.remove('is-ready');
        if (state.activeTab === 'activity') state.activeTab = 'pending';
        addReminder(val);
        popover.querySelector('#notif-quick-rem-input')?.focus();
      });
      if (wasFocused) {
        input.focus();
        input.setSelectionRange(draftVal.length, draftVal.length);
      }
    }

    // Bind item interactions (checkbox, toggle read/unread, dismiss/delete, row click)
    const itemById = new Map(filtered.map((it) => [it.id, it]));
    popover.querySelectorAll('.notif-item').forEach((row) => {
      const id = row.getAttribute('data-notif-id');
      const isAct = row.getAttribute('data-is-act') === '1';
      const remId = row.getAttribute('data-rem-id') || '';
      const item = itemById.get(id);

      row.querySelector('[data-toggle-rem]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggleReminder(remId);
      });

      row.querySelector('[data-toggle-read]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        toggleReadState(id);
      });

      row.querySelector('[data-dismiss-id]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        dismissItem(id, isAct, remId);
      });

      row.addEventListener('click', (ev) => {
        if (ev.target.closest('.notif-hover-btn, .notif-rem-checkbox')) return;
        ev.stopPropagation();
        if (remId) {
          toggleReminder(remId);
          return;
        }
        if (id) {
          state.readIds.add(id);
          saveSet(READ_KEY, state.readIds);
        }
        if (item && typeof item.onClick === 'function') {
          item.onClick();
        }
        refreshBadge();
      });
    });

    // AnimatedList (spring 350/40 + FLIP preservados com prefers-reduced-motion)
    if (AL && !AL.isDisabled()) {
      const nextListEl = popover.querySelector('#notif-list-container');
      if (nextListEl) {
        if (animMode === 'sequence') {
          AL.revealSequence(nextListEl, ':scope > .notif-item', {
            delay: 42,
            maxTotalMs: 320,
            fromScale: 0.94,
            maxAnimated: 10
          });
        } else if (prevRects && prevRects.size > 0) {
          AL.playFlip(
            nextListEl,
            prevRects,
            ':scope > .notif-item',
            (el) => el.getAttribute('data-notif-id'),
            { staggerMs: 45, maxTotalMs: 320, fromScale: 0.94 }
          );
        }
      }
    }
  }

  function openNotifications(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (document.body?.classList.contains('sp-settings-open') || document.querySelector('#settings-pro-overlay.is-open')) {
      closePopover();
      return;
    }

    const triggerEl = (e && e.currentTarget && e.currentTarget.nodeType === 1)
      ? e.currentTarget
      : (e && e.target && e.target.closest ? e.target.closest('#nav-item-notifications, [data-notif-trigger]') : null)
        || document.getElementById('nav-item-notifications');

    let popover = document.getElementById('sidebar-notifications-popover');
    if (popover && popover.classList.contains('active')) {
      closePopover();
      return;
    }

    if (!popover) {
      popover = document.createElement('div');
      popover.id = 'sidebar-notifications-popover';
      popover.className = 'sidebar-notifications-popover';
      popover.setAttribute('role', 'dialog');
      popover.setAttribute('aria-modal', 'false');
      popover.setAttribute('aria-labelledby', 'notif-dialog-title');
      document.body.appendChild(popover);
    }

    state.activeTriggerEl = triggerEl;
    if (triggerEl) {
      triggerEl.classList.add('is-popover-open');
      triggerEl.setAttribute('aria-expanded', 'true');
    }

    positionPopover(popover, triggerEl);
    popover.setAttribute('aria-hidden', 'false');
    popover.classList.add('active');
    renderPopover(popover, null, 'sequence');
  }

  function attachToApp() {
    if (!window.App) return false;
    window.App.openNotifications = openNotifications;
    window.App.clearAllNotifications = markAllRead;
    return true;
  }

  let refreshTimer = null;
  function scheduleRefresh() {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      refreshBadge();
    }, 180);
  }

  function boot() {
    attachToApp();
    [200, 600, 1400].forEach((ms) => setTimeout(() => {
      attachToApp();
      refreshBadge();
    }, ms));

    window.addEventListener('online', scheduleRefresh);
    window.addEventListener('offline', scheduleRefresh);
    window.addEventListener('resize', () => {
      const pop = document.getElementById('sidebar-notifications-popover');
      if (pop && pop.classList.contains('active')) {
        positionPopover(pop, state.activeTriggerEl);
      }
    });

    // Fecha ao clicar fora ou pressionar Esc (garante fechamento consistente mesmo com múltiplos gatilhos)
    if (!window.__prescriptNotifGlobalCloseBound) {
      window.__prescriptNotifGlobalCloseBound = true;
      document.addEventListener('click', (ev) => {
        const pop = document.getElementById('sidebar-notifications-popover');
        if (!pop || !pop.classList.contains('active')) return;
        if (pop.contains(ev.target)) return;
        if (ev.target && ev.target.closest && ev.target.closest('#nav-item-notifications, [data-notif-trigger], #top-notif-btn, #sidebar-top-notif-btn')) return;
        closePopover();
      });
      document.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Escape') return;
        const pop = document.getElementById('sidebar-notifications-popover');
        if (pop && pop.classList.contains('active')) {
          ev.preventDefault();
          ev.stopPropagation();
          closePopover({ restoreFocus: true });
        }
      });
    }

    const bindAgenda = () => {
      const ag = window.PrescriptAgenda && window.PrescriptAgenda.core;
      if (ag && typeof ag.on === 'function' && !ag.__notifBound) {
        ag.__notifBound = true;
        ag.on('change', scheduleRefresh);
      }
    };
    bindAgenda();
    setTimeout(bindAgenda, 800);

    // Atualiza alertas da prescrição ativa quando itens ou paciente mudam (T01.18: ID real é #ui-items-list)
    const patEl = document.getElementById('patient-name');
    if (patEl) patEl.addEventListener('input', scheduleRefresh);
    const itemsList = document.getElementById('ui-items-list') || document.getElementById('items-list');
    if (itemsList) {
      new MutationObserver(scheduleRefresh).observe(itemsList, { childList: true, subtree: true });
    }

    setInterval(refreshBadge, 60000);
  }

  window.PrescriptNotifications = {
    open: openNotifications,
    close: closePopover,
    refresh: refreshBadge,
    recordActivity,
    addReminder,
    toggleReminder,
    deleteReminder,
    completeReminder,
    toggleReadState,
    markAllRead,
    resetForLogout,
    getItems: collectLiveItems
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
