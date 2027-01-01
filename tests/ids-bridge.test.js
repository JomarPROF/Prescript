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

  const requiredFiles = [
    'background.js',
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
