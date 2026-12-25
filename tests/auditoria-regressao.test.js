const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const readSrc = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8').replace(/\r\n/g, '\n');

test('bateria completa da auditoria funcional (982 verificações, 0 divergências)', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, '../scripts/auditoria-funcional.cjs'), '--json'], {
    encoding: 'utf8'
  });
  const report = JSON.parse(out);
  assert.equal(report.cases.length, 0, JSON.stringify(report.cases, null, 2));
});

test('Bug #09: editor padrão rejeita dose 0/0/0 sem uso livre e bloqueia impressão de item sem posologia', async () => {
  const src = readSrc('src/scripts/script.js');
  const sliceBetween = (a, b, inc = false) => {
    const i = src.indexOf(a);
    const j = src.indexOf(b, i + a.length);
    return src.slice(i, inc ? j + b.length : j);
  };
  const alerts = [];
  const noop = () => {};
  const ctx = vm.createContext({
    Date, Math, Set, Map, RegExp, Number, String, Array, Object, Error, Promise, Event,
    window: {}, document: { getElementById: () => null }, localStorage: { getItem: () => null, setItem: noop }
  });
  const app = ctx.App = ctx.window.App = vm.runInContext(
    '({' +
      sliceBetween('getMedType(medName) {', 'expandMedName(name) {') +
      sliceBetween('calcPoso(m, t, n,', '// =========================================================================\n    // 🧠 TELA DE ALERTA DE SUPERDOSAGEM') +
      sliceBetween('findIncompletePrescriptionItem() {', 'executeDirectPrint() {') +
    '})',
    ctx
  );
  vm.runInContext('(function(){\n' + sliceBetween('// 1. MOTOR CANÔNICO UNIFICADO DE SALVAMENTO', 'App.handleSave._isCanonicalSave = true;', true) + '\n})();', ctx);

  Object.assign(app, {
    items: [],
    editingIndex: -1,
    DOM: {
      patientInput: { value: 'QA PACIENTE', focus: noop },
      medSearch: { value: 'AMOSTRAQA 50MG' },
      packType: { value: 'Uso contínuo' },
      packQty: { value: '0' },
      modeFast: { checked: false },
      panelInject: { classList: { contains: () => true } },
      doseInputs: [{ value: '0' }, { value: '0' }, { value: '0' }]
    },
    addItem(med, poso, usage, data) { this.items.push({ med, poso, usage, data }); },
    resetInputs: noop,
    render: noop,
    isPrintHubEnabled: () => false,
    executeDirectPrint() { this._printed = true; },
    showNotification(m, t) { alerts.push([t, m]); }
  });

  await app.handleSave();
  assert.equal(app.items.length, 0, 'Não deve adicionar item com 0/0/0 sem uso livre');
  assert.ok(alerts.some(([t]) => t === 'warning' || t === 'error'));

  // Mesmo se um item incompleto existir no array, printAndSave bloqueia
  app.items.push({ med: 'AMOSTRAQA 50MG', poso: '', usage: 'CONTÍNUO', data: { m: 0, t: 0, n: 0 } });
  app.printAndSave();
  assert.ok(!app._printed, 'Impressão deve ser bloqueada para item sem posologia');
});

test('Bug #15: LME não limpa rascunho antes de gravar com sucesso e reutiliza ID estável', async () => {
  const src = readSrc('src/scripts/lme-studio.js');
  const i = src.indexOf('syncLmeDataToAppForPreview() {');
  const j = src.indexOf('submitLME() {', i);
  let removed = false;
  let saveShouldFail = true;
  const savedIds = [];
  const ctx = vm.createContext({
    Date, Math, JSON, Set, Map, Promise,
    window: {
      App: {},
      PrescriptRealtimeSync: {
        isCloudActive: () => true,
        saveLme: async (payload) => {
          savedIds.push(payload.id);
          return saveShouldFail ? { ok: false, error: new Error('offline') } : { ok: true, value: { id: payload.id } };
        }
      },
      print: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    },
    localStorage: { removeItem: () => { removed = true; } },
    LS_DRAFT: 'draft',
    LS_HISTORY: 'hist',
    stripLeadingUso: (s) => s,
    normalizeText: (s) => String(s || '').trim().toLowerCase(),
    readJSON: () => ({}),
    writeJSON: () => {}
  });
  const mod = vm.runInContext('({' + src.slice(i, j) + '})', ctx);
  mod.state = { patientName: 'PACIENTE QA', cidCode: 'F20.0', items: [{ med: 'QUETIAPINA 100MG', poso: '1 cp noite' }] };
  mod.dirty = true;

  const rFail = await mod.commitStateToApp();
  assert.equal(rFail.ok, false);
  assert.equal(removed, false, 'Rascunho não pode ser removido quando a gravação falha');
  assert.equal(mod.dirty, true);

  saveShouldFail = false;
  const rOk1 = await mod.commitStateToApp();
  const rOk2 = await mod.commitStateToApp();
  assert.equal(rOk1.ok, true);
  assert.equal(removed, true);
  assert.equal(mod.dirty, false);
  assert.equal(savedIds[0], savedIds[1], 'Repetição deve reutilizar o mesmo ID de LME sem duplicar');
});

test('Bug #19: Manual limpa/substitui ficha anterior quando busca não encontra resultados', () => {
  const src = readSrc('src/scripts/manual-medicamentos.js');
  assert.match(src, /_showingEmptySearchDetail\s*=\s*true/);
  assert.match(src, /headEl\.innerHTML\s*=\s*`<h2 class="mn-mono-dcb">Nenhum medicamento encontrado<\/h2>`/);
});

test('Bug #20: Residências Terapêuticas sem nomes pessoais hardcoded em DEFAULT_RESIDENTS', () => {
  const src = readSrc('src/scripts/residencia-terapeutica.js');
  assert.match(src, /const DEFAULT_RESIDENTS\s*=\s*\[\s*\];/);
});

test('Bug #21: CSS responsivo em <= 900px usa coluna única e menu sobreposto sem corte lateral', () => {
  const css = readSrc('src/styles/design-theory-refine.css');
  assert.match(css, /@media screen and \(max-width:\s*900px\)/);
  assert.match(css, /flex-direction:\s*column\s*!important/);
  assert.match(css, /#prescription-pro-sidebar[\s\S]*width:\s*100%\s*!important/);
});

test('Bug #22: Alt+L bloqueia a tela mesmo com foco em campo de texto', () => {
  const src = readSrc('src/scripts/lgpd-compliance.js');
  let keyHandler = null;
  let locked = null;
  const ctx = vm.createContext({
    setInterval: () => 1,
    Date,
    document: {
      addEventListener: (ev, fn) => { if (ev === 'keydown') keyHandler = fn; }
    },
    isWorkspaceActive: () => true
  });
  const i = src.indexOf('bindGlobalShortcutsAndIdle() {');
  const j = src.indexOf('injectSidebarLockButton() {', i);
  const obj = vm.runInContext('({' + src.slice(i, j) + '})', ctx);
  obj.termsModalOpen = false;
  obj.isLocked = false;
  obj.lockLevel = 0;
  obj.lock = (lvl, why) => { locked = [lvl, why]; };
  obj.bindGlobalShortcutsAndIdle();

  let prevented = false;
  keyHandler({
    altKey: true, ctrlKey: false, metaKey: false, key: 'l', code: 'KeyL',
    target: { tagName: 'INPUT', isContentEditable: false },
    preventDefault: () => { prevented = true; },
    stopPropagation: () => {}
  });
  assert.deepEqual(locked, [2, 'manual']);
  assert.equal(prevented, true);
});

test('Bug #26: Botão de trava do zoom sincroniza aria-label, aria-pressed, title e texto', () => {
  const src = readSrc('src/scripts/preview-zoom.js');
  assert.match(src, /lockBtn\.setAttribute\('aria-label',\s*lockAria\)/);
  assert.match(src, /Edição livre — clique para travar/);
  assert.match(src, /lockBtn\.setAttribute\('aria-pressed',\s*locked \? 'true' : 'false'\)/);
});

test('Bug #28: App.handleSave canônico não é sobrescrito por patches legados tardios', () => {
  const src = readSrc('src/scripts/script.js');
  assert.match(src, /App\.handleSave\._isCanonicalSave\s*=\s*true/);
  assert.match(src, /App\.handleSave\._isCanonicalSave\)\)\s*return;/);
  assert.ok(!src.includes('}, 5500);'), 'Não deve haver override tardio de 5.5s em handleSave/renderPrescriptionPage');
});
