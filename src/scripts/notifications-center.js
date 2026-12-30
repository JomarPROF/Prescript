/**
 * ============================================================================
 * PRESCRIPT CLOUD — CENTRAL DE NOTIFICAÇÕES CLÍNICAS EM TEMPO REAL
 * ============================================================================
 * Substitui as 3 mensagens estáticas por uma central funcional conectada aos
 * dados reais do aplicativo:
 *  - Agenda (atrasados, compromissos de hoje, pendências)
 *  - Residências Terapêuticas (receitas vencidas e renovações próximas, LGPD-safe)
 *  - Segurança clínica da receita atual (duplicidade, paciente pendente)
 *  - Lembretes rápidos de plantão (persistidos em localStorage)
 *  - Histórico real de atividades da sessão (capturado de App.showNotification)
 * ============================================================================
 */
(function () {
  'use strict';

  const READ_KEY = 'prescript_notif_read_v1';
  const DISMISSED_KEY = 'prescript_notif_dismissed_v1';
  const REMINDERS_KEY = 'prescript_notif_reminders_v1';
  const ACTIVITY_KEY = 'prescript_notif_activity_v1';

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

  const ICONS = {
    calendar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    home: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    alert: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    rx: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    bell: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    cloudOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22.61 16.95A5 5 0 0 0 18 10h-1.26a8 8 0 0 0-7.05-6M5 5a8 8 0 0 0 4 15h9a5 5 0 0 0 1.7-.3"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    user: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    pin: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>',
    spark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"/></svg>',
    close: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>'
  };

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

  function formatRelTime(ts) {
    if (!ts) return 'Agora';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 45) return 'Agora';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `Há ${diffMin} min`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `Há ${diffHr} h`;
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

  const state = {
    activeTab: 'all', // 'all' | 'pending' | 'activity'
    actorScope: getActorScope(),
    readIds: loadSet(READ_KEY),
    dismissedIds: loadSet(DISMISSED_KEY),
    reminders: loadJson(getReminderStorage(), REMINDERS_KEY, []),
    activities: loadJson(sessionStorage, ACTIVITY_KEY, []),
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

  function getMonthTag() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function closePopover() {
    const pop = document.getElementById('sidebar-notifications-popover');
    if (pop) pop.classList.remove('active');
    const btn = document.getElementById('nav-item-notifications');
    if (btn) btn.classList.remove('is-popover-open');
  }

  function navigateTo(route, opts) {
    closePopover();
    if (route === 'agenda') {
      document.getElementById('nav-item-agenda')?.click();
    } else if (route === 'rt') {
      if (opts && opts.onlyRenewal) {
        const renBtn = document.getElementById('nav-item-renewals');
        if (renBtn) {
          renBtn.click();
          return;
        }
      }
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

  function collectLiveItems() {
    syncActorScopeIfChanged();
    const items = [];
    const today = getTodayTag();
    const month = getMonthTag();

    // 1. LEMBRETES RÁPIDOS DE PLANTÃO (criados pelo profissional)
    (state.reminders || []).forEach((rem) => {
      if (!rem || !rem.id || rem.done) return;
      items.push({
        id: `rem:${rem.id}`,
        reminderId: rem.id,
        category: 'pending',
        priority: 1,
        tone: 'cyan',
        icon: 'pin',
        title: rem.text,
        desc: 'Lembrete rápido de plantão · clique para concluir',
        time: formatRelTime(rem.ts),
        countable: true,
        isReminder: true,
        actionLabel: 'Concluir'
      });
    });

    // 2. SEGURANÇA CLÍNICA DA PRESCRIÇÃO ATUAL
    if (window.App && Array.isArray(window.App.items) && window.App.items.length > 0) {
      // 2a. Duplicidade de medicação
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
            tone: 'warn',
            icon: 'alert',
            title: 'Possível duplicidade na receita',
            desc: `${dupes.slice(0, 2).join(', ')} aparece mais de uma vez nos itens atuais.`,
            time: 'Receita ativa',
            countable: true,
            actionLabel: 'Revisar itens',
            onClick: () => navigateTo('prescription', { focusId: 'card-items' })
          });
        }
      }

      // 2b. Medicação adicionada sem paciente preenchido
      const patInput = document.getElementById('patient-name');
      const patVal = patInput ? patInput.value.trim() : '';
      if (!patVal) {
        const id = `rx-no-patient:${window.App.items.length}`;
        if (!state.dismissedIds.has(id)) {
          const n = window.App.items.length;
          items.push({
            id,
            category: 'pending',
            priority: 2,
            tone: 'blue',
            icon: 'rx',
            title: 'Paciente não informado na receita',
            desc: `${n} ${n === 1 ? 'medicamento pronto' : 'medicamentos prontos'} — preencha o paciente antes de imprimir.`,
            time: 'Receita ativa',
            countable: false,
            actionLabel: 'Preencher',
            onClick: () => navigateTo('prescription', { focusId: 'patient-name' })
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
              tone: 'warn',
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
              tone: 'cyan',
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
              tone: 'warn',
              icon: 'home',
              title: `${overdueCount} ${overdueCount === 1 ? 'receita vencida' : 'receitas vencidas'} em RT`,
              desc: `Casas com renovação atrasada: ${Array.from(overdueHouses).join(', ')}.`,
              time: 'Residências',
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
              desc: `Ciclo próximo do vencimento ou pendente de impressão (${Array.from(soonHouses).join(', ')}).`,
              time: 'Residências',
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
      const id = 'sys-offline';
      items.push({
        id,
        category: 'pending',
        priority: 0,
        tone: 'warn',
        icon: 'cloudOff',
        title: 'Modo offline ativo',
        desc: 'Sem acesso à rede — alterações ficam salvas neste dispositivo até reconectar.',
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
          tone: 'cyan',
          icon: 'user',
          title: 'CRM não preenchido no perfil',
          desc: 'Complete seu registro em Meus Dados para carimbo automático nas receitas.',
          time: 'Perfil',
          countable: false,
          actionLabel: 'Completar',
          onClick: () => navigateTo('profile')
        });
      }
    }

    // 6. ATIVIDADES RECENTES DA SESSÃO (eventos reais emitidos pelo sistema)
    (state.activities || []).forEach((act) => {
      if (!act || !act.id || state.dismissedIds.has(act.id)) return;
      items.push({
        id: act.id,
        category: 'activity',
        priority: 4,
        tone: act.type === 'error' ? 'warn' : act.type === 'warning' ? 'warn' : act.type === 'success' ? 'cyan' : 'blue',
        icon: act.type === 'error' || act.type === 'warning' ? 'alert' : act.type === 'success' ? 'check' : 'bell',
        title: act.title,
        desc: act.desc,
        time: formatRelTime(act.ts),
        ts: act.ts,
        countable: act.type === 'error',
        isActivity: true
      });
    });

    // 7. CAMPANHA DE SAÚDE DO MÊS (Ministério da Saúde, via AgendaCore)
    if (agCore && typeof agCore.campanhaDoMes === 'function') {
      try {
        const camp = agCore.campanhaDoMes(new Date());
        if (camp) {
          const id = `campanha:${month}`;
          if (!state.dismissedIds.has(id)) {
            items.push({
              id,
              category: 'activity',
              priority: 5,
              tone: 'blue',
              icon: 'spark',
              title: 'Calendário de Saúde do Mês',
              desc: camp,
              time: 'Ministério da Saúde',
              countable: false,
              onClick: () => navigateTo('agenda')
            });
          }
        }
      } catch {}
    }

    items.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return (b.ts || 0) - (a.ts || 0);
    });

    return items;
  }

  function isUnread(item) {
    if (item.isReminder) return true;
    return !state.readIds.has(item.id);
  }

  function getUnreadBadgeCount(allItems) {
    const list = allItems || collectLiveItems();
    return list.filter((it) => it.countable && isUnread(it)).length;
  }

  function refreshBadge() {
    const items = collectLiveItems();
    const badgeCount = getUnreadBadgeCount(items);
    const pill = document.getElementById('sidebar-notif-badge') ||
      document.querySelector('#nav-item-notifications .sidebar-counter-pill');

    if (pill) {
      if (badgeCount > 0) {
        pill.textContent = badgeCount > 99 ? '99+' : String(badgeCount);
        pill.classList.remove('hidden');
        pill.style.display = '';
        pill.style.opacity = '';
        pill.style.transform = '';
      } else {
        pill.textContent = '0';
        pill.classList.add('hidden');
        pill.style.display = 'none';
      }
    }

    const pop = document.getElementById('sidebar-notifications-popover');
    if (pop && pop.classList.contains('active')) {
      renderPopover(pop, items, 'flip');
    }
  }

  function recordActivity(msg, type) {
    const clean = stripEmojis(msg);
    if (!clean) return;
    const now = Date.now();
    // Evita duplicar evento idêntico em menos de 5 segundos
    const prev = state.activities[0];
    if (prev && prev.desc === clean && (now - prev.ts) < 5000) return;

    const titles = {
      success: 'Ação concluída',
      error: 'Erro no sistema',
      warning: 'Atenção clínica',
      info: 'Atualização'
    };
    const entry = {
      id: `act:${now}:${Math.random().toString(36).slice(2, 6)}`,
      title: titles[type] || 'Atualização',
      desc: clean,
      type: type || 'info',
      ts: now
    };
    state.activities.unshift(entry);
    if (state.activities.length > 25) state.activities.length = 25;
    saveJson(sessionStorage, ACTIVITY_KEY, state.activities);

    // Atividades rotineiras de sucesso/info já entram marcadas como lidas no badge
    if (type !== 'error') {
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
    if (state.reminders.length > 20) state.reminders.length = 20;
    saveJson(getReminderStorage(), REMINDERS_KEY, state.reminders);
    refreshBadge();
  }

  function completeReminder(remId) {
    syncActorScopeIfChanged();
    const idx = state.reminders.findIndex((r) => r.id === remId);
    if (idx === -1) return;
    const removed = state.reminders.splice(idx, 1)[0];
    saveJson(getReminderStorage(), REMINDERS_KEY, state.reminders);
    if (removed) {
      recordActivity(`Lembrete concluído: ${removed.text}`, 'success');
    } else {
      refreshBadge();
    }
  }

  function dismissItem(itemId, isActivity, reminderId) {
    if (reminderId) {
      completeReminder(reminderId);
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

  function renderPopover(popover, precomputed, animMode = 'flip') {
    const AL = window.PrescriptAnimatedList;
    const prevListEl = popover.querySelector('#notif-list-container');
    const prevRects = (animMode === 'flip' && AL && !AL.isDisabled() && prevListEl)
      ? AL.capturePositions(prevListEl, ':scope > .notif-item', (el) => el.getAttribute('data-notif-id'))
      : null;

    const allItems = precomputed || collectLiveItems();
    const pendingItems = allItems.filter((it) => it.category === 'pending');
    const activityItems = allItems.filter((it) => it.category === 'activity');
    const filtered = state.activeTab === 'pending'
      ? pendingItems
      : state.activeTab === 'activity'
        ? activityItems
        : allItems;

    const unreadCount = allItems.filter((it) => isUnread(it)).length;
    const badgeLabel = unreadCount > 0
      ? `${unreadCount} ${unreadCount === 1 ? 'nova' : 'novas'}`
      : 'Em dia';

    const listHtml = filtered.length > 0
      ? filtered.map((it) => {
          const unread = isUnread(it);
          const actionChip = it.actionLabel
            ? `<span class="notif-action-chip">${esc(it.actionLabel)}</span>`
            : '';
          return `
            <div class="notif-item${unread ? ' unread' : ''}" data-notif-id="${esc(it.id)}" data-is-act="${it.isActivity ? '1' : '0'}" data-rem-id="${esc(it.reminderId || '')}">
              <div class="notif-icon-tile ${esc(it.tone || 'blue')}">${ICONS[it.icon] || ICONS.bell}</div>
              <div class="notif-content">
                <div class="notif-title">${esc(it.title)}</div>
                <div class="notif-desc">${esc(it.desc)}</div>
                <div class="notif-meta-row">
                  <span class="notif-time">${esc(it.time)}</span>
                  ${actionChip}
                </div>
              </div>
              <button type="button" class="notif-item-dismiss" data-dismiss-id="${esc(it.id)}" title="${it.isReminder ? 'Concluir lembrete' : 'Dispensar'}" aria-label="${it.isReminder ? 'Concluir lembrete' : 'Dispensar notificação'}">${ICONS.close}</button>
            </div>
          `;
        }).join('')
      : `
        <div class="notif-empty-state">
          <div class="notif-empty-icon">${ICONS.check}</div>
          <div class="notif-empty-title">${state.activeTab === 'pending' ? 'Nenhuma pendência ativa' : state.activeTab === 'activity' ? 'Nenhuma atividade registrada ainda' : 'Tudo em dia no plantão'}</div>
          <div class="notif-empty-sub">${state.activeTab === 'activity' ? 'As ações realizadas nesta sessão aparecerão aqui.' : 'Crie um lembrete rápido abaixo ou continue prescrevendo.'}</div>
        </div>
      `;

    const hasMarkable = allItems.some((it) => !it.isReminder && isUnread(it));
    const rightBtn = state.activeTab === 'activity' && state.activities.length > 0
      ? '<button type="button" class="notif-clear-btn" data-notif-action="clear-act">Limpar log</button>'
      : `<button type="button" class="notif-clear-btn" data-notif-action="mark-read" ${hasMarkable ? '' : 'disabled'}>Marcar lidas</button>`;

    // Preserva rascunho digitado no input de lembrete rápido durante re-renders
    const prevInput = popover.querySelector('#notif-quick-rem-input');
    const draftVal = prevInput ? prevInput.value : '';
    const wasFocused = prevInput && document.activeElement === prevInput;

    popover.innerHTML = `
      <div class="notif-popover-header">
        <div class="notif-header-title-group">
          <span class="notif-header-title">Notificações</span>
          <span class="notif-badge-pill${unreadCount === 0 ? ' is-clear' : ''}" id="notif-unread-count">${badgeLabel}</span>
        </div>
        <div class="notif-header-actions">${rightBtn}</div>
      </div>

      <div class="notif-tabs" role="tablist" aria-label="Filtrar notificações">
        <button type="button" role="tab" class="notif-tab${state.activeTab === 'all' ? ' is-active' : ''}" data-notif-tab="all" aria-selected="${state.activeTab === 'all'}">
          Todas <span class="notif-tab-count">${allItems.length}</span>
        </button>
        <button type="button" role="tab" class="notif-tab${state.activeTab === 'pending' ? ' is-active' : ''}" data-notif-tab="pending" aria-selected="${state.activeTab === 'pending'}">
          Pendências <span class="notif-tab-count">${pendingItems.length}</span>
        </button>
        <button type="button" role="tab" class="notif-tab${state.activeTab === 'activity' ? ' is-active' : ''}" data-notif-tab="activity" aria-selected="${state.activeTab === 'activity'}">
          Atividades <span class="notif-tab-count">${activityItems.length}</span>
        </button>
      </div>

      <div class="notif-list" id="notif-list-container">${listHtml}</div>

      <form class="notif-quick-form" id="notif-quick-rem-form" autocomplete="off">
        <input type="text" id="notif-quick-rem-input" class="notif-quick-input" placeholder="Adicionar lembrete rápido de plantão..." maxlength="120" value="${esc(draftVal)}" />
        <button type="submit" class="notif-quick-add-btn" title="Salvar lembrete" aria-label="Salvar lembrete">${ICONS.plus}</button>
      </form>
    `;

    // Bind tabs
    popover.querySelectorAll('[data-notif-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.activeTab = tabBtn.getAttribute('data-notif-tab') || 'all';
        renderPopover(popover, null, 'sequence');
      });
    });

    // Bind header action
    popover.querySelector('[data-notif-action="mark-read"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      markAllRead();
    });
    popover.querySelector('[data-notif-action="clear-act"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      clearActivities();
    });

    // Bind quick reminder form
    const form = popover.querySelector('#notif-quick-rem-form');
    const input = popover.querySelector('#notif-quick-rem-input');
    if (form && input) {
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const val = input.value.trim();
        if (!val) return;
        input.value = '';
        state.activeTab = state.activeTab === 'activity' ? 'all' : state.activeTab;
        addReminder(val);
        popover.querySelector('#notif-quick-rem-input')?.focus();
      });
      if (wasFocused) {
        input.focus();
        input.setSelectionRange(draftVal.length, draftVal.length);
      }
    }

    // Bind item clicks & per-item dismiss
    const itemById = new Map(filtered.map((it) => [it.id, it]));
    popover.querySelectorAll('.notif-item').forEach((row) => {
      const id = row.getAttribute('data-notif-id');
      const isAct = row.getAttribute('data-is-act') === '1';
      const remId = row.getAttribute('data-rem-id') || '';
      const item = itemById.get(id);

      row.querySelector('.notif-item-dismiss')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        dismissItem(id, isAct, remId);
      });

      row.addEventListener('click', (ev) => {
        if (ev.target.closest('.notif-item-dismiss')) return;
        ev.stopPropagation();
        if (remId) {
          completeReminder(remId);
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

    // Aplica AnimatedList (sequência na abertura/troca de aba; spring+FLIP em novos lembretes/atividades/remoções)
    if (AL && !AL.isDisabled()) {
      const nextListEl = popover.querySelector('#notif-list-container');
      if (nextListEl) {
        if (animMode === 'sequence') {
          AL.revealSequence(nextListEl, ':scope > .notif-item', {
            delay: 52,
            maxTotalMs: 420,
            fromScale: 0.34,
            maxAnimated: 10
          });
        } else if (prevRects && prevRects.size > 0) {
          AL.playFlip(
            nextListEl,
            prevRects,
            ':scope > .notif-item',
            (el) => el.getAttribute('data-notif-id'),
            { staggerMs: 55, maxTotalMs: 420, fromScale: 0.28 }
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
    let popover = document.getElementById('sidebar-notifications-popover');
    const notifBtn = document.getElementById('nav-item-notifications');

    if (popover && popover.classList.contains('active')) {
      closePopover();
      return;
    }

    if (!popover) {
      popover = document.createElement('div');
      popover.id = 'sidebar-notifications-popover';
      popover.className = 'sidebar-notifications-popover';
      document.body.appendChild(popover);
    }

    if (notifBtn) {
      notifBtn.classList.add('is-popover-open');
      const rect = notifBtn.getBoundingClientRect();
      const popH = Math.min(460, window.innerHeight - 36);
      popover.style.position = 'fixed';
      popover.style.left = `${Math.round(rect.right + 12)}px`;
      popover.style.top = `${Math.max(18, Math.min(Math.round(rect.bottom - popH + 24), window.innerHeight - popH - 18))}px`;
      popover.style.zIndex = '2147483647';
    }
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
    // Re-vincula após o init tardio de script.js (~120-500ms) para garantir precedência
    [200, 600, 1400].forEach((ms) => setTimeout(() => {
      attachToApp();
      refreshBadge();
    }, ms));

    window.addEventListener('online', scheduleRefresh);
    window.addEventListener('offline', scheduleRefresh);

    // Escuta mudanças na Agenda quando AgendaCore estiver disponível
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

    // Reavalia periodicamente (a cada 60s) para viradas de horário / lembretes atrasados
    setInterval(refreshBadge, 60000);
  }

  window.PrescriptNotifications = {
    open: openNotifications,
    close: closePopover,
    refresh: refreshBadge,
    recordActivity,
    addReminder,
    completeReminder,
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
