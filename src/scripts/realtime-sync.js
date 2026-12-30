/**
 * ============================================================================
 * PRESCRIPT — MOTOR DE SINCRONIZAÇÃO EM TEMPO REAL (CLOUD FIRESTORE v10+)
 * - Cache 100% em memória RAM (zero persistência clínica em IndexedDB/localStorage)
 * - Escopo em 2 níveis: units/{unitId}/... (CAPS III) e usuarios/{uid}/... (médico)
 * - Registro central de listeners onSnapshot com limpeza total (unsubscribeAll)
 * - Rascunho em nuvem sem conflito (clientSessionId + debounce 1500ms)
 * - Atualizações parciais (updateDoc) + serverTimestamp() + Soft Delete + Offline Guard
 * - Indicador compacto de conexão na barra lateral (Obsidian Dark & Classic Light)
 * ============================================================================
 */
(function (global) {
  'use strict';

  const DRAFT_DEBOUNCE_MS = 1500;
  const DEFAULT_HISTORY_LIMIT = 50;

  const clientSessionId = (global.crypto && typeof global.crypto.randomUUID === 'function')
    ? global.crypto.randomUUID()
    : `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

  const listeners = new Map();
  let syncEpoch = 0;
  let activeContext = null; // { uid, unitId, nomeProfissional, crm, role }
  let connectionState = 'local'; // 'local' | 'synced' | 'syncing' | 'offline' | 'error'
  let lastSyncError = null; // { code, scopeKey, hint }
  let pendingWrites = 0;
  let draftDebounceTimer = null;
  let suppressDraftPush = false;
  let lastAppliedRemoteDraftSig = '';
  let offlineToastCooldownAt = 0;
  let onlineToastCooldownAt = 0;
  let syncErrorToastCooldownAt = 0;

  // Caches exclusivamente em memória RAM (zerados imediatamente no secureLogout / unsubscribeAll)
  const mem = {
    patientsById: new Map(),
    unitPrescriptionsById: new Map(),
    prescriptionsById: new Map(),
    patientStreamMeta: new Map(), // pacienteId -> { items, lastDoc, hasMore, loadingMore }
    lmesById: new Map(),
    agendaById: new Map(),
    residenciasById: new Map(),
    unitCustomMedsById: new Map(),
    myMedsById: new Map(),
    activeDraft: null
  };

  function getPaths() {
    return global.PrescriptDbPaths;
  }

  function getBridge() {
    return global.__prescriptFirestoreBridge || null;
  }

  function isCloudActive() {
    return Boolean(activeContext && activeContext.uid && activeContext.unitId && getBridge()?.isReady?.());
  }

  function isNetworkOnline() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return connectionState !== 'offline';
  }

  function tsToIso(ts) {
    if (!ts) return '';
    if (typeof ts === 'string') return ts;
    if (typeof ts.toDate === 'function') {
      try { return ts.toDate().toISOString(); } catch { return ''; }
    }
    if (typeof ts.seconds === 'number') {
      return new Date(ts.seconds * 1000).toISOString();
    }
    return '';
  }

  function tsToBrDate(ts) {
    const iso = tsToIso(ts);
    if (!iso) return new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    try {
      return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    } catch {
      return iso;
    }
  }

  function tsToMillis(ts) {
    if (!ts) return 0;
    if (typeof ts.toMillis === 'function') {
      try { return ts.toMillis(); } catch { return 0; }
    }
    if (typeof ts.seconds === 'number') return ts.seconds * 1000;
    const parsed = Date.parse(String(ts));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function getActorMeta() {
    const App = global.App;
    const rbac = global.PrescriptSecurity?.currentUserDoc || null;
    const prof = App?.currentProfile || null;
    const selectedName = (prof?.name && !/^profissional\s+caps\s+iii$/i.test(String(prof.name).trim()))
      ? String(prof.name).trim()
      : '';
    return {
      uid: activeContext?.uid || App?.userUID || '',
      unitId: activeContext?.unitId || rbac?.unitId || App?.UnitsDB?.getActive?.() || 'unit_caps3_joao_carlos',
      nome: selectedName || rbac?.nomeCompleto || activeContext?.nomeProfissional || 'Profissional',
      crm: (prof?.crm && String(prof.crm).trim()) || rbac?.crm || activeContext?.crm || '',
      role: rbac?.role || activeContext?.role || 'medico'
    };
  }

  function countLocalOfflinePatients() {
    if (global.App?.isAnonymous || isCloudActive()) return 0;
    try {
      const raw = localStorage.getItem('caps_pro_master_db');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return Object.keys(parsed).filter((k) => String(k || '').trim().length > 0).length;
        }
      }
    } catch {}
    if (global.App?.db && typeof global.App.db === 'object') {
      return Object.keys(global.App.db).filter((k) => String(k || '').trim().length > 0).length;
    }
    return 0;
  }

  /* ========================================================================
     1. INDICADOR DE STATUS NA BARRA LATERAL + MONITORAMENTO DE REDE
     ======================================================================== */
  function ensureSidebarStatusIndicator() {
    const footer = document.getElementById('sidebar-footer-profile')
      || document.querySelector('#prescript-nav-sidebar .sidebar-footer-profile')
      || document.querySelector('#prescript-nav-sidebar .sidebar-footer');
    if (!footer) return null;
    let pill = document.getElementById('sidebar-cloud-sync-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'sidebar-cloud-sync-pill';
      pill.className = 'sidebar-cloud-sync-pill is-local';
      pill.setAttribute('role', 'status');
      pill.setAttribute('aria-live', 'polite');
      pill.setAttribute('data-sync-state', 'local');
      pill.innerHTML =
        '<span class="scsp-dot" aria-hidden="true"></span>' +
        '<span class="scsp-label">Modo local</span>';
      pill.addEventListener('click', (ev) => {
        if (connectionState === 'error' && lastSyncError) {
          if (global.App && typeof global.App.showNotification === 'function') {
            global.App.showNotification(lastSyncError.hint, 'error', { title: 'Sincronização bloqueada', duration: 7500 });
          }
          return;
        }
        if (connectionState !== 'local' || isCloudActive()) return;
        if (global.App && typeof global.App.openUnitCloudLoginModal === 'function') {
          global.App.openUnitCloudLoginModal({ fromWorkspace: true });
        } else if (global.App && typeof global.App.loginWithGoogle === 'function') {
          global.App.loginWithGoogle(ev);
        }
      });
      const profileCard = footer.querySelector('.sidebar-profile-card') || document.getElementById('sidebar-profile-card');
      if (profileCard && profileCard.parentNode === footer) footer.insertBefore(pill, profileCard);
      else footer.prepend(pill);
    }
    return pill;
  }

  function renderConnectionState() {
    const pill = ensureSidebarStatusIndicator();
    const state = connectionState;
    const localCount = state === 'local' ? countLocalOfflinePatients() : 0;
    const localMeta = localCount > 0
      ? {
          label: `Local · ${localCount} pac.`,
          tip: `${localCount} paciente(s) salvos apenas neste PC. Clique para conectar a unidade na nuvem e sincronizar entre todos os PCs.`
        }
      : {
          label: 'Modo local',
          tip: 'Sessão apenas neste PC. Clique para conectar a unidade na nuvem em tempo real.'
        };
    const isSharedUnit = Boolean(activeContext?.isSharedUnitSession);
    const meta = {
      synced: {
        label: 'Nuvem sincronizada',
        tip: isSharedUnit
          ? 'Equipe conectada em tempo real (múltiplos PCs sincronizados)'
          : 'Nuvem sincronizada em tempo real'
      },
      syncing: { label: 'Sincronizando…', tip: 'Sincronizando alterações com a nuvem…' },
      offline: { label: 'Sem conexão', tip: 'Sem conexão com a nuvem — salvamento pausado' },
      error: {
        label: 'Erro na nuvem',
        tip: lastSyncError?.hint || 'Falha na leitura do Firestore. Clique para ver detalhes.'
      },
      local: localMeta
    }[state] || localMeta;

    if (pill) {
      const cssClass = (state === 'offline' || state === 'error') ? 'is-disconnected' : `is-${state}`;
      pill.classList.remove('is-synced', 'is-syncing', 'is-disconnected', 'is-local');
      pill.classList.add(cssClass);
      pill.setAttribute('data-sync-state', state);
      pill.setAttribute('title', meta.tip);
      pill.setAttribute('aria-label', meta.tip);
      pill.style.cursor = (state === 'local' || state === 'error') ? 'pointer' : '';
      const lbl = pill.querySelector('.scsp-label');
      if (lbl) lbl.textContent = meta.label;
    }

    // Atualiza também o indicador do cabeçalho de Pacientes (prontuario-panel) se presente
    const prontDot = document.getElementById('pront-sync-status-badge');
    if (prontDot) {
      prontDot.setAttribute('data-sync-state', state);
      prontDot.textContent = state === 'offline'
        ? 'Sem conexão'
        : (state === 'error'
          ? 'Erro na nuvem'
          : (state === 'synced' ? 'Online · Nuvem' : (state === 'syncing' ? 'Sincronizando…' : 'Offline')));
    }

    try {
      global.dispatchEvent(new CustomEvent('prescript:sync-state', {
        detail: { state, label: meta.label, pendingWrites, cloudActive: isCloudActive() }
      }));
    } catch {}
  }

  function setConnectionState(next) {
    if (connectionState === next) {
      renderConnectionState();
      return;
    }
    connectionState = next;
    renderConnectionState();
  }

  function recomputeConnectionState() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setConnectionState('offline');
      return;
    }
    if (!isCloudActive()) {
      setConnectionState('local');
      return;
    }
    if (pendingWrites > 0) {
      setConnectionState('syncing');
      return;
    }
    setConnectionState(lastSyncError ? 'error' : 'synced');
  }

  function notifyOfflineBlocked(customReason) {
    const now = Date.now();
    if (now - offlineToastCooldownAt < 2500) return;
    offlineToastCooldownAt = now;
    const msg = customReason ||
      'Sem conexão com a nuvem. Aguarde o retorno da rede para salvar na unidade (a impressão emergencial continua liberada).';
    if (global.App && typeof global.App.showNotification === 'function') {
      global.App.showNotification(msg, 'warning', { title: 'Sem conexão', duration: 5200 });
    }
  }

  function assertOnlineForWrite(customReason) {
    if (!isCloudActive()) return { ok: true, mode: 'local' };
    if (!isNetworkOnline()) {
      setConnectionState('offline');
      notifyOfflineBlocked(customReason);
      return { ok: false, blockedOffline: true };
    }
    return { ok: true, mode: 'cloud' };
  }

  async function trackCloudWrite(fn, offlineMessage) {
    const gate = assertOnlineForWrite(offlineMessage);
    if (!gate.ok) return { ok: false, blockedOffline: true };
    if (gate.mode !== 'cloud') return { ok: true, localOnly: true };

    pendingWrites += 1;
    recomputeConnectionState();
    try {
      const value = await fn();
      return { ok: true, value };
    } catch (err) {
      const code = String(err?.code || '');
      const isOfflineErr = !navigator.onLine || code === 'unavailable' || code === 'deadline-exceeded' || /network|offline|failed to fetch/i.test(String(err?.message || ''));
      if (isOfflineErr) {
        setConnectionState('offline');
        notifyOfflineBlocked(offlineMessage);
        return { ok: false, blockedOffline: true, error: err };
      }
      if (code === 'permission-denied') {
        if (global.App?.showNotification) {
          global.App.showNotification('Permissão negada no servidor para esta ação clínica (verifique seu perfil RBAC).', 'error');
        }
      } else if (global.App?.showNotification) {
        global.App.showNotification('Não foi possível confirmar a gravação na nuvem. Tente novamente.', 'error');
      }
      return { ok: false, error: err };
    } finally {
      pendingWrites = Math.max(0, pendingWrites - 1);
      recomputeConnectionState();
    }
  }

  /* ========================================================================
     2. REGISTRO E LIMPEZA CENTRAL DE LISTENERS (onSnapshot)
     ======================================================================== */
  function registerListener(key, unsubscribeFn) {
    if (!key) return;
    unregisterListener(key);
    if (typeof unsubscribeFn === 'function') {
      listeners.set(key, unsubscribeFn);
    }
  }

  function unregisterListener(key) {
    const prev = listeners.get(key);
    if (typeof prev === 'function') {
      try { prev(); } catch {}
    }
    listeners.delete(key);
  }

  function clearMemoryCaches() {
    mem.patientsById.clear();
    mem.unitPrescriptionsById.clear();
    mem.prescriptionsById.clear();
    mem.patientStreamMeta.clear();
    mem.lmesById.clear();
    mem.agendaById.clear();
    mem.residenciasById.clear();
    mem.unitCustomMedsById.clear();
    mem.myMedsById.clear();
    mem.activeDraft = null;
    lastAppliedRemoteDraftSig = '';
  }

  function mergePrescriptionsCache() {
    mem.prescriptionsById.clear();
    for (const [id, rec] of mem.unitPrescriptionsById.entries()) {
      mem.prescriptionsById.set(id, rec);
    }
    for (const meta of mem.patientStreamMeta.values()) {
      if (!meta || !Array.isArray(meta.items)) continue;
      for (const rec of meta.items) {
        if (rec && rec.id) mem.prescriptionsById.set(rec.id, rec);
      }
    }
  }

  function resolvePatientIdByIdOrName(idOrName) {
    const P = getPaths();
    const raw = String(idOrName || '').trim();
    if (!raw) return '';
    if (mem.patientsById.has(raw)) return raw;
    if (!P) return raw;
    if (raw.startsWith('pac_')) return raw;

    // Suporta chave desambiguada "NOME [PRONT. XYZ]" ou "NOME [pac_...]"
    const bracketMatch = raw.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
    if (bracketMatch) {
      const tag = bracketMatch[2].trim();
      if (mem.patientsById.has(tag)) return tag;
      const prontMatch = tag.match(/^PRONT\.\s*(.+)$/i);
      if (prontMatch) {
        const prontVal = prontMatch[1].trim().toLowerCase();
        for (const p of mem.patientsById.values()) {
          if (p && p.status !== 'arquivado' && String(p.prontuario || '').trim().toLowerCase() === prontVal) {
            return p.id;
          }
        }
      }
    }

    const norm = P.normalizeTextKey(raw);
    const matches = [];
    for (const p of mem.patientsById.values()) {
      if (!p || p.status === 'arquivado') continue;
      if (P.normalizeTextKey(p.nome || '') === norm) matches.push(p);
    }
    if (matches.length === 1 && matches[0].id) return matches[0].id;
    return P.normalizePatientId(raw);
  }

  function unsubscribeAll() {
    syncEpoch += 1;
    if (draftDebounceTimer) {
      clearTimeout(draftDebounceTimer);
      draftDebounceTimer = null;
    }
    for (const [, unsub] of listeners.entries()) {
      try { unsub(); } catch {}
    }
    listeners.clear();
    pendingWrites = 0;
    lastSyncError = null;
    activeContext = null;
    clearMemoryCaches();
    recomputeConnectionState();
  }

  function handleSnapshotError(scopeKey, err) {
    const code = String(err?.code || '');
    if (!navigator.onLine || code === 'unavailable') {
      setConnectionState('offline');
      return;
    }
    console.warn(`[RealtimeSync:${scopeKey}]`, code || 'listener_error');

    const isCriticalScope = scopeKey === 'pacientes' || scopeKey === 'prescricoes';
    if (code === 'permission-denied' || code === 'failed-precondition') {
      const hint = code === 'permission-denied'
        ? 'Permissão negada no Firestore ao ler os dados da unidade. Publique o arquivo firestore.rules atualizado no Firebase Console.'
        : 'Consulta bloqueada pelo Firestore (pré-condição/índice). Recarregue a página para aplicar a atualização.';
      if (isCriticalScope || !lastSyncError) {
        lastSyncError = { code, scopeKey, hint };
        setConnectionState('error');
      }
      const now = Date.now();
      if (now - syncErrorToastCooldownAt > 10000 && global.App && typeof global.App.showNotification === 'function') {
        syncErrorToastCooldownAt = now;
        global.App.showNotification(hint, 'error', { title: 'Sincronização bloqueada', duration: 7500 });
      }
    }
  }

  /* ========================================================================
     3. PROJEÇÃO EM TEMPO REAL PARA OS MÓDULOS DA INTERFACE (RAM ONLY)
     ======================================================================== */
  function rebuildAppDbFromCloud() {
    const App = global.App;
    if (!App || !isCloudActive()) return;

    const nextDb = {};
    const nextDbById = {};
    const idToDbKey = new Map();
    const activePatients = Array.from(mem.patientsById.values()).filter((p) => p && p.status !== 'arquivado');

    // Conta homônimos para nunca fundir pacientes com mesmo nome e IDs/prontuários diferentes (Bug #07)
    const nameCounts = new Map();
    for (const p of activePatients) {
      const nKey = String(p.nome || '').trim().toUpperCase();
      if (!nKey) continue;
      nameCounts.set(nKey, (nameCounts.get(nKey) || 0) + 1);
    }

    // 1. Garante todos os pacientes ativos da unidade e sincroniza fixados em memória
    const pinnedKeys = new Set();
    for (const p of activePatients) {
      const baseName = String(p.nome || '').trim().toUpperCase();
      if (!baseName) continue;
      const isHomonym = (nameCounts.get(baseName) || 0) > 1;
      const disambig = p.prontuario
        ? `PRONT. ${String(p.prontuario).trim().toUpperCase()}`
        : String(p.id || '').trim();
      const key = isHomonym && disambig ? `${baseName} [${disambig}]` : baseName;
      if (p.id) idToDbKey.set(p.id, key);
      if (!nextDb[key]) nextDb[key] = [];
      if (p.id && !nextDbById[p.id]) nextDbById[p.id] = nextDb[key];
      if (p.fixado === true) pinnedKeys.add(key);
    }
    if (global.ProntuarioPanel && global.ProntuarioPanel.pinnedSet) {
      global.ProntuarioPanel.pinnedSet = pinnedKeys;
    }

    // 2. Popula prescrições e evoluções ativas (ordenadas da mais recente para a mais antiga), respeitando pacienteId
    const allPresc = Array.from(mem.prescriptionsById.values())
      .filter((r) => {
        if (!r) return false;
        const st = String(r.status || '').toLowerCase();
        return st !== 'arquivado' && st !== 'arquivada' && st !== 'cancelado' && st !== 'cancelada';
      })
      .sort((a, b) => tsToMillis(b.criadoEm) - tsToMillis(a.criadoEm));

    for (const r of allPresc) {
      const pName = String(r.pacienteNome || '').trim().toUpperCase();
      if (!pName && !r.pacienteId) continue;
      let dbKey = (r.pacienteId && idToDbKey.get(r.pacienteId)) || '';
      if (!dbKey) {
        const isHomonym = pName && (nameCounts.get(pName) || 0) > 1;
        dbKey = (isHomonym && r.pacienteId) ? `${pName} [${r.pacienteId}]` : (pName || String(r.pacienteId));
        if (r.pacienteId) idToDbKey.set(r.pacienteId, dbKey);
      }
      if (!nextDb[dbKey]) nextDb[dbKey] = [];
      if (r.pacienteId && !nextDbById[r.pacienteId]) nextDbById[r.pacienteId] = nextDb[dbKey];
      const patientMeta = r.pacienteId ? mem.patientsById.get(r.pacienteId) : null;
      nextDb[dbKey].push({
        id: r.id,
        pacienteId: r.pacienteId,
        pacienteNome: pName || (patientMeta?.nome || ''),
        prontuario: patientMeta?.prontuario || r.prontuario || '',
        d: r.dataFormatada || tsToBrDate(r.criadoEm),
        items: Array.isArray(r.itens) ? r.itens : [],
        exams: Array.isArray(r.exames) ? r.exames : (Array.isArray(r.exams) ? r.exams : []),
        examJustification: r.justificativaExames || r.examJustification || '',
        obs: r.obs || '',
        text: r.text || undefined,
        tipo: r.tipo || 'receita',
        status: r.status === 'cancelada' ? 'cancelado' : (r.status || 'ativo'),
        doctor: r.medicoNome || '',
        doctorCrm: r.medicoCrm || '',
        medicoUid: r.medicoUid || '',
        unitId: r.unitId || activeContext?.unitId || '',
        criadoEmIso: tsToIso(r.criadoEm)
      });
    }

    App.db = nextDb;
    App.dbByPatientId = nextDbById;

    // Atualiza painéis visíveis sem recarregar a página
    try {
      if (global.ProntuarioPanel && typeof global.ProntuarioPanel.onRealtimeSyncUpdate === 'function') {
        global.ProntuarioPanel.onRealtimeSyncUpdate();
      } else if (global.ProntuarioPanel && typeof global.ProntuarioPanel.renderPatientList === 'function') {
        global.ProntuarioPanel.renderPatientList();
      }
    } catch {}
    try {
      if (typeof App.renderHistory === 'function') App.renderHistory();
    } catch {}
  }

  function applyRemoteDraftToWorkspace(draft) {
    if (!draft || typeof draft !== 'object') return;
    const isCleared = draft.status === 'limpo';
    const sig = JSON.stringify({
      s: draft.status || 'rascunho',
      p: isCleared ? '' : (draft.pacienteNome || ''),
      i: isCleared ? [] : (draft.itens || []),
      o: isCleared ? '' : (draft.obs || '')
    });
    if (sig === lastAppliedRemoteDraftSig) return;
    lastAppliedRemoteDraftSig = sig;

    const App = global.App;
    if (!App) return;

    const appEl = document.getElementById('app-interface');
    const inWorkspace = Boolean(appEl && !appEl.classList.contains('hidden'));

    suppressDraftPush = true;
    try {
      const patInput = document.getElementById('patient-name');
      if (patInput) {
        patInput.value = isCleared ? '' : (typeof draft.pacienteNome === 'string' ? draft.pacienteNome : '');
      }
      const obsInput = document.getElementById('obs-input');
      if (obsInput) {
        obsInput.value = isCleared ? '' : (typeof draft.obs === 'string' ? draft.obs : '');
      }
      App.items = isCleared ? [] : (Array.isArray(draft.itens) ? JSON.parse(JSON.stringify(draft.itens)) : []);
      if (typeof App.render === 'function' && inWorkspace) {
        App.render({ rxImmediate: true });
      }
      if (!isCleared && inWorkspace && (draft.pacienteNome || (Array.isArray(draft.itens) && draft.itens.length > 0))) {
        if (typeof App.showNotification === 'function') {
          App.showNotification('Rascunho de prescrição sincronizado de outro terminal.', 'info', { duration: 3000 });
        }
      }
    } finally {
      setTimeout(() => { suppressDraftPush = false; }, 120);
    }
  }

  /* ========================================================================
     4. ASSINATURA DOS 2 NÍVEIS EM TEMPO REAL (units/{unitId} e usuarios/{uid})
     ======================================================================== */
  async function start(context) {
    const bridge = getBridge();
    const P = getPaths();
    if (!bridge || !P) return false;
    const myEpoch = ++syncEpoch;
    const ready = await bridge.waitReady();
    if (!ready || myEpoch !== syncEpoch) return false;

    const uid = String(context?.uid || bridge.getCurrentUid() || '').trim();
    if (!uid || myEpoch !== syncEpoch) return false;

    const rbac = global.PrescriptSecurity?.currentUserDoc || null;
    const unitId = P.safeSegment(
      context?.unitId || rbac?.unitId || global.App?.UnitsDB?.getActive?.() || P.DEFAULT_UNIT_ID,
      P.DEFAULT_UNIT_ID
    );

    // Se já estiver sincronizando o mesmo uid + unitId, apenas garante estado online
    if (activeContext && activeContext.uid === uid && activeContext.unitId === unitId && listeners.size > 0) {
      recomputeConnectionState();
      return true;
    }

    // Limpa listeners anteriores mantendo o mesmo epoch desta inicialização
    const prevEpoch = myEpoch;
    unsubscribeAll();
    syncEpoch = prevEpoch;
    activeContext = {
      uid,
      unitId,
      nomeProfissional: context?.nomeProfissional || rbac?.nomeCompleto || global.App?.currentProfile?.name || 'Profissional',
      crm: context?.crm || rbac?.crm || global.App?.currentProfile?.crm || '',
      role: context?.role || rbac?.role || 'medico',
      isSharedUnitSession: Boolean(context?.isSharedUnitSession || rbac?.isUnitSharedAccount)
    };

    recomputeConnectionState();

    // A) ESCOPO INSTITUCIONAL — Pacientes ativos da unidade
    // Consulta sem índice composto obrigatório (funciona imediatamente em qualquer projeto Firestore)
    registerListener('unit:pacientes', bridge.subscribeCollection(
      P.pacientes(unitId),
      [],
      (snap) => {
        if (!snap.metadata.fromCache) {
          if (lastSyncError && lastSyncError.scopeKey === 'pacientes') lastSyncError = null;
          recomputeConnectionState();
        }
        mem.patientsById.clear();
        snap.docs.forEach((d) => {
          if (!d.data || d.data.status === 'arquivado') return;
          mem.patientsById.set(d.id, { id: d.id, ...d.data });
        });
        rebuildAppDbFromCloud();
        try {
          global.dispatchEvent(new CustomEvent('prescript:sync-patients', {
            detail: { patients: Array.from(mem.patientsById.values()) }
          }));
        } catch {}
      },
      (err) => handleSnapshotError('pacientes', err)
    ));

    // B) ESCOPO INSTITUCIONAL — Prescrições recentes da unidade (índice automático de campo único em criadoEm)
    registerListener('unit:prescricoes', bridge.subscribeCollection(
      P.prescricoes(unitId),
      [
        { type: 'orderBy', field: 'criadoEm', dir: 'desc' },
        { type: 'limit', value: 150 }
      ],
      (snap) => {
        if (!snap.metadata.fromCache) {
          if (lastSyncError && (lastSyncError.scopeKey === 'prescricoes' || lastSyncError.scopeKey === 'pacientes')) {
            lastSyncError = null;
          }
          recomputeConnectionState();
        }
        mem.unitPrescriptionsById.clear();
        snap.docs.forEach((d) => {
          const st = String(d.data?.status || '').toLowerCase();
          if (st === 'arquivado' || st === 'arquivada' || st === 'cancelado' || st === 'cancelada') return;
          mem.unitPrescriptionsById.set(d.id, { id: d.id, ...d.data });
        });
        mergePrescriptionsCache();
        rebuildAppDbFromCloud();
        try {
          global.dispatchEvent(new CustomEvent('prescript:sync-prescriptions', {
            detail: { count: mem.unitPrescriptionsById.size }
          }));
        } catch {}
      },
      (err) => handleSnapshotError('prescricoes', err)
    ));

    // C) ESCOPO INSTITUCIONAL — LMEs (Alto-Custo) da unidade (índice automático de campo único em atualizadoEm)
    registerListener('unit:lmes', bridge.subscribeCollection(
      P.lmes(unitId),
      [
        { type: 'orderBy', field: 'atualizadoEm', dir: 'desc' },
        { type: 'limit', value: 200 }
      ],
      (snap) => {
        if (!snap.metadata.fromCache) recomputeConnectionState();
        mem.lmesById.clear();
        snap.docs.forEach((d) => {
          if (d.data?.status === 'arquivado' || d.data?.status === 'cancelado') return;
          const raw = d.data || {};
          const criadoEmIso = raw.emitidoEmIso || tsToIso(raw.criadoEm) || tsToIso(raw.atualizadoEm) || '';
          const atualizadoEmIso = tsToIso(raw.atualizadoEm) || criadoEmIso;
          mem.lmesById.set(d.id, {
            id: d.id,
            ...raw,
            emitidoEmIso: raw.emitidoEmIso || criadoEmIso,
            criadoEmIso,
            atualizadoEmIso
          });
        });
        try {
          if (global.ProntuarioPanel && typeof global.ProntuarioPanel.onRealtimeSyncUpdate === 'function') {
            global.ProntuarioPanel.onRealtimeSyncUpdate();
          }
        } catch {}
        try {
          global.dispatchEvent(new CustomEvent('prescript:sync-lmes', {
            detail: { lmes: Array.from(mem.lmesById.values()) }
          }));
        } catch {}
      },
      (err) => handleSnapshotError('lmes', err)
    ));

    // D) ESCOPO INSTITUCIONAL — Agenda / Retornos da unidade (índice automático de campo único em atualizadoEm)
    registerListener('unit:agenda', bridge.subscribeCollection(
      P.agenda(unitId),
      [
        { type: 'orderBy', field: 'atualizadoEm', dir: 'desc' },
        { type: 'limit', value: 250 }
      ],
      (snap) => {
        if (!snap.metadata.fromCache) recomputeConnectionState();
        mem.agendaById.clear();
        const events = [];
        snap.docs.forEach((d) => {
          if (d.data?.arquivado === true || d.data?.status === 'arquivado') return;
          const item = { id: d.id, ...d.data };
          mem.agendaById.set(d.id, item);
          events.push(item);
        });
        try {
          if (global.PrescriptAgenda && typeof global.PrescriptAgenda.applyRemoteEvents === 'function') {
            global.PrescriptAgenda.applyRemoteEvents(events);
          }
          global.dispatchEvent(new CustomEvent('prescript:sync-agenda', { detail: { events } }));
        } catch {}
      },
      (err) => handleSnapshotError('agenda', err)
    ));

    // E) ESCOPO INSTITUCIONAL — Residências Terapêuticas da unidade (sem índice composto)
    registerListener('unit:residencias', bridge.subscribeCollection(
      P.residencias(unitId),
      [],
      (snap) => {
        if (!snap.metadata.fromCache) recomputeConnectionState();
        mem.residenciasById.clear();
        const list = [];
        snap.docs.forEach((d) => {
          if (d.data?.status === 'arquivado') return;
          const item = { id: d.id, ...d.data };
          mem.residenciasById.set(d.id, item);
          list.push(item);
        });
        list.sort((a, b) => tsToMillis(b.atualizadoEm) - tsToMillis(a.atualizadoEm));
        try {
          if (global.PrescriptRT && typeof global.PrescriptRT.applyRemoteStore === 'function') {
            global.PrescriptRT.applyRemoteStore(list);
          }
          global.dispatchEvent(new CustomEvent('prescript:sync-residencias', { detail: { residencias: list } }));
        } catch {}
      },
      (err) => handleSnapshotError('residencias', err)
    ));

    // F) ESCOPO INSTITUCIONAL — Medicamentos customizados da unidade (sem índice composto)
    registerListener('unit:medicamentos_custom', bridge.subscribeCollection(
      P.medicamentosCustom(unitId),
      [],
      (snap) => {
        if (!snap.metadata.fromCache) recomputeConnectionState();
        mem.unitCustomMedsById.clear();
        const sorted = [];
        snap.docs.forEach((d) => {
          if (d.data?.status === 'arquivado') return;
          const item = { id: d.id, ...d.data };
          mem.unitCustomMedsById.set(d.id, item);
          sorted.push(item);
        });
        sorted.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
        try {
          global.dispatchEvent(new CustomEvent('prescript:sync-unit-meds', {
            detail: { meds: sorted }
          }));
        } catch {}
      },
      (err) => handleSnapshotError('medicamentos_custom', err)
    ));

    // G) ESCOPO INDIVIDUAL DO MÉDICO — Minhas medicações (isoladas por UID, sem índice composto)
    registerListener('user:minhas_medicacoes', bridge.subscribeCollection(
      P.minhasMedicacoes(uid),
      [],
      (snap) => {
        if (!snap.metadata.fromCache) recomputeConnectionState();
        mem.myMedsById.clear();
        const meds = [];
        snap.docs.forEach((d) => {
          if (d.data?.status === 'arquivado') return;
          const item = { id: d.id, ...d.data };
          mem.myMedsById.set(d.id, item);
          meds.push(item);
        });
        meds.sort((a, b) => tsToMillis(b.atualizadoEm) - tsToMillis(a.atualizadoEm));
        try {
          const studio = global.PrescriptCustomMeds || global.CustomMedsStudio;
          if (studio && typeof studio.applyRemoteItems === 'function') {
            studio.applyRemoteItems(meds);
          }
          global.dispatchEvent(new CustomEvent('prescript:sync-my-meds', { detail: { meds } }));
        } catch {}
      },
      (err) => handleSnapshotError('minhas_medicacoes', err)
    ));

    // H) ESCOPO INDIVIDUAL DO MÉDICO — Rascunho em nuvem sem conflito de digitação
    // Em sessão compartilhada da unidade (múltiplos consultórios simultâneos), NÃO sincroniza rascunho ativo
    // para que a digitação do médico no PC 1 jamais sobrescreva a tela aberta de outro colega no PC 2.
    if (!activeContext.isSharedUnitSession) {
      registerListener('user:rascunho_atual', bridge.subscribeDoc(
        P.rascunhoPrescricaoAtual(uid),
        (snap) => {
          if (!snap.metadata.fromCache) recomputeConnectionState();
          if (!snap.exists || !snap.data) return;
          // NUNCA sobrescreve digitação ativa desta própria aba!
          if (snap.metadata.hasPendingWrites) return;
          if (snap.data.updatedBySession === clientSessionId) return;

          mem.activeDraft = snap.data;
          applyRemoteDraftToWorkspace(snap.data);
          try {
            global.dispatchEvent(new CustomEvent('prescript:sync-draft', { detail: { draft: snap.data } }));
          } catch {}
        },
        (err) => handleSnapshotError('rascunho_atual', err)
      ));
    }

    return true;
  }

  /* ========================================================================
     5. ASSINATURA SOB DEMANDA POR PACIENTE (limit(50) + Carregar Mais)
     ======================================================================== */
  function subscribePatientPrescriptions(pacienteIdOrName, options = {}) {
    const bridge = getBridge();
    const P = getPaths();
    if (!isCloudActive() || !bridge || !P) return;

    const pacienteId = resolvePatientIdByIdOrName(pacienteIdOrName);
    if (!pacienteId) return;
    const pageSize = Math.max(10, Math.min(120, Number(options.pageSize) || DEFAULT_HISTORY_LIMIT));
    const fetchLimit = Math.max(pageSize, 120);

    // Consulta por igualdade em campo único (pacienteId) — zero índice composto obrigatório
    registerListener('patient:prescricoes_detail', bridge.subscribeCollection(
      P.prescricoes(activeContext.unitId),
      [
        { type: 'where', field: 'pacienteId', op: '==', value: pacienteId },
        { type: 'limit', value: fetchLimit }
      ],
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...d.data }))
          .filter((r) => {
            const st = String(r.status || '').toLowerCase();
            return st !== 'arquivado' && st !== 'arquivada' && st !== 'cancelado' && st !== 'cancelada';
          })
          .sort((a, b) => tsToMillis(b.criadoEm) - tsToMillis(a.criadoEm));
        const prevMeta = mem.patientStreamMeta.get(pacienteId);
        const extraOlder = prevMeta && Array.isArray(prevMeta.olderItems) ? prevMeta.olderItems : [];
        const seen = new Set(items.map((x) => x.id));
        const merged = [...items, ...extraOlder.filter((x) => !seen.has(x.id))]
          .sort((a, b) => tsToMillis(b.criadoEm) - tsToMillis(a.criadoEm));

        mem.patientStreamMeta.set(pacienteId, {
          items: merged,
          olderItems: extraOlder,
          lastDoc: prevMeta?.olderLastDoc || snap.lastDoc,
          hasMore: snap.docs.length >= fetchLimit && !prevMeta?.loadedAll,
          loadedAll: Boolean(prevMeta?.loadedAll),
          loadingMore: false
        });

        // Mescla no mapa global preservando registros paginados sem ser apagado por unit:prescricoes
        mergePrescriptionsCache();
        rebuildAppDbFromCloud();

        try {
          global.dispatchEvent(new CustomEvent('prescript:sync-patient-history', {
            detail: { pacienteId, items: merged, hasMore: mem.patientStreamMeta.get(pacienteId)?.hasMore || false }
          }));
        } catch {}
      },
      (err) => handleSnapshotError('patient_prescricoes', err)
    ));
  }

  async function loadMorePatientPrescriptions(pacienteIdOrName) {
    const bridge = getBridge();
    const P = getPaths();
    if (!isCloudActive() || !bridge || !P) return { ok: false, items: [], hasMore: false };

    const pacienteId = resolvePatientIdByIdOrName(pacienteIdOrName);
    if (!pacienteId) return { ok: false, items: [], hasMore: false };

    const meta = mem.patientStreamMeta.get(pacienteId);
    if (!meta || meta.loadedAll || meta.loadingMore) {
      return { ok: true, items: meta?.items || [], hasMore: Boolean(meta?.hasMore) };
    }
    meta.loadingMore = true;

    const res = await trackCloudWrite(async () => {
      return bridge.queryDocs(P.prescricoes(activeContext.unitId), [
        { type: 'where', field: 'pacienteId', op: '==', value: pacienteId }
      ]);
    }, 'Sem conexão para carregar prescrições mais antigas.');

    meta.loadingMore = false;
    if (!res.ok) return { ok: false, items: meta.items, hasMore: meta.hasMore };

    const moreItems = (res.value?.docs || [])
      .map((d) => ({ id: d.id, ...d.data }))
      .filter((r) => {
        const st = String(r.status || '').toLowerCase();
        return st !== 'arquivado' && st !== 'arquivada' && st !== 'cancelado' && st !== 'cancelada';
      })
      .sort((a, b) => tsToMillis(b.criadoEm) - tsToMillis(a.criadoEm));
    const seen = new Set(meta.items.map((x) => x.id));
    const newlyAdded = moreItems.filter((x) => !seen.has(x.id));
    meta.olderItems = [...(meta.olderItems || []), ...newlyAdded];
    meta.items = [...meta.items, ...newlyAdded].sort((a, b) => tsToMillis(b.criadoEm) - tsToMillis(a.criadoEm));
    meta.loadedAll = true;
    meta.hasMoreOlder = false;
    meta.hasMore = false;

    mergePrescriptionsCache();
    rebuildAppDbFromCloud();
    return { ok: true, items: meta.items, hasMore: false };
  }

  /* ========================================================================
     6. ESCRITAS PARCIAIS SEGURAS (updateDoc + serverTimestamp + Soft Delete)
     ======================================================================== */
  function resolvePersistentPatientId(patientPayload, nomeClean, P) {
    if (patientPayload.id && String(patientPayload.id).trim()) {
      return String(patientPayload.id).trim();
    }
    const prontClean = String(patientPayload.prontuario || '').trim();
    const cnsDigits = String(patientPayload.cns || '').replace(/\D/g, '');
    const nomeNorm = P.normalizeTextKey(nomeClean);
    const activePatients = Array.from(mem.patientsById.values()).filter((p) => p && p.status !== 'arquivado');

    // 1. Se há prontuário explícito, tenta casar paciente existente com mesmo prontuário; senão gera chave distinta por prontuário (nunca funde homônimos — Bug #07)
    if (prontClean) {
      const prontNorm = prontClean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      const exactPront = activePatients.find((p) =>
        p.prontuario && String(p.prontuario).trim().toLowerCase() === prontClean.toLowerCase()
      );
      if (exactPront && exactPront.id) return exactPront.id;
      return `${P.normalizePatientId(nomeClean)}__pront_${prontNorm || P.generateId('p')}`;
    }

    // 2. Se há CNS explícito, casa por CNS ou cria chave distinta por CNS
    if (cnsDigits.length >= 11) {
      const exactCns = activePatients.find((p) => String(p.cns || '').replace(/\D/g, '') === cnsDigits);
      if (exactCns && exactCns.id) return exactCns.id;
      return `${P.normalizePatientId(nomeClean)}__cns_${cnsDigits}`;
    }

    // 3. Sem prontuário/CNS: se existe exatamente um cadastro ativo com esse nome, reaproveita; se há homônimos, não funde automaticamente
    const sameName = activePatients.filter((p) => P.normalizeTextKey(p.nome || '') === nomeNorm);
    if (sameName.length === 1 && sameName[0].id) return sameName[0].id;
    if (sameName.length > 1) return P.generateId('pac');

    return P.normalizePatientId(nomeClean);
  }

  async function upsertPatientInternal(patientPayload) {
    const bridge = getBridge();
    const P = getPaths();
    const nomeClean = String(patientPayload?.nome || patientPayload?.name || '').trim().toUpperCase();
    if (!P || !bridge || !nomeClean) return null;

    const actor = getActorMeta();
    const pacienteId = resolvePersistentPatientId(patientPayload, nomeClean, P);
    const path = P.pacienteDoc(actor.unitId, pacienteId);
    const ts = bridge.serverTimestamp();
    const partial = {
      nome: nomeClean,
      nomeNormalizado: P.normalizeTextKey(nomeClean),
      unitId: actor.unitId,
      status: patientPayload.status || 'ativo',
      atualizadoPorUid: actor.uid,
      atualizadoEm: ts
    };
    if (patientPayload.cns !== undefined) partial.cns = String(patientPayload.cns || '').trim();
    if (patientPayload.telefone !== undefined) partial.telefone = String(patientPayload.telefone || '').trim();
    if (patientPayload.prontuario !== undefined) partial.prontuario = String(patientPayload.prontuario || '').trim();
    if (patientPayload.cidCode !== undefined) partial.ultimoCidCode = String(patientPayload.cidCode || '').trim().toUpperCase();
    if (patientPayload.cidDesc !== undefined) partial.ultimoCidDesc = String(patientPayload.cidDesc || '').trim();
    if (patientPayload.pinned !== undefined) partial.fixado = Boolean(patientPayload.pinned);

    const createObj = {
      ...partial,
      id: pacienteId,
      criadoPorUid: actor.uid,
      criadoEm: ts
    };
    await bridge.patchDoc(path, partial, createObj);
    return { id: pacienteId, nome: nomeClean };
  }

  async function upsertPatient(patientPayload) {
    const P = getPaths();
    if (!P || !patientPayload) return { ok: false };
    const nomeClean = String(patientPayload.nome || patientPayload.name || '').trim().toUpperCase();
    if (!nomeClean) return { ok: false };

    return trackCloudWrite(async () => {
      return upsertPatientInternal(patientPayload);
    }, 'Sem conexão com a nuvem — não foi possível salvar o cadastro do paciente.');
  }

  async function archivePatient(pacienteIdOrName, motivo) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P) return { ok: false };
    const actor = getActorMeta();
    const pacienteId = resolvePatientIdByIdOrName(pacienteIdOrName);
    if (!pacienteId) return { ok: false };

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      await bridge.patchDoc(P.pacienteDoc(actor.unitId, pacienteId), {
        unitId: actor.unitId,
        status: 'arquivado',
        canceladoPor: actor.uid,
        canceladoEm: ts,
        atualizadoEm: ts,
        motivoCancelamento: String(motivo || 'Arquivado pelo profissional').slice(0, 180)
      });
      await global.PrescriptAudit?.log?.('arquivou_paciente', {
        entidade: 'paciente',
        entidadeId: pacienteId,
        detalhesResumidos: 'Paciente arquivado (Soft Delete)'
      });
      return { id: pacienteId };
    }, 'Sem conexão — não foi possível arquivar o paciente.');
  }

  async function savePrescription(payload) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !payload) return { ok: false };

    const actor = getActorMeta();
    const pacienteNome = String(payload.pacienteNome || '').trim().toUpperCase();
    const prescricaoId = payload.id || P.generateId('rx');

    return trackCloudWrite(async () => {
      // Bug #13: grava cadastro do paciente dentro da mesma transação rastreada (sem dupla notificação)
      let pacienteId = payload.pacienteId || '';
      if (pacienteNome) {
        const patVal = await upsertPatientInternal({
          id: pacienteId || undefined,
          nome: pacienteNome,
          prontuario: payload.prontuario,
          cns: payload.cns
        });
        if (!patVal || !patVal.id) {
          throw new Error('Falha ao salvar cadastro do paciente.');
        }
        pacienteId = patVal.id;
      } else {
        pacienteId = pacienteId || P.normalizePatientId('PACIENTE');
      }

      const ts = bridge.serverTimestamp();
      const rawExams = Array.isArray(payload.exames)
        ? payload.exames
        : (Array.isArray(payload.exams) ? payload.exams : []);
      const examJustification = String(payload.justificativaExames ?? payload.examJustification ?? '');

      // Bug #14: preserva exames e justificativa de exames na gravação em nuvem
      const docData = {
        id: prescricaoId,
        unitId: actor.unitId,
        pacienteId,
        pacienteNome,
        itens: Array.isArray(payload.itens) ? JSON.parse(JSON.stringify(payload.itens)) : [],
        exames: JSON.parse(JSON.stringify(rawExams)),
        justificativaExames: examJustification,
        obs: String(payload.obs || ''),
        text: payload.text ? String(payload.text) : '',
        tipo: payload.tipo || 'receita',
        medicoUid: actor.uid,
        prescritorUid: actor.uid,
        medicoNome: actor.nome,
        medicoCrm: actor.crm,
        status: 'ativa',
        dataFormatada: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
        criadoEm: ts,
        atualizadoEm: ts
      };
      await bridge.createDoc(P.prescricaoDoc(actor.unitId, prescricaoId), docData);

      // Reflexo imediato em RAM no terminal emissor (os outros PCs recebem em tempo real via onSnapshot)
      if (pacienteNome && pacienteId) {
        const prevPat = mem.patientsById.get(pacienteId) || {};
        mem.patientsById.set(pacienteId, {
          ...prevPat,
          id: pacienteId,
          nome: pacienteNome,
          unitId: actor.unitId,
          status: 'ativo',
          ...(payload.prontuario ? { prontuario: String(payload.prontuario).trim() } : {}),
          ...(payload.cns ? { cns: String(payload.cns).trim() } : {})
        });
      }
      mem.unitPrescriptionsById.set(prescricaoId, {
        ...docData,
        criadoEm: new Date().toISOString(),
        atualizadoEm: new Date().toISOString()
      });
      mergePrescriptionsCache();
      rebuildAppDbFromCloud();

      await global.PrescriptAudit?.log?.('gerou_receita', {
        entidade: 'prescricao',
        entidadeId: prescricaoId,
        detalhesResumidos: `${docData.itens.length} item(ns) — ${docData.tipo}`
      });
      return { id: prescricaoId, pacienteId };
    }, 'Sem conexão com a nuvem — a prescrição não pôde ser salva no histórico. A impressão continua disponível.');
  }

  async function cancelPrescription(prescricaoId, motivo) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !prescricaoId) return { ok: false };
    const actor = getActorMeta();

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      await bridge.patchDoc(P.prescricaoDoc(actor.unitId, prescricaoId), {
        unitId: actor.unitId,
        status: 'cancelada',
        canceladoPor: actor.uid,
        canceladoPorNome: actor.nome,
        canceladoEm: ts,
        atualizadoEm: ts,
        motivoCancelamento: String(motivo || 'Cancelada pelo profissional').slice(0, 180)
      });
      await global.PrescriptAudit?.log?.('cancelou_receita', {
        entidade: 'prescricao',
        entidadeId: prescricaoId,
        detalhesResumidos: 'Prescrição cancelada (Soft Delete)'
      });
      return { id: prescricaoId };
    }, 'Sem conexão — não foi possível cancelar a prescrição na nuvem.');
  }

  /* ========================================================================
     6B. MIGRAÇÃO AUTOMÁTICA E IDEMPOTENTE DO HISTÓRICO OFFLINE -> FIRESTORE
     ======================================================================== */
  function hashDeterministicHex(input) {
    const str = String(input || '');
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function computeOfflineRxId(pacienteId, record) {
    const existingOfflineId = String(record?.offlineId || record?.id || '').trim();
    if (/^rx_off_[a-z0-9_-]{6,64}$/i.test(existingOfflineId)) {
      return existingOfflineId;
    }
    const items = Array.isArray(record?.items)
      ? record.items
      : (Array.isArray(record?.itens) ? record.itens : []);
    const exams = Array.isArray(record?.exams)
      ? record.exams
      : (Array.isArray(record?.exames) ? record.exames : []);
    const itemsSig = items.map((it) => `${it?.med || ''}|${it?.poso || ''}|${it?.usage || ''}`).join(';');
    const examsSig = exams.map((ex) => String(ex || '')).join(';');
    const sig = [
      String(pacienteId || ''),
      String(record?.d || record?.dataFormatada || ''),
      String(record?.obs || ''),
      String(record?.text || ''),
      itemsSig,
      examsSig
    ].join('||');
    return `rx_off_${hashDeterministicHex(sig)}`;
  }

  let offlineMigrationRunning = false;

  async function migrateOfflineHistoryToCloud(offlineDb, options = {}) {
    if (offlineMigrationRunning) {
      return { ok: false, busy: true, migratedPatients: 0, migratedPrescriptions: 0, skippedExisting: 0, failedRecords: 0 };
    }
    const bridge = getBridge();
    const P = getPaths();
    if (!offlineDb || typeof offlineDb !== 'object' || Array.isArray(offlineDb)) {
      return { ok: true, empty: true, migratedPatients: 0, migratedPrescriptions: 0, skippedExisting: 0, failedRecords: 0 };
    }
    const entries = Object.entries(offlineDb).filter(([k, v]) => String(k || '').trim() && Array.isArray(v));
    if (!entries.length) {
      if (options.cleanLocalStorage !== false) {
        try { localStorage.removeItem('caps_pro_master_db'); localStorage.removeItem('prescript_pinned_patients_v1'); } catch {}
      }
      return { ok: true, empty: true, migratedPatients: 0, migratedPrescriptions: 0, skippedExisting: 0, failedRecords: 0 };
    }
    if (!isCloudActive() || !isNetworkOnline() || !bridge || !P) {
      return { ok: false, blockedOffline: true, migratedPatients: 0, migratedPrescriptions: 0, skippedExisting: 0, failedRecords: entries.length };
    }

    offlineMigrationRunning = true;
    const actor = getActorMeta();
    const pinnedList = Array.isArray(options.pinnedNames) ? options.pinnedNames : [];
    const pinnedNormSet = new Set(pinnedList.map((n) => P.normalizeTextKey(n)).filter(Boolean));
    const remainingDb = {};
    let migratedPatients = 0;
    let migratedPrescriptions = 0;
    let skippedExisting = 0;
    let failedRecords = 0;
    let permissionDenied = false;

    pendingWrites++;
    recomputeConnectionState();

    try {
      for (const [rawKey, rawRecords] of entries) {
        const cleanKey = String(rawKey || '').trim();
        const prontMatch = cleanKey.match(/\[PRONT\.\s*([^\]]+)\]/i);
        const extractedPront = prontMatch ? prontMatch[1].trim() : '';
        const pacienteNome = cleanKey.replace(/\s*\[PRONT\.[^\]]*\]\s*$/i, '').trim().toUpperCase();
        if (!pacienteNome) continue;

        const validRecords = rawRecords.filter((r) => r && typeof r === 'object');
        const firstWith = (field) => {
          const found = validRecords.find((r) => r && r[field] && String(r[field]).trim());
          return found ? String(found[field]).trim() : '';
        };
        const prontuario = extractedPront || firstWith('prontuario');
        const cns = firstWith('cns');
        const telefone = firstWith('telefone') || firstWith('phone');
        const cidCode = firstWith('cidCode');
        const cidDesc = firstWith('cidDesc');
        const isPinned = pinnedNormSet.has(P.normalizeTextKey(cleanKey)) || pinnedNormSet.has(P.normalizeTextKey(pacienteNome));

        let pacienteId = '';
        try {
          const patPayload = { nome: pacienteNome };
          if (prontuario) patPayload.prontuario = prontuario;
          if (cns) patPayload.cns = cns;
          if (telefone) patPayload.telefone = telefone;
          if (cidCode) patPayload.cidCode = cidCode;
          if (cidDesc) patPayload.cidDesc = cidDesc;
          if (isPinned) patPayload.pinned = true;

          const patRes = await upsertPatientInternal(patPayload);
          if (!patRes || !patRes.id) throw new Error('Falha ao gravar paciente na nuvem.');
          pacienteId = patRes.id;
          migratedPatients++;
        } catch (err) {
          if (err?.code === 'permission-denied') permissionDenied = true;
          remainingDb[rawKey] = validRecords;
          failedRecords += Math.max(1, validRecords.length);
          continue;
        }

        const failedForPatient = [];
        // Grava do mais antigo para o mais recente preservando a ordem cronológica no histórico
        const orderedRecords = validRecords.slice().reverse();
        for (const rec of orderedRecords) {
          const itens = Array.isArray(rec.items)
            ? rec.items
            : (Array.isArray(rec.itens) ? rec.itens : []);
          const exames = Array.isArray(rec.exams)
            ? rec.exams
            : (Array.isArray(rec.exames) ? rec.exames : []);
          const obs = String(rec.obs || '');
          const text = String(rec.text || '');

          // Registro apenas cadastral (sem itens/exames/texto/obs): o paciente já foi sincronizado acima
          if (!itens.length && !exames.length && !text.trim() && !obs.trim()) {
            continue;
          }

          const prescricaoId = computeOfflineRxId(pacienteId, rec);
          const rxPath = P.prescricaoDoc(actor.unitId, prescricaoId);

          try {
            // Idempotência: se o mesmo documento já foi migrado anteriormente, pula sem erro de update
            if (typeof bridge.readDoc === 'function') {
              const existing = await bridge.readDoc(rxPath);
              if (existing) {
                skippedExisting++;
                continue;
              }
            }

            const ts = bridge.serverTimestamp();
            const tipo = rec.tipo
              || ((!itens.length && exames.length) ? 'exames' : 'receita');
            const docData = {
              id: prescricaoId,
              unitId: actor.unitId,
              pacienteId,
              pacienteNome,
              itens: JSON.parse(JSON.stringify(itens)),
              exames: JSON.parse(JSON.stringify(exames)),
              justificativaExames: String(rec.examJustification || rec.justificativaExames || ''),
              obs,
              text,
              tipo,
              medicoUid: actor.uid,
              prescritorUid: actor.uid,
              medicoNome: actor.nome,
              medicoCrm: actor.crm,
              status: 'ativa',
              origemOffline: true,
              dataFormatada: String(rec.d || rec.dataFormatada || new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })),
              criadoEm: ts,
              atualizadoEm: ts
            };
            await bridge.createDoc(rxPath, docData);
            migratedPrescriptions++;
          } catch (err) {
            if (err?.code === 'permission-denied') permissionDenied = true;
            failedForPatient.push(rec);
            failedRecords++;
          }
        }

        if (failedForPatient.length > 0) {
          remainingDb[rawKey] = failedForPatient.reverse();
        }
      }

      const remainingKeys = Object.keys(remainingDb);
      if (options.cleanLocalStorage !== false) {
        if (remainingKeys.length === 0) {
          try {
            localStorage.removeItem('caps_pro_master_db');
            localStorage.removeItem('prescript_pinned_patients_v1');
          } catch {}
        } else {
          try {
            localStorage.setItem('caps_pro_master_db', JSON.stringify(remainingDb));
          } catch {}
        }
      }

      if (!options.silent && global.App && typeof global.App.showNotification === 'function') {
        if (remainingKeys.length === 0 && (migratedPatients > 0 || migratedPrescriptions > 0)) {
          const rxPart = migratedPrescriptions > 0
            ? ` e ${migratedPrescriptions} receita(s)`
            : '';
          global.App.showNotification(
            `Histórico offline sincronizado: ${migratedPatients} paciente(s)${rxPart} enviados para a nuvem.`,
            'success',
            { duration: 5000 }
          );
        } else if (remainingKeys.length > 0) {
          const msg = permissionDenied
            ? 'Parte do histórico offline não pôde ser enviada (perfil sem permissão de prescritor) e foi mantida salva neste PC.'
            : 'Alguns registros offline não puderam ser enviados agora e continuam salvos localmente neste PC.';
          global.App.showNotification(msg, 'warning', { duration: 6000 });
        }
      }

      return {
        ok: remainingKeys.length === 0,
        migratedPatients,
        migratedPrescriptions,
        skippedExisting,
        failedRecords,
        permissionDenied
      };
    } finally {
      pendingWrites = Math.max(0, pendingWrites - 1);
      offlineMigrationRunning = false;
      recomputeConnectionState();
    }
  }

  async function saveLme(lmePayload) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !lmePayload) return { ok: false };
    const actor = getActorMeta();
    const pacienteNome = String(lmePayload.patientName || lmePayload.pacienteNome || '').trim().toUpperCase();
    const lmeId = lmePayload.id || P.generateId('lme');

    return trackCloudWrite(async () => {
      // Bug #13: grava cadastro do paciente dentro da mesma operação rastreada
      let pacienteId = lmePayload.pacienteId || '';
      if (pacienteNome) {
        const patVal = await upsertPatientInternal({
          id: pacienteId || undefined,
          nome: pacienteNome,
          prontuario: lmePayload.prontuario,
          cns: lmePayload.cns,
          telefone: lmePayload.tel || lmePayload.telefone,
          cidCode: lmePayload.cidCode,
          cidDesc: lmePayload.cidDesc
        });
        if (!patVal || !patVal.id) {
          throw new Error('Falha ao salvar cadastro do paciente.');
        }
        pacienteId = patVal.id;
      } else {
        pacienteId = pacienteId || P.normalizePatientId('PACIENTE');
      }

      const ts = bridge.serverTimestamp();
      const nowIso = new Date().toISOString();
      const existingLme = mem.lmesById.get(lmeId) || null;
      const activeUnit = global.App?.UnitsDB?.getActiveUnit?.() || null;
      const unidadeNome = String(lmePayload.unidadeNome || lmePayload.unitName || activeUnit?.name || existingLme?.unidadeNome || '').trim();
      const emitidoEmIso = existingLme?.emitidoEmIso || String(lmePayload.emitidoEmIso || lmePayload.date || nowIso);
      const renovadoDeId = String(lmePayload.renovadoDeId || existingLme?.renovadoDeId || '').trim();
      // Preserva autoria original (medicoUid/medicoNome/medicoCrm) em atualizações (firestore.rules)
      const partial = {
        id: lmeId,
        unitId: actor.unitId,
        unidadeNome,
        pacienteId: existingLme?.pacienteId || pacienteId,
        pacienteNome,
        cns: String(lmePayload.cns || '').trim(),
        telefone: String(lmePayload.tel || lmePayload.telefone || '').trim(),
        peso: String(lmePayload.peso || '').trim(),
        altura: String(lmePayload.altura || '').trim(),
        cidCode: String(lmePayload.cidCode || '').trim().toUpperCase(),
        cidDesc: String(lmePayload.cidDesc || '').trim(),
        anamnese: String(lmePayload.anamnese || ''),
        observacoes: String(lmePayload.observacoes || ''),
        itens: Array.isArray(lmePayload.items || lmePayload.itens) ? JSON.parse(JSON.stringify(lmePayload.items || lmePayload.itens)) : [],
        tratamentoPrevio: lmePayload.tratamentoPrevio || 'nao',
        tratamentoPrevioDesc: String(lmePayload.tratamentoPrevioDesc || ''),
        capacidadeIncapaz: lmePayload.capacidadeIncapaz || 'nao',
        capacidadeResponsavel: String(lmePayload.capacidadeResponsavel || ''),
        emitidoEmIso,
        renovadoDeId,
        status: 'ativo',
        atualizadoPorUid: actor.uid,
        atualizadoEm: ts
      };
      const createObj = {
        ...partial,
        medicoUid: actor.uid,
        prescritorUid: actor.uid,
        medicoNome: actor.nome,
        medicoCrm: actor.crm,
        criadoEm: ts
      };
      await bridge.patchDoc(P.lmeDoc(actor.unitId, lmeId), partial, createObj);

      // Reflete imediatamente na RAM da sessão ativa (sem esperar round-trip do snapshot)
      const localRecord = {
        ...partial,
        medicoUid: existingLme?.medicoUid || actor.uid,
        prescritorUid: existingLme?.prescritorUid || actor.uid,
        medicoNome: existingLme?.medicoNome || actor.nome,
        medicoCrm: existingLme?.medicoCrm || actor.crm,
        criadoEm: existingLme?.criadoEm || emitidoEmIso,
        criadoEmIso: existingLme?.criadoEmIso || emitidoEmIso,
        atualizadoEm: nowIso,
        atualizadoEmIso: nowIso
      };
      mem.lmesById.set(lmeId, localRecord);
      try {
        if (global.ProntuarioPanel && typeof global.ProntuarioPanel.onRealtimeSyncUpdate === 'function') {
          global.ProntuarioPanel.onRealtimeSyncUpdate();
        }
      } catch {}
      try {
        global.dispatchEvent(new CustomEvent('prescript:sync-lmes', {
          detail: { lmes: Array.from(mem.lmesById.values()), savedId: lmeId }
        }));
      } catch {}

      await global.PrescriptAudit?.log?.('gerou_lme', {
        entidade: 'lme',
        entidadeId: lmeId,
        detalhesResumidos: renovadoDeId
          ? `Renovação LME CID ${partial.cidCode || '—'}`
          : `LME CID ${partial.cidCode || '—'}`
      });
      return { id: lmeId, pacienteId: partial.pacienteId, record: localRecord };
    }, 'Sem conexão — não foi possível registrar o LME na nuvem.');
  }

  async function saveAgendaEvent(eventObj, isPartialUpdate = false) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !eventObj) return { ok: false };
    const actor = getActorMeta();
    const eventoId = String(eventObj.id || P.generateId('ag'));

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      const clean = JSON.parse(JSON.stringify(eventObj));
      delete clean.criadoEm;
      delete clean.criadoPorUid;
      const partial = {
        ...clean,
        id: eventoId,
        unitId: actor.unitId,
        atualizadoPorUid: actor.uid,
        atualizadoEm: ts
      };
      if (!isPartialUpdate || clean.arquivado !== undefined || clean.status !== undefined) {
        partial.arquivado = clean.arquivado === true || clean.status === 'arquivado';
        partial.status = clean.status || 'agendado';
      }
      const createObj = {
        ...partial,
        arquivado: partial.arquivado === true,
        status: partial.status || 'agendado',
        criadoPorUid: actor.uid,
        criadoEm: ts
      };
      await bridge.patchDoc(P.agendaDoc(actor.unitId, eventoId), partial, createObj);
      return { id: eventoId };
    }, 'Sem conexão — não foi possível salvar o agendamento na nuvem.');
  }

  async function archiveAgendaEvent(eventoId, motivo) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !eventoId) return { ok: false };
    const actor = getActorMeta();

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      await bridge.patchDoc(P.agendaDoc(actor.unitId, String(eventoId)), {
        unitId: actor.unitId,
        arquivado: true,
        status: 'arquivado',
        canceladoPor: actor.uid,
        canceladoEm: ts,
        atualizadoEm: ts,
        motivoCancelamento: String(motivo || 'Arquivado na agenda').slice(0, 180)
      });
      return { id: eventoId };
    }, 'Sem conexão — não foi possível atualizar o agendamento na nuvem.');
  }

  async function saveResidencia(resObj) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !resObj) return { ok: false };
    const actor = getActorMeta();
    const resId = String(resObj.id || P.generateId('rt'));

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      const clean = JSON.parse(JSON.stringify(resObj));
      const partial = {
        ...clean,
        id: resId,
        unitId: actor.unitId,
        status: clean.status || 'ativo',
        atualizadoPorUid: actor.uid,
        atualizadoEm: ts
      };
      await bridge.patchDoc(P.residenciaDoc(actor.unitId, resId), partial, { ...partial, criadoPorUid: actor.uid, criadoEm: ts });
      return { id: resId };
    }, 'Sem conexão — não foi possível salvar os dados da residência na nuvem.');
  }

  async function saveUnitCustomMed(medObj) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !medObj) return { ok: false };
    const actor = getActorMeta();
    const medId = String(medObj.id || P.generateId('umed'));

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      const partial = {
        ...JSON.parse(JSON.stringify(medObj)),
        id: medId,
        unitId: actor.unitId,
        nome: String(medObj.nome || medObj.name || '').trim(),
        status: medObj.status || 'ativo',
        atualizadoPorUid: actor.uid,
        atualizadoEm: ts
      };
      await bridge.patchDoc(P.medicamentoCustomDoc(actor.unitId, medId), partial, { ...partial, criadoPorUid: actor.uid, criadoEm: ts });
      return { id: medId };
    }, 'Sem conexão — não foi possível salvar o medicamento da unidade.');
  }

  // ---- ESCOPO INDIVIDUAL DO MÉDICO (usuarios/{uid}/minhas_medicacoes) ----
  async function saveMyMedication(medObj) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !medObj) return { ok: false };
    const actor = getActorMeta();
    const medId = String(medObj.id || P.generateId('mymed'));

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      const partial = {
        ...JSON.parse(JSON.stringify(medObj)),
        id: medId,
        ownerUid: actor.uid,
        status: 'ativo',
        atualizadoEm: ts
      };
      await bridge.patchDoc(P.minhaMedicacaoDoc(actor.uid, medId), partial, { ...partial, criadoEm: ts });
      return { id: medId };
    }, 'Sem conexão — não foi possível salvar em Minhas medicações.');
  }

  async function archiveMyMedication(medId) {
    const bridge = getBridge();
    const P = getPaths();
    if (!P || !medId) return { ok: false };
    const actor = getActorMeta();

    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      await bridge.patchDoc(P.minhaMedicacaoDoc(actor.uid, String(medId)), {
        ownerUid: actor.uid,
        status: 'arquivado',
        canceladoEm: ts,
        atualizadoEm: ts
      });
      return { id: medId };
    }, 'Sem conexão — não foi possível remover a medicação na nuvem.');
  }

  // ---- RASCUNHO ATIVO NA NUVEM (usuarios/{uid}/rascunhos/prescricao_atual) ----
  function scheduleDraftSave() {
    if (!isCloudActive() || activeContext?.isSharedUnitSession || suppressDraftPush || !isNetworkOnline()) return;
    if (draftDebounceTimer) clearTimeout(draftDebounceTimer);

    draftDebounceTimer = setTimeout(async () => {
      draftDebounceTimer = null;
      if (!isCloudActive() || activeContext?.isSharedUnitSession || suppressDraftPush || !isNetworkOnline()) return;
      const App = global.App;
      const bridge = getBridge();
      const P = getPaths();
      if (!App || !bridge || !P) return;

      const pacienteNome = String(document.getElementById('patient-name')?.value || '').trim();
      const obs = String(document.getElementById('obs-input')?.value || '');
      const itens = Array.isArray(App.items) ? JSON.parse(JSON.stringify(App.items)) : [];
      if (!pacienteNome && !obs && itens.length === 0) {
        if (lastAppliedRemoteDraftSig || (mem.activeDraft && mem.activeDraft.status !== 'limpo')) {
          await clearCloudDraft();
        }
        return;
      }

      const payload = {
        pacienteNome,
        obs,
        itens,
        status: 'rascunho',
        updatedBySession: clientSessionId,
        atualizadoEm: bridge.serverTimestamp()
      };
      lastAppliedRemoteDraftSig = JSON.stringify({ s: 'rascunho', p: pacienteNome, i: itens, o: obs });

      await trackCloudWrite(async () => {
        await bridge.patchDoc(P.rascunhoPrescricaoAtual(activeContext.uid), payload, {
          ...payload,
          criadoEm: bridge.serverTimestamp()
        });
      });
    }, DRAFT_DEBOUNCE_MS);
  }

  async function clearCloudDraft() {
    if (draftDebounceTimer) {
      clearTimeout(draftDebounceTimer);
      draftDebounceTimer = null;
    }
    if (!isCloudActive() || activeContext?.isSharedUnitSession || !isNetworkOnline()) return { ok: true };
    const bridge = getBridge();
    const P = getPaths();
    if (!bridge || !P) return { ok: false };

    lastAppliedRemoteDraftSig = '';
    return trackCloudWrite(async () => {
      const ts = bridge.serverTimestamp();
      const cleared = {
        pacienteNome: '',
        obs: '',
        itens: [],
        status: 'limpo',
        updatedBySession: clientSessionId,
        atualizadoEm: ts
      };
      await bridge.patchDoc(P.rascunhoPrescricaoAtual(activeContext.uid), cleared, { ...cleared, criadoEm: ts });
    });
  }

  /* ========================================================================
     7. GATILHOS DE REDE, DIGITAÇÃO DE RASCUNHO E CICLO DE VIDA DA PÁGINA
     ======================================================================== */
  function bindGlobalListeners() {
    global.addEventListener('online', () => {
      if (activeContext && listeners.size === 0) {
        start(activeContext);
      } else {
        recomputeConnectionState();
      }
      const now = Date.now();
      if (isCloudActive() && global.App?.showNotification && now - onlineToastCooldownAt > 3000) {
        onlineToastCooldownAt = now;
        global.App.showNotification('Conexão restabelecida — sincronização em tempo real ativa.', 'success', { duration: 3000 });
      }
    });

    global.addEventListener('offline', () => {
      setConnectionState('offline');
    });

    // Atualiza assinatura institucional caso o administrador troque a unidade ativa
    global.addEventListener('prescript:unit-change', () => {
      if (!activeContext) return;
      const rbac = global.PrescriptSecurity?.currentUserDoc || null;
      // Se o RBAC fixa o unitId da conta, respeita o unitId do documento RBAC
      const nextUnit = rbac?.unitId || global.App?.UnitsDB?.getActive?.() || activeContext.unitId;
      if (nextUnit && nextUnit !== activeContext.unitId) {
        start({ ...activeContext, unitId: nextUnit });
      }
    });

    // Observa digitação de paciente/observação para rascunho em nuvem com debounce 1500ms
    const bindDraftInputs = () => {
      ensureSidebarStatusIndicator();
      renderConnectionState();
      ['patient-name', 'obs-input'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && !el.dataset.rtDraftBound) {
          el.dataset.rtDraftBound = '1';
          el.addEventListener('input', () => scheduleDraftSave());
        }
      });
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindDraftInputs, { once: true });
    } else {
      bindDraftInputs();
    }
    setTimeout(bindDraftInputs, 800);
    setTimeout(bindDraftInputs, 2200);

    global.addEventListener('beforeunload', () => {
      unsubscribeAll();
    });
  }

  bindGlobalListeners();

  const api = {
    clientSessionId,
    start,
    registerListener,
    unregisterListener,
    unsubscribeAll,
    isCloudActive,
    isNetworkOnline,
    getConnectionState: () => connectionState,
    getLastSyncError: () => (lastSyncError ? { ...lastSyncError } : null),
    getActiveContext: () => (activeContext ? { ...activeContext } : null),
    getActiveListenerKeys: () => Array.from(listeners.keys()),
    getPatients: () => Array.from(mem.patientsById.values()),
    getPatientByName: (name) => {
      const id = resolvePatientIdByIdOrName(name);
      return id ? (mem.patientsById.get(id) || null) : null;
    },
    getPatientHistoryMeta: (pacienteIdOrName) => {
      const id = resolvePatientIdByIdOrName(pacienteIdOrName);
      const meta = id ? mem.patientStreamMeta.get(id) : null;
      if (!meta) return null;
      return {
        ...meta,
        items: Array.isArray(meta.items) ? meta.items.slice() : []
      };
    },
    getMyMedications: () => Array.from(mem.myMedsById.values()),
    getAgendaEvents: () => Array.from(mem.agendaById.values()),
    getResidencias: () => Array.from(mem.residenciasById.values()),
    getLmes: () => Array.from(mem.lmesById.values()),
    getLmesByPatient: (pacienteIdOrName) => {
      const targetId = resolvePatientIdByIdOrName(pacienteIdOrName);
      const normName = String(pacienteIdOrName || '')
        .trim()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return Array.from(mem.lmesById.values())
        .filter((l) => {
          if (!l || l.status === 'arquivado' || l.status === 'cancelado') return false;
          if (targetId && l.pacienteId && l.pacienteId === targetId) return true;
          if (!normName) return false;
          const lName = String(l.pacienteNome || l.patientName || '')
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          return lName === normName;
        })
        .sort((a, b) => tsToMillis(b.emitidoEmIso || b.criadoEm || b.atualizadoEm) - tsToMillis(a.emitidoEmIso || a.criadoEm || a.atualizadoEm));
    },
    assertOnlineForWrite,
    countLocalOfflinePatients,
    computeOfflineRxId,
    migrateOfflineHistoryToCloud,
    subscribePatientPrescriptions,
    loadMorePatientPrescriptions,
    upsertPatient,
    archivePatient,
    savePrescription,
    cancelPrescription,
    saveLme,
    saveAgendaEvent,
    archiveAgendaEvent,
    saveResidencia,
    saveUnitCustomMed,
    saveMyMedication,
    archiveMyMedication,
    scheduleDraftSave,
    clearCloudDraft,
    refreshIndicator: renderConnectionState
  };

  global.PrescriptRealtimeSync = api;
})(window);
