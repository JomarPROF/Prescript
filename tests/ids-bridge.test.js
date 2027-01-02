const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

function loadIdsBridgeEnv() {
  const listeners = {};
  const storage = new Map();
  const posted = [];
  const docClasses = new Set();
  const navClasses = new Set();
  const navSb = {
    dataset: {},
    classList: {
      add: (c) => navClasses.add(c),
      remove: (c) => navClasses.delete(c),
      contains: (c) => navClasses.has(c)
    },
    dispatchEvent: () => true
  };

  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    JSON,
    Math,
    Promise,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    Event: class Event { constructor(type) { this.type = type; } },
    setTimeout: () => 1,
    clearTimeout: () => {},
    requestAnimationFrame: (fn) => { fn(); return 1; },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => '' } },
    document: {
      readyState: 'complete',
      documentElement: {
        setAttribute() {},
        classList: {
          toggle: (c, f) => (f ? docClasses.add(c) : docClasses.delete(c)),
          contains: (c) => docClasses.has(c),
          remove: (c) => docClasses.delete(c)
        }
      },
      body: { classList: { add() {}, remove() {} }, appendChild() {} },
      createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '' }),
      getElementById: (id) => (id === 'prescript-nav-sidebar' ? navSb : null),
      addEventListener: () => {}
    },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.location = { origin: 'https://prescript-yfza.vercel.app' };
  sandbox.innerWidth = 960;
  sandbox.addEventListener = (type, fn) => { listeners[type] = fn; };
  sandbox.dispatchEvent = () => true;
  sandbox.postMessage = (msg, origin) => posted.push({ msg, origin });

  const code = fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'ids-bridge.js'), 'utf8');
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { bridge: sandbox.PrescriptIdsBridge, posted, docClasses, navClasses, storage };
}

test('IDS Bridge: parseIdsEvolution extrai paciente, CNS, CID e apenas medicações de evolução completa do IDS Saúde', () => {
  const { bridge } = loadIdsBridgeEnv();
  const sampleEvolution = [
    '[31/12/2026 às 14:20]',
    'Paciente: MARIA HELENA SOUZA LIMA - Idade: 42 anos',
    'CNS: 708 0000 1234 5678',
    'CID-10: F20.0 - Esquizofrenia paranoide',
    'Evolução:',
    'Paciente comparece acompanhada pela irmã solicitando renovação de receituário. Refere estabilidade clínica, nega alucinações ou ideação suicida.',
    'Exame psíquico: consciente, orientada auto e alopsiquicamente, eutímica, discurso coerente, crítica preservada.',
    'Conduta: Mantido esquema atual:',
    '1. OLANZAPINA 10 MG - Tomar 01 comprimido à noite',
    '2. PROMETAZINA 25 MG - 00-00-01',
    '3. CLONAZEPAM 2,5 MG/ML - 10 gotas à noite se insônia',
    'Retorno em 60 dias. Fornecida receita e LME.',
    'Dr. Gilberto Freitas - CRM 39550'
  ].join('\n');

  const parsed = bridge.parseIdsEvolution(sampleEvolution);
  assert.equal(parsed.patientName, 'MARIA HELENA SOUZA LIMA');
  assert.equal(parsed.cns, '708000012345678');
  assert.equal(parsed.cidCode, 'F20.0');
  assert.equal(parsed.isEvolutionBlock, true);
  assert.equal(parsed.medLines.length, 3);
  assert.ok(parsed.medLines[0].includes('OLANZAPINA 10 MG'));
  assert.ok(parsed.medLines[1].includes('PROMETAZINA 25 MG'));
  assert.ok(parsed.medLines[2].includes('CLONAZEPAM 2,5 MG/ML'));
  assert.ok(!parsed.cleanedText.includes('ALUCINACOES'));
  assert.ok(!parsed.cleanedText.includes('CRM 39550'));
});

test('IDS Bridge: extrai medicações inline após "Conduta:" separadas por ponto-e-vírgula', () => {
  const { bridge } = loadIdsBridgeEnv();
  const inlineText = 'Conduta: Risperidona 2 mg 00-00-01; Biperideno 2 mg 01-00-00';
  const parsed = bridge.parseIdsEvolution(inlineText);
  assert.equal(parsed.medLines.length, 2);
  assert.ok(parsed.medLines[0].includes('RISPERIDONA 2 MG'));
  assert.ok(parsed.medLines[1].includes('BIPERIDENO 2 MG'));
});

test('IDS Bridge: Modo Tela Dividida ativa is-split-screen em 960px e logout limpa memória da extensão (LGPD)', async () => {
  const { bridge, posted, docClasses, navClasses } = loadIdsBridgeEnv();
  assert.equal(docClasses.has('is-split-screen'), true);
  assert.equal(docClasses.has('is-split-tight'), false);
  assert.equal(navClasses.has('is-collapsed'), true);

  const exported = await bridge.publishPrescriptionForIds({
    patientName: 'JOAO SILVA',
    items: [{ med: 'SERTRALINA 50 MG', poso: 'Uso: Tomar 01 comprimido pela manhã.', usage: 'Uso contínuo' }],
    hasLme: true,
    cidCode: 'F32.2'
  }, { copyToClipboard: false });

  assert.ok(exported && exported.pepText.includes('SERTRALINA 50 MG'));
  assert.ok(exported.pepText.includes('CID F32.2'));
  assert.ok(posted.some((p) => p.msg?.type === 'PRESCRIPT_EXPORT_READY'));

  bridge.clearMemoryForLogout();
  assert.equal(bridge.getLastExport(), null);
  assert.ok(posted.some((p) => p.msg?.type === 'PRESCRIPT_LOGOUT_CLEAR'));
});

test('Extensão Chrome/Edge MV3: manifest válido, escopo mínimo LGPD, todos os arquivos e .zip presentes', () => {
  const extDir = path.join(ROOT, 'extensions', 'prescript-ids-bridge');
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.ok(!manifest.permissions.includes('tabs'), 'Não deve pedir permissão ampla tabs');
  assert.ok(!JSON.stringify(manifest).includes('<all_urls>'), 'Não deve pedir <all_urls>');
  assert.ok(manifest.host_permissions.every((h) => h.includes('feira.voipy.com.br') || h.includes('prescript-yfza.vercel.app')));
  assert.equal(manifest.commands?.['toggle-prescript-ids']?.suggested_key?.default, 'Alt+S', 'Manifest deve registrar comando nativo Alt+S para alternância mútua instantânea');

  const requiredFiles = [
    'background.js',
    'med-autocorrect.js',
    'content-ids.js',
    'content-ids.css',
    'content-prescript.js',
    'popup.html',
    'popup.css',
    'popup.js',
    'INSTALAR_EXTENSAO.md',
    'icons/icon-16.png',
    'icons/icon-48.png',
    'icons/icon-128.png'
  ];
  for (const rel of requiredFiles) {
    assert.ok(fs.existsSync(path.join(extDir, rel)), `Arquivo ausente na extensão: ${rel}`);
  }

  const zipPath = path.join(ROOT, 'assets', 'downloads', 'prescript-ids-bridge.zip');
  assert.ok(fs.existsSync(zipPath), 'Pacote assets/downloads/prescript-ids-bridge.zip deve existir');
  assert.ok(fs.statSync(zipPath).size > 4000, 'Pacote .zip não pode estar vazio');
});

test('IDS Bridge (Print 03/04 real): extrai Grace de Jesus Nascimento, ignora Mãe/Profissional e converte AMYTRIL + 00-00-11/2 -> 1,5', () => {
  const { bridge } = loadIdsBridgeEnv();
  const realDrGilbertoText = [
    'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'Especialidade: MÉDICO PSIQUIATRA',
    'Unidade de Saúde de Atendimento: CAPS III DR JOAO CARLOS LOPES CAVALCANTE',
    'Setor: ATENDIMENTO CLINICO',
    'Queixas Principais',
    'Sem Queixas Informadas',
    'Anamnese',
    'PACIENTE SOLICITA RENOVAÇAO RECEITA.FORNEÇO',
    'AMYTRIL 25MG 00-00-02',
    'RIVOTRIL 2MG 00-00-11/2',
    'LÍTIO 300MG 01-01-01',
    'FLUOXETINA 20MG 02-01-00',
    'OLANZAPINA 5MG 00-00-01',
    'Exame Físico'
  ].join('\n');

  const parsed = bridge.parseIdsEvolution(realDrGilbertoText);
  assert.equal(parsed.medLines.length, 5, 'Deve extrair exatamente as 5 medicações da evolução real');
  assert.ok(parsed.medLines[0].includes('AMYTRIL') && parsed.medLines[0].includes('25MG'));
  assert.ok(parsed.medLines[1].includes('RIVOTRIL') && parsed.medLines[1].includes('00-00-1,5'), '11/2 colado deve virar 1,5 e nunca 11/2 (5,5 comp)');
  assert.ok(parsed.medLines[2].includes('LÍTIO') || parsed.medLines[2].includes('LITIO'));
  assert.ok(parsed.medLines[3].includes('FLUOXETINA'));
  assert.ok(parsed.medLines[4].includes('OLANZAPINA'));
  assert.ok(!parsed.cleanedText.includes('GILBERTO'), 'Não deve incluir nome do médico');
  assert.ok(!parsed.cleanedText.includes('FORNEÇO'), 'Não deve incluir frase narrativa');
});

test('Extensão content-ids.js (v1.1.0): isola atendimento visível e lê banner "941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000"', () => {
  const code = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8');
  const sandbox = {
    RegExp, String, Array, Object, Set, Map, Math, Number, Boolean, Date, JSON,
    document: { addEventListener() {}, querySelectorAll: () => [], body: { innerText: '' } },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const ext = sandbox.window.__PrescriptIdsDomExtractor;
  assert.ok(ext, 'Extrator DOM deve estar exposto');

  // Print 04 e Print 02: banners exatos do IDS Saúde (inclusive colado após "Usuário:")
  assert.equal(ext.extractBannerName('941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000'), 'GRACE DE JESUS NASCIMENTO');
  assert.equal(ext.extractBannerName('Usuário:941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000'), 'GRACE DE JESUS NASCIMENTO');
  assert.equal(ext.extractBannerName('941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000 - 086.689.195-12 | 26 Anos e 1 Mês'), 'GRACE DE JESUS NASCIMENTO');
  // Input desabilitado usando placeholder (comum em lookup do IDS Saúde)
  assert.deepEqual(
    Array.from(ext.readControlCandidates({ tagName: 'INPUT', value: '', placeholder: '941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000', getAttribute: () => '' })),
    ['941287 - GRACE DE JESUS NASCIMENTO - 19/10/2000']
  );
  // Rodapé do profissional NÃO tem data de nascimento -> nunca deve ser confundido com paciente
  assert.equal(ext.extractBannerName('7754 - GILBERTO JULIEN CERQUEIRA DE FREITAS'), '');
  // Regressão: nunca aceitar rótulos de 1 palavra como "Data" quando Usuário: tem input vazio em innerText
  assert.equal(ext.cleanName('Data'), '');
  assert.equal(ext.cleanName('Data:'), '');
  assert.equal(ext.cleanName('Todas'), '');

  // Print 03: múltiplos atendimentos na timeline -> isola apenas o atendimento atual (23/04/2026) sem misturar 2025
  const multiTimeline = [
    'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'Especialidade: MÉDICO PSIQUIATRA',
    'Anamnese',
    'PACIENTE SOLICITA RENOVAÇAO RECEITA.FORNEÇO',
    'AMYTRIL 25MG 00-00-02',
    'RIVOTRIL 2MG 00-00-11/2',
    'LÍTIO 300MG 01-01-01',
    'FLUOXETINA 20MG 02-01-00',
    'OLANZAPINA 5MG 00-00-01',
    'Exame Físico',
    '',
    'Profissional: OUTRO MEDICO ANTIGO',
    'Especialidade: MÉDICO PSIQUIATRA',
    'Anamnese',
    'HALOPERIDOL 5MG 00-00-01'
  ].join('\n');

  const activeBlock = ext.pickActiveAttendanceFromTimelineText(multiTimeline, 0);
  const sec = ext.extractClinicalSectionsFromAttendance(activeBlock);
  assert.equal(sec.medHintCount, 5);
  assert.ok(sec.clinicalText.includes('AMYTRIL 25MG 00-00-02'));
  assert.ok(!sec.clinicalText.includes('HALOPERIDOL 5MG'), 'Não deve misturar receita de atendimento anterior (2025)');
  assert.ok(!sec.clinicalText.includes('GILBERTO'), 'Não deve incluir linha de Profissional');
});

test('Regressão v1.4.0 (Daniela de Oliveira + CID sem ponto F314): extrai banner com × e normaliza F314 -> F31.4', () => {
  const { bridge } = loadIdsBridgeEnv();
  const danielaEvolution = [
    'Sem Conduta Informada',
    'Informações da Triagem',
    'Profissional da Triagem: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'CID',
    'Principal: F314 - TRANSTORNO AFETIVO BIPOLAR, EPISODIO ATUAL DEPRESSIVO GRAVE SEM SINTOMAS PSICOTICOS',
    'Anamnese',
    'SERTRALINA 50MG 01-00-00',
    'QUETIAPINA 100MG 00-00-01'
  ].join('\n');

  const parsed = bridge.parseIdsEvolution(danielaEvolution);
  assert.equal(parsed.cidCode, 'F31.4', 'CID sem ponto F314 deve ser normalizado para F31.4');
  assert.equal(parsed.medLines.length, 2);

  const code = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8');
  const sandbox = {
    RegExp, String, Array, Object, Set, Map, Math, Number, Boolean, Date, JSON,
    document: { addEventListener() {}, querySelectorAll: () => [], body: { innerText: '' } },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const ext = sandbox.window.__PrescriptIdsDomExtractor;
  assert.equal(ext.extractBannerName('499593 - DANIELA DE OLIVEIRA - 29/09/1983'), 'DANIELA DE OLIVEIRA');
  assert.equal(ext.extractBannerName('499593 - DANIELA DE OLIVEIRA - 29/09/1983 ×'), 'DANIELA DE OLIVEIRA');
  assert.equal(ext.normalizeCidCode('F314'), 'F31.4');
  assert.equal(ext.normalizeCidCode('F20.0'), 'F20.0');
  const sec = ext.extractClinicalSectionsFromAttendance(danielaEvolution);
  assert.equal(sec.cidCode, 'F31.4');
  assert.equal(sec.medHintCount, 2);
});

test('IDS Bridge: toggleIdsSplitView divide a tela com IDS Saúde em popup lado a lado (PWA) e restaura tela inteira', async () => {
  const { bridge } = loadIdsBridgeEnv();
  const opened = [];
  const moved = [];
  const resized = [];
  // Simula monitor 1920x1080 no contexto de teste
  bridge.syncSplitScreenLayout();
  const resSplit = await (async () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.ok(html.includes('id="nav-item-ids-split"'), 'Sidebar deve conter botão IDS Saúde (tela dividida)');
    assert.equal(typeof bridge.toggleIdsSplitView, 'function');

    // Executa em sandbox com screen/window.open/moveTo/resizeTo
    const listeners = {};
    const docClasses = new Set();
    const sandbox = {
      URL, Date, Set, Map, Array, Object, String, Number, Boolean, RegExp, JSON, Math, Promise,
      CustomEvent: class CustomEvent { constructor(t, i) { this.type = t; this.detail = i?.detail; } },
      Event: class Event { constructor(t) { this.type = t; } },
      setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: (fn) => { fn(); return 1; },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      navigator: { clipboard: { writeText: async () => {}, readText: async () => '' } },
      screen: { availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040 },
      innerWidth: 1920,
      moveTo: (x, y) => moved.push([x, y]),
      resizeTo: (w, h) => resized.push([w, h]),
      open: (u, name, feat) => { opened.push({ u, name, feat }); return { focus() {} }; },
      document: {
        readyState: 'complete',
        documentElement: {
          setAttribute() {},
          classList: {
            toggle: (c, f) => (f ? docClasses.add(c) : docClasses.delete(c)),
            contains: (c) => docClasses.has(c),
            remove: (c) => docClasses.delete(c)
          }
        },
        body: { classList: { add() {}, remove() {} }, appendChild() {} },
        createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '' }),
        getElementById: () => null,
        addEventListener: () => {}
      },
      window: null
    };
    sandbox.window = sandbox;
    sandbox.location = { origin: 'https://prescript-yfza.vercel.app' };
    sandbox.addEventListener = (t, fn) => { listeners[t] = fn; };
    sandbox.dispatchEvent = () => true;
    sandbox.postMessage = () => {};
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'ids-bridge.js'), 'utf8'), sandbox);
    return sandbox.PrescriptIdsBridge.toggleIdsSplitView({ action: 'split', silent: true });
  })();

  assert.equal(resSplit.ok, true);
  assert.equal(resSplit.action, 'split');
  assert.equal(opened.length, 1);
  assert.equal(opened[0].u, 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll');
  assert.ok(opened[0].feat.includes('popup=yes'));
  assert.ok(opened[0].feat.includes('left=922'));
  assert.ok(opened[0].feat.includes('width=998'));
  assert.deepEqual(moved[0], [0, 0]);
  assert.deepEqual(resized[0], [922, 1040]);
});

test('IDS Bridge: janela PWA de ~1050px (is-split-screen ativo) ou extensão < 1.8.1 ainda abre IDS Saúde no 1º clique', async () => {
  const opened = [];
  const docClasses = new Set();
  const listeners = {};
  const sandbox = {
    URL, Date, Set, Map, Array, Object, String, Number, Boolean, RegExp, JSON, Math, Promise,
    CustomEvent: class CustomEvent { constructor(t, i) { this.type = t; this.detail = i?.detail; } },
    Event: class Event { constructor(t) { this.type = t; } },
    setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: (fn) => { fn(); return 1; },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => '' } },
    screen: { availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040 },
    innerWidth: 1050,
    moveTo() {}, resizeTo() {},
    open: (u, name, feat) => { opened.push({ u, name, feat }); return { focus() {} }; },
    document: {
      readyState: 'complete',
      documentElement: {
        setAttribute() {},
        classList: {
          toggle: (c, f) => (f ? docClasses.add(c) : docClasses.delete(c)),
          contains: (c) => docClasses.has(c),
          remove: (c) => docClasses.delete(c)
        }
      },
      body: { classList: { add() {}, remove() {} }, appendChild() {} },
      createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '' }),
      getElementById: () => null,
      addEventListener: () => {}
    },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.location = { origin: 'https://prescript-yfza.vercel.app' };
  sandbox.addEventListener = (t, fn) => { listeners[t] = fn; };
  sandbox.dispatchEvent = () => true;
  sandbox.postMessage = () => {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'ids-bridge.js'), 'utf8'), sandbox);

  // Simula extensão antiga v1.7.0 conectada + janela de 1050px (is-split-screen já true!)
  assert.equal(docClasses.has('is-split-screen'), true);
  listeners.message({
    source: vm.runInContext('window', sandbox),
    origin: 'https://prescript-yfza.vercel.app',
    data: { channel: 'prescript-ids-bridge-v1', direction: 'ext-to-page', type: 'IDS_BRIDGE_READY', payload: { version: '1.7.0' } }
  });
  assert.equal(sandbox.PrescriptIdsBridge.isExtensionConnected(), true);

  const firstClick = await sandbox.PrescriptIdsBridge.toggleIdsSplitView({ silent: true });
  assert.equal(firstClick.action, 'split', '1º clique nunca deve cair em restore só porque a janela tem 1050px');
  assert.equal(firstClick.mode, 'popup', 'Extensão < 1.8.1 deve cair em popup síncrono em vez de ignorar o clique');
  assert.equal(opened.length, 1);

  const secondClick = await sandbox.PrescriptIdsBridge.toggleIdsSplitView({ silent: true });
  assert.equal(secondClick.action, 'restore', '2º clique após split manual deve restaurar');
});

test('IDS Bridge (v1.9.0): openIdsSaude abre/foca IDS Saúde como aba irmã no topo (sem popup e sem redimensionar)', async () => {
  const opened = [];
  const posted = [];
  const moved = [];
  const resized = [];
  const listeners = {};
  const sandbox = {
    URL, Date, Set, Map, Array, Object, String, Number, Boolean, RegExp, JSON, Math, Promise,
    CustomEvent: class CustomEvent { constructor(t, i) { this.type = t; this.detail = i?.detail; } },
    Event: class Event { constructor(t) { this.type = t; } },
    setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: (fn) => { fn(); return 1; },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => '' } },
    screen: { availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040 },
    innerWidth: 1920,
    moveTo: (x, y) => moved.push([x, y]),
    resizeTo: (w, h) => resized.push([w, h]),
    open: (u, name, feat) => { opened.push({ u, name, feat }); return { focus() {} }; },
    document: {
      readyState: 'complete',
      documentElement: { setAttribute() {}, classList: { toggle() {}, contains: () => false, remove() {} } },
      body: { classList: { add() {}, remove() {} }, appendChild() {} },
      createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '' }),
      getElementById: () => null,
      addEventListener: () => {}
    },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.location = { origin: 'https://prescript-yfza.vercel.app' };
  sandbox.addEventListener = (t, fn) => { listeners[t] = fn; };
  sandbox.dispatchEvent = () => true;
  sandbox.postMessage = (msg) => posted.push(msg);
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'ids-bridge.js'), 'utf8'), sandbox);

  // Sem extensão: abre aba irmã reaproveitável sem popup e sem alterar tamanho da janela do Prescript
  const resBrowser = await sandbox.PrescriptIdsBridge.openIdsSaude({ silent: true });
  assert.equal(resBrowser.ok, true);
  assert.equal(resBrowser.mode, 'browser-tab');
  assert.equal(opened.length, 1);
  assert.equal(opened[0].name, 'prescript_ids_saude_tab');
  assert.equal(opened[0].feat, undefined, 'Não deve passar features de popup ao abrir aba irmã');
  assert.equal(moved.length, 0);
  assert.equal(resized.length, 0);

  // Com extensão v1.9.0 conectada: envia PRESCRIPT_FOCUS_IDS_TAB para encaixar aba irmã ao lado no topo
  listeners.message({
    source: vm.runInContext('window', sandbox),
    origin: 'https://prescript-yfza.vercel.app',
    data: { channel: 'prescript-ids-bridge-v1', direction: 'ext-to-page', type: 'IDS_BRIDGE_READY', payload: { version: '1.9.0' } }
  });
  assert.equal(sandbox.PrescriptIdsBridge.isExtensionConnected(), true);
  const resExt = await sandbox.PrescriptIdsBridge.openIdsSaude({ silent: true });
  assert.equal(resExt.ok, true);
  assert.equal(resExt.mode, 'extension');
  assert.ok(posted.some((m) => m.type === 'PRESCRIPT_FOCUS_IDS_TAB'));
});

test('Atalho Alt+S bidirecional e configurável: Prescript (body.logged-in sem App.isLoggedIn) <-> IDS Saúde', () => {
  // 1. No Prescript REAL: não existe App.isLoggedIn; o app marca body.classList.contains('logged-in')
  const opened = [];
  const posted = [];
  const listeners = {};
  const badgeEl = { textContent: 'Alt S' };
  const navBtn = {
    attrs: {},
    title: '',
    classList: { toggle() {} },
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector: (sel) => (sel === '.sidebar-nav-badge' ? badgeEl : null)
  };
  const storage = new Map();
  const sandbox = {
    URL, Date, Set, Map, Array, Object, String, Number, Boolean, RegExp, JSON, Math, Promise,
    CustomEvent: class CustomEvent { constructor(t, i) { this.type = t; this.detail = i?.detail; } },
    Event: class Event { constructor(t) { this.type = t; } },
    setTimeout: () => 1, clearTimeout() {}, requestAnimationFrame: (fn) => { fn(); return 1; },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => '' } },
    App: { config: {}, showNotification() {} }, // sem isLoggedIn!
    screen: { availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040 },
    innerWidth: 1920,
    open: (u, name) => { opened.push({ u, name }); return { focus() {} }; },
    document: {
      readyState: 'complete',
      documentElement: { setAttribute() {}, classList: { toggle() {}, contains: () => false, remove() {} } },
      body: { classList: { add() {}, remove() {}, contains: (c) => c === 'logged-in' }, appendChild() {} },
      createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {}, toggle() {} }, innerHTML: '' }),
      getElementById: (id) => (id === 'nav-item-ids-split' ? navBtn : null),
      querySelector: () => null,
      addEventListener: () => {}
    },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.location = { origin: 'https://prescript-yfza.vercel.app' };
  sandbox.addEventListener = (t, fn) => { listeners[t] = fn; };
  sandbox.dispatchEvent = () => true;
  sandbox.postMessage = (msg) => posted.push(msg);
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src', 'scripts', 'ids-bridge.js'), 'utf8'), sandbox);

  // Padrão Alt+S funciona mesmo sem App.isLoggedIn
  let prevented = false;
  listeners.keydown({
    altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
    key: 's', code: 'KeyS',
    preventDefault() { prevented = true; },
    stopPropagation() {}
  });
  assert.equal(prevented, true);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].name, 'prescript_ids_saude_tab');

  // Personalização para Alt+K nas Configurações atualiza badge, sincroniza extensão e muda atalho
  assert.equal(sandbox.PrescriptIdsBridge.setIdsShortcutKey('k'), 'K');
  assert.equal(badgeEl.textContent, 'Alt K');
  assert.equal(navBtn.attrs['aria-keyshortcuts'], 'Alt+k');
  assert.ok(posted.some((m) => m.type === 'PRESCRIPT_IDS_SHORTCUT_SYNC' && m.payload?.key === 'K'));

  // Alt+S não dispara mais; Alt+K dispara
  listeners.keydown({
    altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
    key: 's', code: 'KeyS',
    preventDefault() {}, stopPropagation() {}
  });
  assert.equal(opened.length, 1);
  listeners.keydown({
    altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
    key: 'k', code: 'KeyK',
    preventDefault() {}, stopPropagation() {}
  });
  assert.equal(opened.length, 2);

  // 2. Dentro do IDS Saúde (inclusive em subframe): Alt+S padrão e atualização dinâmica para Alt+K
  const sentToBg = [];
  const idsKeyListeners = [];
  const idsMsgListeners = [];
  const idsSandbox = {
    RegExp, String, Array, Object, Set, Map, Math, Number, Boolean, Date, JSON, Promise,
    chrome: {
      runtime: {
        id: 'test-ext',
        getManifest: () => ({ version: '1.9.2' }),
        sendMessage: (m) => { sentToBg.push(m); return Promise.resolve({ ok: true, key: 'S' }); },
        onMessage: { addListener: (fn) => idsMsgListeners.push(fn) }
      }
    },
    document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, body: { innerText: '' } },
    window: null
  };
  idsSandbox.window = idsSandbox;
  idsSandbox.window.top = {}; // simula subframe (IS_TOP === false)
  idsSandbox.addEventListener = (t, fn) => { if (t === 'keydown') idsKeyListeners.push(fn); };
  vm.createContext(idsSandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8'), idsSandbox);

  assert.ok(idsKeyListeners.length >= 1);
  // Atualiza tecla dinâmica para K via mensagem do background
  idsMsgListeners.forEach((fn) => fn({ type: 'IDS_SHORTCUT_UPDATED', key: 'K' }));
  let idsPrevented = false;
  idsKeyListeners[0]({
    altKey: true, ctrlKey: false, metaKey: false, shiftKey: false,
    key: 'k', code: 'KeyK',
    preventDefault() { idsPrevented = true; },
    stopPropagation() {}
  });
  assert.equal(idsPrevented, true);
  assert.ok(sentToBg.some((m) => m.type === 'FOCUS_PRESCRIPT_TAB'), 'Alt+K sincronizado no IDS Saúde deve chamar FOCUS_PRESCRIPT_TAB');
});

test('Extensão background.js (v1.9.3): comando nativo Alt+S (toggle-prescript-ids) alterna mutuamente Prescript <-> IDS Saúde', async () => {
  let commandCb = null;
  const activatedTabs = [];
  const tabsState = [
    { id: 10, windowId: 1, index: 0, url: 'https://prescript-yfza.vercel.app/', active: true },
    { id: 20, windowId: 1, index: 1, url: 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll', active: false }
  ];
  let nowTick = 1000000;
  const bgSandbox = {
    Date: { now: () => nowTick },
    Math, String, Number, Boolean, Array, Object, Set, Map, JSON, RegExp, Promise, URL,
    setTimeout, clearTimeout,
    chrome: {
      storage: {
        session: { get: async () => ({}), set: async () => {}, remove: async () => {} },
        local: { get: async () => ({}), set: async () => {}, remove: async () => {} }
      },
      runtime: {
        getManifest: () => ({ version: '1.9.3' }),
        onMessage: { addListener() {} }
      },
      commands: {
        onCommand: { addListener: (cb) => { commandCb = cb; } }
      },
      windows: {
        get: async (id) => ({ id, type: 'normal', state: 'maximized' }),
        getAll: async () => [{ id: 1, type: 'normal', focused: true }],
        update: async () => ({})
      },
      tabs: {
        query: async (q) => {
          if (q.active) return tabsState.filter((t) => t.active);
          if (Array.isArray(q.url)) {
            return tabsState.filter((t) => q.url.some((p) => t.url.includes(p.replace('/*', '').replace(':*', ''))));
          }
          return tabsState;
        },
        update: async (id, upd) => {
          if (upd.active) {
            tabsState.forEach((t) => { t.active = t.id === id; });
            activatedTabs.push(id);
          }
          return tabsState.find((t) => t.id === id);
        },
        move: async (id) => tabsState.find((t) => t.id === id),
        create: async (opts) => ({ id: 30, ...opts })
      }
    }
  };
  vm.createContext(bgSandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'background.js'), 'utf8'), bgSandbox);

  assert.equal(typeof commandCb, 'function', 'background.js deve registrar chrome.commands.onCommand');

  // 1. Estando no Prescript (id 10) -> Alt+S vai para IDS Saúde (id 20)
  commandCb('toggle-prescript-ids');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(activatedTabs[0], 20);

  // 2. Estando no IDS Saúde (id 20) -> Alt+S volta imediatamente para o Prescript (id 10)
  nowTick += 500;
  commandCb('toggle-prescript-ids');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(activatedTabs[1], 10);
});

test('Buscador Última Receita CAPS (v2.0.0): identifica os 5 médicos do CAPS, ignora outros profissionais e extrai medicações reais da Anamnese', () => {
  const code = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8');
  const sandbox = {
    RegExp, String, Array, Object, Set, Map, Math, Number, Boolean, Date, JSON,
    document: { addEventListener() {}, querySelectorAll: () => [], body: { innerText: '' } },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  const ext = sandbox.window.__PrescriptIdsDomExtractor;
  assert.equal(ext.CAPS_DOCTORS.length, 5);

  // Critério 1: todos os 5 médicos do CAPS dão match (com ou sem acento)
  assert.ok(ext.matchCapsDoctor('GILBERTO JULIEN CERQUEIRA DE FREITAS'));
  assert.ok(ext.matchCapsDoctor('SARA QUEZIA LOPES DOS SANTOS'));
  assert.ok(ext.matchCapsDoctor('GUSTAVO NOVAIS DE JESUS OLIVEIRA SILVA'));
  assert.ok(ext.matchCapsDoctor('PAULO BARRETO GUIMARÃES'));
  assert.ok(ext.matchCapsDoctor('PAULO BARRETO GUIMARAES'));
  assert.ok(ext.matchCapsDoctor('MARCELO ROCHA DE ABREU'));

  // Outros profissionais do vídeo e homônimos parciais NÃO dão match
  assert.equal(ext.matchCapsDoctor('GEISE DAIANY SANTOS SIMOES'), null);
  assert.equal(ext.matchCapsDoctor('EMANUELLE NICOLAU SILVA KARAM'), null);
  assert.equal(ext.matchCapsDoctor('SARA MARIA DOS SANTOS'), null);

  // Critério 2: formatos reais da Anamnese (com e sem concentração)
  assert.equal(ext.isCapsPrescriptionMedLine('- ESCITALOPRAM 10 MG 01-00-00'), true);
  assert.equal(ext.isCapsPrescriptionMedLine('- AMYTRIL 25 MG 00-00-01'), true);
  assert.equal(ext.isCapsPrescriptionMedLine('- PREGABALINA 75 MG 00-00-01'), true);
  assert.equal(ext.isCapsPrescriptionMedLine('CLONAZEPAM 00-00-01'), true);
  assert.equal(ext.isCapsPrescriptionMedLine('RIVOTRIL 2MG 00-00-11/2'), true);

  // Narrativa clínica, vitais e CID nunca contam como medicação
  assert.equal(ext.isCapsPrescriptionMedLine('EMITIDO RELATORIO MULTIDISCIPLINAR, SOLICITADO PELA PACIENTE.'), false);
  assert.equal(ext.isCapsPrescriptionMedLine('CID: F41.2 + M79.7'), false);
  assert.equal(ext.isCapsPrescriptionMedLine('CD: MANTIDA'), false);
  assert.equal(ext.isCapsPrescriptionMedLine('Altura: 171 cm'), false);
  assert.equal(ext.isCapsPrescriptionMedLine('PA: 120x80'), false);

  // Cenário completo do vídeo (4 atendimentos em ordem):
  const blocks = [
    // 1. Assistente social (ignorar)
    [
      'Profissional: GEISE DAIANY SANTOS SIMOES',
      'Especialidade: ASSISTENTE SOCIAL',
      'Anamnese',
      'EMITIDO RELATORIO MULTIDISCIPLINAR, SOLICITADO PELA PACIENTE.'
    ].join('\n'),
    // 2. Psicóloga (ignorar)
    [
      'Profissional: EMANUELLE NICOLAU SILVA KARAM',
      'Especialidade: PSICOLOGO',
      'Anamnese',
      'RELATORIO DE GRUPO TERAPEUTICO. AVALIACAO COLETIVA.'
    ].join('\n'),
    // 3. Médico do CAPS SEM prescrição na evolução (ignorar e continuar buscando!)
    [
      'Profissional: PAULO BARRETO GUIMARAES',
      'Especialidade: MÉDICO PSIQUIATRA',
      'Anamnese',
      'PACIENTE COMPARECE PARA RELATORIO MEDICO PARA INSS. SEM INTERCORRENCIAS.'
    ].join('\n'),
    // 4. Médico do CAPS COM prescrição na Anamnese (Print 01/02 real -> VENCEDOR!)
    [
      'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
      'Especialidade: MÉDICO PSIQUIATRA',
      'Unidade de Saúde de Atendimento: CAPS III DR JOAO CARLOS LOPES CAVALCANTE',
      'Setor: ATENDIMENTO CLINICO',
      'Queixas Principais',
      'Sem Queixas Informadas',
      'Anamnese',
      'PACIENTE VEM A CONSULTA, REALIZA ACOMPANHAMENTO COM NEUROLOGISTA E REUMATOLOGISTA.',
      'CID: F41.2 + M79.7',
      'CD: MANTIDA',
      '- ESCITALOPRAM 10 MG 01-00-00',
      '- AMYTRIL 25 MG 00-00-01',
      '- PREGABALINA 75 MG 00-00-01',
      'Exame Físico'
    ].join('\n')
  ];

  const found = blocks
    .map((b, i) => ext.analyzeAttendanceBlockText(b, i === 3 ? '19/06/2026' : ''))
    .filter(Boolean);

  assert.equal(found.length, 1, 'Deve ignorar assistente social, psicóloga e evolução médica sem receita');
  assert.equal(found[0].doctor.short, 'Dr. Gilberto Freitas');
  assert.equal(found[0].dateLabel, '19/06/2026');
  assert.equal(found[0].cidCode, 'F41.2');
  assert.deepEqual(Array.from(found[0].cidCodes), ['F41.2', 'M79.7'], 'Deve extrair TODOS os CIDs da linha CID: F41.2 + M79.7');
  assert.deepEqual(Array.from(ext.extractCidCodesFromText('CID: F41.2\nPrincipal: F41')), ['F41.2'], 'Não deve duplicar CID pai F41 quando F41.2 já está presente');
  assert.deepEqual(Array.from(ext.extractCidCodesFromText('CID-10: F314, M797 / G47.0\nVITAMINA B12 1000 MCG')), ['F31.4', 'M79.7', 'G47.0']);
  assert.deepEqual(Array.from(found[0].medLines), [
    'ESCITALOPRAM 10 MG 01-00-00',
    'AMYTRIL 25 MG 00-00-01',
    'PREGABALINA 75 MG 00-00-01'
  ]);

  // Verifica também no parser do Prescript (src/scripts/ids-bridge.js)
  const { bridge } = loadIdsBridgeEnv();
  const parsedMulti = bridge.parseIdsEvolution('CID: F41.2 + M79.7\n- ESCITALOPRAM 10 MG 01-01-00');
  assert.equal(parsedMulti.cidCode, 'F41.2');
  assert.deepEqual(Array.from(parsedMulti.cidCodes), ['F41.2', 'M79.7']);

  // Verifica que a extensão inclui a barra lateral Liquid Glass + Swish Pan com motion blur SVG vinculada apenas ao Histórico
  const contentJsSrc = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8');
  const contentCssSrc = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.css'), 'utf8');
  const lgCssSrc = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'glass', 'liquid-glass.css'), 'utf8');
  assert.match(contentJsSrc, /#prescript-ids-rx-reopen/, 'isInsideOwnWidget deve ignorar a barra lateral de reabertura');
  assert.match(contentJsSrc, /closeFoundRxCard\(\{\s*showReopenTab:\s*true\s*\}\)/, 'Botão × deve recolher exibindo a barra lateral Liquid Glass');
  assert.match(contentJsSrc, /pids-swish-blur-card/, 'Swish pan deve usar filtro SVG direcional de desfoque de movimento');
  assert.match(contentJsSrc, /applyRxRailLiquidGlass/, 'Barra lateral de reabertura deve usar Liquid Glass real');
  assert.match(contentJsSrc, /removeRxReopenTab\(\{\s*immediate:\s*true\s*\}\)/, 'Sair do histórico deve remover a barra lateral');
  assert.match(contentCssSrc, /#prescript-ids-rx-reopen\.prescript-ids-rx-reopen\.lg-ready/, 'CSS Liquid Glass da barra lateral deve existir');
  assert.match(lgCssSrc, /#prescript-ids-rx-reopen/, 'Escopo @scope do liquid-glass.css deve incluir a barra lateral');
});

test('Evoluções cumulativas datadas (20/8/2025 -> 24/9/25 -> 28/01/26): lê apenas a receita da data mais recente (extensão + Prescript)', () => {
  const code = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8');
  const sandbox = {
    RegExp, String, Array, Object, Set, Map, Math, Number, Boolean, Date, JSON,
    document: { addEventListener() {}, querySelectorAll: () => [], body: { innerText: '' } },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const ext = sandbox.window.__PrescriptIdsDomExtractor;
  const { bridge } = loadIdsBridgeEnv();

  // 1. Ordem cronológica crescente (caso real: evoluções antigas coladas acima e a mais recente 28/01/26 abaixo)
  const cumulativeAscending = [
    'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'Especialidade: MÉDICO PSIQUIATRA',
    'Anamnese',
    'REALIZADA ESCUTA (INTERVENÇÃO PSICOLÓGICA) COM A USUÁRIA. CD: CASO MATRICULADO NO GRUPO TERAPÊUTICO.',
    '',
    '20/8/2025 PACIENTE VEM A CONSULTA SOZINHA, REFERINDO CRISE DE ANSIEDADE HÁ 5 ANOS.',
    'SD: F41.2',
    'CD: INTRODUZO ESCITALOPRAM',
    '- ESCITALOPRAM 10 MG 01-00-00',
    '- CLONAZEPAM 2 MG 00-00-01',
    'SOLICITO LABORATÓRIOS',
    '',
    '24/9/25 PACIENTE VEM A CONSULTA REFERINDO QUE ATÉ O MOMENTO NÃO INICIOU O USO DO ESCITALOPRAM.',
    'CD: MANTIDA. INSISTO PARA A PACIENTE ADERIR AO TRATAMENTO',
    '',
    '28/01/26: PACIENTE VEM A CONSULTA COM RESULTADO DE EXAMES ( HB:13,4 / HT:39,4 / LEUCO:6840 / PLAQ: 361000',
    '/ TGP: 6 / CALCIO:9 / NA:141 / K:4 / T3:1,24 / T4:1,27 / TSH:1,18 / VIT D: 23,6 / VIT B12:208',
    'VEM A CONSULTA REFERINDO MELHORA COM ESCITALOPRAM, SONO PRESERVADO.',
    'SEM ALUCINAÇÕES VISUAIS NEM IDEAÇÕES SUICIDAS.',
    'CD: INTRODUZO REPOSIÇÃO VITMINA D E VIT. B12',
    '- ESCITALOPRAM 10 MG 01-00-00',
    '- AMYTRIL 25 MG 00-00-01',
    'VITAMINA D 1 VEZ POR SEMANA',
    'VITMINA B12 1 VEAZ AO DIA'
  ].join('\n');

  const extRes = ext.analyzeAttendanceBlockText(cumulativeAscending, '24/09/2025');
  assert.ok(extRes, 'Deve encontrar a receita cumulativa do médico do CAPS');
  assert.equal(extRes.dateLabel, '28/01/2026', 'Deve exibir a data normalizada da evolução mais recente (28/01/26 -> 28/01/2026)');
  assert.equal(extRes.datedEntriesCount, 3, 'Deve identificar as 3 sub-evoluções datadas');
  assert.deepEqual(Array.from(extRes.cidCodes), ['F41.2'], 'Deve herdar SD: F41.2 sem criar CID falso B12 dos exames/vitamina');
  assert.deepEqual(Array.from(extRes.medLines), [
    'ESCITALOPRAM 10 MG 01-00-00',
    'AMYTRIL 25 MG 00-00-01',
    'VITAMINA D 1 VEZ POR SEMANA',
    'VITMINA B12 1 VEAZ AO DIA'
  ], 'Deve ignorar CLONAZEPAM antigo de 20/8/2025 e exames laboratoriais, retornando somente a receita de 28/01/26');

  // Mesmo texto no parser do Prescript (ids-bridge.js)
  const bridgeRes = bridge.parseIdsEvolution(cumulativeAscending);
  assert.equal(bridgeRes.selectedEvolutionDate, '28/01/2026');
  assert.deepEqual(Array.from(bridgeRes.cidCodes), ['F41.2']);
  assert.equal(bridgeRes.medLines.length, 4);
  assert.ok(!bridgeRes.medLines.some((l) => /CLONAZEPAM|HB:|TGP:/i.test(l)), 'Não deve incluir receita antiga nem exames');

  // 2. Ordem cronológica decrescente (evolução mais recente colada no topo)
  const cumulativeDescending = [
    'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'Anamnese',
    '28/01/26: RETORNO EM CONSULTA.',
    '- AMYTRIL 25 MG 00-00-01',
    '',
    '20/8/2025 PRIMEIRA CONSULTA.',
    '- FLUOXETINA 20 MG 01-00-00'
  ].join('\n');
  const descRes = ext.analyzeAttendanceBlockText(cumulativeDescending, '');
  assert.equal(descRes.dateLabel, '28/01/2026');
  assert.deepEqual(Array.from(descRes.medLines), ['AMYTRIL 25 MG 00-00-01']);

  // 3. Quando a sub-evolução mais recente diz apenas "CD: MANTIDA" (sem lista), recua para a sub-evolução datada anterior com prescrição
  const latestOnlyMantida = [
    'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'Anamnese',
    '20/8/2025 CONSULTA INICIAL.',
    'SD: F41.2',
    '- ESCITALOPRAM 10 MG 01-00-00',
    '',
    '24/9/25 PACIENTE VEM A CONSULTA, ESTÁVEL.',
    'CD: MANTIDA. INSISTO PARA ADERIR AO TRATAMENTO'
  ].join('\n');
  const mantidaRes = ext.analyzeAttendanceBlockText(latestOnlyMantida, '');
  assert.equal(mantidaRes.dateLabel, '20/08/2025');
  assert.deepEqual(Array.from(mantidaRes.medLines), ['ESCITALOPRAM 10 MG 01-00-00']);
});

test('Autocorretor clínico de medicamentos (v2.5.0): corrige Escitalo´ram e typos ABNT2 contra o banco do Prescript com trava LASA', () => {
  const autoCode = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'med-autocorrect.js'), 'utf8');
  const idsCode = fs.readFileSync(path.join(ROOT, 'extensions', 'prescript-ids-bridge', 'content-ids.js'), 'utf8');
  const sandbox = {
    RegExp, String, Array, Object, Set, Map, Math, Number, Boolean, Date, JSON,
    document: { addEventListener() {}, querySelectorAll: () => [], body: { innerText: '' } },
    window: null
  };
  sandbox.window = sandbox;
  sandbox.window.top = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(autoCode, sandbox);
  vm.runInContext(idsCode, sandbox);

  const ac = sandbox.window.PrescriptMedAutocorrect;
  const ext = sandbox.window.__PrescriptIdsDomExtractor;
  assert.ok(ac && ac.getCatalogSize() >= 250, 'Catálogo base do Prescript deve estar carregado na extensão');

  // 1. Caso real da imagem 02 do usuário: tecla morta ABNT2 ´ ou ' no lugar do P
  const r1 = ac.correctMedLine('ESCITALO´RAM 10 MG 01-00-00');
  assert.equal(r1.corrected, true);
  assert.equal(r1.line, 'ESCITALOPRAM 10 MG 01-00-00');
  assert.equal(r1.fromName, 'ESCITALO´RAM');

  const r2 = ac.correctMedLine("ESCITALO'RAM 10 MG 01-00-00");
  assert.equal(r2.corrected, true);
  assert.equal(r2.line, 'ESCITALOPRAM 10 MG 01-00-00');

  // 2. Dois typos leves em nome longo (tecla morta + M->N final)
  const r3 = ac.correctMedLine('ESCITALO´RAN 10 MG 01-00-00');
  assert.equal(r3.corrected, true);
  assert.equal(r3.line, 'ESCITALOPRAM 10 MG 01-00-00');

  // 3. Outros typos comuns de consultório (preservando 100% da concentração e posologia!)
  assert.equal(ac.correctMedLine('CLONAZEPMA 0,5 MG 00-00-01').line, 'CLONAZEPAM 0,5 MG 00-00-01');
  assert.equal(ac.correctMedLine('QUETAPINA 100 MG 00-00-01').line, 'QUETIAPINA 100 MG 00-00-01');
  assert.equal(ac.correctMedLine('PREGABALNA 75 MG 00-00-01').line, 'PREGABALINA 75 MG 00-00-01');
  assert.equal(ac.correctMedLine('VITMINA B12 1 VEAZ AO DIA').line, 'VITAMINA B12 1 VEAZ AO DIA');

  // 4. Sincronização dinâmica com "Minhas Medicações" do Prescript
  ac.mergeCatalogBases(['AGOMELATINA 25 MG']);
  assert.equal(ac.correctMedLine('AGOMELATNA 25 MG 00-00-01').line, 'AGOMELATINA 25 MG 00-00-01');

  // 5. Blindagem clínica: NUNCA inventa concentração, NUNCA altera nome válido, NUNCA cruza LASA
  assert.equal(ac.correctMedLine('ESCITALO´RAM 01-00-00').line, 'ESCITALOPRAM 01-00-00', 'Nunca inventa concentração');
  assert.equal(ac.correctMedLine('CITALO´RAM 20 MG 01-00-00').line, 'CITALOPRAM 20 MG 01-00-00', 'Citalopram nunca vira Escitalopram');
  assert.equal(ac.correctMedLine('CLOZAPIN 100 MG 00-00-01').line, 'CLOZAPINA 100 MG 00-00-01', 'Clozapina nunca vira Clonazepam');
  assert.equal(ac.correctMedLine('CLORAZEPAM 2 MG 00-00-01').corrected, false, 'Termo ambíguo LASA (Clonazepam vs Lorazepam) não deve ser adivinhado');
  assert.equal(ac.correctMedLine('AMYTRIL 25 MG 00-00-01').corrected, false, 'Marca conhecida válida permanece sem aviso de erro');

  // 6. Integração com analyzeAttendanceBlockText + deduplicação pós-correção + metadado de correção
  const block = [
    'Profissional: GILBERTO JULIEN CERQUEIRA DE FREITAS',
    'Anamnese',
    '20/8/2025 CONSULTA INICIAL.',
    'SD: F41.2',
    '- ESCITALO´RAM 10 MG 01-00-00',
    '- ESCITALOPRAM 10 MG 01-00-00',
    '- PREGABALNA 75 MG 00-00-01'
  ].join('\n');
  const analyzed = ext.analyzeAttendanceBlockText(block, '20/08/2025');
  assert.deepEqual(Array.from(analyzed.medLines), [
    'ESCITALOPRAM 10 MG 01-00-00',
    'PREGABALINA 75 MG 00-00-01'
  ], 'Deve corrigir Escitalo´ram e Pregabalna e eliminar a duplicata pós-correção');
  assert.equal(analyzed.corrections['ESCITALOPRAM 10 MG 01-00-00']?.fromName, 'ESCITALO´RAM');
  assert.equal(analyzed.corrections['PREGABALINA 75 MG 00-00-01']?.fromName, 'PREGABALNA');
});

test('Segurança & LGPD da extensão (v2.6.0): origem estrita, zero localhost em produção, anti-open-redirect, RAM-only e zero wildcard postMessage', async () => {
  const extDir = path.join(ROOT, 'extensions', 'prescript-ids-bridge');
  const manifestRaw = fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8');
  const contentIdsRaw = fs.readFileSync(path.join(extDir, 'content-ids.js'), 'utf8');
  const contentCssRaw = fs.readFileSync(path.join(extDir, 'content-ids.css'), 'utf8');
  const bgRaw = fs.readFileSync(path.join(extDir, 'background.js'), 'utf8');

  // 1. Sem localhost/127.0.0.1 no manifesto de produção
  assert.ok(!/localhost|127\.0\.0\.1/i.test(manifestRaw), 'manifest.json de produção não deve confiar em localhost/127.0.0.1');
  // 2. Sem postMessage wildcard '*', sem innerHTML e sem escrita de texto clínico na área de transferência do SO
  assert.ok(!/postMessage\([^)]*['"]\*['"]/.test(contentIdsRaw), 'content-ids.js não deve usar postMessage(..., "*")');
  assert.ok(!/\.innerHTML\s*=/.test(contentIdsRaw), 'content-ids.js não deve usar innerHTML');
  assert.ok(!/clipboard\.writeText/.test(contentIdsRaw), 'content-ids.js não deve escrever dados clínicos na área de transferência global');
  // 3. Bug #1: largura do card sem !important para permitir encaixe em 1366x768
  assert.ok(!/#prescript-ids-rx-card\.prescript-ids-rx-card\s*\{[^}]*width:\s*344px\s*!important/s.test(contentCssRaw));

  // 4. Testa background.js em VM: controle de acesso por origem, anti-open-redirect, RAM-only sem storage.local e privacidade do popup
  let onMsgCb = null;
  const localWrites = {};
  const createdTabs = [];
  const updatedTabs = [];
  const sentTabMessages = [];
  const tabsState = [
    { id: 10, windowId: 1, index: 0, url: 'https://prescript-yfza.vercel.app/', active: false },
    { id: 11, windowId: 2, index: 0, url: 'https://prescript-yfza.vercel.app/', active: false },
    { id: 20, windowId: 2, index: 1, url: 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll', active: true }
  ];

  const bgSandbox = {
    Date, Math, String, Number, Boolean, Array, Object, Set, Map, JSON, RegExp, Promise, URL,
    setTimeout, clearTimeout,
    chrome: {
      storage: {
        // Simula ausência de storage.session para provar que dados clínicos NUNCA caem em storage.local!
        session: null,
        local: {
          get: async (k) => (typeof k === 'string' ? { [k]: localWrites[k] } : {}),
          set: async (obj) => { Object.assign(localWrites, obj); },
          remove: async (k) => { delete localWrites[k]; }
        }
      },
      runtime: {
        id: 'ext-prod-id',
        getManifest: () => ({ version: '2.6.0' }),
        onMessage: { addListener: (cb) => { onMsgCb = cb; } }
      },
      commands: { onCommand: { addListener() {} } },
      windows: {
        get: async (id) => ({ id, type: 'normal', state: 'maximized' }),
        getAll: async () => [{ id: 1, type: 'normal', focused: true }],
        update: async () => ({})
      },
      tabs: {
        onRemoved: { addListener() {} },
        query: async (q) => {
          if (q && q.url) {
            const pats = Array.isArray(q.url) ? q.url : [q.url];
            return tabsState.filter((t) => pats.some((p) => t.url.startsWith(p.replace('*', ''))));
          }
          return tabsState;
        },
        update: async (id, patch) => { updatedTabs.push({ id, patch }); return tabsState.find((t) => t.id === id); },
        create: async (opts) => { createdTabs.push(opts); return { id: 99, ...opts }; },
        move: async (id) => tabsState.find((t) => t.id === id),
        sendMessage: async (tabId, payload) => { sentTabMessages.push({ tabId, payload }); return { ok: true }; }
      }
    }
  };
  vm.createContext(bgSandbox);
  vm.runInContext(bgRaw, bgSandbox);
  assert.equal(typeof onMsgCb, 'function');

  const callBg = (msg, sender) => new Promise((resolve) => onMsgCb(msg, sender, resolve));

  // 4a. Origem não autorizada (ex.: localhost ou site externo) é bloqueada
  const badLocalhost = await callBg(
    { type: 'CONSUME_IDS_INBOUND' },
    { id: 'ext-prod-id', url: 'http://localhost:3000/' }
  );
  assert.equal(badLocalhost.ok, false);
  assert.equal(badLocalhost.error, 'forbidden_origin');

  // 4b. IDS não pode chamar ações exclusivas do Prescript (ex.: CONSUME_IDS_INBOUND / SET_MED_CATALOG)
  const idsEscalation = await callBg(
    { type: 'CONSUME_IDS_INBOUND' },
    { id: 'ext-prod-id', url: 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll' }
  );
  assert.equal(idsEscalation.ok, false);
  assert.equal(idsEscalation.error, 'forbidden_origin');

  // 4c. Anti-open-redirect: URL externa ou http:// em FOCUS_IDS_TAB é ignorada (nunca salva em storage.local)
  await callBg(
    { type: 'FOCUS_IDS_TAB', url: 'https://phishing.example.com/fake-ids' },
    { id: 'ext-prod-id', url: 'https://prescript-yfza.vercel.app/', tab: tabsState[0] }
  );
  assert.equal(localWrites.prescript_ids_custom_url, undefined, 'URL maliciosa não deve ser persistida em KEY_IDS_URL');
  assert.ok(!createdTabs.some((t) => String(t.url || '').includes('phishing.example.com')));

  // 4d. RAM-only LGPD + Privacidade no popup: SET_PRESCRIPT_EXPORT nunca grava em storage.local e GET_BRIDGE_STATUS não expõe patientName
  const setExp = await callBg(
    { type: 'SET_PRESCRIPT_EXPORT', payload: { patientName: 'PACIENTE SIGILOSO', pepText: 'ESCITALOPRAM 10 MG 01-00-00', medsCount: 1 } },
    { id: 'ext-prod-id', url: 'https://prescript-yfza.vercel.app/' }
  );
  assert.equal(setExp.ok, true);
  assert.equal(localWrites.prescript_export_for_ids, undefined, 'Dados clínicos NUNCA podem cair em chrome.storage.local');

  const popStatus = await callBg(
    { type: 'GET_BRIDGE_STATUS' },
    { id: 'ext-prod-id', url: 'chrome-extension://ext-prod-id/popup.html' }
  );
  assert.equal(popStatus.ok, true);
  assert.equal(popStatus.hasExport, true);
  assert.equal(popStatus.exportMeta.medsCount, 1);
  assert.equal(popStatus.exportMeta.patientName, undefined, 'Popup não deve receber patientName (LGPD)');

  // 4e. Bug #5: SEND_IDS_TO_PRESCRIPT na janela 2 (tab 20) prioriza aba irmã do Prescript da MESMA janela 2 (tab 11, não tab 10)
  const sendRes = await callBg(
    { type: 'SEND_IDS_TO_PRESCRIPT', payload: { patientName: 'PACIENTE TESTE', evolutionText: 'ESCITALOPRAM 10 MG 01-00-00' } },
    { id: 'ext-prod-id', url: 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll', tab: tabsState[2] }
  );
  assert.equal(sendRes.ok, true);
  assert.equal(sendRes.deliveredToTab, true);
  assert.equal(sentTabMessages[sentTabMessages.length - 1].tabId, 11, 'Deve entregar na aba irmã do Prescript da mesma janela');
});
