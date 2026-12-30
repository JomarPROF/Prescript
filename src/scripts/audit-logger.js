/**
 * ============================================================================
 * PRESCRIPT — AUDITORIA IMUTÁVEL (audit_logs), RBAC, PIN CRYPTO & SECURE LOGOUT
 * Conformidade LGPD (Lei 13.709/2018) · CFM Res. 2.299/2021 · CAPS III
 * ============================================================================
 */
(function (global) {
  'use strict';

  const TERMOS_VERSAO = '1.0.0';
  const AUDIT_MEMORY_MAX = 250;
  const TERMS_LOCAL_PREFIX = 'prescript_terms_accepted_v1_';
  const PIN_LOCAL_PREFIX = 'prescript_pin_hash_v1_';
  const DPO_CONFIG_KEY = 'prescript_lgpd_dpo_contact';
  const DEFAULT_LOCK_PIN = '1308';

  // Chaves NÃO sensíveis de preferência de interface que podem permanecer no localStorage
  const SAFE_UI_KEYS = new Set([
    'prescript_theme',
    'prescript_accent',
    'prescript_sidebar_collapsed',
    'prescript_tools_expanded',
    'prescript_radial_wheel_enabled',
    'pz_zoom',
    'pz_unlock_default',
    'pz_copy_header_enabled',
    'pz_copy_header_text',
    'cerebrum_meds_limit',
    'cerebrum_auto_date',
    'cerebrum_lock_hidden',
    'cerebrum_lock_unlocked',
    'cerebrum_print_hub_enabled',
    'cerebrum_active_unit_id',
    'cerebrum_global_units_db',
    'prescript_unit_login_email',
    DPO_CONFIG_KEY
  ]);

  // Chaves sensíveis que NUNCA podem restar após logout seguro
  const SENSITIVE_KEY_PATTERNS = [
    /^caps_pro_master_db$/i,
    /^caps_pro_scheduling$/i,
    /^caps_pro_profiles$/i,
    /^prescript_auto_session$/i,
    /^prescript_lme_/i,
    /^prescript_ward_/i,
    /^prescript_prontuario_/i,
    /^prescript_pinned_patients_/i,
    /^prescript_audit_/i,
    /^prescript_agenda_/i,
    /^prescript_custom_meds_/i,
    /^prescript_rt_/i,
    /^prescript_draft/i,
    /^prescript_last_prescription/i,
    /^prescript_notif_/i,
    /^prescript_config$/i,
    /^cerebrum_custom_protocols$/i,
    /^cerebrum_signature_img$/i,
    /patient|paciente|prontuario|history|receita|prescription/i
  ];

  const VALID_ACTIONS = new Set([
    'login', 'logout', 'aceite_termo', 'bloqueio_lgpd', 'desbloqueio_lgpd',
    'visualizou_prontuario', 'criou_paciente', 'editou_paciente', 'arquivou_paciente',
    'gerou_receita', 'editou_receita', 'cancelou_receita', 'imprimiu_receita',
    'gerou_lme', 'imprimiu_lme', 'alterou_pin', 'confirmou_sobredosagem'
  ]);

  const PIN_PBKDF2_ITERATIONS = 100000;
  const auditBuffer = [];
  const pendingAuditQueue = [];
  let flushingAuditQueue = false;

  /* ---------------- UTILITÁRIOS DE IDENTIDADE & HASH WEB CRYPTO ---------------- */
  function getActorContext() {
    const App = global.App;
    const prof = App?.currentProfile || null;
    const rbac = global.PrescriptSecurity?.currentUserDoc || null;
    const unitObj = App?.UnitsDB?.getActiveUnit?.() || null;

    const uid = App?.userUID || rbac?.uid || (prof ? `local_${normalizeKey(prof.crm || prof.name || 'prof')}` : 'anonimo');
    const selectedName = (prof?.name && !/^profissional\s+caps\s+iii$/i.test(String(prof.name).trim())) ? String(prof.name).trim() : '';
    const nomeProfissional = selectedName || rbac?.nomeCompleto || (App?.isAnonymous ? 'Modo Temporário' : 'Profissional');
    const crm = (prof?.crm && String(prof.crm).trim()) || rbac?.crm || '';
    const unitId = rbac?.unitId || unitObj?.id || 'unit_caps3_joao_carlos';
    const role = rbac?.role || 'medico';

    return { uid, nomeProfissional, crm, unitId, role };
  }

  function normalizeKey(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  function sanitizeSummary(text) {
    // Garante resumo curto sem vazar dados sensíveis extensos
    return String(text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  function bytesToHex(buf) {
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function generateSaltHex(len = 16) {
    const arr = new Uint8Array(len);
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      global.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return bytesToHex(arr);
  }

  async function sha256Hex(input) {
    const data = new TextEncoder().encode(String(input));
    if (global.crypto?.subtle?.digest) {
      const digest = await global.crypto.subtle.digest('SHA-256', data);
      return bytesToHex(digest);
    }
    // Fallback determinístico apenas para contextos sem HTTPS/WebCrypto (ex.: file://)
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < data.length; i++) {
      h1 = Math.imul(h1 ^ data[i], 2654435761);
      h2 = Math.imul(h2 ^ data[i], 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function constantTimeHexEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  async function pbkdf2PinHex(salt, pin, iterations = PIN_PBKDF2_ITERATIONS) {
    if (!global.crypto?.subtle?.importKey || !global.crypto?.subtle?.deriveBits) return null;
    const enc = new TextEncoder();
    const keyMat = await global.crypto.subtle.importKey(
      'raw',
      enc.encode(`prescript:pin:v2:${pin}`),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derived = await global.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: enc.encode(`prescript:salt:${salt}`),
        iterations,
        hash: 'SHA-256'
      },
      keyMat,
      256
    );
    return bytesToHex(derived);
  }

  async function hashPin(pin, existingSalt) {
    const clean = String(pin || '').trim();
    if (!/^\d{4}$/.test(clean)) throw new Error('O PIN deve conter exatamente 4 dígitos numéricos.');
    const salt = existingSalt || generateSaltHex(16);
    const derivedHex = await pbkdf2PinHex(salt, clean, PIN_PBKDF2_ITERATIONS);
    if (derivedHex) {
      return `pbkdf2:${PIN_PBKDF2_ITERATIONS}:${salt}:${derivedHex}`;
    }
    const hex = await sha256Hex(`prescript:pin:v1:${salt}:${clean}`);
    return `sha256:${salt}:${hex}`;
  }

  async function verifyPin(pin, storedHash) {
    if (!storedHash || typeof storedHash !== 'string') return false;
    const clean = String(pin || '').trim();
    const parts = storedHash.split(':');
    if (parts.length === 4 && parts[0] === 'pbkdf2') {
      const iters = Math.max(10000, Math.min(600000, parseInt(parts[1], 10) || PIN_PBKDF2_ITERATIONS));
      const [, , salt, expected] = parts;
      const actual = await pbkdf2PinHex(salt, clean, iters);
      return actual ? constantTimeHexEqual(actual, expected) : false;
    }
    if (parts.length === 3 && parts[0] === 'sha256') {
      const [, salt, expected] = parts;
      const actual = await sha256Hex(`prescript:pin:v1:${salt}:${clean}`);
      return constantTimeHexEqual(actual, expected);
    }
    return false;
  }

  /* ---------------- TRILHA DE AUDITORIA IMUTÁVEL (audit_logs) ---------------- */
  async function flushPendingAuditQueue() {
    if (flushingAuditQueue || !pendingAuditQueue.length) return;
    const bridge = global.__prescriptFirestoreBridge;
    if (!bridge || !global.App?.userUID || typeof bridge.writeAuditLog !== 'function') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    flushingAuditQueue = true;
    try {
      while (pendingAuditQueue.length > 0) {
        const nextPayload = pendingAuditQueue[0];
        if (!nextPayload || nextPayload.uid !== global.App.userUID) {
          pendingAuditQueue.shift();
          continue;
        }
        await bridge.writeAuditLog(nextPayload);
        pendingAuditQueue.shift();
      }
    } catch (err) {
      console.warn('[PrescriptAudit] Reenvio adiado:', err?.code || err?.message);
    } finally {
      flushingAuditQueue = false;
    }
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('online', () => { flushPendingAuditQueue(); });
  }

  const PrescriptAudit = {
    getRecentLogs() {
      return auditBuffer.slice();
    },

    flushPending: flushPendingAuditQueue,

    async log(acao, meta = {}) {
      const actionKey = VALID_ACTIONS.has(acao) ? acao : String(acao || 'evento').slice(0, 64);
      const actor = getActorContext();
      const entry = {
        uid: actor.uid,
        nomeProfissional: actor.nomeProfissional,
        crm: actor.crm,
        unitId: actor.unitId,
        acao: actionKey,
        entidade: String(meta.entidade || 'sistema').slice(0, 48),
        entidadeId: String(meta.entidadeId || '').slice(0, 80),
        detalhesResumidos: sanitizeSummary(meta.detalhesResumidos || ''),
        criadoEmLocal: new Date().toISOString()
      };

      auditBuffer.unshift(entry);
      if (auditBuffer.length > AUDIT_MEMORY_MAX) auditBuffer.length = AUDIT_MEMORY_MAX;

      try {
        window.dispatchEvent(new CustomEvent('prescript:audit-logged', { detail: entry }));
      } catch (e) {}

      // Gravação silenciosa e imutável no Firestore (audit_logs) quando autenticado
      const bridge = global.__prescriptFirestoreBridge;
      if (bridge && global.App?.userUID && typeof bridge.writeAuditLog === 'function') {
        const cloudPayload = {
          uid: global.App.userUID,
          nomeProfissional: entry.nomeProfissional,
          crm: entry.crm,
          unitId: entry.unitId,
          acao: entry.acao,
          entidade: entry.entidade,
          entidadeId: entry.entidadeId,
          detalhesResumidos: entry.detalhesResumidos
        };
        try {
          await bridge.writeAuditLog(cloudPayload);
          if (pendingAuditQueue.length > 0) flushPendingAuditQueue();
        } catch (err) {
          if (err?.code !== 'permission-denied' && pendingAuditQueue.length < 80) {
            pendingAuditQueue.push(cloudPayload);
          }
          // Não trava a UI em caso de offline/latência
          console.warn('[PrescriptAudit] Gravação em nuvem adiada (offline/permissão):', err?.code || err?.message);
        }
      }
      return entry;
    }
  };

  /* ---------------- SEGURANÇA, RBAC, PIN & SECURE LOGOUT ---------------- */
  const PrescriptSecurity = {
    TERMOS_VERSAO,
    currentUserDoc: null,

    getActorKey() {
      const actor = getActorContext();
      return normalizeKey(actor.uid || actor.crm || actor.nomeProfissional || 'default');
    },

    /* ---- RBAC (usuarios/{uid}) ---- */
    async verifyUserAccess(firebaseUser) {
      if (!firebaseUser || !firebaseUser.uid) {
        this.currentUserDoc = null;
        return { allowed: true, pending: false, userDoc: null };
      }
      const isLocalDev = !!global.PrescriptSanitize?.isLocalDevHost?.();
      const bridge = global.__prescriptFirestoreBridge;
      if (!bridge || typeof bridge.getUserDoc !== 'function') {
        if (!isLocalDev) {
          this.showPendingApprovalScreen({ nomeCompleto: firebaseUser.displayName || 'Profissional' });
          return { allowed: false, pending: true, userDoc: null };
        }
        return { allowed: true, pending: false, userDoc: null };
      }
      try {
        const docData = await bridge.getUserDoc(firebaseUser.uid);
        if (docData) {
          this.currentUserDoc = { uid: firebaseUser.uid, ...docData };
          if (docData.ativo !== true) {
            this.showPendingApprovalScreen(docData);
            return { allowed: false, pending: true, userDoc: this.currentUserDoc };
          }
          this.hidePendingApprovalScreen();
          return { allowed: true, pending: false, userDoc: this.currentUserDoc };
        }
        // Em produção, fail-closed quando o usuário Google ainda não foi provisionado em usuarios/{uid}
        if (!isLocalDev) {
          this.currentUserDoc = null;
          this.showPendingApprovalScreen({ nomeCompleto: firebaseUser.displayName || 'Profissional' });
          return { allowed: false, pending: true, userDoc: null };
        }
        // Em localhost (desenvolvimento/migração), permite continuidade local
        this.currentUserDoc = {
          uid: firebaseUser.uid,
          nomeCompleto: firebaseUser.displayName || '',
          crm: '',
          role: 'medico',
          unitId: global.App?.UnitsDB?.getActive?.() || 'unit_caps3_joao_carlos',
          ativo: true
        };
        return { allowed: true, pending: false, userDoc: this.currentUserDoc };
      } catch (err) {
        const code = String(err?.code || '');
        console.warn('[PrescriptSecurity] Falha na verificação RBAC:', code || err?.message);
        if (!isLocalDev || code === 'permission-denied') {
          this.currentUserDoc = null;
          this.showPendingApprovalScreen({
            nomeCompleto: firebaseUser.displayName || 'Profissional',
            permissionDenied: code === 'permission-denied'
          });
          return { allowed: false, pending: true, userDoc: null };
        }
        return { allowed: true, pending: false, userDoc: this.currentUserDoc };
      }
    },

    showPendingApprovalScreen(userDoc) {
      let el = document.getElementById('prescript-pending-approval-overlay');
      if (!el) {
        el = document.createElement('div');
        el.id = 'prescript-pending-approval-overlay';
        el.className = 'lgpd-modal-backdrop is-open';
        el.setAttribute('role', 'alertdialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-labelledby', 'lgpd-pending-title');
        document.body.appendChild(el);
      }
      const name = userDoc?.nomeCompleto || 'Profissional';
      const isPermDenied = Boolean(userDoc?.permissionDenied);
      const title = isPermDenied
        ? 'Regras de segurança do Firestore pendentes'
        : 'Acesso pendente de aprovação pela coordenação';
      const lead = isPermDenied
        ? `A conta foi autenticada, mas o Cloud Firestore recusou a leitura do perfil (<code>permission-denied</code>).`
        : `Olá, <strong>${escapeHtml(name)}</strong>. Sua conta foi identificada, mas ainda não está marcada como ativa para operação clínica nesta unidade (CAPS III).`;
      const sub = isPermDenied
        ? `Publique o arquivo <code>firestore.rules</code> atualizado do repositório no Firebase Console (Firestore Database → Regras) e tente entrar novamente.`
        : `Solicite à coordenação da unidade a liberação do seu perfil (<code>ativo: true</code> e vínculo institucional) para acessar o Prescript.`;
      el.innerHTML = `
        <div class="lgpd-modal-card lgpd-pending-card">
          <div class="lgpd-modal-badge is-warn">Acesso institucional restrito</div>
          <h2 class="lgpd-modal-title" id="lgpd-pending-title">${title}</h2>
          <p class="lgpd-modal-lead">${lead}</p>
          <p class="lgpd-modal-sub">${sub}</p>
          <div class="lgpd-modal-actions">
            <button type="button" class="lgpd-btn-primary" id="lgpd-pending-logout-btn">Sair com segurança</button>
          </div>
        </div>
      `;
      el.classList.remove('hidden');
      el.querySelector('#lgpd-pending-logout-btn')?.addEventListener('click', () => {
        this.secureLogout({ reason: 'acesso_pendente' });
      });
    },

    hidePendingApprovalScreen() {
      const el = document.getElementById('prescript-pending-approval-overlay');
      if (el) el.remove();
    },

    /* ---- PIN Pessoal (SHA-256 + salt) ---- */
    getStoredPinHash() {
      if (this.currentUserDoc?.pinHash) return this.currentUserDoc.pinHash;
      try {
        return localStorage.getItem(PIN_LOCAL_PREFIX + this.getActorKey()) || '';
      } catch (e) {
        return '';
      }
    },

    hasPersonalPin() {
      return !!this.getStoredPinHash();
    },

    isUsingDefaultPin() {
      return !this.getStoredPinHash();
    },

    async savePersonalPin(pin) {
      const hashed = await hashPin(pin);
      const isCloud = !!(global.PrescriptRealtimeSync?.isCloudActive?.() || global.App?.userUID);
      if (!isCloud) {
        try {
          localStorage.setItem(PIN_LOCAL_PREFIX + this.getActorKey(), hashed);
        } catch (e) {}
      }
      if (this.currentUserDoc) this.currentUserDoc.pinHash = hashed;

      const bridge = global.__prescriptFirestoreBridge;
      if (bridge && global.App?.userUID && typeof bridge.updateUserSelfFields === 'function') {
        try {
          await bridge.updateUserSelfFields(global.App.userUID, { pinHash: hashed });
        } catch (e) {
          console.warn('[PrescriptSecurity] Falha ao sincronizar PIN na nuvem:', e?.code || e?.message);
          try { localStorage.setItem(PIN_LOCAL_PREFIX + this.getActorKey(), hashed); } catch (_) {}
          global.App?.showNotification?.('PIN atualizado nesta sessão, mas não foi possível confirmar na nuvem.', 'warning');
        }
      }
      await PrescriptAudit.log('alterou_pin', { entidade: 'usuario', entidadeId: getActorContext().uid, detalhesResumidos: 'PIN pessoal atualizado (PBKDF2-SHA256)' });
      return true;
    },

    async verifyPersonalPin(candidatePin) {
      const clean = String(candidatePin || '').trim();
      if (!/^\d{4}$/.test(clean)) return false;
      const stored = this.getStoredPinHash();
      if (!stored) {
        // Enquanto o profissional ainda não tiver criado um PIN próprio, aplica o PIN padrão (1308)
        let diff = 0;
        for (let i = 0; i < DEFAULT_LOCK_PIN.length; i++) {
          diff |= clean.charCodeAt(i) ^ DEFAULT_LOCK_PIN.charCodeAt(i);
        }
        return diff === 0;
      }
      return verifyPin(clean, stored);
    },

    /* ---- Aceite Versionado de Termos ---- */
    hasAcceptedCurrentTerms() {
      if (this.currentUserDoc?.termoAceito?.versao === TERMOS_VERSAO) return true;
      try {
        const raw = localStorage.getItem(TERMS_LOCAL_PREFIX + this.getActorKey());
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return parsed && parsed.versao === TERMOS_VERSAO;
      } catch (e) {
        return false;
      }
    },

    async recordTermsAcceptance() {
      const nowIso = new Date().toISOString();
      const payload = { versao: TERMOS_VERSAO, aceitoEm: nowIso };
      try {
        localStorage.setItem(TERMS_LOCAL_PREFIX + this.getActorKey(), JSON.stringify(payload));
      } catch (e) {}
      if (this.currentUserDoc) this.currentUserDoc.termoAceito = payload;

      const bridge = global.__prescriptFirestoreBridge;
      if (bridge && global.App?.userUID && typeof bridge.updateUserSelfFields === 'function') {
        try {
          await bridge.updateUserSelfFields(global.App.userUID, { termoAceito: { versao: TERMOS_VERSAO, aceitoEm: bridge.serverTimestamp() } });
        } catch (e) {
          console.warn('[PrescriptSecurity] Falha ao persistir termoAceito no Firestore:', e?.code || e?.message);
        }
      }
      await PrescriptAudit.log('aceite_termo', {
        entidade: 'termos_uso',
        entidadeId: TERMOS_VERSAO,
        detalhesResumidos: `Aceite formal da versão ${TERMOS_VERSAO} (LGPD/CFM/Não-SaMD)`
      });
      return payload;
    },

    /* ---- Encarregado de Dados / Coordenação (DPO configurável) ---- */
    getDpoContact() {
      try {
        const raw = localStorage.getItem(DPO_CONFIG_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return {
        nome: 'Coordenação Técnica — CAPS III',
        email: 'coordenacao.caps3@saude.gov.br',
        unidade: 'CAPS III Dr. João Carlos Lopes Cavalcante'
      };
    },

    saveDpoContact(info) {
      const clean = {
        nome: String(info?.nome || 'Coordenação Técnica — CAPS III').trim().slice(0, 120),
        email: String(info?.email || '').trim().slice(0, 120),
        unidade: String(info?.unidade || '').trim().slice(0, 140)
      };
      try { localStorage.setItem(DPO_CONFIG_KEY, JSON.stringify(clean)); } catch (e) {}
      return clean;
    },

    /* ---- Soft Delete padronizado (nunca deleteDoc / remoção definitiva) ---- */
    markRecordCancelled(record, motivo) {
      if (!record || typeof record !== 'object') return record;
      const actor = getActorContext();
      record.status = 'cancelado';
      record.canceladoPor = actor.uid;
      record.canceladoPorNome = actor.nomeProfissional;
      record.canceladoEm = new Date().toISOString();
      record.motivoCancelamento = sanitizeSummary(motivo || 'Cancelado pelo profissional');
      return record;
    },

    markPatientArchived(patientObj, motivo) {
      if (!patientObj || typeof patientObj !== 'object') return patientObj;
      const actor = getActorContext();
      patientObj.status = 'arquivado';
      patientObj.canceladoPor = actor.uid;
      patientObj.canceladoEm = new Date().toISOString();
      patientObj.motivoCancelamento = sanitizeSummary(motivo || 'Arquivado pelo profissional');
      return patientObj;
    },

    isRecordActive(rec) {
      if (!rec || typeof rec !== 'object') return false;
      const st = String(rec.status || '').toLowerCase();
      return st !== 'cancelado' && st !== 'cancelada' && st !== 'arquivado' && st !== 'arquivada';
    },

    /* ---- Limpeza de Dados Sensíveis & Logout Seguro Centralizado ---- */
    purgeSensitiveBrowserData(options = {}) {
      const keepOfflineProfiles = options.keepOfflineProfiles !== false;
      const keepOfflineData = options.keepOfflineData === true;

      // 0. Desinscreve 100% dos listeners onSnapshot em tempo real e zera caches em RAM do sincronizador
      try {
        if (global.PrescriptRealtimeSync && typeof global.PrescriptRealtimeSync.unsubscribeAll === 'function') {
          global.PrescriptRealtimeSync.unsubscribeAll();
        }
      } catch (e) {}

      // Limpa buffers de auditoria em RAM
      auditBuffer.length = 0;
      pendingAuditQueue.length = 0;

      // Limpa estado/timers do bloqueio LGPD em sessões noReload
      try {
        if (global.PrescriptLGPD && typeof global.PrescriptLGPD.resetForLogout === 'function') {
          global.PrescriptLGPD.resetForLogout();
        }
      } catch (e) {}

      // Fecha console e roda radial se abertos
      try { global.App?.console?.close?.(); } catch (e) {}
      try { global.PrescriptRadialWheel?.close?.(false); } catch (e) {}

      // 1. Limpa 100% do estado sensível em memória (RAM)
      const App = global.App;
      if (App) {
        App.items = [];
        App.lmeData = null;
        App.db = {};
        App.dbByPatientId = {};
        App.appointments = [];
        if (App.selectedExams?.clear) App.selectedExams.clear();
        App.examJustification = '';
        App.currentHistoryPatient = null;
        App.currentProfile = null;
        App.editingIndex = -1;
      }

      if (global.ProntuarioPanel) {
        global.ProntuarioPanel.patientsCache = [];
        global.ProntuarioPanel.filteredPatients = [];
        global.ProntuarioPanel.flatRenderRows = [];
        global.ProntuarioPanel.selectedPatientId = null;
        global.ProntuarioPanel.selectedRecipeId = null;
        global.ProntuarioPanel._pendingLoadedCns = '';
        global.ProntuarioPanel.undoSnapshot = null;
        global.ProntuarioPanel.savedLivePrescription = null;
        global.ProntuarioPanel.loadedHistoryMeta = null;
        if (global.ProntuarioPanel.pinnedSet?.clear) global.ProntuarioPanel.pinnedSet.clear();
        try { global.ProntuarioPanel.resetForLogout?.(); } catch (e) {}
      }
      const medsStudio = global.PrescriptCustomMeds || global.CustomMedsStudio;
      if (medsStudio && Array.isArray(medsStudio.items)) {
        medsStudio.items = [];
        try { medsStudio.renderLibrary?.(); medsStudio.updateSidebarCounter?.(); } catch (e) {}
      }
      if (global.PrescriptAgenda) {
        try { global.PrescriptAgenda.applyRemoteEvents?.([]); } catch (e) {}
        try { global.PrescriptAgenda.resetForLogout?.(); } catch (e) {}
      }
      if (global.PrescriptRT) {
        try { global.PrescriptRT.applyRemoteStore?.([]); } catch (e) {}
        try { global.PrescriptRT.resetForLogout?.(); } catch (e) {}
      }
      if (global.PrescriptInternamento) {
        try { global.PrescriptInternamento.resetForLogout?.(); } catch (e) {}
      }
      if (global.PrescriptNotifications) {
        try { global.PrescriptNotifications.resetForLogout?.(); } catch (e) {}
      }
      if (global.PrescriptRadialWheel) {
        global.PrescriptRadialWheel._memLastRx = null;
      }
      if (global.LmeStudio) {
        try {
          global.LmeStudio._memDraft = null;
          global.LmeStudio._memRecords = [];
          if (typeof global.LmeStudio.exitMode === 'function' && global.LmeStudio.isActive?.()) {
            global.LmeStudio.exitMode({ silent: true, keepPreviewUntilReplaced: true });
          }
          if (typeof global.LmeStudio.clearFromExternalReset === 'function') {
            global.LmeStudio.clearFromExternalReset({ ignoreCurrentPatientInput: true });
          }
        } catch (e) {}
      }
      try {
        document.body.classList.remove('lme-studio-open', 'lme-mode-active', 'ward-mode-active');
      } catch (e) {}

      // Limpa DOM sensível visível imediatamente APÓS limpar estúdios (receita, LME, paciente, prévia A4)
      const clearSensitiveDom = () => {
        try {
          ['patient-name', 'med-search', 'med-obs', 'obs-input', 'custom-poso-text', 'lme-patient-name', 'lme-anamnese', 'pront-search-input'].forEach((id) => {
            const el = document.getElementById(id);
            if (el && 'value' in el) el.value = '';
          });
          ['preview-container', 'ui-items-list', 'pront-patient-card', 'pront-timeline-list', 'rt-residents-list', 'rt-plan-body'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.innerHTML = '';
          });
        } catch (e) {}
      };
      clearSensitiveDom();
      // Garante limpeza também após eventuais renders assíncronos pendentes na fila
      try { setTimeout(clearSensitiveDom, 0); } catch (e) {}

      // 2. Limpa sessionStorage completamente (mantendo apenas skip_splash para retorno limpo ao login)
      try {
        sessionStorage.clear();
        sessionStorage.setItem('prescript_skip_splash_once', '1');
      } catch (e) {}

      // 3. Remove TODAS as chaves sensíveis do localStorage preservando preferências de UI
      try {
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (SAFE_UI_KEYS.has(k)) continue;
          if (keepOfflineData && (
            k === 'caps_pro_master_db' ||
            k === 'prescript_pinned_patients_v1' ||
            k === 'prescript_lme_records_v1' ||
            k === 'prescript_lme_patient_history_v1' ||
            k === 'prescript_lme_patient_cids_v1'
          )) continue;
          if (keepOfflineProfiles && (k === 'caps_pro_profiles' || k.startsWith(TERMS_LOCAL_PREFIX) || k.startsWith(PIN_LOCAL_PREFIX))) continue;
          if (!keepOfflineProfiles && (k.startsWith(TERMS_LOCAL_PREFIX) || k.startsWith(PIN_LOCAL_PREFIX))) {
            toRemove.push(k);
            continue;
          }
          if (SENSITIVE_KEY_PATTERNS.some((rx) => rx.test(k))) {
            toRemove.push(k);
          }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
      } catch (e) {}

      // 4. Limpa caches locais do Firestore no IndexedDB quando disponíveis (retorna Promise para await no logout)
      try {
        if (global.indexedDB && typeof global.indexedDB.databases === 'function') {
          return global.indexedDB.databases().then((dbs) => {
            const deletions = (dbs || [])
              .filter((db) => db?.name && /firestore|firebase-heartbeat/i.test(db.name))
              .map((db) => new Promise((resolve) => {
                try {
                  const req = global.indexedDB.deleteDatabase(db.name);
                  req.onsuccess = req.onerror = req.onblocked = () => resolve();
                } catch (e) { resolve(); }
              }));
            return Promise.all(deletions);
          }).catch(() => {});
        }
      } catch (e) {}
      return Promise.resolve();
    },

    async secureLogout(options = {}) {
      if (this._loggingOut) return;
      this._loggingOut = true;

      // Oculta imediatamente o workspace clínico para jamais vazar a tela de prescrição durante o logout
      if (!options.noReload) {
        try {
          const appEl = document.getElementById('app-interface');
          if (appEl) {
            appEl.classList.add('hidden');
            appEl.style.display = 'none';
            appEl.style.visibility = 'hidden';
          }
          document.body.classList.remove('logged-in');
          document.documentElement.setAttribute('data-screen', 'login');
        } catch (e) {}
      }

      try {
        await PrescriptAudit.log('logout', {
          entidade: 'sessao',
          entidadeId: getActorContext().uid,
          detalhesResumidos: options.reason ? `Saída segura (${options.reason})` : 'Saída segura pelo profissional'
        });
      } catch (e) {}

      // Limpeza imediata de memória, DOM, sessionStorage, localStorage sensível e IndexedDB (com teto de 600ms)
      // Em Modo Offline (Perfis Locais), preserva o histórico local para continuar acessível no PC e migrar ao logar com Google;
      // Em Modo Nuvem (Google) e Modo Temporário, apaga 100% dos dados clínicos do navegador (LGPD PCs compartilhados).
      const isOfflineLocal = !global.App?.userUID && !global.App?.isAnonymous;
      const idbCleanup = this.purgeSensitiveBrowserData({
        keepOfflineProfiles: isOfflineLocal,
        keepOfflineData: isOfflineLocal
      });
      this.currentUserDoc = null;

      // Encerra sessão no Firebase Auth se conectado
      const bridge = global.__prescriptFirestoreBridge;
      if (bridge && typeof bridge.signOutAuth === 'function') {
        try { await bridge.signOutAuth(); } catch (e) {}
      }

      try {
        await Promise.race([
          Promise.resolve(idbCleanup),
          new Promise((resolve) => setTimeout(resolve, 600))
        ]);
      } catch (e) {}

      if (!options.noReload) {
        location.reload();
      } else {
        this._loggingOut = false;
      }
    }
  };

  function escapeHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  global.PrescriptAudit = PrescriptAudit;
  global.PrescriptSecurity = PrescriptSecurity;
  global.secureLogout = (opts) => PrescriptSecurity.secureLogout(opts);
})(window);
