/**
 * ============================================================================
 * PRESCRIPT — CAMINHOS CANÔNICOS DO CLOUD FIRESTORE (2 NÍVEIS: UNIDADE vs MÉDICO)
 * - Escopo Institucional (compartilhado entre terminais do CAPS III): units/{unitId}/...
 * - Escopo Individual (acompanha o médico em qualquer PC): usuarios/{uid}/...
 * ============================================================================
 */
(function (global) {
  'use strict';

  const DEFAULT_UNIT_ID = 'unit_caps3_joao_carlos';

  function safeSegment(raw, fallback) {
    const clean = String(raw ?? '')
      .trim()
      .replace(/[\/\\\u0000-\u001F\u007F]/g, '_')
      .replace(/^\.+$/, '_');
    return clean || fallback || '_';
  }

  function normalizePatientId(name) {
    const slug = String(name ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 96);
    return slug ? `pac_${slug}` : `pac_${Date.now()}`;
  }

  function normalizeTextKey(str) {
    return String(str ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function generateId(prefix = 'doc') {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `${safeSegment(prefix, 'doc')}_${global.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    }
    return `${safeSegment(prefix, 'doc')}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function resolveUnitId(unitId) {
    return safeSegment(unitId || DEFAULT_UNIT_ID, DEFAULT_UNIT_ID);
  }

  function resolveUid(uid) {
    const s = safeSegment(uid, '');
    if (!s || s === '_') throw new Error('UID inválido para caminho Firestore.');
    return s;
  }

  function requireDocId(raw, label) {
    const s = safeSegment(raw, '');
    if (!s || s === '_') throw new Error(`ID inválido para documento Firestore (${label || 'doc'}).`);
    return s;
  }

  const paths = Object.freeze({
    DEFAULT_UNIT_ID,
    safeSegment,
    requireDocId,
    normalizePatientId,
    normalizeTextKey,
    generateId,

    // ---- 1. ESCOPO INSTITUCIONAL (COMPARTILHADO NO CAPS III) ----
    unitDoc(unitId) {
      return ['units', resolveUnitId(unitId)];
    },
    pacientes(unitId) {
      return ['units', resolveUnitId(unitId), 'pacientes'];
    },
    pacienteDoc(unitId, pacienteId) {
      return ['units', resolveUnitId(unitId), 'pacientes', requireDocId(pacienteId, 'paciente')];
    },
    prescricoes(unitId) {
      return ['units', resolveUnitId(unitId), 'prescricoes'];
    },
    prescricaoDoc(unitId, prescricaoId) {
      return ['units', resolveUnitId(unitId), 'prescricoes', requireDocId(prescricaoId, 'prescricao')];
    },
    lmes(unitId) {
      return ['units', resolveUnitId(unitId), 'lmes'];
    },
    lmeDoc(unitId, lmeId) {
      return ['units', resolveUnitId(unitId), 'lmes', requireDocId(lmeId, 'lme')];
    },
    agenda(unitId) {
      return ['units', resolveUnitId(unitId), 'agenda'];
    },
    agendaDoc(unitId, eventoId) {
      return ['units', resolveUnitId(unitId), 'agenda', requireDocId(eventoId, 'agenda')];
    },
    residencias(unitId) {
      return ['units', resolveUnitId(unitId), 'residencias'];
    },
    residenciaDoc(unitId, residenciaId) {
      return ['units', resolveUnitId(unitId), 'residencias', requireDocId(residenciaId, 'residencia')];
    },
    medicamentosCustom(unitId) {
      return ['units', resolveUnitId(unitId), 'medicamentos_custom'];
    },
    medicamentoCustomDoc(unitId, medId) {
      return ['units', resolveUnitId(unitId), 'medicamentos_custom', requireDocId(medId, 'medicamento_custom')];
    },
    auditLogs(unitId) {
      return ['units', resolveUnitId(unitId), 'audit_logs'];
    },

    // ---- 2. ESCOPO INDIVIDUAL DO MÉDICO (ACOMPANHA EM QUALQUER PC) ----
    usuarioDoc(uid) {
      return ['usuarios', resolveUid(uid)];
    },
    minhasMedicacoes(uid) {
      return ['usuarios', resolveUid(uid), 'minhas_medicacoes'];
    },
    minhaMedicacaoDoc(uid, medId) {
      return ['usuarios', resolveUid(uid), 'minhas_medicacoes', requireDocId(medId, 'minha_medicacao')];
    },
    rascunhoPrescricaoAtual(uid) {
      return ['usuarios', resolveUid(uid), 'rascunhos', 'prescricao_atual'];
    }
  });

  try {
    Object.defineProperty(global, 'PrescriptDbPaths', {
      value: paths,
      writable: false,
      configurable: false,
      enumerable: true
    });
  } catch {
    global.PrescriptDbPaths = paths;
  }
})(window);
