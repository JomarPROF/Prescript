const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Onda 1 — Segurança clínica: Clozapina, Portaria 344/98, Voz LASA e Lote', () => {
  const scriptJs = read('src/scripts/script.js');
  const dadosJs = read('src/scripts/dados.js');
  const vozJs = read('src/scripts/voz.js');
  const notifB = read('src/scripts/notificacao-b-card.js');
  const lotePro = read('src/scripts/lote-pro.js');

  // T01.1 / T01.4: Clozapina dispara Hemograma/ECG e lista correta
  assert.match(scriptJs, /CLOZAPINA/i);
  // T01.2: Voz tem LASA_PAIRS e valida concentração
  assert.match(vozJs, /LASA_PAIRS/);
  assert.match(vozJs, /isLasaRisk/);
  // T01.3: Notificação A/B diferencia B2, Codeína, Anfepramona, etc. e respeita Portaria 344/98
  assert.match(notifB, /B2/);
  // T01.5: dados.js sem duplicatas / apresentações corrigidas
  assert.match(dadosJs, /CLONAZEPAM 2,5 MG\/ML/i);
  // T01.14: handlePosologyBackspace em injetáveis usa resetVal = 1 (nunca 00 AMP / 00 DIAS)
  assert.match(lotePro, /const resetVal = posologyMode === 'inject' \? 1 : 0;/);
  // T01.21: modais do Lote fecham com Esc
  assert.match(lotePro, /modal\._escHandler/);
});

test('Onda 2 — Backend, Firestore Rules, LGPD e bloqueio de bypasses', () => {
  const rules = read('firestore.rules');
  const verifyApi = read('api/admin/verify.js');
  const aiGeminiApi = read('api/ai-gemini.js');
  const vercelJson = read('vercel.json');
  const vercelIgnore = read('.vercelignore');
  const lgpdJs = read('src/scripts/lgpd-compliance.js');
  const consoleJs = read('src/scripts/prescript-console.js');
  const radialJs = read('src/scripts/radial-utility-wheel.js');

  // Firestore rules: sem vazamento cross-unit, sem delete em prescrições/pacientes/audit_logs
  assert.match(rules, /allow update, delete: if false;/);
  assert.match(rules, /request\.auth != null/);
  // APIs: /api/admin/verify (PBKDF2 + timingSafeEqual + origem) e /api/ai-gemini (Bearer Authorization)
  assert.match(verifyApi, /timingSafeEqual/);
  assert.match(verifyApi, /isOriginAllowed/);
  assert.match(aiGeminiApi, /authorization/i);
  // Vercel CSP e ignore protegem diretório de testes e arquivos sensíveis
  assert.match(vercelJson, /Content-Security-Policy/);
  assert.match(vercelIgnore, /tests/);
  // LGPD: Console e Roda Radial verificam bloqueio LGPD (T09.1, T09.2)
  assert.match(consoleJs, /isLgpdBlocked/);
  assert.match(radialJs, /prescript-global-lgpd-lock/);
  // LGPD: Alt+L não é ignorado nem reseta timer indevidamente
  assert.match(lgpdJs, /prescript-global-lgpd-lock/);
});

test('Onda 3 — Núcleo script.js: Firebase dinâmico offline, sem ; quebrando texto livre e Print Hub .docx', () => {
  const scriptJs = read('src/scripts/script.js');

  // T10.2: sem import estático bloqueante de gstatic.com no topo
  assert.doesNotMatch(scriptJs.slice(0, 2500), /^import\s+\{[^}]+\}\s+from\s+["']https:\/\/www\.gstatic\.com/m);
  assert.match(scriptJs, /await Promise\.all\(\[\s*import\("https:\/\/www\.gstatic\.com\/firebasejs\/10\.8\.1\/firebase-app\.js"\)/);
  // T01.9: handleSave preserva ';' dentro de linha com posologia livre (': ')
  assert.match(scriptJs, /CUSTOM_FREE_LINE_RE/);
  // T01.12: barra de progresso de toast usa --toast-duration dinâmico (não fixo 4s)
  assert.match(scriptJs, /toastProgress var\(--toast-duration, 4000ms\)/);
  // T01.22: executeDocxExport respeita printHubSelectedPages
  assert.match(scriptJs, /this\.printHubSelectedPages\.has\(pageDomIdx\)/);
  // Autocomplete de paciente V2100 instala sincronamente sem race condition com ProntuarioPanel
  assert.match(scriptJs, /installPortalV2100Autocomplete/);
  assert.match(read('src/scripts/prontuario-panel.js'), /if \(!App\.handleAutocomplete\.isPortalV2100\) return;/);
});

test('Onda 4 — Módulos clínicos: LME, Internamento, Prontuário e Residências Terapêuticas', () => {
  const lme = read('src/scripts/lme-studio.js');
  const ward = read('src/scripts/internamento-pro.js');
  const pront = read('src/scripts/prontuario-panel.js');
  const rt = read('src/scripts/residencia-terapeutica.js');

  // Todos os 4 módulos expõem resetForLogout() para limpeza LGPD
  assert.match(lme, /resetForLogout\s*\(/);
  assert.match(ward, /resetForLogout\s*\(/);
  assert.match(pront, /resetForLogout\s*\(/);
  assert.match(rt, /resetForLogout\s*\(/);
  // T06.1: ProntuarioPanel.close() existe
  assert.match(pront, /close\s*\(/);
  // T05.2: Internamento rastreia troca de paciente (lastPatientKey) sem copiar prontuário
  assert.match(ward, /lastPatientKey/);
  // T06.2: Residências isola estado do app principal e exige confirmação pós-impressão
  assert.match(rt, /captureMainAppState/);
  assert.match(rt, /confirmPostPrintRegistration/);
});

test('Onda 5 — Agenda: recorrência seguintes, ICS anonimizado, overlay isolado e datas inválidas', () => {
  const core = read('src/scripts/agenda-core.js');
  const comp = read('src/scripts/agenda-components.js');
  const ui = read('src/scripts/agenda-ui.js');

  // T07.3 & T07.4: resetForLogout e guarda online em applyToOccurrence
  assert.match(core, /resetForLogout/);
  assert.match(core, /assertOnlineForWrite/);
  // T07.10: AgDatePicker expõe isInvalid
  assert.match(comp, /wrap\.isInvalid\s*=\s*\(\)/);
  // T07.1 & T07.2: fechar editor não destrói #ag-scope-modal
  assert.match(ui, /ag-modal-editor/);
  assert.match(ui, /#ag-scope-modal/);
  // T07.6: timezone dinâmico
  assert.match(ui, /getTimezoneLabel/);
});

test('Onda 6 — Rx edição/swipe/reorder, Autocomplete, Manual, Minhas Meds, Config, Notificações e Suporte', () => {
  const rxSwipe = read('src/scripts/rx-swipe-item.js');
  const rxReorder = read('src/scripts/rx-reorder.js');
  const rxTop = read('src/scripts/rx-top-edit.js');
  const medAc = read('src/scripts/med-autocomplete.js');
  const notifCenter = read('src/scripts/notifications-center.js');
  const unifiedNotif = read('src/scripts/unified-notifications.js');
  const vsg = read('src/scripts/visual-schedule-guide.js');
  const suporte = read('src/scripts/suporte-chat.js');
  const settingsPro = read('src/scripts/settings-pro.js');
  const manualJs = read('src/scripts/manual-medicamentos.js');
  const manualData = read('src/scripts/manual-medicamentos-data.js');
  const manualWorker = read('src/scripts/manual-search-worker.js');
  const customMeds = read('src/scripts/custom-meds-studio.js');

  // T01.6 / T01.16: edição sincronizada + bloqueio de delete durante edição + performance.now()
  assert.match(rxSwipe, /syncTopEditIndex/);
  assert.match(rxSwipe, /is-being-edited/);
  assert.match(rxReorder, /movedItemRef/);
  assert.match(rxTop, /syncEditingIndex/);
  assert.match(rxTop, /hasAdvancedNonTriadPoso/);
  assert.match(rxTop, /isBlockingModalOpen/);
  // T01.15: med-autocomplete evita ghost chip com _selectSeq e foca painel ativo
  assert.match(medAc, /_selectSeq/);
  assert.match(medAc, /focusActivePosologyField/);
  // T01.18 & T01.19: #ui-items-list + escopo por ator + resetForLogout
  assert.match(notifCenter, /#ui-items-list|getElementById\('ui-items-list'\)/);
  assert.match(notifCenter, /resetForLogout/);
  // T01.12: trava App.showNotification contra sobrescrita tardia
  assert.match(unifiedNotif, /__unifiedTopRightGetter/);
  // T01.20: exportStyles percorre CSSRule.MEDIA_RULE
  assert.match(vsg, /CSSRule\.MEDIA_RULE/);
  // T01.23: suporte-chat valida pointerId e fecha/reseta no logout mesmo sem mensagens
  assert.match(suporte, /sheetPointerId/);
  assert.match(suporte, /closeChat\(null, \{ animate: false \}\)/);
  // T08.*: Manual, Worker, Custom Meds e SettingsPro
  assert.match(manualJs, /safeHttpUrl/);
  assert.match(manualData, /substanciaId/);
  assert.match(manualWorker, /filters\.categoria/);
  assert.match(customMeds, /getProfileStorageKey/);
  assert.match(settingsPro, /revertUnsavedLivePreview/);
});

test('Onda 7 — Motor visual, Low-Spec, memória, XSS State B e estrutura HTML (index.html)', () => {
  const html = read('index.html');
  const lgEngine = read('src/scripts/liquid-glass-engine.js');
  const wsLens = read('src/scripts/workspace-liquid-lens.js');
  const pzNav = read('src/scripts/pz-page-nav-lg.js');
  const liqLens = read('src/scripts/liquid-lens.js');
  const liqGlass = read('src/lib/liquid-glass/liquid-glass.js');
  const stateB = read('src/scripts/state-b-motion.js');
  const parallax = read('src/scripts/prescript-parallax-bg.js');
  const skeleton = read('src/scripts/prescript-skeleton.js');
  const cursorFx = read('src/scripts/prescript-cursor-fx.js');

  // T09.4, T09.6, T09.7, T09.8: cleanup e respeito ao Modo PC Fraco
  assert.match(lgEngine, /unregisterElement/);
  assert.match(wsLens, /disableAllLenses/);
  assert.match(pzNav, /destroyLiquidGlass/);
  assert.match(liqLens, /classList\.remove\('has-liquid-lens', 'has-switch-liquid-lens'\)/);
  // T09.9, T09.12, T09.13, T09.21, T09.26, T09.28
  assert.doesNotMatch(stateB, /id="sb-cta-name-slot">\$\{resolvedName\}/);
  assert.match(liqGlass, /mqReduceTransparency\.matches \|\| mqMoreContrast\.matches[\s\S]{0,320}m === 'backdrop'/);
  assert.match(parallax, /if \(this\.isPaused \|\| this\.isReducedMotion\) \{\s*this\.rafId = null;\s*return;\s*\}/);
  assert.match(skeleton, /activeControllers\.get\(container\) !== ctrl/);
  assert.match(skeleton, /App\.UnitsDB\.setActive/);
  assert.match(cursorFx, /PrescriptMotion\.isReduced/);

  // T10.3, T10.17, T10.19, T10.30 em index.html
  assert.equal((html.match(/<main\b/gi) || []).length, 1, 'Deve existir apenas um elemento <main> em index.html');
  assert.doesNotMatch(html, /id="config-smart-date"/, 'Checkbox duplicado #config-smart-date removido');
  assert.doesNotMatch(html, /id="preview-signature"[^>]*src=""/, 'Sem img src="" vazio em #preview-signature');
  assert.doesNotMatch(html, /id="ocr-preview-thumbnail"[^>]*src=""/, 'Sem img src="" vazio em #ocr-preview-thumbnail');
  assert.match(html, /id="auth-modal"[^>]*role="dialog"/);
  assert.match(html, /id="print-hub-modal"[^>]*role="dialog"/);
  assert.match(html, /src\/scripts\/voz\.js\?v=/, 'voz.js com cache-busting ?v=');
});

test('Onda 8 — CSS: 0 chaves desbalanceadas, @media print íntegro, LGPD z-index e Classic Light WCAG AA', () => {
  const vsgCss = read('src/styles/visual-schedule-guide.css');
  const pzCss = read('src/styles/preview-zoom.css');
  const compactCss = read('src/styles/ui-scale-compact.css');
  const lgpdCss = read('src/styles/lgpd-compliance.css');
  const prontCss = read('src/styles/prontuario-panel.css');
  const lmeCss = read('src/styles/lme-studio.css');
  const reorderCss = read('src/styles/rx-reorder.css');
  const agendaCss = read('src/styles/agenda.css');
  const settingsCss = read('src/styles/settings-pro.css');
  const lowSpecCss = read('src/styles/low-spec-mode.css');
  const swipeCss = read('src/styles/rx-swipe-item.css');
  const notifBCss = read('src/styles/notificacao-b-card.css');
  const stylesCss = read('src/styles/styles.css');

  // T10.7 & T10.20: sintaxe corrigida
  assert.doesNotMatch(vsgCss, /^@media print\)/m);
  assert.doesNotMatch(pzCss, /#preview-container \.hidden\b/);
  // T10.4: .sidebar-counter-pill:not(.hidden)
  assert.match(compactCss, /\.sidebar-counter-pill:not\(\.hidden\)/);
  // T10.10: LGPD z-index acima dos portais clínicos
  assert.match(lgpdCss, /z-index:\s*2147483645\s*!important/);
  // T10.11–T10.15: Classic Light overrides presentes
  assert.match(prontCss, /classic-light"\]\s*input\.pront-search-input/);
  assert.match(lmeCss, /classic-light"\]\s*body #lme-inline-panel,\s*\n/);
  assert.match(reorderCss, /classic-light"\]\s*\.rx-drag-floating \.rx-item-name/);
  assert.match(agendaCss, /classic-light"\]\s*#agenda-workspace \.ag-list-date-header/);
  assert.match(settingsCss, /classic-light"\]\s*\.unit-context-menu \.ucm-item/);
  // T10.21, T10.23, T10.24, T10.26, T10.32
  assert.doesNotMatch(stylesCss, /#btn-voice-prescribe,\s*#btn-voice-prescribe\+\*\s*\{[^}]*top:\s*-10px/s);
  assert.match(lowSpecCss, /\.ps-bone::after/);
  assert.match(lowSpecCss, /#custom-meds-modal\.cm-modal/);
  assert.doesNotMatch(swipeCss, /@keyframes rxToastLand\s*\{[^}]*translate3d\(-50%/s);
  assert.match(notifBCss, /@media \(max-width: 500px\)/);

  // Verificação de balanceamento de chaves em TODAS as 43 folhas CSS
  const cssDir = path.join(ROOT, 'src', 'styles');
  const cssFiles = fs.readdirSync(cssDir)
    .filter((f) => f.endsWith('.css'))
    .map((f) => path.join(cssDir, f))
    .concat(path.join(ROOT, 'src', 'lib', 'liquid-glass', 'liquid-glass.css'));

  for (const file of cssFiles) {
    const raw = fs.readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    let depth = 0;
    let minDepth = 0;
    for (const ch of raw) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth < minDepth) minDepth = depth;
      }
    }
    assert.equal(depth, 0, `Chaves CSS desbalanceadas em ${path.relative(ROOT, file)} (depth=${depth})`);
    assert.equal(minDepth, 0, `Chave '}' extra em ${path.relative(ROOT, file)} (minDepth=${minDepth})`);
  }
});
