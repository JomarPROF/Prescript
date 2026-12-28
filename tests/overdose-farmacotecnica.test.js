'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const readSrc = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8').replace(/\r\n/g, '\n');

function sliceBetween(text, startMarker, endMarker, includeEnd = false) {
  const i = text.indexOf(startMarker);
  assert.ok(i >= 0, `Marcador inicial ausente: ${startMarker}`);
  const j = text.indexOf(endMarker, i + startMarker.length);
  assert.ok(j >= 0, `Marcador final ausente: ${endMarker}`);
  return text.slice(i, includeEnd ? j + endMarker.length : j);
}

function createOverdoseHarness() {
  const scriptSrc = readSrc('src/scripts/script.js');
  const loteProSrc = readSrc('src/scripts/lote-pro.js');
  const dadosSrc = readSrc('src/scripts/dados.js');

  const storage = new Map();
  const noop = () => {};
  const windowObj = { addEventListener: noop, dispatchEvent: noop };

  const ctx = vm.createContext({
    Date, Math, Set, Map, RegExp, Number, String, Array, Object, Error, Promise, Event, CustomEvent, console,
    window: windowObj,
    document: {
      readyState: 'complete',
      addEventListener: noop,
      getElementById: () => null,
      head: { appendChild: noop },
      body: { appendChild: noop }
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    setTimeout: noop,
    clearTimeout: noop
  });

  vm.runInContext(
    dadosSrc.replace(/\bconst\s+(MED_LIBRARY|ALTO_CUSTO_MEDS|DEFAULT_CONFIG|UNITS_DATA)\s*=/g, 'var $1 ='),
    ctx
  );
  windowObj.MED_LIBRARY = ctx.MED_LIBRARY;
  windowObj.ALTO_CUSTO_MEDS = ctx.ALTO_CUSTO_MEDS;

  vm.runInContext(loteProSrc, ctx);

  const app = ctx.App = windowObj.App = vm.runInContext(
    '({' +
      sliceBetween(scriptSrc, 'getMedType(medName) {', 'expandMedName(name) {') +
      sliceBetween(scriptSrc, 'calcPoso(m, t, n,', '// =========================================================================\n    // 🧠 TELA DE ALERTA DE SUPERDOSAGEM') +
    '})',
    ctx
  );
  app.expandMedName = vm.runInContext(
    sliceBetween(scriptSrc, 'const ultimateExpandMed = function(name) {', '// 📏 AUTO-AJUSTE REAL') + '\nultimateExpandMed',
    ctx
  );
  vm.runInContext(sliceBetween(scriptSrc, 'App.validateLoteLine = function(line) {', '// 4. PINTOR EM TEMPO REAL'), ctx);
  vm.runInContext(
    '(function(){\n' + sliceBetween(scriptSrc, '// 1. MOTOR CANÔNICO UNIFICADO DE SALVAMENTO', 'App.__canonicalSaveInstalled = true;', true) + '\n})();',
    ctx
  );

  async function runBatch(rawText, opts = {}) {
    const alerts = [];
    const overdoseCalls = [];
    const fastInput = { value: rawText, dispatchEvent: noop };
    Object.assign(app, {
      items: [],
      editingIndex: -1,
      DOM: {
        patientInput: { value: 'PACIENTE QA', focus: noop },
        packType: { value: 'Uso contínuo' },
        packQty: { value: '0' },
        modeFast: { checked: true },
        fastInput
      },
      addItem(med, poso, usage, data) { this.items.push({ med, poso, usage, data }); },
      resetInputs: noop,
      render: noop,
      showNotification(m, t) { alerts.push([t, m]); },
      async showOverdoseWarning(med, daily, max, ctxObj) {
        overdoseCalls.push({ med, daily, max, ctx: ctxObj });
        return opts.confirmOverdose !== false;
      }
    });
    await app.handleSave();
    return { items: app.items, alerts, overdoseCalls, remainingText: fastInput.value };
  }

  return { app, LotePro: windowObj.LotePro, runBatch, scriptSrc };
}

test('Farmacotécnica #1: CLONAZEPAM 2,5 MG/ML 20 gotas/dia NUNCA dispara 50 mg/dia em nenhuma rota', async () => {
  const { app, LotePro, runBatch } = createOverdoseHarness();

  // 1. Modo Padrão (com e sem espaço, até com medType equivocado "PILL")
  const std1 = app.evaluateOverdose('CLONAZEPAM 2,5 MG/ML', 0, 0, 20, app.getMedType('CLONAZEPAM 2,5 MG/ML'));
  assert.equal(std1.exceeded, false);
  assert.equal(std1.doseMode, 'drops');
  assert.equal(std1.dropsPerMl, 25);
  assert.equal(std1.dailyDose, 2, '20 gotas de Clonazepam 2,5mg/mL (25 gts/mL = 0,1mg/gota) = 2 mg/dia');

  const stdNoSpace = app.evaluateOverdose('CLONAZEPAM 2,5MG/ML', 20, 0, 0, app.getMedType('CLONAZEPAM 2,5MG/ML'));
  assert.equal(stdNoSpace.exceeded, false);
  assert.equal(stdNoSpace.dailyDose, 2);

  const stdWrongType = app.evaluateOverdose('CLONAZEPAM 2,5 MG/ML', 0, 0, 20, 'PILL');
  assert.equal(stdWrongType.exceeded, false, 'Solução MG/ML sem unidade mL jamais pode virar 50 mg mesmo se medType vier PILL');
  assert.equal(stdWrongType.doseMode, 'drops');
  assert.equal(stdWrongType.dailyDose, 2);

  // 2. Modo Lote em TODAS as sintaxes possíveis para 20 gotas/dia
  const safeBatchInputs = [
    'CLONAZEPAM 2,5MG/ML 20 GOTAS AO DIA',
    'CLONAZEPAM 2,5MG/ML 20 GOTAS POR DIA',
    'CLONAZEPAM 2,5MG/ML 20 GOTAS 1X AO DIA',
    'CLONAZEPAM 2,5MG/ML 10 GOTAS 2X AO DIA',
    'CLONAZEPAM 2,5MG/ML 20 24/24H',
    'CLONAZEPAM 2,5MG/ML 10 12/12H',
    'CLONAZEPAM 2,5MG/ML 0-0-20',
    'CLONAZEPAM 2,5MG/ML 08h 10 GTS 20h 10 GTS',
    'CLONAZEPAM 2,5MG/ML 20 GOTAS NO MOMENTO',
    'CLONAZEPAM 2,5MG/ML 20 GTS À NOITE'
  ];

  for (const line of safeBatchInputs) {
    const res = await runBatch(line, { confirmOverdose: false });
    assert.equal(res.overdoseCalls.length, 0, `NÃO deveria disparar alerta para "${line}"`);
    assert.equal(res.items.length, 1, `Deveria salvar normalmente "${line}" (rejeitado: "${res.remainingText}")`);
  }

  // Confirma que normalizeFullLine para "20 24/24H" em solução gotas NÃO injeta "CP"!
  const normInterval = LotePro.normalizeFullLine('CLONAZEPAM 2,5MG/ML 20 24/24H');
  assert.match(normInterval.normalized, /\b20\s+GTS\b/, `Deve normalizar para GTS, obteve: ${normInterval.normalized}`);

  // Confirma que posologia de "20 GOTAS AO DIA" fica natural na folha
  const aoDiaRes = await runBatch('CLONAZEPAM 2,5MG/ML 20 GOTAS AO DIA');
  assert.equal(aoDiaRes.items[0].poso, 'Uso: Tomar por via oral 20 gotas ao dia.');

  // 3. Sobredosagem REAL em gotas (250 gotas/dia = 25 mg/dia > 20 mg/dia) -> DEVE alertar!
  const realDropsOd = await runBatch('CLONAZEPAM 2,5MG/ML 250 GOTAS AO DIA', { confirmOverdose: false });
  assert.equal(realDropsOd.overdoseCalls.length, 1);
  assert.equal(realDropsOd.overdoseCalls[0].daily, 25);
  assert.equal(realDropsOd.overdoseCalls[0].max, 20);
  assert.match(realDropsOd.overdoseCalls[0].ctx.calcSummary, /250 gotas .*0,1 mg\/gota.*25 gts\/mL/);

  // 4. Sobredosagem REAL em mL explícito (20 mL = frasco inteiro = 50 mg/dia > 20 mg/dia) -> DEVE alertar!
  const realMlOd = await runBatch('CLONAZEPAM 2,5MG/ML 20 ML AO DIA', { confirmOverdose: false });
  assert.equal(realMlOd.overdoseCalls.length, 1);
  assert.equal(realMlOd.overdoseCalls[0].daily, 50);
  assert.match(realMlOd.overdoseCalls[0].ctx.calcSummary, /20 mL × 2,5 mg\/mL\/dia/);
});

test('Farmacotécnica #2: Soluções 4% (40 gts/mL), 1% e gotas padrão 20 gts/mL (bula oficial ANVISA)', () => {
  const { app } = createOverdoseHarness();

  // Amplictil / Clorpromazina 40 mg/mL (40 gts/mL = 1 mg/gota)
  assert.equal(app.evaluateOverdose('CLORPROMAZINA 40 MG/ML', 100, 100, 100, 'LIQUID').dailyDose, 300);
  assert.equal(app.evaluateOverdose('CLORPROMAZINA 40 MG/ML', 100, 100, 100, 'LIQUID').exceeded, false);
  assert.equal(app.evaluateOverdose('CLORPROMAZINA 40 MG/ML', 400, 400, 400, 'LIQUID').dailyDose, 1200);
  assert.equal(app.evaluateOverdose('CLORPROMAZINA 40 MG/ML', 400, 400, 400, 'LIQUID').exceeded, true);

  // Neozine / Levomepromazina 40 mg/mL (40 gts/mL = 1 mg/gota)
  const levoSafe = app.evaluateOverdose('LEVOMEPROMAZINA 40 MG/ML', 100, 100, 150, 'LIQUID');
  assert.equal(levoSafe.dailyDose, 350, '350 gotas de Neozine 4% = 350 mg/dia (NÃO 700 mg!)');
  assert.equal(levoSafe.exceeded, false);
  assert.equal(app.evaluateOverdose('LEVOMEPROMAZINA 40 MG/ML', 200, 200, 300, 'LIQUID').exceeded, true);

  // Gardenal / Fenobarbital 40 mg/mL (40 gts/mL = 1 mg/gota)
  assert.equal(app.evaluateOverdose('FENOBARBITAL 40 MG/ML', 0, 0, 100, 'LIQUID').dailyDose, 100);
  assert.equal(app.evaluateOverdose('FENOBARBITAL 40 MG/ML', 0, 0, 500, 'LIQUID').exceeded, true);

  // Neuleptil / Periciazina 1% (10 mg/mL, 40 gts/mL = 0,25 mg/gota) e 4% (40 mg/mL, 40 gts/mL = 1 mg/gota)
  assert.equal(app.evaluateOverdose('PERICIAZINA 1%', 0, 0, 40, 'LIQUID').dailyDose, 10);
  assert.equal(app.evaluateOverdose('NEULEPTIL 4%', 0, 0, 40, 'LIQUID').dailyDose, 40);
  assert.equal(app.evaluateOverdose('NEULEPTIL 4%', 40, 40, 40, 'LIQUID').exceeded, true);

  // Dipirona 500 mg/mL (20 gts/mL = 25 mg/gota)
  const dipMax = app.evaluateOverdose('DIPIRONA SÓDICA 500 MG/ML', 40, 0, 0, 'GTS', { freq: 6, unit: 'gota' });
  assert.equal(dipMax.dailyDose, 4000);
  assert.equal(dipMax.exceeded, false);
  const dipOver = app.evaluateOverdose('DIPIRONA SÓDICA 500 MG/ML', 50, 0, 0, 'GTS', { freq: 6, unit: 'gota' });
  assert.equal(dipOver.dailyDose, 5000);
  assert.equal(dipOver.exceeded, true);

  // Escitalopram 20 mg/mL (20 gts/mL = 1 mg/gota) e Haloperidol 2 mg/mL (20 gts/mL = 0,1 mg/gota)
  assert.equal(app.evaluateOverdose('ESCITALOPRAM 20 MG/ML', 20, 0, 0, 'LIQUID').dailyDose, 20);
  assert.equal(app.evaluateOverdose('ESCITALOPRAM 20 MG/ML', 30, 0, 0, 'LIQUID').exceeded, true);
  assert.equal(app.evaluateOverdose('HALOPERIDOL 2 MG/ML', 0, 0, 50, 'LIQUID').dailyDose, 5);

  // Tramal / Tramadol 100 mg/mL (40 gts/mL = 2,5 mg/gota)
  assert.equal(app.evaluateOverdose('TRAMADOL 100 MG/ML', 40, 0, 0, 'GTS', { freq: 6, unit: 'gota' }).dailyDose, 400);
  assert.equal(app.evaluateOverdose('TRAMADOL 100 MG/ML', 40, 0, 0, 'GTS', { freq: 6, unit: 'gota' }).exceeded, false);
  assert.equal(app.evaluateOverdose('TRAMADOL 100 MG/ML', 50, 0, 0, 'GTS', { freq: 6, unit: 'gota' }).exceeded, true);
});

test('Farmacotécnica #3: Suspensões MG/5ML são calculadas em mL (sem falso negativo de 20x) e getMedType retorna ML', async () => {
  const { app, runBatch } = createOverdoseHarness();

  assert.equal(app.getMedType('VALPROATO DE SÓDIO 250 MG/5ML'), 'ML');
  assert.equal(app.getMedType('CARBAMAZEPINA 100 MG/5ML'), 'ML');
  assert.equal(app.getMedType('AMOXICILINA 500 MG/5ML'), 'ML');
  assert.equal(app.getMedType('CLONAZEPAM 2,5 MG/ML'), 'LIQUID');
  assert.equal(app.getMedType('CLONAZEPAM 2,5MG/ML'), 'LIQUID');

  // Valproato 250 mg/5mL = 50 mg/mL -> 30-30-30 (90 mL/dia) = 4500 mg/dia -> DEVE alertar!
  const valpOver = await runBatch('VALPROATO DE SÓDIO 250 MG/5ML 30-30-30', { confirmOverdose: false });
  assert.equal(valpOver.overdoseCalls.length, 1, 'Suspensão MG/5ML jamais deve ser dividida por 20 como gotas');
  assert.equal(valpOver.overdoseCalls[0].daily, 4500);

  // Carbamazepina 100 mg/5mL = 20 mg/mL -> 10 mL 12/12h = 400 mg/dia (seguro)
  const cbzSafe = await runBatch('CARBAMAZEPINA 100 MG/5ML 10 ML 12/12H');
  assert.equal(cbzSafe.overdoseCalls.length, 0);
  assert.equal(cbzSafe.items.length, 1);

  // Carbamazepina 100 mg/5mL -> 30-30-30 (90 mL/dia) = 1800 mg/dia (> 1600 -> alerta!)
  const cbzOver = await runBatch('CARBAMAZEPINA 100 MG/5ML 30-30-30', { confirmOverdose: false });
  assert.equal(cbzOver.overdoseCalls.length, 1);
  assert.equal(cbzOver.overdoseCalls[0].daily, 1800);
});

test('Farmacotécnica #4: Injetáveis MG/2ML, MG/5ML e G/2ML distinguem massa total da ampola vs dose em mL', () => {
  const { app } = createOverdoseHarness();

  // Diazepam 10 mg/2mL: 1 ampola = 10 mg (NÃO 5 mg!), 5 ampolas = 50 mg (> 40 -> alerta!)
  const dzp1Amp = app.evaluateOverdose('DIAZEPAM 10 MG/2ML', 1, 0, 0, 'INJECT', { momento: true, unit: 'ampola' });
  assert.equal(dzp1Amp.dailyDose, 10);
  assert.equal(dzp1Amp.doseMode, 'ampola');
  assert.equal(dzp1Amp.exceeded, false);

  const dzp5Amp = app.evaluateOverdose('DIAZEPAM 10 MG/2ML', 5, 0, 0, 'INJECT', { momento: true, unit: 'ampola' });
  assert.equal(dzp5Amp.dailyDose, 50);
  assert.equal(dzp5Amp.exceeded, true);

  // Diazepam 10 mg/2mL em mL: 2 mL = 10 mg (5 mg/mL * 2)
  const dzp2Ml = app.evaluateOverdose('DIAZEPAM 10 MG/2ML', 2, 0, 0, 'ML', { momento: true, unit: 'ml' });
  assert.equal(dzp2Ml.dailyDose, 10);
  assert.equal(dzp2Ml.doseMode, 'ml');

  // Dipirona 1 G/2ML: 1 ampola = 1000 mg; 2 mL = 1000 mg
  assert.equal(app.evaluateOverdose('DIPIRONA SÓDICA 1 G/2ML', 1, 0, 0, 'INJECT', { momento: true, unit: 'ampola' }).dailyDose, 1000);
  assert.equal(app.evaluateOverdose('DIPIRONA SÓDICA 1 G/2ML', 2, 0, 0, 'ML', { momento: true, unit: 'ml' }).dailyDose, 1000);

  // Clorpromazina 25 mg/5mL: 1 ampola/dia = 25 mg (NÃO 5 mg!)
  assert.equal(app.evaluateOverdose('CLORPROMAZINA 25 MG/5ML', 1, 1, 0, 'INJECT', { intervalDays: 1, unit: 'ampola' }).dailyDose, 25);

  // Haloperidol Decanoato depot não dispara teto de Haloperidol oral
  assert.equal(app.evaluateOverdose('HALOPERIDOL DECANOATO 50 MG/ML', 1, 30, 0, 'INJECT', { intervalDays: 30, unit: 'ampola' }).exceeded, false);
});

test('Farmacotécnica #5: Associações X/Y, formas não-sistêmicas e eliminação de motores legados duplicados', () => {
  const { app, scriptSrc } = createOverdoseHarness();

  // Amoxicilina + Clavulanato 875/125 mg -> usa 875 mg (não 125 mg!)
  const amoxSafe = app.evaluateOverdose('AMOXICILINA + CLAVULANATO 875/125 MG', 1, 0, 1, 'PILL');
  assert.equal(amoxSafe.dailyDose, 1750);
  assert.equal(amoxSafe.exceeded, false);
  const amoxOver = app.evaluateOverdose('AMOXICILINA + CLAVULANATO 875/125 MG', 2, 2, 2, 'PILL');
  assert.equal(amoxOver.dailyDose, 5250);
  assert.equal(amoxOver.exceeded, true);

  // Amoxicilina + Clavulanato 400/57 mg/5mL -> usa 400 mg/5mL (80 mg/mL)
  const amoxSusp = app.evaluateOverdose('AMOXICILINA + CLAVULANATO 400/57 MG/5ML', 10, 0, 10, 'ML', { unit: 'ml' });
  assert.equal(amoxSusp.dailyDose, 1600);

  // Escopolamina + Dipirona 4/500 mg/mL -> Dipirona é o 2º ativo (500 mg/mL = 25 mg/gota)
  const buscoSafe = app.evaluateOverdose('ESCOPOLAMINA + DIPIRONA 4/500 MG/ML', 40, 0, 0, 'GTS', { freq: 6, unit: 'gota' });
  assert.equal(buscoSafe.dailyDose, 4000);
  assert.equal(buscoSafe.exceeded, false);
  const buscoOver = app.evaluateOverdose('ESCOPOLAMINA + DIPIRONA 4/500 MG/ML', 60, 0, 0, 'GTS', { freq: 6, unit: 'gota' });
  assert.equal(buscoOver.dailyDose, 6000);
  assert.equal(buscoOver.exceeded, true);

  // Formas não-sistêmicas/especiais nunca disparam falso alarme
  assert.equal(app.evaluateOverdose('LEVOTIROXINA SÓDICA 100 MCG', 1, 0, 0, 'PILL').exceeded, false);
  assert.equal(app.evaluateOverdose('INSULINA NPH 100 UI/ML', 20, 0, 0, 'UI', { unit: 'UI' }).exceeded, false);
  assert.equal(app.evaluateOverdose('BUDESONIDA 200 MCG/JATO', 2, 0, 2, 'JATOS', { unit: 'jato' }).exceeded, false);
  assert.equal(app.evaluateOverdose('COLÍRIO DEXA 1 MG/ML', 2, 2, 2, 'EYEDROP', { unit: 'gota' }).exceeded, false);

  // Contrato estrutural: não existe mais nenhum bloco legado com regex simplista (\d+)\s*MG multiplicando gotas
  const legacyMatches = scriptSrc.match(/const maxDoses = \{[\s\S]*?"CLONAZEPAM":\s*20/g) || [];
  assert.equal(legacyMatches.length, 0, 'Todos os motores legados de checkOverdose devem delegar para App.checkOverdose');
});
