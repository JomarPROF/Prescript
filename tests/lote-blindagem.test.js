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

function createLoteHarness() {
  const scriptSrc = readSrc('src/scripts/script.js');
  const loteProSrc = readSrc('src/scripts/lote-pro.js');
  const dadosSrc = readSrc('src/scripts/dados.js');

  const storage = new Map();
  const noop = () => {};
  const listeners = new Map();

  const windowObj = {
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    dispatchEvent(ev) {
      const list = listeners.get(ev.type) || [];
      list.forEach((fn) => fn(ev));
    }
  };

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

  // Carrega catálogo oficial de medicamentos (MED_LIBRARY, ALTO_CUSTO_MEDS)
  vm.runInContext(
    dadosSrc.replace(/\bconst\s+(MED_LIBRARY|ALTO_CUSTO_MEDS|DEFAULT_CONFIG|UNITS_DATA)\s*=/g, 'var $1 ='),
    ctx
  );
  windowObj.MED_LIBRARY = ctx.MED_LIBRARY;
  windowObj.ALTO_CUSTO_MEDS = ctx.ALTO_CUSTO_MEDS;

  // Carrega LotePro real (expõe window.LotePro sem precisar de DOM do textarea)
  vm.runInContext(loteProSrc, ctx);

  // Carrega getMedType, calcPoso, ultimateExpandMed, validateLoteLine e App.handleSave canônico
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

  // Replica o hook de validação do lote-pro sobre o validateLoteLine base
  const baseValidate = app.validateLoteLine;
  app.validateLoteLine = function (line) {
    let text = String(line || '').replace(/^[\s\-•*]+/, '').replace(/[.;]+$/, '').trim();
    if (!text) return { valid: true, type: 'EMPTY' };
    const origRes = baseValidate.call(app, line);
    if (origRes && origRes.valid) return origRes;
    const normInfo = windowObj.LotePro.normalizeFullLine(text);
    let normRes = null;
    if (normInfo && normInfo.normalized) {
      normRes = baseValidate.call(app, normInfo.normalized);
      if (normRes && normRes.valid) {
        normRes.normalizedText = normInfo.normalized;
        return normRes;
      }
    }
    const explicitFree = text.match(/^(.*?)(?:\s*[:—]\s*|\s+USO:\s*)(.+)$/i);
    if (explicitFree && /\S/.test(explicitFree[1]) && /\S/.test(explicitFree[2])) {
      return { valid: true, type: 'CUSTOM', normalizedText: normInfo ? normInfo.normalized : text };
    }
    return { valid: false, reason: (normRes && normRes.reason) || (origRes && origRes.reason) || 'Formato não reconhecido.' };
  };

  async function runBatch(rawText, opts = {}) {
    const alerts = [];
    const overdoseCalls = [];
    const fastInput = { value: rawText, dispatchEvent: noop };
    Object.assign(app, {
      items: [],
      editingIndex: -1,
      DOM: {
        patientInput: { value: opts.patient ?? 'PACIENTE QA', focus: noop },
        packType: { value: opts.packType ?? 'Uso contínuo' },
        packQty: { value: opts.packQty ?? '0' },
        modeFast: { checked: true },
        fastInput
      },
      addItem(med, poso, usage, data) { this.items.push({ med, poso, usage, data }); },
      resetInputs: noop,
      render: noop,
      showNotification(m, t) { alerts.push([t, m]); },
      async showOverdoseWarning(med, daily, max, ctx) {
        overdoseCalls.push({ med, daily, max, ctx });
        return opts.confirmOverdose !== false;
      }
    });
    await app.handleSave();
    return { items: app.items, alerts, overdoseCalls, remainingText: fastInput.value };
  }

  return { app, LotePro: windowObj.LotePro, storage, runBatch, loteProSrc };
}

test('Blindagem Lote #1: NUNCA inventa ou troca concentração em linhas sem concentração ou com erro de grafia', async () => {
  const { app, LotePro, runBatch } = createLoteHarness();

  // Sem concentração: não inventa concentração no resolveMedicationName
  const resNoConc = LotePro.resolveMedicationName('CLONAZEPAM');
  assert.equal(resNoConc.resolved, 'CLONAZEPAM', 'Não deve inventar 0,5 MG ou 2 MG silenciosamente');

  // Validador bloqueia linha estruturada sem concentração com mensagem explícita
  const vNoConc = app.validateLoteLine('CLONAZEPAM 0 0 1');
  assert.equal(vNoConc.valid, false);
  assert.match(vNoConc.reason, /concentra/i);

  const bNoConc = await runBatch('CLONAZEPAM 0 0 1');
  assert.equal(bNoConc.items.length, 0, 'handleSave deve bloquear item sem concentração');
  assert.equal(bNoConc.remainingText, 'CLONAZEPAM 0 0 1', 'Linha bloqueada permanece no editor');

  // Erro de grafia + concentração explícita: corrige APENAS o nome e preserva 100% da concentração!
  assert.equal(LotePro.resolveMedicationName('QUETAPINA 100 MG').resolved, 'QUETIAPINA 100 MG');
  assert.equal(LotePro.resolveMedicationName('CLONAZEPMA 0,5 MG').resolved, 'CLONAZEPAM 0,5 MG');
  assert.equal(LotePro.resolveMedicationName('CARBAMAZEPNA 400 MG').resolved, 'CARBAMAZEPINA 400 MG');
  assert.equal(LotePro.resolveMedicationName('ESCITALO´RAM 10 MG').resolved, 'ESCITALOPRAM 10 MG');
  assert.equal(LotePro.resolveMedicationName("ESCITALO'RAM 10 MG").resolved, 'ESCITALOPRAM 10 MG');
  assert.equal(LotePro.resolveMedicationName('ESCITALO´RAN 10 MG').resolved, 'ESCITALOPRAM 10 MG');
  assert.equal(LotePro.resolveMedicationName('CITALO´RAM 20 MG').resolved, 'CITALOPRAM 20 MG');

  // Proteção LASA: nunca confunde pares de risco
  assert.notEqual(LotePro.resolveMedicationName('CLOZAPIN 100 MG').resolved, 'CLONAZEPAM 100 MG');
  assert.equal(LotePro.resolveMedicationName('CLOZAPIN 100 MG').resolved, 'CLOZAPINA 100 MG');

  // Exceções legítimas sem concentração continuam aceitas
  assert.equal(app.validateLoteLine('COMPLEXO B 1-0-0').valid, true);
  const bComp = await runBatch('COMPLEXO B 1-0-0');
  assert.equal(bComp.items.length, 1);
  assert.match(bComp.items[0].poso, /pela manhã/i);
});

test('Blindagem Lote #2: checkOverdose cobre Lítio, Metilfenidato, Lisdexanfetamina, Gramas e evita falso positivo em gotas', async () => {
  const { runBatch } = createLoteHarness();

  // Verdadeiros positivos
  const litio = await runBatch('CARBONATO DE LÍTIO 300 MG 3-3-3', { confirmOverdose: false });
  assert.equal(litio.overdoseCalls.length, 1, 'Carbonato de Lítio 2700mg deve disparar superdosagem');
  assert.equal(litio.items.length, 0, 'Cancelar superdosagem não adiciona o item');
  assert.equal(litio.remainingText, 'CARBONATO DE LÍTIO 300 MG 3-3-3', 'Cancelar superdosagem preserva texto intacto no editor');

  const rita = await runBatch('RITALINA 10 MG 5-5-0', { confirmOverdose: false });
  assert.equal(rita.overdoseCalls.length, 1, 'Metilfenidato 100mg/dia (>80mg) deve disparar superdosagem');
  assert.equal(rita.overdoseCalls[0].med, 'METILFENIDATO');

  const venv = await runBatch('VENVANSE 50 MG 1-0-1', { confirmOverdose: false });
  assert.equal(venv.overdoseCalls.length, 1, 'Lisdexanfetamina 100mg/dia (>70mg) deve disparar superdosagem');

  const dipG = await runBatch('DIPIRONA 1 G 2-2-2', { confirmOverdose: false });
  assert.equal(dipG.overdoseCalls.length, 1, 'Dipirona 1G x 6 = 6000mg/dia (>4000mg) deve disparar superdosagem');

  // Zero falso positivo em gotas e líquidos MG/ML
  const clonaGts = await runBatch('CLONAZEPAM 2,5 MG/ML 20 GTS À NOITE');
  assert.equal(clonaGts.overdoseCalls.length, 0, '20 gotas de Clonazepam 2,5mg/mL = 2,5mg/dia (NÃO é 50mg!)');
  assert.equal(clonaGts.items.length, 1);

  const dipGts = await runBatch('DIPIRONA 500MG/ML 30 GTS ATÉ 6/6H SE DOR');
  assert.equal(dipGts.overdoseCalls.length, 0, '30 gotas 6/6h de Dipirona 500mg/mL = 3000mg/dia (<=4000mg)');
  assert.equal(dipGts.items.length, 1);

  const amoxMl = await runBatch('AMOXICILINA 250MG/5ML 5 ML DE 8/8 HORAS POR 10 DIAS');
  assert.equal(amoxMl.overdoseCalls.length, 0, 'Amoxicilina 250mg/5mL 5mL 8/8h = 750mg/dia');
  assert.equal(amoxMl.items.length, 1);

  const depot = await runBatch('HALOPERIDOL DECANOATO 50 MG/ML 1 AMP A CADA 30 DIAS');
  assert.equal(depot.overdoseCalls.length, 0);
  assert.equal(depot.items.length, 1);
});

test('Blindagem Lote #3: 100% dos exemplos do Manual Clínico e dos 7 Protocolos Clínicos validam e salvam sem erro', async () => {
  const { app, runBatch, loteProSrc } = createLoteHarness();

  // Extrai todos os data-code reais do Manual Clínico em lote-pro.js
  const codeMatches = [...loteProSrc.matchAll(/data-code="([^"]+)"/g)].map((m) => m[1].replace(/&#10;/g, '\n'));
  assert.ok(codeMatches.length >= 10, 'Deve extrair todos os exemplos clicáveis do Manual Clínico');

  for (const snippet of codeMatches) {
    const lines = snippet.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const ln of lines) {
      const v = app.validateLoteLine(ln);
      assert.equal(v.valid, true, `Exemplo do Manual falhou na validação: "${ln}" (${v.reason || ''})`);
    }
    const res = await runBatch(snippet);
    assert.equal(res.remainingText, '', `Exemplo do Manual teve linha rejeitada no handleSave: "${snippet}" -> restou "${res.remainingText}"`);
    assert.ok(res.items.length >= lines.length, `Exemplo do Manual não gerou todos os itens: "${snippet}"`);
  }

  // Confirmações pontuais dos 5 exemplos que antes falhavam
  const gtsNoite = await runBatch('CLONAZEPAM 2.5MG/ML 5 GTS À NOITE');
  assert.match(gtsNoite.items[0].poso, /05 gotas à noite/i);

  const gtsAte = await runBatch('DIPIRONA 500MG/ML 30 GTS ATÉ 6/6H SE DOR');
  assert.match(gtsAte.items[0].poso, /30 gotas até a cada 6\/6 horas, se dor/i);

  const predMl = await runBatch('PREDNISOLONA 3MG/ML 10 ML PELA MANHÃ POR 5 DIAS');
  assert.match(predMl.items[0].poso, /10 ml pela manhã, por durante 5 dias/i);

  const benze = await runBatch('BENZETACIL 1200000 UI 1 FRASCO IM DOSE ÚNICA');
  assert.equal(benze.items[0].med, 'BENZILPENICILINA BENZATINA 1200000 UI');
  assert.match(benze.items[0].poso, /intramuscular 01 frasco em dose única/i);

  const insul = await runBatch('INSULINA NPH 100 UI/ML 20 UI PELA MANHÃ SC');
  assert.match(insul.items[0].poso, /subcutânea 20 UI pela manhã/i);
});

test('Blindagem Lote #4: Dicionário unificado de marcas (DEPAKOTE != DEPAKENE, H. DEC -> DCB) e toggle respeitado', async () => {
  const { storage, runBatch } = createLoteHarness();

  const depakote = await runBatch('DEPAKOTE 500MG 1-0-1');
  assert.equal(depakote.items[0].med, 'DIVALPROATO DE SÓDIO 500 MG');

  const depakene = await runBatch('DEPAKENE 500MG 1-0-1');
  assert.equal(depakene.items[0].med, 'VALPROATO DE SÓDIO 500 MG');

  const fenergan = await runBatch('FENERGAN 25MG 0-0-1');
  assert.equal(fenergan.items[0].med, 'PROMETAZINA 25 MG');

  // Toggle desligado: preserva marca comercial, mas mantém expansão de abreviação H. DEC -> DCB oficial
  storage.set('cerebrum_lote_tradename_convert', 'false');
  const rivoKeep = await runBatch('RIVOTRIL 2MG 0-0-1');
  assert.equal(rivoKeep.items[0].med, 'RIVOTRIL 2 MG');

  const hdec = await runBatch('H. DEC 50MG/ML 1 AMP A CADA 30 DIAS');
  assert.equal(hdec.items[0].med, 'HALOPERIDOL DECANOATO 50 MG/ML');
  storage.delete('cerebrum_lote_tradename_convert');
});

test('Blindagem Lote #5: Formatar/normalizeFullLine, hífen estruturado, ponto-e-vírgula, OU minúsculo e embalagem limpa', async () => {
  const { app, LotePro, runBatch } = createLoteHarness();

  // Hífen entre remédio e posologia estruturada NÃO pode virar uso livre
  const hyp = await runBatch('RISPERIDONA 2 MG - 1 CP 12/12H');
  assert.equal(hyp.items.length, 1);
  assert.equal(hyp.items[0].data.freq, 12, 'Deve manter estrutura de intervalo 12/12h');
  assert.equal(hyp.items[0].data.isCustomPoso, undefined);

  // normalizeFullLine (usado pelo botão Formatar) preserva posologia e corrige grafia/marca
  assert.equal(LotePro.normalizeFullLine('rivotril 2mg 1-0-1').normalized, 'CLONAZEPAM 2 MG 01-00-01');
  assert.equal(LotePro.normalizeFullLine('quetapina 100mg 0-0-1').normalized, 'QUETIAPINA 100 MG 00-00-01');

  // "ou" em minúsculo funciona identicamente a "OU"
  const ouLower = await runBatch('dipirona 500mg 1 cp 6/6h se dor ou paracetamol 750mg 1 cp 8/8h');
  assert.equal(ouLower.items.length, 2);
  assert.ok(ouLower.items[0].data.ouGroupId && ouLower.items[0].data.ouGroupId === ouLower.items[1].data.ouGroupId);

  // Ponto-e-vírgula ";" na mesma linha: validação e salvamento 100% coerentes
  const vSemi = app.validateLoteLine('SERTRALINA 50MG 1-0-0; CLONAZEPAM 2MG 0-0-1');
  assert.equal(vSemi.valid, true);
  assert.equal(vSemi.multiCount, 2);
  const bSemi = await runBatch('SERTRALINA 50MG 1-0-0; CLONAZEPAM 2MG 0-0-1');
  assert.equal(bSemi.items.length, 2);

  // Embalagem oculta do Modo Padrão NÃO vaza para o Modo Lote e nunca grava "CONTÍNUO"
  const bUsage = await runBatch('SERTRALINA 50MG 1-0-0', { packType: 'Caixa(s)', packQty: '3' });
  assert.equal(bUsage.items[0].usage, 'Uso contínuo');
});

test('Blindagem Lote #6: Higienizador PEP preserva injetáveis, doses > 1, frações e condições SOS', async () => {
  const { app, LotePro, runBatch } = createLoteHarness();

  const pepRaw = [
    '1. HALDOL DECANOATO 50MG/ML - APLICAR 1 AMPOLA IM A CADA 30 DIAS',
    '2. CLONAZEPAM 2MG COMPRIMIDO - VIA ORAL - TOMAR 2 COMPRIMIDOS À NOITE',
    '3. RISPERIDONA 3MG COMPRIMIDO REVESTIDO - USO CONTÍNUO - TOMAR 1/2 COMPRIMIDO DE 12/12 HORAS',
    '4. DIPIRONA 500MG/ML - TOMAR 30 GOTAS À NOITE SE DOR'
  ].join('\n');

  const cleaned = LotePro.sanitizePepPrescription(pepRaw);
  assert.match(cleaned, /AMPOLA/, 'Higienizador PEP jamais pode remover AMPOLA de injetáveis');

  const lines = cleaned.split('\n');
  assert.equal(lines.length, 4);
  for (const l of lines) {
    const v = app.validateLoteLine(l);
    assert.equal(v.valid, true, `Linha higienizada do PEP deve validar: "${l}" (${v.reason || ''})`);
  }

  const saved = await runBatch(cleaned);
  assert.equal(saved.items.length, 4);
  assert.equal(saved.remainingText, '');
  assert.match(saved.items[0].poso, /01 ampola a cada 30 dias/i);
  assert.match(saved.items[1].poso, /02 comprimidos à noite/i);
  assert.match(saved.items[2].poso, /1\/2 comprimido a cada 12\/12 horas/i);
  assert.match(saved.items[3].poso, /30 gotas à noite, se dor/i);
});

test('Blindagem Lote #7: Lote misto salva apenas válidas e preserva linhas rejeitadas sem perder nada', async () => {
  const { runBatch } = createLoteHarness();

  const mixed = [
    'SERTRALINA 50MG 1-0-0',
    'CLONAZEPAM 0-0-1',
    'DIPIRONA 500MG 1 CP 8/12H',
    'OLANZAPINA 5MG 0-0-1'
  ].join('\n');

  const res = await runBatch(mixed);
  assert.equal(res.items.length, 2, 'Deve adicionar exatamente as 2 linhas válidas');
  assert.equal(res.remainingText, 'CLONAZEPAM 0-0-1\nDIPIRONA 500MG 1 CP 8/12H', 'Deve manter exatamente as 2 linhas rejeitadas');
  assert.ok(!res.alerts.some(([t]) => t === 'success'), 'Não deve emitir toast verde de sucesso quando há linhas rejeitadas');
});

test('Blindagem Sobredosagem #8: contexto clínico (apresentação + memória) e proteção contra sobrescrita tardia', async () => {
  const { app, runBatch } = createLoteHarness();

  assert.equal(app.__canonicalSaveInstalled, true, 'App.__canonicalSaveInstalled deve permanecer ativo');
  assert.equal(app.handleSave._isCanonicalSave, true, 'App.handleSave._isCanonicalSave deve permanecer ativo');

  const amber = await runBatch('CLONAZEPAM 2MG 4-4-4', { confirmOverdose: false });
  assert.equal(amber.items.length, 0);
  assert.equal(amber.overdoseCalls.length, 1);
  assert.equal(amber.overdoseCalls[0].med, 'CLONAZEPAM');
  assert.equal(amber.overdoseCalls[0].daily, 24);
  assert.equal(amber.overdoseCalls[0].max, 20);
  assert.equal(amber.overdoseCalls[0].ctx.presentation, '2 mg');
  assert.equal(amber.overdoseCalls[0].ctx.calcSummary, '12 comp. × 2 mg/dia (4-4-4)');

  const critical = await runBatch('CLONAZEPAM 2MG 10-5-10', { confirmOverdose: false });
  assert.equal(critical.items.length, 0);
  assert.equal(critical.overdoseCalls.length, 1);
  assert.equal(critical.overdoseCalls[0].daily, 50);
  assert.equal(critical.overdoseCalls[0].max, 20);
  assert.equal(critical.overdoseCalls[0].ctx.presentation, '2 mg');
  assert.equal(critical.overdoseCalls[0].ctx.calcSummary, '25 comp. × 2 mg/dia (10-5-10)');

  // Verifica contrato estático de segurança da UI do alerta (severidade dinâmica, foco em Revisar dose, auditoria e wrappers)
  const scriptSrc = readSrc('src/scripts/script.js');
  const cssSrc = readSrc('src/styles/overdose-alert-pro.css');
  const auditSrc = readSrc('src/scripts/audit-logger.js');
  const dtSrc = readSrc('src/scripts/design-theory-refine.js');
  const rxSrc = readSrc('src/scripts/rx-top-edit.js');

  assert.match(scriptSrc, /data-severity="\$\{severity\}"/);
  assert.match(scriptSrc, /id="btn-od-cancel"[^>]*autofocus/);
  assert.match(scriptSrc, /confirmou_sobredosagem/);
  assert.match(auditSrc, /'confirmou_sobredosagem'/);
  assert.match(cssSrc, /\[data-severity="warning"\]/);
  assert.match(cssSrc, /\[data-severity="critical"\]/);
  assert.match(cssSrc, /backdrop-filter:\s*blur\(24px\)\s*saturate\(160%\)/);
  assert.match(dtSrc, /if \(rawSave\._isCanonicalSave\) wrappedSave\._isCanonicalSave = true/);
  assert.match(rxSrc, /if \(prevSave\._isCanonicalSave\) wrappedSave\._isCanonicalSave = true/);
});
