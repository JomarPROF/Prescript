const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function createStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get length() { return store.size; },
    key(i) { return Array.from(store.keys())[i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(String(k), String(v)); },
    removeItem(k) { store.delete(String(k)); },
    clear() { store.clear(); },
    _raw: store
  };
}

function bootAuditAndSyncEnv({ localStorageInit = {}, cloudActive = false, bridgeOverrides = {} } = {}) {
  const localStorage = createStorageMock(localStorageInit);
  const sessionStorage = createStorageMock({});
  const notifications = [];
  const createdDocs = new Map();
  const patchedDocs = new Map();
  let readDocCalls = 0;

  const bridge = {
    isReady: () => cloudActive,
    waitReady: async () => cloudActive,
    getCurrentUid: () => (cloudActive ? 'uid_doc_1' : null),
    serverTimestamp: () => ({ __serverTimestamp: true }),
    deleteField: () => ({ __deleteField: true }),
    subscribeCollection: () => () => {},
    subscribeDoc: () => () => {},
    async readDoc(pathSegs) {
      readDocCalls++;
      const key = pathSegs.join('/');
      if (createdDocs.has(key)) return { id: pathSegs[pathSegs.length - 1], data: createdDocs.get(key) };
      return null;
    },
    async createDoc(pathSegs, data) {
      const key = pathSegs.join('/');
      createdDocs.set(key, data);
      return pathSegs[pathSegs.length - 1];
    },
    async patchDoc(pathSegs, partial, createIfMissing) {
      const key = pathSegs.join('/');
      const prev = patchedDocs.get(key) || createIfMissing || {};
      patchedDocs.set(key, { ...prev, ...partial });
      return pathSegs[pathSegs.length - 1];
    },
    async writeAuditLog() {},
    ...bridgeOverrides
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Date,
    Math,
    JSON,
    Object,
    Array,
    Map,
    Set,
    RegExp,
    Error,
    Number,
    String,
    Boolean,
    CustomEvent: class CustomEvent {
      constructor(type, opts) { this.type = type; this.detail = opts?.detail; }
    },
    navigator: { onLine: true },
    localStorage,
    sessionStorage,
    document: {
      readyState: 'complete',
      body: { classList: { remove() {}, add() {}, contains: () => false } },
      documentElement: { setAttribute() {} },
      getElementById: () => null,
      querySelector: () => null,
      addEventListener() {}
    },
    App: {
      userUID: cloudActive ? 'uid_doc_1' : null,
      isAnonymous: false,
      db: {},
      items: [],
      appointments: [],
      currentProfile: { name: 'Dr. Teste CAPS', crm: '12345-BA', role: 'medico' },
      UnitsDB: { getActive: () => 'unit_caps3_joao_carlos', getActiveUnit: () => ({ id: 'unit_caps3_joao_carlos', name: 'CAPS III' }) },
      showNotification: (msg, type) => notifications.push({ msg, type })
    },
    __prescriptFirestoreBridge: bridge,
    addEventListener() {},
    dispatchEvent() {}
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(read('src/scripts/db-paths.js'), sandbox, { filename: 'db-paths.js' });
  vm.runInContext(read('src/scripts/audit-logger.js'), sandbox, { filename: 'audit-logger.js' });
  vm.runInContext(read('src/scripts/realtime-sync.js'), sandbox, { filename: 'realtime-sync.js' });

  return {
    sandbox,
    localStorage,
    notifications,
    createdDocs,
    patchedDocs,
    getReadDocCalls: () => readDocCalls
  };
}

test('Modo Offline preserva caps_pro_master_db e fixados no logout local, mas limpa RAM e rascunhos', () => {
  const sampleDb = {
    'MARIA DA SILVA': [{ d: '27/12/2026, 20:00', items: [{ med: 'HALOPERIDOL 5 MG', poso: '1 cp à noite', usage: 'Uso contínuo' }], obs: '' }]
  };
  const env = bootAuditAndSyncEnv({
    cloudActive: false,
    localStorageInit: {
      caps_pro_master_db: JSON.stringify(sampleDb),
      caps_pro_profiles: JSON.stringify([{ name: 'Dr. Local', crm: '9999' }]),
      prescript_pinned_patients_v1: JSON.stringify(['MARIA DA SILVA']),
      prescript_lme_draft_v1: '{"paciente":"sigiloso"}',
      prescript_last_prescription_v1: '{"med":"temp"}',
      prescript_theme: 'theme-modern'
    }
  });

  env.sandbox.App.db = { ...sampleDb };
  env.sandbox.PrescriptSecurity.purgeSensitiveBrowserData({
    keepOfflineProfiles: true,
    keepOfflineData: true
  });

  // RAM limpa na saída
  assert.equal(Object.keys(env.sandbox.App.db).length, 0);
  // Histórico offline e perfis preservados no PC local
  assert.equal(env.localStorage.getItem('caps_pro_master_db'), JSON.stringify(sampleDb));
  assert.equal(env.localStorage.getItem('prescript_pinned_patients_v1'), JSON.stringify(['MARIA DA SILVA']));
  assert.ok(env.localStorage.getItem('caps_pro_profiles'));
  // Rascunhos temporários removidos mesmo no modo offline
  assert.equal(env.localStorage.getItem('prescript_lme_draft_v1'), null);
  assert.equal(env.localStorage.getItem('prescript_last_prescription_v1'), null);
  assert.equal(env.localStorage.getItem('prescript_theme'), 'theme-modern');
});

test('Modo Nuvem (Google) e Modo Temporário continuam apagando 100% do histórico local no logout (LGPD)', () => {
  const sampleDb = { 'PACIENTE SIGILOSO': [{ d: '27/12/2026', items: [{ med: 'CLONAZEPAM 2 MG', poso: '1 cp', usage: 'Uso contínuo' }] }] };
  const env = bootAuditAndSyncEnv({
    cloudActive: true,
    localStorageInit: {
      caps_pro_master_db: JSON.stringify(sampleDb),
      caps_pro_profiles: JSON.stringify([{ name: 'Dr. Cloud' }]),
      prescript_pinned_patients_v1: JSON.stringify(['PACIENTE SIGILOSO']),
      prescript_theme: 'theme-modern'
    }
  });

  env.sandbox.PrescriptSecurity.purgeSensitiveBrowserData({
    keepOfflineProfiles: false,
    keepOfflineData: false
  });

  assert.equal(env.localStorage.getItem('caps_pro_master_db'), null);
  assert.equal(env.localStorage.getItem('caps_pro_profiles'), null);
  assert.equal(env.localStorage.getItem('prescript_pinned_patients_v1'), null);
  assert.equal(env.localStorage.getItem('prescript_theme'), 'theme-modern');
});

test('Migração offline -> Firestore envia pacientes/receitas, evita duplicatas (idempotente) e limpa localStorage', async () => {
  const offlineDb = {
    'JOAO PEREIRA': [
      {
        offlineId: 'rx_off_teste_001',
        d: '27/12/2026, 21:00',
        cns: '700000000000001',
        prontuario: 'PR-442',
        items: [{ med: 'OLANZAPINA 10 MG', poso: 'Tomar 01 comprimido à noite.', usage: 'Uso contínuo' }],
        obs: 'Retorno em 30 dias'
      }
    ],
    'ANA COSTA': [
      {
        d: '26/12/2026, 14:15',
        items: [{ med: 'SERTRALINA 50 MG', poso: 'Tomar 01 comprimido pela manhã.', usage: 'Uso contínuo' }],
        exams: ['Hemograma completo']
      }
    ]
  };

  const env = bootAuditAndSyncEnv({
    cloudActive: true,
    localStorageInit: {
      caps_pro_master_db: JSON.stringify(offlineDb),
      prescript_pinned_patients_v1: JSON.stringify(['JOAO PEREIRA'])
    }
  });

  const started = await env.sandbox.PrescriptRealtimeSync.start({
    uid: 'uid_doc_1',
    unitId: 'unit_caps3_joao_carlos',
    nomeProfissional: 'Dr. Teste CAPS',
    crm: '12345-BA',
    role: 'medico'
  });
  assert.equal(started, true);

  // 1ª execução: migra ambos os pacientes e as 2 receitas
  const res1 = await env.sandbox.PrescriptRealtimeSync.migrateOfflineHistoryToCloud(offlineDb, {
    pinnedNames: ['JOAO PEREIRA']
  });
  assert.equal(res1.ok, true);
  assert.equal(res1.migratedPatients, 2);
  assert.equal(res1.migratedPrescriptions, 2);
  assert.equal(res1.skippedExisting, 0);
  assert.equal(res1.failedRecords, 0);

  // Valida documentos gravados respeitando schema das firestore.rules
  const patKeys = Array.from(env.patchedDocs.keys());
  assert.equal(patKeys.length, 2);
  const joaoDoc = Array.from(env.patchedDocs.values()).find((p) => p.nome === 'JOAO PEREIRA');
  assert.equal(joaoDoc.cns, '700000000000001');
  assert.equal(joaoDoc.prontuario, 'PR-442');
  assert.equal(joaoDoc.fixado, true);
  assert.equal(joaoDoc.status, 'ativo');

  const rxDocs = Array.from(env.createdDocs.values());
  assert.equal(rxDocs.length, 2);
  assert.ok(rxDocs.every((r) => r.status === 'ativa' && r.medicoUid === 'uid_doc_1' && r.origemOffline === true && r.criadoEm?.__serverTimestamp));

  // Após sucesso total, localStorage clínico é limpo (LGPD em modo nuvem)
  assert.equal(env.localStorage.getItem('caps_pro_master_db'), null);
  assert.equal(env.localStorage.getItem('prescript_pinned_patients_v1'), null);

  // 2ª execução com os mesmos dados: 100% idempotente (0 novas receitas duplicadas)
  const res2 = await env.sandbox.PrescriptRealtimeSync.migrateOfflineHistoryToCloud(offlineDb, {
    cleanLocalStorage: false,
    silent: true
  });
  assert.equal(res2.ok, true);
  assert.equal(res2.migratedPrescriptions, 0);
  assert.equal(res2.skippedExisting, 2);
  assert.equal(env.createdDocs.size, 2);
});

test('Migração com falha parcial preserva apenas registros não sincronizados no localStorage', async () => {
  const offlineDb = {
    'PACIENTE OK': [
      { offlineId: 'rx_off_ok_1', d: '27/12/2026', items: [{ med: 'LITIO 300 MG', poso: '1 cp', usage: 'Uso contínuo' }] }
    ],
    'PACIENTE FALHA': [
      { offlineId: 'rx_off_fail_1', d: '27/12/2026', items: [{ med: 'QUETIAPINA 25 MG', poso: '1 cp', usage: 'Uso contínuo' }] }
    ]
  };

  const env = bootAuditAndSyncEnv({
    cloudActive: true,
    localStorageInit: { caps_pro_master_db: JSON.stringify(offlineDb) },
    bridgeOverrides: {
      async createDoc(pathSegs, data) {
        if (data.id === 'rx_off_fail_1') {
          const err = new Error('Simulated network failure');
          err.code = 'unavailable';
          throw err;
        }
        return pathSegs[pathSegs.length - 1];
      }
    }
  });

  await env.sandbox.PrescriptRealtimeSync.start({
    uid: 'uid_doc_1',
    unitId: 'unit_caps3_joao_carlos',
    nomeProfissional: 'Dr. Teste CAPS',
    crm: '12345-BA',
    role: 'medico'
  });

  const res = await env.sandbox.PrescriptRealtimeSync.migrateOfflineHistoryToCloud(offlineDb);
  assert.equal(res.ok, false);
  assert.equal(res.migratedPrescriptions, 1);
  assert.equal(res.failedRecords, 1);

  const leftover = JSON.parse(env.localStorage.getItem('caps_pro_master_db'));
  assert.deepEqual(Object.keys(leftover), ['PACIENTE FALHA']);
  assert.equal(leftover['PACIENTE FALHA'].length, 1);
  assert.equal(leftover['PACIENTE FALHA'][0].offlineId, 'rx_off_fail_1');
});

test('Integração script.js: recarrega DB offline no executeLogin, carimba offlineId e migra no handleAuthChange', () => {
  const scriptJs = read('src/scripts/script.js');
  assert.match(scriptJs, /const offlineDbSnapshot = safeJSONParse\('caps_pro_master_db', null\)/);
  assert.match(scriptJs, /migrateOfflineHistoryToCloud\(offlineDbSnapshot/);
  assert.match(scriptJs, /keepOfflineData:\s*isOfflineLocal/);
  assert.match(scriptJs, /this\.db = safeJSONParse\('caps_pro_master_db', \{\}\)/);
  assert.match(scriptJs, /record\.offlineId\s*=\s*`rx_off_/);
});

test('Acesso da Unidade (Multi-PC): isola rascunho entre consultórios e atribui autoria ao médico selecionado', async () => {
  const env = bootAuditAndSyncEnv({ cloudActive: true });
  env.sandbox.PrescriptSecurity.currentUserDoc = {
    uid: 'uid_caps3_shared',
    nomeCompleto: 'Equipe CAPS III',
    crm: '',
    role: 'medico',
    unitId: 'unit_caps3_joao_carlos',
    ativo: true,
    isUnitSharedAccount: true
  };
  env.sandbox.App.currentProfile = {
    name: 'Gilberto Julien Cerqueira de Freitas',
    crm: '39550',
    role: 'medico'
  };

  const started = await env.sandbox.PrescriptRealtimeSync.start({
    uid: 'uid_caps3_shared',
    unitId: 'unit_caps3_joao_carlos',
    nomeProfissional: 'Equipe CAPS III',
    crm: '',
    role: 'medico',
    isSharedUnitSession: true
  });
  assert.equal(started, true);

  // Não assina rascunho compartilhado entre PCs diferentes, mas assina todas as coleções da unidade
  const keys = env.sandbox.PrescriptRealtimeSync.getActiveListenerKeys();
  assert.ok(keys.includes('unit:pacientes'));
  assert.ok(keys.includes('unit:prescricoes'));
  assert.ok(keys.includes('unit:lmes'));
  assert.ok(keys.includes('unit:agenda'));
  assert.ok(!keys.includes('user:rascunho_atual'));

  // Prescrição emitida carrega o nome e CRM do médico selecionado (Dr. Gilberto), não "Equipe CAPS III"
  const res = await env.sandbox.PrescriptRealtimeSync.savePrescription({
    pacienteNome: 'CARLOS EDUARDO',
    itens: [{ med: 'RISPERIDONA 2 MG', poso: '1 cp à noite', usage: 'Uso contínuo' }]
  });
  assert.equal(res.ok, true);
  const rxDoc = Array.from(env.createdDocs.values())[0];
  assert.equal(rxDoc.medicoNome, 'Gilberto Julien Cerqueira de Freitas');
  assert.equal(rxDoc.medicoCrm, '39550');
  assert.equal(rxDoc.medicoUid, 'uid_caps3_shared');
});

test('Acesso Institucional da Unidade: signInWithEmailAndPassword, modal e endpoint firebase-config conectados', () => {
  const scriptJs = read('src/scripts/script.js');
  const fbApi = read('api/firebase-config.js');
  assert.match(scriptJs, /signInWithEmailAndPassword/);
  assert.match(scriptJs, /openUnitCloudLoginModal/);
  assert.match(scriptJs, /loginWithUnitCredentials/);
  assert.match(fbApi, /FIREBASE_UNIT_LOGIN_EMAIL/);
});
