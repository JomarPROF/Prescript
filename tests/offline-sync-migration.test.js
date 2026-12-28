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

test('Acesso Institucional da Unidade (/api/unit-auth): somente senha PBKDF2 no servidor, sem e-mail e sem texto plano', async () => {
  const crypto = require('node:crypto');
  const scriptJs = read('src/scripts/script.js');
  const unitAuthSrc = read('api/unit-auth.js');
  const serverJs = read('server.js');
  const indexHtml = read('index.html');

  // Cliente usa apenas senha via /api/unit-auth + signInWithCustomToken (sem campo de e-mail)
  assert.match(scriptJs, /signInWithCustomToken/);
  assert.match(scriptJs, /fetch\('\/api\/unit-auth'/);
  assert.doesNotMatch(scriptJs, /id="usl-email"/);
  assert.match(serverJs, /\/api\/unit-auth/);
  assert.match(unitAuthSrc, /timingSafeEqual/);
  assert.match(unitAuthSrc, /pbkdf2/);
  assert.match(unitAuthSrc, /isOriginAllowed/);
  assert.match(unitAuthSrc, /createCustomToken/);

  // Garante que os 3 slots padrão em api/unit-auth.js armazenam apenas sal (128+ bits) + hash SHA-256 em hex (sem texto puro)
  const saltMatches = unitAuthSrc.match(/saltHex:\s*'[0-9a-f]{32,128}'/gi) || [];
  const hashMatches = unitAuthSrc.match(/hashHex:\s*'[0-9a-f]{64}'/gi) || [];
  assert.equal(saltMatches.length, 3);
  assert.equal(hashMatches.length, 3);
  assert.doesNotMatch(scriptJs, /DEFAULT_CREDENTIAL_SLOTS|hashHex:\s*'[0-9a-f]{64}'/i);

  // Testa o handler /api/unit-auth com hash sintético e rate-limit + bloqueio de origem
  const handler = require('../api/unit-auth.js');
  handler._resetRateLimits();

  const makeMockRes = () => {
    const headers = {};
    let body = '';
    return {
      statusCode: 200,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      end(chunk) { body += String(chunk || ''); },
      get json() { return JSON.parse(body || '{}'); },
      headers
    };
  };

  // Origem estrangeira bloqueada (403)
  const resForbidden = makeMockRes();
  await handler({
    method: 'POST',
    headers: { host: 'prescript-yfza.vercel.app', origin: 'https://evil.example', 'content-type': 'application/json' },
    socket: { remoteAddress: '10.0.0.99' },
    body: { password: 'qualquer-senha-errada' }
  }, resForbidden);
  assert.equal(resForbidden.statusCode, 403);

  // Validação criptográfica PBKDF2 com credencial sintética via UNIT_ACCESS_HASHES
  const prevEnv = process.env.UNIT_ACCESS_HASHES;
  const testSalt = crypto.randomBytes(16);
  const testHash = crypto.pbkdf2Sync('synthetic-unit-test-pass', testSalt, 310000, 32, 'sha256');
  process.env.UNIT_ACCESS_HASHES = `${testSalt.toString('hex')}:${testHash.toString('hex')}`;
  try {
    const resWrong = makeMockRes();
    await handler({
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
      socket: { remoteAddress: '127.0.0.1' },
      body: { password: 'wrong-password' }
    }, resWrong);
    assert.equal(resWrong.statusCode, 401);
    assert.equal(resWrong.json.ok, false);

    const resOk = makeMockRes();
    await handler({
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
      socket: { remoteAddress: '127.0.0.1' },
      body: { password: 'synthetic-unit-test-pass' }
    }, resOk);
    assert.equal(resOk.statusCode, 200);
    assert.equal(resOk.json.ok, true);
    assert.ok('cloudReason' in resOk.json);
  } finally {
    if (prevEnv === undefined) delete process.env.UNIT_ACCESS_HASHES;
    else process.env.UNIT_ACCESS_HASHES = prevEnv;
    handler._resetRateLimits();
  }
});

test('Listeners Firestore em realtime-sync.js não exigem índices compostos, refletem gravação em RAM e expõem permission-denied', async () => {
  const capturedQueries = [];
  const snapshotCallbacks = new Map();
  const errorCallbacks = new Map();

  const env = bootAuditAndSyncEnv({
    cloudActive: true,
    bridgeOverrides: {
      subscribeCollection(pathSegs, constraints, onData, onError) {
        const pathKey = pathSegs.join('/');
        capturedQueries.push({ kind: 'subscribe', pathKey, constraints: constraints || [] });
        snapshotCallbacks.set(pathKey, onData);
        errorCallbacks.set(pathKey, onError);
        return () => {};
      },
      async queryDocs(pathSegs, constraints) {
        capturedQueries.push({ kind: 'query', pathKey: pathSegs.join('/'), constraints: constraints || [] });
        return { docs: [], lastDoc: null };
      }
    }
  });

  await env.sandbox.PrescriptRealtimeSync.start({
    uid: 'unit_shared_caps3',
    unitId: 'unit_caps3_joao_carlos',
    nomeProfissional: 'Equipe CAPS III',
    crm: '',
    role: 'medico',
    isSharedUnitSession: true
  });
  env.sandbox.PrescriptRealtimeSync.subscribePatientPrescriptions('pac_joao_silva');
  await env.sandbox.PrescriptRealtimeSync.loadMorePatientPrescriptions('pac_joao_silva');

  // NENHUMA consulta pode combinar where(campoA) + orderBy(campoB) (evita failed-precondition sem firebase deploy --only firestore:indexes)
  assert.ok(capturedQueries.length >= 8);
  for (const q of capturedQueries) {
    const whereFields = new Set(q.constraints.filter((c) => c.type === 'where').map((c) => c.field));
    const orderFields = new Set(q.constraints.filter((c) => c.type === 'orderBy').map((c) => c.field));
    for (const ofield of orderFields) {
      for (const wfield of whereFields) {
        assert.equal(wfield, ofield, `Consulta composta proibida em ${q.pathKey}: where(${wfield}) + orderBy(${ofield})`);
      }
    }
  }

  // Filtragem em JS descarta registros arquivados/cancelados e mantém ativos
  const onPatSnap = snapshotCallbacks.get('units/unit_caps3_joao_carlos/pacientes');
  const onRxSnap = snapshotCallbacks.get('units/unit_caps3_joao_carlos/prescricoes');
  assert.equal(typeof onPatSnap, 'function');
  assert.equal(typeof onRxSnap, 'function');

  onPatSnap({
    docs: [
      { id: 'pac_ativo', data: { nome: 'MARIA ATIVA', status: 'ativo' } },
      { id: 'pac_arq', data: { nome: 'JOAO ARQUIVADO', status: 'arquivado' } }
    ],
    metadata: { fromCache: false, hasPendingWrites: false }
  });
  onRxSnap({
    docs: [
      { id: 'rx_ok', data: { pacienteId: 'pac_ativo', pacienteNome: 'MARIA ATIVA', status: 'ativa', itens: [{ med: 'HALOPERIDOL 5 MG' }], criadoEm: '2026-12-28T03:00:00Z' } },
      { id: 'rx_canc', data: { pacienteId: 'pac_ativo', pacienteNome: 'MARIA ATIVA', status: 'cancelada', itens: [{ med: 'CLONAZEPAM 2 MG' }], criadoEm: '2026-12-28T02:00:00Z' } }
    ],
    metadata: { fromCache: false, hasPendingWrites: false }
  });
  assert.ok(env.sandbox.App.db['MARIA ATIVA']);
  assert.equal(env.sandbox.App.db['MARIA ATIVA'].length, 1);
  assert.equal(env.sandbox.App.db['MARIA ATIVA'][0].id, 'rx_ok');
  assert.equal(env.sandbox.App.db['JOAO ARQUIVADO'], undefined);

  // Gravação em nuvem reflete imediatamente em RAM mesmo antes do próximo onSnapshot
  const saveRes = await env.sandbox.PrescriptRealtimeSync.savePrescription({
    pacienteNome: 'PEDRO NOVO',
    itens: [{ med: 'SERTRALINA 50 MG', poso: '1 cp manhã', usage: 'Uso contínuo' }]
  });
  assert.equal(saveRes.ok, true);
  assert.ok(Array.isArray(env.sandbox.App.db['PEDRO NOVO']));
  assert.equal(env.sandbox.App.db['PEDRO NOVO'].length, 1);

  // Erro permission-denied muda estado para 'error' e notifica o usuário (nunca finge verde 'synced')
  const onPatErr = errorCallbacks.get('units/unit_caps3_joao_carlos/pacientes');
  onPatErr({ code: 'permission-denied', message: 'Missing or insufficient permissions.' });
  assert.equal(env.sandbox.PrescriptRealtimeSync.getConnectionState(), 'error');
  assert.equal(env.sandbox.PrescriptRealtimeSync.getLastSyncError()?.code, 'permission-denied');
  assert.ok(env.notifications.some((n) => n.type === 'error' && /firestore\.rules/i.test(n.msg)));
});

test('Parser de Service Account (/api/_service-account.js) trata JSON com aspas, quebras literais, base64 e diagnósticos seguros', () => {
  const { inspectServiceAccountFromEnv } = require('../api/_service-account.js');
  const fakePem = '-----BEGIN PRIVATE KEY-----\\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKY=\\n-----END PRIVATE KEY-----\\n';
  const rawObj = {
    type: 'service_account',
    project_id: 'prescript-test-proj',
    client_email: 'firebase-adminsdk@prescript-test-proj.iam.gserviceaccount.com',
    private_key: fakePem.replace(/\\n/g, '\n')
  };
  const validJson = JSON.stringify(rawObj);

  // 1. Ausente
  assert.equal(inspectServiceAccountFromEnv({}).reason, 'missing_service_account');
  assert.equal(inspectServiceAccountFromEnv({}).ok, false);

  // 2. JSON padrão
  const r1 = inspectServiceAccountFromEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: validJson });
  assert.equal(r1.ok, true);
  assert.equal(r1.reason, 'ready');
  assert.equal(r1.serviceAccount.projectId, 'prescript-test-proj');

  // 3. JSON envolvido por aspas simples (erro comum ao colar na Vercel)
  const r2 = inspectServiceAccountFromEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: `'${validJson}'` });
  assert.equal(r2.ok, true);

  // 4. JSON com quebra de linha literal dentro da private_key
  const multilineRaw = `{"project_id":"prescript-test-proj","client_email":"admin@proj.iam.gserviceaccount.com","private_key":"-----BEGIN PRIVATE KEY-----\nABC123\n-----END PRIVATE KEY-----\n"}`;
  const r3 = inspectServiceAccountFromEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: multilineRaw });
  assert.equal(r3.ok, true);
  assert.match(r3.serviceAccount.privateKey, /BEGIN PRIVATE KEY/);

  // 5. Base64 do JSON
  const r4 = inspectServiceAccountFromEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: Buffer.from(validJson, 'utf8').toString('base64') });
  assert.equal(r4.ok, true);

  // 6. JSON malformado / sem chave privada
  const rBad = inspectServiceAccountFromEnv({ FIREBASE_SERVICE_ACCOUNT_JSON: '{"project_id":"only"}' });
  assert.equal(rBad.ok, false);
  assert.equal(rBad.reason, 'invalid_service_account');

  // 7. Verifica que patchDoc em script.js consulta getDoc antes de updateDoc/setDoc e modal não faz fallback silencioso nem exige Google
  const scriptJs = read('src/scripts/script.js');
  const indexHtml = read('index.html');
  const introJs = read('src/scripts/prescript-intro.js');
  assert.match(scriptJs, /const snap = await getDoc\(ref\);\s*if \(snap\.exists\(\)\)/);
  assert.match(scriptJs, /renderLocalVerifiedWarning\(res\.cloudReason\)/);
  assert.doesNotMatch(scriptJs, /id="usl-warn-google"/);
  assert.doesNotMatch(scriptJs, /id="usl-google-alt"/);
  // revealDestinationScreen preserva State B sem zerar botões do menu no F5
  assert.match(indexHtml, /alreadyInStateB/);
  assert.match(introJs, /cardInStateB/);

  // .vercelignore NUNCA pode remover package.json / package-lock.json (necessários para instalar firebase-admin na Vercel)
  const vercelIgnore = read('.vercelignore');
  assert.doesNotMatch(vercelIgnore, /^\s*package\.json\s*$/m);
  assert.doesNotMatch(vercelIgnore, /^\s*package-lock\.json\s*$/m);
});
