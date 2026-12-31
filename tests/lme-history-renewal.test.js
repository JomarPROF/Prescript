'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function createStorage(init = {}) {
  const map = new Map(Object.entries(init).map(([k, v]) => [String(k), String(v)]));
  return {
    get length() { return map.size; },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); }
  };
}

function bootLmeStudioEnv({ cloudActive = false, cloudLmes = [], localInit = {} } = {}) {
  const ls = createStorage(localInit);
  const events = [];
  let prontSyncCalls = 0;
  const savedCloudPayloads = [];

  const noopEl = () => ({
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild() {},
    remove() {},
    focus() {},
    style: {},
    dataset: {},
    innerHTML: '',
    textContent: '',
    value: ''
  });

  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    Promise,
    RegExp,
    Error,
    Number,
    String,
    Boolean,
    parseInt,
    parseFloat,
    isNaN,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: (cb) => cb(),
    CustomEvent: class CustomEvent {
      constructor(type, opts) { this.type = type; this.detail = opts?.detail; }
    },
    localStorage: ls,
    sessionStorage: createStorage(),
    navigator: { onLine: true, userAgent: 'node-test' },
    document: {
      readyState: 'complete',
      body: noopEl(),
      documentElement: noopEl(),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => noopEl(),
      addEventListener() {},
      removeEventListener() {}
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) { events.push(ev); },
    matchMedia: () => ({ matches: false }),
    App: {
      isLoggedIn: true,
      db: {},
      items: [],
      currentProfile: { name: 'Dr. Gilberto Freitas', crm: '39550' },
      UnitsDB: {
        getActiveUnit: () => ({ id: 'unit_caps3', name: 'CAPS III Dr. João Carlos Lopes Cavalcante' })
      },
      showNotification() {}
    },
    ProntuarioPanel: {
      onRealtimeSyncUpdate() { prontSyncCalls++; }
    },
    PrescriptRealtimeSync: {
      isCloudActive: () => cloudActive,
      getLmes: () => cloudLmes.slice(),
      saveLme: async (payload) => {
        savedCloudPayloads.push(payload);
        const rec = {
          ...payload,
          pacienteNome: payload.patientName,
          itens: payload.items,
          emitidoEmIso: payload.emitidoEmIso || new Date().toISOString(),
          status: 'ativo'
        };
        const idx = cloudLmes.findIndex((x) => x.id === rec.id);
        if (idx >= 0) cloudLmes[idx] = rec;
        else cloudLmes.unshift(rec);
        return { ok: true, value: { id: rec.id } };
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(readFile('src/scripts/lme-studio.js'), sandbox, { filename: 'lme-studio.js' });

  return {
    sandbox,
    LmeStudio: sandbox.LmeStudio,
    localStorage: ls,
    events,
    getProntSyncCalls: () => prontSyncCalls,
    savedCloudPayloads,
    cloudLmes
  };
}

test('LME Recency: calcula corretamente janela exata de 6 meses calendário (incluindo clamp de fim de mês)', () => {
  const { LmeStudio } = bootLmeStudioEnv();

  // Emitido hoje
  const todayRef = new Date(2026, 11, 29); // 29/12/2026
  const rToday = LmeStudio.evaluateLmeRecency(new Date(2026, 11, 29), todayRef);
  assert.equal(rToday.valid, true);
  assert.equal(rToday.isRecent, true);
  assert.equal(rToday.daysElapsed, 0);
  assert.equal(rToday.elapsedText, 'emitido hoje');
  assert.equal(rToday.expiresStr, '29/06/2027');
  assert.ok(rToday.daysRemaining >= 180);

  // Emitido há 25 dias
  const r25 = LmeStudio.evaluateLmeRecency(new Date(2026, 11, 4), todayRef);
  assert.equal(r25.isRecent, true);
  assert.equal(r25.daysElapsed, 25);
  assert.equal(r25.elapsedText, 'há 25 dias');

  // 1 dia antes de completar 6 meses (emitido 30/06/2026 -> vence 30/12/2026)
  const rOneDayLeft = LmeStudio.evaluateLmeRecency(new Date(2026, 5, 30), todayRef);
  assert.equal(rOneDayLeft.isRecent, true);
  assert.equal(rOneDayLeft.daysRemaining, 1);

  // Exatamente 6 meses completos (emitido 29/06/2026 -> vence 29/12/2026)
  const rSixMonths = LmeStudio.evaluateLmeRecency(new Date(2026, 5, 29), todayRef);
  assert.equal(rSixMonths.isRecent, false);
  assert.equal(rSixMonths.daysRemaining, 0);
  assert.equal(rSixMonths.shortBadge, 'Pronto p/ renovar');

  // Fim de mês: 31/08/2026 + 6 meses => 28/02/2027 (não vaza para 03/03)
  const rClampBefore = LmeStudio.evaluateLmeRecency(new Date(2026, 7, 31), new Date(2027, 1, 27));
  assert.equal(rClampBefore.isRecent, true);
  assert.equal(rClampBefore.daysRemaining, 1);
  assert.equal(rClampBefore.expiresStr, '28/02/2027');

  const rClampExact = LmeStudio.evaluateLmeRecency(new Date(2026, 7, 31), new Date(2027, 1, 28));
  assert.equal(rClampExact.isRecent, false);
  assert.equal(rClampExact.daysRemaining, 0);
});

test('LME Offline: registra múltiplos Alto-Custos por paciente e renovação gera novo registro sem sobrescrever o anterior', async () => {
  const env = bootLmeStudioEnv({ cloudActive: false });
  const { LmeStudio, localStorage, events } = env;

  // 1º LME emitido
  LmeStudio.state = {
    patientName: 'MARIA SILVA DOS SANTOS',
    cns: '700 0000 0000 0001',
    tel: '(75) 99999-0001',
    items: [{ med: 'OLANZAPINA 10 MG', poso: 'Tomar 1 cp à noite', monthlyQtys: [30, 30, 30, 30, 30, 30] }],
    cidCode: 'F20.0',
    cidDesc: 'Esquizofrenia paranoide',
    anamnese: 'Paciente estável em uso de olanzapina.',
    peso: '68',
    altura: '165',
    tratamentoPrevio: 'nao',
    tratamentoPrevioDesc: '',
    capacidadeIncapaz: 'nao',
    capacidadeResponsavel: '',
    observacoes: ''
  };

  const res1 = await LmeStudio.commitStateToApp();
  assert.equal(res1.ok, true);
  assert.ok(res1.id);
  assert.equal(env.getProntSyncCalls(), 1);
  assert.ok(events.some((e) => e.type === 'prescript:lme-saved'));

  const listAfter1 = LmeStudio.getPatientLmes('Maria Silva dos Santos');
  assert.equal(listAfter1.length, 1);
  assert.equal(listAfter1[0].cidCode, 'F20.0');
  assert.equal(listAfter1[0].recency.isRecent, true);

  // Carrega para renovação (deve zerar _activeLmeRecordId, marcar _renewedFromId e substituir itens!)
  LmeStudio.state.items = [{ med: 'OUTRO MED TEMPORARIO', poso: '1 cp' }];
  const loaded = LmeStudio.loadLmeRecordIntoForm(listAfter1[0], { asRenewal: true, silent: true });
  assert.equal(loaded, true);
  assert.equal(LmeStudio._activeLmeRecordId, null);
  assert.equal(LmeStudio._renewedFromId, listAfter1[0].id);
  assert.equal(LmeStudio.state.items.length, 1);
  assert.equal(LmeStudio.state.items[0].med, 'OLANZAPINA 10 MG');

  // Alerta de recente (< 6m) deve detectar o 1º LME antes de gravar a renovação
  const recentBeforeRenew = LmeStudio.getRecentPatientLmes('MARIA SILVA DOS SANTOS', LmeStudio._activeLmeRecordId);
  assert.equal(recentBeforeRenew.length, 1);

  // Confirma a renovação: cria um 2º registro distinto preservando o 1º
  const res2 = await LmeStudio.commitStateToApp();
  assert.equal(res2.ok, true);
  assert.notEqual(res2.id, res1.id, 'Renovação deve gerar um novo ID de LME preservando o histórico');

  const stored = JSON.parse(localStorage.getItem('prescript_lme_records_v1'));
  assert.equal(stored.length, 2);
  assert.equal(stored[0].renovadoDeId, res1.id);
  assert.equal(LmeStudio.getPatientLmes('MARIA SILVA DOS SANTOS').length, 2);
});

test('Realtime Sync: saveLme atualiza mem.lmesById imediatamente, notifica Pacientes e expõe getLmesByPatient', async () => {
  const ls = createStorage();
  const events = [];
  let prontNotified = 0;
  const patched = [];

  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, Promise, RegExp, Error, Number, String, Boolean,
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    localStorage: ls,
    sessionStorage: createStorage(),
    navigator: { onLine: true },
    document: { readyState: 'complete', getElementById: () => null, querySelector: () => null, addEventListener() {} },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) { events.push(ev); },
    CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    App: {
      isLoggedIn: true,
      userUID: 'uid_doc_1',
      isAnonymous: false,
      db: {},
      currentProfile: { name: 'Dra. Sara', crm: '44210' },
      UnitsDB: { getActive: () => 'unit_caps3', getActiveUnit: () => ({ id: 'unit_caps3', name: 'CAPS III' }) }
    },
    ProntuarioPanel: {
      onRealtimeSyncUpdate() { prontNotified++; }
    },
    PrescriptAudit: { log: async () => {} },
    __prescriptFirestoreBridge: {
      isReady: () => true,
      waitReady: async () => true,
      getCurrentUid: () => 'uid_doc_1',
      serverTimestamp: () => ({ __ts: true }),
      subscribeCollection: () => () => {},
      subscribeDoc: () => () => {},
      patchDoc: async (docPath, partial, createObj) => {
        patched.push({ docPath, partial, createObj });
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readFile('src/scripts/db-paths.js'), sandbox, { filename: 'db-paths.js' });
  vm.runInContext(readFile('src/scripts/realtime-sync.js'), sandbox, { filename: 'realtime-sync.js' });

  const started = await sandbox.PrescriptRealtimeSync.start({
    uid: 'uid_doc_1',
    unitId: 'unit_caps3',
    nomeProfissional: 'Dra. Sara',
    crm: '44210',
    role: 'medico'
  });
  assert.equal(started, true);

  const saveRes = await sandbox.PrescriptRealtimeSync.saveLme({
    id: 'lme_cloud_001',
    patientName: 'JOAO CARLOS PEREIRA',
    cidCode: 'F31.2',
    cidDesc: 'Transtorno afetivo bipolar',
    items: [{ med: 'QUETIAPINA 200 MG', poso: '1 cp à noite', monthlyQtys: [30, 30, 30, 30, 30, 30] }],
    renovadoDeId: 'lme_old_000'
  });

  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.localOnly, undefined);
  assert.ok(patched.length >= 2, 'Deve gravar paciente e documento LME no Firestore');
  assert.ok(prontNotified >= 1, 'Deve notificar ProntuarioPanel imediatamente após salvar LME');
  assert.ok(events.some((e) => e.type === 'prescript:sync-lmes'));

  const byPat = sandbox.PrescriptRealtimeSync.getLmesByPatient('João Carlos Pereira');
  assert.equal(byPat.length, 1);
  assert.equal(byPat[0].id, 'lme_cloud_001');
  assert.equal(byPat[0].cidCode, 'F31.2');
  assert.equal(byPat[0].renovadoDeId, 'lme_old_000');
  assert.ok(byPat[0].emitidoEmIso);
});

test('ProntuarioPanel: paciente com APENAS Alto-Custo aparece em Pacientes, passa filtros Hoje/Alto-Custo e detecta < 6 meses', () => {
  const nowIso = new Date().toISOString();
  const oldIso = new Date(Date.now() - 220 * 86400000).toISOString(); // ~7+ meses

  const lmeRecords = [
    {
      id: 'lme_only_1',
      patientName: 'CARLOS EDUARDO LME',
      cns: '700 1234 5678 9012',
      cidCode: 'F20.0',
      cidDesc: 'Esquizofrenia paranoide',
      items: [{ med: 'CLOZAPINA 100 MG', poso: '1 cp 12/12h', monthlyQtys: [60, 60, 60, 60, 60, 60] }],
      emitidoEmIso: nowIso,
      status: 'ativo'
    },
    {
      id: 'lme_combo_1',
      patientName: 'ANA PAULA MISTA',
      cidCode: 'F31.1',
      items: [{ med: 'RISPERIDONA 3 MG', poso: '1 cp à noite', monthlyQtys: [30, 30, 30, 30, 30, 30] }],
      emitidoEmIso: oldIso,
      status: 'ativo'
    }
  ];

  const ls = createStorage({
    prescript_lme_records_v1: JSON.stringify(lmeRecords)
  });

  const noopEl = () => ({
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return ''; },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    appendChild() {},
    insertBefore() {},
    style: {},
    dataset: {},
    innerHTML: '',
    textContent: '',
    value: ''
  });

  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, Promise, RegExp, Error, Number, String, Boolean,
    parseInt, parseFloat, isNaN,
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: (cb) => cb(),
    localStorage: ls,
    sessionStorage: createStorage(),
    navigator: { onLine: true },
    matchMedia: () => ({ matches: false }),
    document: {
      readyState: 'loading',
      body: noopEl(),
      documentElement: noopEl(),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => noopEl(),
      addEventListener() {},
      removeEventListener() {}
    },
    addEventListener() {},
    removeEventListener() {},
    App: {
      isLoggedIn: true,
      db: {
        'ANA PAULA MISTA': [
          { d: '10/10/2026, 10:00', items: [{ med: 'CLONAZEPAM 2 MG', poso: '1 cp à noite' }] }
        ]
      },
      currentProfile: { name: 'Dr. Gilberto', crm: '39550' },
      UnitsDB: { getActiveUnit: () => ({ id: 'unit_caps3', name: 'CAPS III' }) }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(readFile('src/scripts/lme-studio.js'), sandbox, { filename: 'lme-studio.js' });
  vm.runInContext(readFile('src/scripts/prontuario-panel.js'), sandbox, { filename: 'prontuario-panel.js' });

  const PP = sandbox.ProntuarioPanel;
  PP.rebuildIndex();

  assert.equal(PP.patientsCache.length, 2, 'Paciente somente-LME deve ser indexado junto com paciente misto');

  const lmeOnly = PP.patientsCache.find((p) => p.normalizedName === 'carlos eduardo lme');
  assert.ok(lmeOnly, 'Paciente com apenas Alto-Custo precisa existir em Pacientes');
  assert.equal(lmeOnly.totalRecipes, 0);
  assert.equal(lmeOnly.totalLmes, 1);
  assert.ok(lmeOnly.recentLme, 'Alto-Custo emitido hoje deve sinalizar recentLme (< 6 meses)');
  assert.equal(lmeOnly.recentLme.recency.isRecent, true);

  const mixed = PP.patientsCache.find((p) => p.normalizedName === 'ana paula mista');
  assert.ok(mixed);
  assert.equal(mixed.totalRecipes, 1);
  assert.equal(mixed.totalLmes, 1);
  assert.equal(mixed.recentLme, null, 'Alto-Custo com > 6 meses não dispara alerta de recente');

  // Filtro "Alto-Custo" retorna ambos
  PP.filterChip = 'lme';
  assert.equal(PP.applyFiltersAndSort().length, 2);

  // Filtro "Hoje" inclui o paciente que só gerou LME hoje
  PP.filterChip = 'hoje';
  const todayList = PP.applyFiltersAndSort();
  assert.equal(todayList.length, 1);
  assert.equal(todayList[0].normalizedName, 'carlos eduardo lme');

  // Busca por medicação do LME ou CID encontra o paciente
  PP.filterChip = 'todos';
  PP.searchQuery = 'clozapina';
  assert.equal(PP.applyFiltersAndSort().length, 1);
  PP.searchQuery = 'F20.0';
  assert.equal(PP.applyFiltersAndSort().length, 1);
});

test('LGPD Logout: preserva prescript_lme_records_v1 no Modo Offline e apaga 100% no Modo Nuvem/Temporário', () => {
  const init = {
    prescript_lme_records_v1: JSON.stringify([{ id: 'lme_1', patientName: 'PACIENTE TESTE' }]),
    prescript_lme_patient_history_v1: JSON.stringify({ 'paciente teste': { id: 'lme_1' } }),
    prescript_lme_draft_v1: JSON.stringify({ patientName: 'RASCUNHO' })
  };

  const runLogout = (keepOfflineData) => {
    const ls = createStorage(init);
    const sandbox = {
      console, Date, Math, JSON, Set, Map, Array, Object, Promise, RegExp, Error, Number, String, Boolean,
      setTimeout: () => 1, clearTimeout: () => {},
      localStorage: ls,
      sessionStorage: createStorage(),
      document: { getElementById: () => null, body: { classList: { remove() {} } }, addEventListener() {} },
      addEventListener() {},
      App: { db: {}, items: [] }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(readFile('src/scripts/audit-logger.js'), sandbox, { filename: 'audit-logger.js' });
    sandbox.PrescriptSecurity.purgeSensitiveBrowserData({ keepOfflineData, keepOfflineProfiles: keepOfflineData });
    return ls;
  };

  const lsOffline = runLogout(true);
  assert.ok(lsOffline.getItem('prescript_lme_records_v1'), 'Offline preserva registros de Alto-Custo');
  assert.equal(lsOffline.getItem('prescript_lme_draft_v1'), null, 'Offline limpa rascunho temporário');

  const lsCloud = runLogout(false);
  assert.equal(lsCloud.getItem('prescript_lme_records_v1'), null, 'Cloud/Temp apaga registros locais de LME (LGPD)');
  assert.equal(lsCloud.getItem('prescript_lme_patient_history_v1'), null);
  assert.equal(lsCloud.getItem('prescript_lme_draft_v1'), null);
});

test('Continuidade Receita <-> Alto-Custo: openWithPrescriptionContext preserva novas doses, aproveita CID/anamnese anteriores e limpa RAM no logout', async () => {
  const prevLme = {
    id: 'lme_prev_01',
    patientName: 'JOAO PEREIRA DA SILVA',
    cns: '708000012345678',
    tel: '(75) 99999-1111',
    cidCode: 'F20.0',
    cidDesc: 'Esquizofrenia paranoide',
    anamnese: 'Mantém estabilidade clínica em seguimento no CAPS III.',
    peso: '76',
    altura: '172',
    tratamentoPrevio: 'sim',
    tratamentoPrevioDesc: 'Haloperidol 5 mg sem resposta plena',
    items: [
      { med: 'OLANZAPINA 5 MG', poso: '1 comprimido à noite', monthlyQtys: [30, 30, 30, 30, 30, 30] }
    ],
    createdAt: new Date(2025, 4, 10, 10, 0).toISOString()
  };

  const env = bootLmeStudioEnv({
    cloudActive: false,
    localInit: { prescript_lme_records_v1: JSON.stringify([prevLme]) }
  });
  const { LmeStudio, sandbox } = env;

  // Simula receita recém-registrada onde a dose foi ajustada de 5 mg para 10 mg e o painel de Prescrição foi limpo
  sandbox.App._lastFinalizedHighCostRx = {
    patientName: 'JOAO PEREIRA DA SILVA',
    items: [
      {
        med: 'OLANZAPINA 10 MG',
        poso: 'Uso: Tomar 01 comprimido pela manhã e 01 à noite.',
        data: { m: 1, t: 0, n: 1, type: 'COMPRIMIDO' }
      }
    ],
    savedAt: Date.now(),
    completed: false
  };

  const opened = LmeStudio.openWithPrescriptionContext({
    patientName: 'JOAO PEREIRA DA SILVA',
    items: sandbox.App._lastFinalizedHighCostRx.items,
    source: 'post-print'
  });

  assert.equal(opened, true);
  assert.equal(LmeStudio.state.patientName, 'JOAO PEREIRA DA SILVA');
  assert.equal(LmeStudio.state.items.length, 1);
  assert.equal(LmeStudio.state.items[0].med, 'OLANZAPINA 10 MG', 'Deve manter a nova medicação/dose da receita e não a antiga de 5 mg');
  assert.deepEqual(Array.from(LmeStudio.state.items[0].monthlyQtys), [60, 60, 60, 60, 60, 60], 'Deve recalcular 2 comp/dia = 60/mês x 6 meses');
  assert.equal(LmeStudio.state.cidCode, 'F20.0', 'Deve aproveitar CID do LME anterior');
  assert.equal(LmeStudio.state.anamnese, 'Mantém estabilidade clínica em seguimento no CAPS III.', 'Deve aproveitar anamnese anterior');
  assert.equal(LmeStudio.state.peso, '76');
  assert.equal(LmeStudio.state.tratamentoPrevio, 'sim');
  assert.ok(LmeStudio._importedFromRxMeta && LmeStudio._importedFromRxMeta.hydratedFromLastLme);

  // Ao salvar o novo LME, marca o snapshot pós-receita como concluído
  const saved = await LmeStudio.commitStateToApp();
  assert.equal(saved.ok, true);
  assert.equal(sandbox.App._lastFinalizedHighCostRx.completed, true);

  // Retorno bidirecional detecta receita ativa na aba Prescrição
  sandbox.App.items = [{ med: 'CLONAZEPAM 2 MG', poso: '1 cp à noite' }];
  assert.equal(LmeStudio.hasActivePrescriptionForCurrentPatient(), true);

  // Logout LGPD limpa snapshot em RAM
  LmeStudio.resetForLogout({ keepOfflineData: false });
  assert.equal(sandbox.App._lastFinalizedHighCostRx, null);
  assert.equal(LmeStudio._importedFromRxMeta, null);
});
