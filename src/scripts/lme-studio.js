/* ==========================================================================
   ALTO CUSTO & LME — PAINEL INTEGRADO NA COLUNA PRINCIPAL (lme-studio.js)
   Funciona de forma idêntica ao Internamento: ao clicar em "Alto-Custo" no
   menu lateral, o painel principal alterna para o formulário simplificado em
   3 passos e o pré-visualizador à direita exibe em tempo real o Laudo LME
   oficial do SUS (e a Receita de 6 meses) com nitidez vetorial e impressão
   direta. Preserva 100% da lógica clínica (App.lmeData, App.render,
   App.renderSixMonthRecipe, ALTO_CUSTO_MEDS, CIDS_VALIDOS).
   ========================================================================== */
(function () {
  'use strict';

  const LS_DRAFT = 'prescript_lme_draft_v1';
  const LS_CID_RECENT = 'prescript_lme_cid_recent_v1';
  const LS_CID_FAVS = 'prescript_lme_cid_favs_v1';
  const LS_TEMPLATES = 'prescript_lme_templates_v1';
  const LS_HISTORY = 'prescript_lme_patient_history_v1';
  const LS_LME_RECORDS = 'prescript_lme_records_v1';
  const LS_PATIENT_CIDS = 'prescript_lme_patient_cids_v1';

  /* ---------------- Conjunto único de ícones SVG Lucide ---------------- */
  const ICONS = {
    doc: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/></svg>`,
    close: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    check: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    checkCircle: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    alert: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    warnTriangle: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    save: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    link: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
    pill: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`,
    search: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    plus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    minus: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    edit: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
    trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
    copy: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    chevronDown: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`,
    star: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    starFilled: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
    bookmark: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
    history: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>`,
    printer: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
    repeat: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
    sunrise: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v4"/><path d="m4.93 10.93 2.83 2.83"/><path d="M2 18h20"/><path d="m19.07 10.93-2.83 2.83"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>`,
    sun: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
    moon: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
    user: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    rotateCcw: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
    calendar: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    fraction: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 9 9h-9Z" fill="currentColor" fill-opacity="0.28"/></svg>`
  };

  /* ---------------- Justificativa Clínica Automática Associada ao CID-10 ---------------- */
  function buildAnamneseForCid(cidCode, cidDesc, medsText) {
    const code = String(cidCode || '').trim().toUpperCase();
    const desc = String(cidDesc || '').trim();
    const meds = medsText && medsText !== '(medicação solicitada)'
      ? medsText
      : 'medicação solicitada';

    const byExact = {
      'F20.0': `Paciente com diagnóstico de Esquizofrenia paranoide (${code}), com histórico de sintomas psicóticos positivos (delírios persecutórios e alucinações auditivas) e prejuízo funcional. Mantém estabilidade clínica e boa tolerabilidade em uso contínuo de ${meds}, necessitando continuidade terapêutica pelo CEAF.`,
      'F20.1': `Paciente com diagnóstico de Esquizofrenia hebefrênica (${code}), cursando historicamente com desorganização do pensamento, alterações afetivas e comprometimento funcional. Apresenta controle sintomático satisfatório com ${meds}, com indicação de manutenção contínua.`,
      'F20.2': `Paciente com diagnóstico de Esquizofrenia catatônica (${code}), com histórico de sintomas psicóticos e alterações psicomotoras significativas. Mantém quadro estabilizado em uso regular de ${meds}, sendo indispensável a continuidade do tratamento.`,
      'F20.3': `Paciente com diagnóstico de Esquizofrenia indiferenciada (${code}), apresentando sintomas psicóticos persistentes sem predomínio de subtipo específico. Mantém boa resposta clínica e prevenção de recaídas com ${meds}.`,
      'F20.4': `Paciente com diagnóstico de Depressão pós-esquizofrênica (${code}), cursando com sintomas depressivos residuais após episódio esquizofrênico. Mantém acompanhamento regular e estabilidade com ${meds}.`,
      'F20.5': `Paciente com diagnóstico de Esquizofrenia residual (${code}), com predomínio de sintomas negativos crônicos e necessidade de prevenção de reagudização psicótica. Mantém estabilidade funcional com ${meds}.`,
      'F20.6': `Paciente com diagnóstico de Esquizofrenia simples (${code}), cursando com declínio funcional progressivo e sintomas negativos. Mantém seguimento regular e estabilidade clínica com ${meds}.`,
      'F31.0': `Paciente portador de Transtorno Afetivo Bipolar, episódio hipomaníaco (${code}), com histórico de elevação do humor, redução da necessidade de sono e instabilidade afetiva. Mantém eutimia e prevenção de viradas com ${meds}.`,
      'F31.1': `Paciente portador de Transtorno Afetivo Bipolar, episódio maníaco sem sintomas psicóticos (${code}), com histórico de agitação psicomotora, taquipsiquismo e risco de descompensação. Mantém estabilidade do humor com ${meds}.`,
      'F31.2': `Paciente portador de Transtorno Afetivo Bipolar, episódio maníaco com sintomas psicóticos (${code}), com histórico de episódios maníacos graves acompanhados de delírios/alucinações. Mantém eutimia e controle sintomático com ${meds}.`,
      'F31.3': `Paciente portador de Transtorno Afetivo Bipolar, episódio depressivo leve ou moderado (${code}), com histórico de oscilações afetivas e risco de recorrência. Apresenta boa resposta clínica e prevenção de recaídas com ${meds}.`,
      'F31.4': `Paciente portador de Transtorno Afetivo Bipolar, episódio depressivo grave sem sintomas psicóticos (${code}), com importante comprometimento funcional e risco de descompensação. Mantém estabilização do humor e melhora clínica com ${meds}.`,
      'F31.5': `Paciente portador de Transtorno Afetivo Bipolar, episódio depressivo grave com sintomas psicóticos (${code}), apresentando histórico de depressão bipolar grave associada a sintomas psicóticos. Mantém remissão e estabilidade com ${meds}.`,
      'F31.6': `Paciente portador de Transtorno Afetivo Bipolar, episódio misto (${code}), cursando com sintomas maníacos e depressivos simultâneos e elevada labilidade afetiva. Mantém controle clínico e prevenção de recaídas com ${meds}.`,
      'F25.0': `Paciente com diagnóstico de Transtorno Esquizoafetivo do tipo maníaco (${code}), apresentando sintomas psicóticos associados a episódios de exaltação do humor. Mantém estabilidade clínica e boa adesão com ${meds}.`,
      'F25.1': `Paciente com diagnóstico de Transtorno Esquizoafetivo do tipo depressivo (${code}), cursando com sintomas psicóticos concomitantes a episódios depressivos recorrentes. Apresenta controle sintomático sustentado com ${meds}.`,
      'F25.2': `Paciente com diagnóstico de Transtorno Esquizoafetivo do tipo misto (${code}), com manifestações psicóticas associadas a oscilações afetivas mistas. Mantém boa resposta terapêutica e estabilidade com ${meds}.`,
      'F32.2': `Paciente com Episódio Depressivo Grave sem sintomas psicóticos (${code}), cursando com humor deprimido intenso, anedonia e prejuízo funcional importante, com resposta insuficiente a esquemas iniciais. Mantém melhora clínica com ${meds}.`,
      'F32.3': `Paciente com Episódio Depressivo Grave com sintomas psicóticos (${code}), cursando com sintomas depressivos graves associados a alterações sensoperceptivas/delirantes. Apresenta estabilização e boa resposta com ${meds}.`,
      'F33.2': `Paciente com Transtorno Depressivo Recorrente, episódio grave sem sintomas psicóticos (${code}), com histórico de múltiplos episódios e resposta parcial a terapias convencionais. Mantém controle sintomático com ${meds}.`,
      'F33.3': `Paciente com Transtorno Depressivo Recorrente, episódio grave com sintomas psicóticos (${code}), apresentando recorrência de quadros depressivos graves com sintomas psicóticos. Mantém estabilidade clínica com ${meds}.`,
      'F41.0': `Paciente com Transtorno de Pânico (${code}), apresentando crises recorrentes de ansiedade paroxística intensa e prejuízo funcional significativo. Apresenta controle das crises e boa tolerabilidade com ${meds}.`,
      'F41.1': `Paciente com Transtorno de Ansiedade Generalizada (${code}), com ansiedade persistente, sintomas somáticos e impacto funcional relevante refratário a medidas iniciais. Mantém estabilidade clínica com ${meds}.`,
      'F42.0': `Paciente com Transtorno Obsessivo-Compulsivo (${code}), cursando com pensamentos obsessivos e rituais compulsivos persistentes com prejuízo funcional. Apresenta redução sintomática significativa com ${meds}.`,
      'F90.0': `Paciente com diagnóstico de Transtorno de Déficit de Atenção e Hiperatividade (${code}), apresentando desatenção persistente, impulsividade e prejuízo funcional relevante. Mantém resposta terapêutica favorável com ${meds}.`,
      'G40.0': `Paciente com diagnóstico de Epilepsia (${code}), com histórico de crises convulsivas e necessidade de terapia anticonvulsivante contínua conforme PCDT. Mantém controle das crises com ${meds}.`,
      'G20': `Paciente com diagnóstico de Doença de Parkinson (${code}), apresentando sintomas motores parkinsonianos (bradicinesia, rigidez e tremor) com necessidade de controle contínuo. Mantém melhora funcional com ${meds}.`,
      'G30.0': `Paciente com diagnóstico de Doença de Alzheimer de início precoce (${code}), apresentando declínio cognitivo progressivo documentado e indicação de terapia anticolinesterásica conforme PCDT. Mantém uso contínuo de ${meds}.`,
      'G30.1': `Paciente com diagnóstico de Doença de Alzheimer de início tardio (${code}), apresentando comprometimento cognitivo progressivo e perda funcional, com indicação de tratamento contínuo conforme PCDT com ${meds}.`
    };

    if (byExact[code]) return byExact[code];
    if (code.startsWith('F20')) {
      return `Paciente com diagnóstico de ${desc || 'Esquizofrenia'} (${code}), com histórico de sintomas psicóticos e necessidade de acompanhamento especializado. Mantém estabilidade clínica e boa tolerabilidade com ${meds}.`;
    }
    if (code.startsWith('F31')) {
      return `Paciente portador de ${desc || 'Transtorno Afetivo Bipolar'} (${code}), com histórico de oscilações de humor e risco de descompensação. Mantém eutimia e prevenção de recaídas com ${meds}.`;
    }
    if (code.startsWith('F25')) {
      return `Paciente com ${desc || 'Transtorno Esquizoafetivo'} (${code}), apresentando sintomas psicóticos associados a alterações afetivas. Mantém controle clínico satisfatório com ${meds}.`;
    }
    if (code.startsWith('G30')) {
      return `Paciente com diagnóstico de ${desc || 'Doença de Alzheimer'} (${code}), com declínio cognitivo progressivo e indicação terapêutica conforme PCDT. Mantém uso contínuo de ${meds}.`;
    }
    if (code.startsWith('G40')) {
      return `Paciente com diagnóstico de ${desc || 'Epilepsia'} (${code}), em acompanhamento regular para controle de crises epilépticas conforme PCDT. Mantém boa resposta clínica com ${meds}.`;
    }
    return `Paciente em acompanhamento regular com diagnóstico de ${desc || code} (${code}), apresentando indicação clínica fundamentada conforme PCDT para manutenção contínua de ${meds}.`;
  }

  /* ---------------- Utilitários de Formatação & Validação ---------------- */
  function escapeHtml(str) {
    if (window.PrescriptSanitize && typeof window.PrescriptSanitize.escapeHtml === 'function') {
      return window.PrescriptSanitize.escapeHtml(str);
    }
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/`/g, '&#96;');
  }

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function formatCNS(raw) {
    const d = String(raw || '').replace(/\D/g, '').slice(0, 15);
    if (d.length <= 3) return d;
    if (d.length <= 7) return `${d.slice(0, 3)} ${d.slice(3)}`;
    if (d.length <= 11) return `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7)}`;
    return `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7, 11)} ${d.slice(11)}`;
  }

  function validateCNS(raw) {
    const cns = String(raw || '').replace(/\D/g, '');
    if (cns.length === 0) return { state: 'empty', msg: '' };
    if (cns.length < 15) return { state: 'incomplete', msg: `Faltam ${15 - cns.length} dígitos.` };
    if (/^(\d)\1{14}$/.test(cns)) return { state: 'invalid', msg: 'CNS inválido.' };

    const first = cns[0];
    if (first === '1' || first === '2') {
      const pis = cns.substring(0, 11);
      let sum = 0;
      for (let i = 0; i < 11; i++) sum += parseInt(pis[i], 10) * (15 - i);
      let dv = 11 - (sum % 11);
      if (dv === 11) dv = 0;
      let expected;
      if (dv === 10) {
        sum += 2;
        dv = 11 - (sum % 11);
        expected = pis + '001' + dv;
      } else {
        expected = pis + '000' + dv;
      }
      return expected === cns
        ? { state: 'valid', msg: 'CNS válido' }
        : { state: 'invalid', msg: 'Dígito verificador inválido.' };
    }

    if (first === '7' || first === '8' || first === '9') {
      let sum = 0;
      for (let i = 0; i < 15; i++) sum += parseInt(cns[i], 10) * (15 - i);
      return sum % 11 === 0
        ? { state: 'valid', msg: 'CNS válido' }
        : { state: 'invalid', msg: 'Dígito verificador inválido.' };
    }

    return { state: 'invalid', msg: 'Deve iniciar com 1, 2, 7, 8 ou 9.' };
  }

  function formatPhone(raw) {
    const d = String(raw || '').replace(/\D/g, '').slice(0, 11);
    if (d.length === 0) return '';
    if (d.length <= 2) return `(${d}`;
    if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }

  function parseMedParts(fullName) {
    const raw = String(fullName || '').trim();
    const match = raw.match(/^(.*?)\s+(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG|MCG|G|ML|UI|%|AMP))$/i);
    const toTitle = (s) => s.toLowerCase().replace(/(^|\s|[-/])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
    if (match) {
      return { name: toTitle(match[1].trim()), conc: match[2].trim().toLowerCase() };
    }
    return { name: toTitle(raw), conc: '' };
  }

  function toMedTitleCase(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/(^|\s|[-/])([a-zà-ÿ])/g, (_, a, b) => a + b.toUpperCase());
  }

  function extractActiveSubstance(medName) {
    const raw = String(medName || '').trim();
    if (!raw) return { key: 'medicacao', label: 'Medicação' };

    const normRaw = normalizeText(raw);

    // 1. Tenta casar pelo princípio ativo oficial do catálogo ALTO_CUSTO_MEDS (preserva nomes compostos)
    if (typeof ALTO_CUSTO_MEDS !== 'undefined' && Array.isArray(ALTO_CUSTO_MEDS)) {
      const catalogBases = new Map();
      ALTO_CUSTO_MEDS.forEach((entry) => {
        const base = String(entry || '')
          .replace(/\s+\d.*$/, '')
          .replace(/\s+/g, ' ')
          .trim();
        const k = normalizeText(base);
        if (k && !catalogBases.has(k)) {
          catalogBases.set(k, toMedTitleCase(base));
        }
      });
      const sortedKeys = Array.from(catalogBases.keys()).sort((a, b) => b.length - a.length);
      for (const k of sortedKeys) {
        const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(?:^|\\b)${escaped}(?:\\b|$)`).test(normRaw)) {
          return { key: k, label: catalogBases.get(k) };
        }
      }
    }

    // 2. Fallback inteligente: remove concentrações (com ou sem espaço), parênteses e formas/liberação
    const stripped = raw
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s*\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/24H|MCG\/H|MG|MCG|G|ML|UI|%|AMP|COMP|CAPS)\b.*$/i, '')
      .replace(/\s+\d.*$/, '')
      .replace(/\b(XR|SR|CR|LP|ODT|ER|XL|RETARD|COMPRIMIDOS?|COMP\.?|CAPSULAS?|CAPS\.?|SOLUCAO|SOLUÇÃO|GOTAS?|AMPOLAS?|AMP\.?|INJETAVEL|INJETÁVEL|ADESIVO|ORAL|VO)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const base = stripped || parseMedParts(raw).name || raw;
    const key = normalizeText(base) || 'medicacao';
    return { key, label: toMedTitleCase(base) };
  }

  function groupItemsByActiveSubstance(items) {
    const list = Array.isArray(items) ? items : [];
    const groups = [];
    const byKey = new Map();

    list.forEach((item) => {
      if (!item || !String(item.med || '').trim()) return;
      const { key, label } = extractActiveSubstance(item.med);
      let group = byKey.get(key);
      if (!group) {
        group = { key, label, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(item);
    });

    return groups;
  }

  function formatGroupMedsSummary(items) {
    const list = Array.isArray(items) ? items : [];
    return list.length > 0
      ? list.map((i) => {
          const p = parseMedParts(i.med);
          return p.conc ? `${p.name} ${p.conc}` : p.name;
        }).join(', ')
      : '(medicação solicitada)';
  }

  function calcDefaultMonthlyQty(item) {
    if (!item || !item.data) return 30;
    const d = item.data;
    if (d.type === 'INJECT' || d.intervalDays) {
      const days = parseFloat(d.intervalDays || d.t) || 30;
      const qty = parseFloat(d.m) || 1;
      return Math.max(1, Math.ceil((30 / days) * qty));
    }
    let perDay = 0;
    if (Array.isArray(d.q4) && d.q4.length > 0) {
      perDay = d.q4.reduce((acc, v) => acc + (parseFloat(String(v).replace(',', '.')) || 0), 0);
    } else if (Number.isFinite(parseFloat(d.freq)) && parseFloat(d.freq) > 0 && parseFloat(d.freq) <= 24) {
      perDay = (24 / parseFloat(d.freq)) * (parseFloat(d.m) || 1);
    } else if (typeof d.dailyDose === 'number' && Number.isFinite(d.dailyDose) && d.dailyDose > 0) {
      perDay = d.dailyDose;
    } else {
      const m = parseFloat(d.m) || 0;
      const t = parseFloat(d.t) || 0;
      const n = parseFloat(d.n) || 0;
      const posoStr = String(item.poso || d.customPoso || '');
      const freqM = (t === 0 && n === 0) ? posoStr.match(/(?:a\s+cada|de)\s*(\d+(?:[.,]\d+)?)\s*(?:\/\s*\d+\s*)?h(?:oras?)?/i) : null;
      if (freqM) {
        const hrs = parseFloat(freqM[1].replace(',', '.'));
        if (hrs > 0 && hrs <= 24) perDay = (24 / hrs) * (m > 0 ? m : 1);
      }
      if (perDay <= 0) perDay = m + t + n;
    }
    return Math.max(1, Math.ceil((perDay > 0 ? perDay : 1) * 30));
  }

  function formatDoseNum(val) {
    const n = Math.max(0, Math.round((parseDoseNum(val)) * 4) / 4);
    if (n === 0) return '0';
    const intPart = Math.floor(n);
    const frac = Math.round((n - intPart) * 100) / 100;
    if (frac === 0) return String(intPart);
    if (intPart === 0) {
      if (frac === 0.25) return '1/4';
      if (frac === 0.5) return '1/2';
      if (frac === 0.75) return '3/4';
      return String(n).replace('.', ',');
    }
    if (frac === 0.25) return `${intPart}¼`;
    if (frac === 0.5) return `${intPart}½`;
    if (frac === 0.75) return `${intPart}¾`;
    return String(n).replace('.', ',');
  }

  function parseDoseNum(val) {
    if (typeof val === 'number') {
      return Number.isFinite(val) && val >= 0 ? Math.round(val * 4) / 4 : 0;
    }
    const raw = String(val ?? '0').trim().replace(',', '.');
    if (!raw) return 0;
    // Unicode fractions: ¼, ½, ¾ (with optional integer prefix like "1½")
    const uniMatch = raw.match(/^(\d+)?\s*([¼½¾])$/);
    if (uniMatch) {
      const base = uniMatch[1] ? parseInt(uniMatch[1], 10) : 0;
      const map = { '¼': 0.25, '½': 0.5, '¾': 0.75 };
      return base + (map[uniMatch[2]] || 0);
    }
    // Mixed fractions: "1 1/2" or "1 e 1/2"
    const mixedMatch = raw.match(/^(\d+)\s+(?:e\s+)?(\d+)\s*\/\s*(\d+)$/i);
    if (mixedMatch) {
      const base = parseInt(mixedMatch[1], 10);
      const num = parseInt(mixedMatch[2], 10);
      const den = parseInt(mixedMatch[3], 10);
      if (den > 0) return Math.round((base + num / den) * 4) / 4;
    }
    // Pure fraction: "1/2", "1/4", "3/4"
    const fracMatch = raw.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (fracMatch) {
      const num = parseInt(fracMatch[1], 10);
      const den = parseInt(fracMatch[2], 10);
      if (den > 0) return Math.round((num / den) * 4) / 4;
    }
    const n = parseFloat(raw);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 4) / 4 : 0;
  }

  function stepDoseValue(cur, dir, useFractions) {
    const c = parseDoseNum(cur);
    if (dir === 0) return c;
    let next;
    if (useFractions) {
      if (dir > 0) {
        const step = c < 2 ? 0.25 : 0.5;
        next = Math.round((c + step) * 4) / 4;
      } else {
        const step = c <= 2 ? 0.25 : 0.5;
        next = Math.round((c - step) * 4) / 4;
      }
    } else {
      if (dir > 0) {
        next = Math.floor(c) + 1;
      } else {
        next = c > 0 && c < 1 ? 0 : Math.ceil(c) - 1;
      }
    }
    return Math.max(0, Math.min(20, Math.round(next * 4) / 4));
  }

  function stripLeadingUso(poso) {
    return String(poso || '').trim().replace(/^Uso:\s*/i, '');
  }

  function formatPosoClean(poso) {
    const raw = stripLeadingUso(poso);
    if (!raw) return 'Posologia não informada';
    return raw
      .replace(/^Tomar por via oral\s+/i, 'Via oral · ')
      .replace(/^Administrar por via intramuscular\s+/i, 'Via intramuscular · ')
      .replace(/\.$/, '');
  }

  function isProtectedStorageMode() {
    if (window.PrescriptRealtimeSync?.isCloudActive?.()) return true;
    if (typeof window.App !== 'undefined' && window.App && !window.App.isLoggedIn) return true;
    return false;
  }

  function parseLmeDate(raw) {
    if (!raw) return null;
    if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
    if (typeof raw === 'object') {
      if (typeof raw.toDate === 'function') {
        try {
          const d = raw.toDate();
          return d && !Number.isNaN(d.getTime()) ? d : null;
        } catch (_) { return null; }
      }
      if (typeof raw.seconds === 'number') {
        const d = new Date(raw.seconds * 1000);
        return Number.isNaN(d.getTime()) ? null : d;
      }
    }
    const str = String(raw).trim();
    if (!str) return null;
    const brMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (brMatch) {
      const d = new Date(parseInt(brMatch[3], 10), parseInt(brMatch[2], 10) - 1, parseInt(brMatch[1], 10));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function addCalendarMonths(baseDate, monthsToAdd) {
    const year = baseDate.getFullYear();
    const month = baseDate.getMonth() + monthsToAdd;
    const day = baseDate.getDate();
    const target = new Date(year, month, 1);
    const lastDayOfMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, lastDayOfMonth));
    return target;
  }

  function formatBrDate(dateObj) {
    if (!dateObj || Number.isNaN(dateObj.getTime())) return '—';
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const yyyy = dateObj.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  function evaluateLmeRecency(recordOrDate, nowInput) {
    const rawDate = (recordOrDate && typeof recordOrDate === 'object' && !(recordOrDate instanceof Date) && typeof recordOrDate.toDate !== 'function' && typeof recordOrDate.seconds !== 'number')
      ? (recordOrDate.dateObj || recordOrDate.emitidoEmIso || recordOrDate.criadoEmIso || recordOrDate.criadoEm || recordOrDate.date || recordOrDate.atualizadoEmIso || recordOrDate.atualizadoEm)
      : recordOrDate;
    const issuedDate = parseLmeDate(rawDate);
    if (!issuedDate) {
      return {
        valid: false,
        isRecent: false,
        daysElapsed: 0,
        daysRemaining: 0,
        monthsElapsed: 0,
        issuedDate: null,
        expiresAt: null,
        issuedStr: '—',
        expiresStr: '—',
        elapsedText: 'data indisponível',
        remainingText: 'pronto para renovação',
        shortBadge: 'Registrado',
        remainingChip: ''
      };
    }

    const nowDate = parseLmeDate(nowInput) || new Date();
    const issuedDay = new Date(issuedDate.getFullYear(), issuedDate.getMonth(), issuedDate.getDate());
    const todayDay = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    const expiresAt = addCalendarMonths(issuedDay, 6);

    const MS_DAY = 86400000;
    const daysElapsed = Math.max(0, Math.round((todayDay.getTime() - issuedDay.getTime()) / MS_DAY));
    const daysRemaining = Math.round((expiresAt.getTime() - todayDay.getTime()) / MS_DAY);
    const isRecent = daysRemaining > 0;

    // Meses completos decorridos (calendário)
    let monthsElapsed = (todayDay.getFullYear() - issuedDay.getFullYear()) * 12 + (todayDay.getMonth() - issuedDay.getMonth());
    const anchorMonthDate = addCalendarMonths(issuedDay, Math.max(0, monthsElapsed));
    if (anchorMonthDate.getTime() > todayDay.getTime()) {
      monthsElapsed = Math.max(0, monthsElapsed - 1);
    }
    const afterMonthsDate = addCalendarMonths(issuedDay, Math.max(0, monthsElapsed));
    const extraDays = Math.max(0, Math.round((todayDay.getTime() - afterMonthsDate.getTime()) / MS_DAY));

    let elapsedText = '';
    if (daysElapsed === 0) {
      elapsedText = 'emitido hoje';
    } else if (daysElapsed === 1) {
      elapsedText = 'há 1 dia';
    } else if (monthsElapsed <= 0) {
      elapsedText = `há ${daysElapsed} dias`;
    } else if (extraDays === 0) {
      elapsedText = monthsElapsed === 1 ? 'há 1 mês' : `há ${monthsElapsed} meses`;
    } else {
      const mPart = monthsElapsed === 1 ? '1 mês' : `${monthsElapsed} meses`;
      const dPart = extraDays === 1 ? '1 dia' : `${extraDays} dias`;
      elapsedText = `há ${mPart} e ${dPart}`;
    }

    const issuedStr = formatBrDate(issuedDay);
    const expiresStr = formatBrDate(expiresAt);

    let remainingText = '6 meses completos · pronto para renovação';
    if (isRecent) {
      if (daysRemaining === 1) {
        remainingText = `falta 1 dia para completar 6 meses (${expiresStr})`;
      } else {
        remainingText = `faltam ${daysRemaining} dias para completar 6 meses (${expiresStr})`;
      }
    }

    const shortBadge = isRecent
      ? (daysElapsed === 0 ? 'Recente · hoje' : `Recente · ${daysElapsed}d`)
      : 'Pronto p/ renovar';
    const remainingChip = isRecent
      ? `${daysRemaining}d para 6 meses`
      : '6 meses completos';

    return {
      valid: true,
      isRecent,
      daysElapsed,
      daysRemaining: Math.max(0, daysRemaining),
      monthsElapsed: Math.max(0, monthsElapsed),
      issuedDate: issuedDay,
      expiresAt,
      issuedStr,
      expiresStr,
      elapsedText,
      remainingText,
      shortBadge,
      remainingChip
    };
  }

  function normalizeLmeRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const status = String(raw.status || 'ativo').toLowerCase();
    if (status === 'arquivado' || status === 'cancelado' || status === 'cancelada') return null;

    const patientName = String(raw.patientName || raw.pacienteNome || '').trim();
    const normalizedName = normalizeText(patientName);
    if (!normalizedName) return null;

    const rawItems = Array.isArray(raw.items) ? raw.items : (Array.isArray(raw.itens) ? raw.itens : []);
    const items = rawItems.map((it) => {
      if (!it || typeof it !== 'object') return null;
      const clean = {
        ...it,
        med: String(it.med || '').trim(),
        poso: stripLeadingUso(it.poso || '')
      };
      if (!Array.isArray(clean.monthlyQtys) || clean.monthlyQtys.length !== 6) {
        const q = calcDefaultMonthlyQty(clean);
        clean.monthlyQtys = [q, q, q, q, q, q];
      } else {
        clean.monthlyQtys = clean.monthlyQtys.map((n) => Math.max(1, parseInt(n, 10) || 1));
      }
      return clean;
    }).filter((it) => it && it.med);

    const dateObj = parseLmeDate(
      raw.dateObj || raw.dateIso || raw.emitidoEmIso || raw.criadoEmIso || raw.criadoEm || raw.date || raw.atualizadoEmIso || raw.atualizadoEm
    );
    const dateIso = dateObj ? dateObj.toISOString() : '';
    const timestamp = dateObj ? dateObj.getTime() : 0;
    const recency = evaluateLmeRecency(dateObj);
    const medsSummary = items.length > 0
      ? items.map((it) => it.med).join(' · ')
      : 'Medicação não informada';

    const fallbackId = `lme_leg_${normalizedName.replace(/[^a-z0-9]/g, '').slice(0, 12)}_${timestamp || 0}`;
    return {
      id: String(raw.id || fallbackId),
      pacienteId: String(raw.pacienteId || '').trim(),
      patientName,
      normalizedName,
      cns: formatCNS(raw.cns || ''),
      tel: formatPhone(raw.tel || raw.telefone || ''),
      cidCode: String(raw.cidCode || '').trim().toUpperCase(),
      cidDesc: String(raw.cidDesc || raw.cidName || '').trim(),
      anamnese: String(raw.anamnese || ''),
      peso: String(raw.peso || ''),
      altura: String(raw.altura || ''),
      tratamentoPrevio: raw.tratamentoPrevio === 'sim' ? 'sim' : 'nao',
      tratamentoPrevioDesc: String(raw.tratamentoPrevioDesc || ''),
      capacidadeIncapaz: raw.capacidadeIncapaz === 'sim' ? 'sim' : 'nao',
      capacidadeResponsavel: String(raw.capacidadeResponsavel || ''),
      observacoes: String(raw.observacoes || ''),
      items,
      doctorName: String(raw.medicoNome || raw.doctorName || raw.doctor || '').trim(),
      doctorCrm: String(raw.medicoCrm || raw.doctorCrm || '').trim(),
      unitName: String(raw.unidadeNome || raw.unitName || '').trim(),
      renovadoDeId: String(raw.renovadoDeId || '').trim(),
      status: 'ativo',
      dateIso,
      dateObj,
      timestamp,
      medsSummary,
      recency
    };
  }

  function readAllStoredLmeRecords() {
    const byId = new Map();
    const addRecord = (raw) => {
      const rec = normalizeLmeRecord(raw);
      if (!rec) return;
      const existing = byId.get(rec.id);
      if (!existing || rec.timestamp >= existing.timestamp) {
        byId.set(rec.id, rec);
      }
    };

    if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
      const cloudList = window.PrescriptRealtimeSync.getLmes?.() || [];
      cloudList.forEach(addRecord);
    } else if (isProtectedStorageMode()) {
      // Modo Temporário (RAM-only, LGPD-safe: nunca grava no localStorage)
      const memList = Array.isArray(LmeStudio._memRecords) ? LmeStudio._memRecords : [];
      memList.forEach(addRecord);
    } else {
      const arr = readJSON(LS_LME_RECORDS, []);
      if (Array.isArray(arr)) arr.forEach(addRecord);
      // Compatibilidade com registros antigos salvos apenas em LS_HISTORY
      const legacyMap = readJSON(LS_HISTORY, {});
      if (legacyMap && typeof legacyMap === 'object' && !Array.isArray(legacyMap)) {
        Object.values(legacyMap).forEach((entry) => {
          if (!entry || typeof entry !== 'object') return;
          if (entry.id && byId.has(String(entry.id))) return;
          addRecord(entry);
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) => b.timestamp - a.timestamp);
  }

  function readJSON(key, fallback) {
    if (isProtectedStorageMode() && (key === LS_DRAFT || key === LS_HISTORY || key === LS_LME_RECORDS || key === LS_PATIENT_CIDS || key === LS_TEMPLATES)) {
      if (key === LS_DRAFT) return LmeStudio._memDraft || fallback;
      if (key === LS_TEMPLATES) return Array.isArray(LmeStudio._memTemplates) ? LmeStudio._memTemplates : fallback;
      const sourceLmes = window.PrescriptRealtimeSync?.isCloudActive?.()
        ? (window.PrescriptRealtimeSync.getLmes?.() || [])
        : (Array.isArray(LmeStudio._memRecords) ? LmeStudio._memRecords : []);
      if (key === LS_LME_RECORDS) {
        return sourceLmes.filter((l) => l && l.status !== 'arquivado' && l.status !== 'cancelado');
      }
      if (key === LS_HISTORY) {
        const map = {};
        sourceLmes.forEach((l) => {
          if (!l || l.status === 'arquivado' || l.status === 'cancelado') return;
          const norm = normalizeText(l.pacienteNome || l.patientName || '');
          if (!norm || map[norm]) return;
          map[norm] = {
            ...l,
            patientName: l.pacienteNome || l.patientName || '',
            items: Array.isArray(l.itens) ? l.itens : (Array.isArray(l.items) ? l.items : []),
            date: l.emitidoEmIso || l.criadoEmIso || l.atualizadoEmIso || l.atualizadoEm || l.criadoEm || l.date || ''
          };
        });
        return map;
      }
      return fallback;
    }
    try {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    if (isProtectedStorageMode() && (key === LS_DRAFT || key === LS_HISTORY || key === LS_LME_RECORDS || key === LS_PATIENT_CIDS || key === LS_TEMPLATES)) {
      if (key === LS_DRAFT) LmeStudio._memDraft = val ? JSON.parse(JSON.stringify(val)) : null;
      if (key === LS_TEMPLATES) LmeStudio._memTemplates = Array.isArray(val) ? JSON.parse(JSON.stringify(val)) : [];
      if (key === LS_LME_RECORDS && !window.PrescriptRealtimeSync?.isCloudActive?.()) {
        LmeStudio._memRecords = Array.isArray(val) ? JSON.parse(JSON.stringify(val)) : [];
      }
      return;
    }
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function highlightQuery(text, query) {
    const safe = escapeHtml(text);
    const q = String(query || '').trim();
    if (!q) return safe;
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      return safe.replace(new RegExp(`(${escapedQ})`, 'gi'), '<span class="lme-match-hl">$1</span>');
    } catch (_) {
      return safe;
    }
  }

  /* ---------------- Estado do LME Studio Integrado ---------------- */
  const LmeStudio = {
    isOpen: false,
    dirty: false,
    lastSavedAt: null,
    draftTicker: null,
    activeStep: 'paciente',
    mirrorZone: 'paciente',
    previewPageIdx: 0, // 0 = Laudo LME (SUS), 1 = Receita 6 meses
    editingMedIdx: -1,
    expandedMonths: new Set(),
    addMedOpen: true,
    cidOpen: false,
    cidActiveIdx: -1,
    cidOptions: [],
    medDropOpen: false,
    medDropActiveIdx: -1,
    medSelectedValue: '',
    patientDropOpen: false,
    patientDropActiveIdx: -1,
    patientDropItems: [],
    composerDose: { m: 0, t: 0, n: 0 },
    fractionMode: false,
    _shiftHeld: false,
    patientExtrasOpen: false,
    autoAnamneseCid: null,
    _lastAutoCidPatient: null,
    _cidAutoFilledFromPatient: false,
    _ignoredPatientAfterClear: null,
    _renderingPreview: false,
    _previewSyncPending: false,
    _renewedFromId: null,
    _renewedFromMeta: null,
    _selectedHistoryLmeId: null,
    _unitHistoryExpanded: false,
    touched: { name: false, cns: false, cid: false },

    state: {
      patientName: '',
      cns: '',
      tel: '',
      linkedPatientId: null,
      items: [], // [{ med, poso, data, imported, monthlyQtys: [6] }]
      cidCode: '',
      cidDesc: '',
      anamnese: '',
      peso: '',
      altura: '',
      tratamentoPrevio: 'nao',
      tratamentoPrevioDesc: '',
      capacidadeIncapaz: 'nao',
      capacidadeResponsavel: '',
      observacoes: ''
    },

    hasAnyContent() {
      const s = this.state || {};
      const hasDraft = !!readJSON(LS_DRAFT, null);
      return !!(
        hasDraft ||
        (s.patientName && s.patientName.trim()) ||
        (s.cns && s.cns.trim()) ||
        (s.tel && s.tel.trim()) ||
        (Array.isArray(s.items) && s.items.length > 0) ||
        s.cidCode ||
        (s.anamnese && s.anamnese.trim()) ||
        (s.tratamentoPrevioDesc && s.tratamentoPrevioDesc.trim()) ||
        (s.capacidadeResponsavel && s.capacidadeResponsavel.trim())
      );
    },

    isActive() {
      return !!this.isOpen;
    },

    /* ---------------- Montagem do Painel Integrado no #prescription-pro-sidebar ---------------- */
    ensureInlinePanelDOM() {
      // Garante que o antigo modal overlay não fique visível sobre a tela
      const legacyModal = document.getElementById('lme-modal');
      if (legacyModal) {
        legacyModal.classList.remove('is-open');
        legacyModal.style.display = 'none';
      }

      const sidebar = document.getElementById('prescription-pro-sidebar');
      if (!sidebar) return null;

      let panel = document.getElementById('lme-inline-panel');
      if (!panel) {
        panel = document.createElement('div');
        panel.id = 'lme-inline-panel';
        panel.className = 'lme-inline-panel hidden';
        panel.setAttribute('role', 'region');
        panel.setAttribute('aria-label', 'Alto Custo e LME');

        panel.innerHTML = `
          <!-- Cabeçalho do Painel Integrado (paridade com Prescrição / Internamento) -->
          <header class="lme-header">
            <div class="lme-header-brand">
              <div class="lme-header-titles">
                <h2 class="lme-title" id="lme-studio-title">Alto Custo &amp; LME</h2>
              </div>
            </div>
            <div class="lme-header-controls">
              <button type="button" class="lme-ghost-pill lme-back-rx-pill hidden" id="lme-btn-back-to-rx" title="Voltar à prescrição aberta sem perder os dados do LME">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>
                <span id="lme-btn-back-to-rx-label">Receita</span>
              </button>
              <div style="position:relative;">
                <button type="button" class="lme-ghost-pill" id="lme-btn-templates" aria-expanded="false" aria-haspopup="true" title="Salvar ou aplicar modelo de LME">
                  ${ICONS.bookmark}<span>Modelos</span>
                </button>
                <div class="lme-floating-popover" id="lme-templates-popover" role="menu"></div>
              </div>
              <button type="button" class="lme-ghost-pill" id="lme-btn-reset-form" title="Limpar todos os campos para atender outro paciente">
                ${ICONS.rotateCcw}<span>Limpar</span>
              </button>
            </div>
          </header>

          <!-- Stepper Compacto de 3 Passos -->
          <nav class="lme-stepper-bar" aria-label="3 passos do preenchimento do LME">
            <button type="button" class="lme-step-btn is-active" data-step="paciente">
              <span class="lme-step-dot" id="lme-step-dot-paciente">1</span>
              <span>Paciente</span>
            </button>
            <span class="lme-step-sep" aria-hidden="true"></span>
            <button type="button" class="lme-step-btn" data-step="medicamento">
              <span class="lme-step-dot" id="lme-step-dot-medicamento">2</span>
              <span>Medicação</span>
            </button>
            <span class="lme-step-sep" aria-hidden="true"></span>
            <button type="button" class="lme-step-btn" data-step="diagnostico">
              <span class="lme-step-dot" id="lme-step-dot-diagnostico">3</span>
              <span>CID e laudo</span>
            </button>
          </nav>

          <!-- Corpo Rolável Guiado + Scrollbar Flutuante Auto-Hide -->
          <div class="lme-body-shell" id="lme-body-shell">
          <div class="lme-body" id="lme-scroll-body">
            <!-- Continuidade: Retomar Alto-Custo da última receita recém-registrada -->
            <div class="lme-last-rx-banner hidden" id="lme-last-rx-banner" role="region" aria-label="Retomar Alto-Custo da última receita registrada"></div>

            <!-- Faixa de Renovação ativa (quando carregado de um LME anterior ou importado da receita) -->
            <div class="lme-active-renewal-pill hidden" id="lme-active-renewal-pill" role="status">
              <span class="lme-active-renewal-copy" id="lme-active-renewal-text"></span>
              <button type="button" class="lme-active-renewal-clear" id="lme-btn-clear-renewal-tag" title="Desvincular referência de renovação" aria-label="Desvincular referência de renovação">${ICONS.close}</button>
            </div>

            <!-- Histórico de Alto-Custo do Paciente & Alerta de < 6 meses -->
            <div class="lme-renewal-bar hidden" id="lme-renewal-bar" role="region" aria-label="Histórico e alerta de Alto-Custo do paciente">
              <div class="lme-renewal-head">
                <div class="lme-renewal-info">
                  <span class="lme-renewal-ico" id="lme-renewal-icon">${ICONS.history}</span>
                  <div class="lme-renewal-texts">
                    <div class="lme-renewal-title" id="lme-renewal-title">Alto-Custo anterior encontrado</div>
                    <div class="lme-renewal-sub" id="lme-renewal-text">Última LME localizada para este paciente.</div>
                  </div>
                </div>
                <button type="button" class="lme-renewal-cta hidden" id="lme-btn-copy-last">
                  ${ICONS.repeat}<span>Renovar</span>
                </button>
              </div>
              <div class="lme-renewal-list hidden" id="lme-renewal-list" role="listbox" aria-label="Alto-Custos gerados para este paciente"></div>
            </div>

            <!-- Registros recentes da unidade (visível quando nenhum paciente foi digitado ainda) -->
            <div class="lme-unit-history-card hidden" id="lme-unit-history-card" role="region" aria-label="Alto-Custos registrados recentemente"></div>

            <!-- PASSO 1: PACIENTE -->
            <section class="lme-section" id="lme-sec-paciente" data-section="paciente">
              <div class="lme-sec-head">
                <div class="lme-sec-title-group">
                  <span class="lme-sec-num" id="lme-sec-num-paciente">1</span>
                  <h3 class="lme-sec-title">Quem é o paciente?</h3>
                </div>
                <div class="lme-linked-badge-wrap" id="lme-patient-link-wrap"></div>
              </div>

              <div class="lme-panel-stack">
                <div class="lme-field">
                  <label class="lme-label" for="lme-p-name"><span>Nome completo<span class="lme-req" aria-hidden="true">*</span></span></label>
                  <div class="lme-combobox" id="lme-patient-combobox">
                    <div class="lme-input-wrap">
                      <span class="lme-input-icon-left">${ICONS.user}</span>
                      <input type="text" id="lme-p-name" class="lme-input has-left-icon" placeholder="Digite ou escolha do prontuário..." autocomplete="off" aria-required="true" aria-describedby="lme-p-name-msg" aria-expanded="false" aria-controls="lme-patient-listbox" role="combobox">
                    </div>
                    <div class="lme-med-dropdown-list" id="lme-patient-listbox" role="listbox" aria-label="Pacientes encontrados"></div>
                  </div>
                  <div class="lme-field-msg" id="lme-p-name-msg" role="alert"></div>
                </div>

                <button type="button" class="lme-patient-extras-toggle" id="lme-btn-toggle-patient-extras" aria-expanded="false" aria-controls="lme-patient-extra-fields">
                  ${ICONS.chevronDown}
                  <span>CNS e telefone (opcional)</span>
                  <span class="lme-extras-badge hidden" id="lme-patient-extras-badge">preenchido</span>
                </button>

                <div class="lme-row-2 lme-patient-extra-fields hidden" id="lme-patient-extra-fields">
                  <div class="lme-field">
                    <label class="lme-label" for="lme-p-cns">
                      <span>CNS (SUS)</span>
                      <span class="lme-opt-tag">opcional</span>
                    </label>
                    <div class="lme-input-wrap">
                      <input type="text" id="lme-p-cns" class="lme-input has-right-icon" inputmode="numeric" maxlength="18" placeholder="000 0000 0000 0000" autocomplete="off" aria-describedby="lme-p-cns-msg">
                      <span class="lme-input-status-icon" id="lme-cns-status-icon" aria-hidden="true"></span>
                    </div>
                    <div class="lme-field-msg" id="lme-p-cns-msg" role="alert"></div>
                  </div>

                  <div class="lme-field">
                    <label class="lme-label" for="lme-tel">
                      <span>Telefone</span>
                      <span class="lme-opt-tag">opcional</span>
                    </label>
                    <div class="lme-input-wrap">
                      <input type="text" id="lme-tel" class="lme-input" inputmode="tel" maxlength="15" placeholder="(00) 00000-0000" autocomplete="off">
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <!-- PASSO 2: MEDICAÇÃO DE ALTO CUSTO -->
            <section class="lme-section" id="lme-sec-medicamento" data-section="medicamento">
              <div class="lme-sec-head">
                <div class="lme-sec-title-group">
                  <span class="lme-sec-num" id="lme-sec-num-medicamento">2</span>
                  <h3 class="lme-sec-title">Qual medicação de alto custo?</h3>
                </div>
                <span class="lme-sec-count" id="lme-meds-count-badge"></span>
              </div>

              <!-- Lista de medicações já incluídas -->
              <div class="lme-meds-stack" id="lme-added-meds"></div>

              <!-- Botão para incluir outra medicação quando já houver pelo menos 1 -->
              <button type="button" class="lme-add-med-trigger hidden" id="lme-btn-toggle-add-med">
                ${ICONS.plus}<span>Incluir outra medicação</span>
              </button>

              <!-- Compositor Compacto (Busca + Posologia igual à Prescrição) -->
              <div class="lme-add-med-panel" id="lme-add-med-panel">
                <div class="lme-field lme-med-picker-field">
                  <div class="lme-combobox" id="lme-med-combobox">
                    <div class="lme-input-wrap">
                      <span class="lme-input-icon-left">${ICONS.search}</span>
                      <input type="text" id="lme-med-search-input" class="lme-input has-left-icon" placeholder="Buscar medicação de alto custo..." autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="lme-med-listbox">
                    </div>
                    <div class="lme-med-dropdown-list" id="lme-med-listbox" role="listbox"></div>
                  </div>
                </div>

                <!-- Posologia no padrão da Prescrição + Frações + Scroll do mouse -->
                <div class="lme-dose-composer">
                  <div class="lme-dose-composer-bar">
                    <span class="lme-label"><span>Posologia diária</span></span>
                    <button type="button" class="lme-fraction-toggle" id="lme-btn-fraction-mode" aria-pressed="false" title="Ativar doses fracionadas (1/4, 1/2, 3/4) — ou segure Shift">
                      ${ICONS.fraction}
                      <span id="lme-fraction-toggle-lbl">Frações</span>
                      <span class="lme-frac-dot" aria-hidden="true"></span>
                    </button>
                  </div>

                  <div class="lme-pro-steppers-grid" id="lme-composer-steppers" title="Use os botões − / + ou role o mouse sobre a dose">
                    <div class="lme-pro-stepper-col" data-period="m">
                      <label class="lme-pro-stepper-lbl" for="lme-dose-m">
                        <span class="lme-stepper-icon">${ICONS.sunrise}</span>
                        <span>Manhã</span>
                      </label>
                      <div class="lme-pro-stepper-capsule" data-wheel-period="m">
                        <button type="button" class="lme-pro-spin-btn" data-step-target="m" data-step-delta="-1" aria-label="Diminuir dose da manhã">${ICONS.minus}</button>
                        <input type="text" inputmode="decimal" id="lme-dose-m" class="lme-pro-stepper-input" value="0" aria-label="Dose da manhã">
                        <button type="button" class="lme-pro-spin-btn" data-step-target="m" data-step-delta="1" aria-label="Aumentar dose da manhã">${ICONS.plus}</button>
                      </div>
                    </div>

                    <div class="lme-pro-stepper-col" data-period="t">
                      <label class="lme-pro-stepper-lbl" for="lme-dose-t">
                        <span class="lme-stepper-icon">${ICONS.sun}</span>
                        <span>Tarde</span>
                      </label>
                      <div class="lme-pro-stepper-capsule" data-wheel-period="t">
                        <button type="button" class="lme-pro-spin-btn" data-step-target="t" data-step-delta="-1" aria-label="Diminuir dose da tarde">${ICONS.minus}</button>
                        <input type="text" inputmode="decimal" id="lme-dose-t" class="lme-pro-stepper-input" value="0" aria-label="Dose da tarde">
                        <button type="button" class="lme-pro-spin-btn" data-step-target="t" data-step-delta="1" aria-label="Aumentar dose da tarde">${ICONS.plus}</button>
                      </div>
                    </div>

                    <div class="lme-pro-stepper-col" data-period="n">
                      <label class="lme-pro-stepper-lbl" for="lme-dose-n">
                        <span class="lme-stepper-icon">${ICONS.moon}</span>
                        <span>Noite</span>
                      </label>
                      <div class="lme-pro-stepper-capsule" data-wheel-period="n">
                        <button type="button" class="lme-pro-spin-btn" data-step-target="n" data-step-delta="-1" aria-label="Diminuir dose da noite">${ICONS.minus}</button>
                        <input type="text" inputmode="decimal" id="lme-dose-n" class="lme-pro-stepper-input" value="0" aria-label="Dose da noite">
                        <button type="button" class="lme-pro-spin-btn" data-step-target="n" data-step-delta="1" aria-label="Aumentar dose da noite">${ICONS.plus}</button>
                      </div>
                    </div>
                  </div>

                  <div class="lme-composer-foot">
                    <div class="lme-composer-calc" id="lme-composer-calc">Busque a medicação e ajuste a dose (role o mouse ou use − / +).</div>
                    <button type="button" class="lme-btn-include" id="lme-btn-confirm-add-med">
                      ${ICONS.plus}<span>Incluir na LME</span>
                    </button>
                  </div>
                </div>
                <div class="lme-field-msg is-error" id="lme-add-med-msg"></div>
              </div>
            </section>

            <!-- PASSO 3: DIAGNÓSTICO (CID-10), JUSTIFICATIVA E CAMPOS 12–13 -->
            <section class="lme-section" id="lme-sec-diagnostico" data-section="diagnostico">
              <div class="lme-sec-head">
                <div class="lme-sec-title-group">
                  <span class="lme-sec-num" id="lme-sec-num-diagnostico">3</span>
                  <h3 class="lme-sec-title">Qual o diagnóstico (CID-10)?</h3>
                </div>
              </div>

              <input type="hidden" id="lme-cid-select-compat" value="">

              <div class="lme-field">
                <label class="lme-label" for="lme-cid-input"><span>CID-10 principal<span class="lme-req" aria-hidden="true">*</span></span></label>
                <div class="lme-cid-selected-wrap hidden" id="lme-cid-selected-wrap"></div>
                <div class="lme-combobox" id="lme-cid-combobox">
                  <div class="lme-input-wrap">
                    <span class="lme-input-icon-left">${ICONS.search}</span>
                    <input type="text" id="lme-cid-input" class="lme-input has-left-icon" placeholder="Buscar CID-10 por código ou doença (ex.: F20.0, TAB)..." autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="lme-cid-listbox" aria-describedby="lme-cid-msg">
                  </div>
                  <div class="lme-cid-listbox" id="lme-cid-listbox" role="listbox" aria-label="Resultados de CID-10"></div>
                </div>
                <div class="lme-field-msg" id="lme-cid-msg" role="alert"></div>
              </div>

              <div class="lme-field">
                <div class="lme-label">
                  <label for="lme-anamnese" style="cursor:pointer;">Justificativa clínica (Anamnese)</label>
                  <div class="lme-anamnese-meta">
                    <button type="button" class="lme-regen-cid-btn hidden" id="lme-btn-regen-anamnese" title="Preencher justificativa automaticamente para o CID selecionado">
                      ${ICONS.rotateCcw}<span>Preencher pelo CID</span>
                    </button>
                    <span class="lme-char-counter" id="lme-anamnese-counter">0 car.</span>
                  </div>
                </div>
                <textarea id="lme-anamnese" class="lme-textarea" rows="3" placeholder="Preenchida automaticamente ao escolher o CID — edite se necessário..."></textarea>
              </div>

              <!-- Campos 12 e 13 da folha oficial LME (fácil acesso) -->
              <div class="lme-clinical-flags">
                <!-- Campo 12: Tratamento prévio ou em uso atual -->
                <div class="lme-flag-card" id="lme-flag-trat-card">
                  <div class="lme-flag-row">
                    <div class="lme-flag-text">
                      <span class="lme-flag-num">12</span>
                      <span class="lme-flag-label">Tratamento prévio ou em uso?</span>
                    </div>
                    <div class="lme-seg-group is-compact" role="radiogroup" aria-label="Tratamento prévio ou em uso">
                      <button type="button" class="lme-seg-opt is-selected" data-trat="nao" role="radio" aria-checked="true">Não</button>
                      <button type="button" class="lme-seg-opt" data-trat="sim" role="radio" aria-checked="false">Sim</button>
                    </div>
                  </div>
                  <div class="lme-flag-detail hidden" id="lme-trat-desc-wrap">
                    <input type="text" id="lme-trat-desc" class="lme-input lme-flag-input" placeholder="Relate medicações prévias ou em uso atual...">
                    <div class="lme-trat-quick-meds hidden" id="lme-trat-quick-meds" aria-label="Inserir medicações da receita"></div>
                  </div>
                </div>

                <!-- Campo 13: Atestado de capacidade -->
                <div class="lme-flag-card" id="lme-flag-cap-card">
                  <div class="lme-flag-row">
                    <div class="lme-flag-text">
                      <span class="lme-flag-num">13</span>
                      <span class="lme-flag-label">Paciente incapaz (responsável)?</span>
                    </div>
                    <div class="lme-seg-group is-compact" role="radiogroup" aria-label="Atestado de capacidade">
                      <button type="button" class="lme-seg-opt is-selected" data-cap="nao" role="radio" aria-checked="true">Não</button>
                      <button type="button" class="lme-seg-opt" data-cap="sim" role="radio" aria-checked="false">Sim</button>
                    </div>
                  </div>
                  <div class="lme-flag-detail hidden" id="lme-cap-resp-wrap">
                    <input type="text" id="lme-cap-resp" class="lme-input lme-flag-input" placeholder="Nome completo do responsável pela solicitação...">
                  </div>
                </div>
              </div>

              <button type="button" class="lme-accordion-trigger" id="lme-btn-more-info" aria-expanded="false" aria-controls="lme-more-info-panel">
                ${ICONS.chevronDown}<span>Mais dados (peso, altura, observações)</span>
              </button>

              <div class="lme-more-panel hidden" id="lme-more-info-panel">
                <div class="lme-row-2">
                  <div class="lme-field">
                    <label class="lme-label" for="lme-peso"><span>Peso (kg)</span></label>
                    <input type="text" id="lme-peso" class="lme-input" inputmode="decimal" placeholder="Ex.: 72">
                  </div>
                  <div class="lme-field">
                    <label class="lme-label" for="lme-altura"><span>Altura (cm)</span></label>
                    <input type="text" id="lme-altura" class="lme-input" inputmode="numeric" placeholder="Ex.: 170">
                  </div>
                </div>
                <div class="lme-field">
                  <label class="lme-label" for="lme-obs"><span>Observações adicionais</span></label>
                  <input type="text" id="lme-obs" class="lme-input" placeholder="Informações complementares para a farmácia">
                </div>
              </div>
            </section>
          </div>
          <div class="lme-overlay-scrollbar" id="lme-overlay-scrollbar" aria-hidden="true">
            <div class="lme-overlay-thumb" id="lme-overlay-thumb"></div>
          </div>
          </div>

          <!-- Rodapé Fixo com Guia Interativo + Ações de Impressão e Registro -->
          <footer class="lme-footer">
            <div class="lme-footer-guide" id="lme-footer-guide"></div>
            <div class="lme-footer-actions">
              <button type="button" class="lme-btn-print-main" id="lme-btn-submit" disabled>
                <span class="lme-print-ico" id="lme-btn-submit-icon">${ICONS.printer}</span>
                <span class="lme-print-copy">
                  <span class="lme-print-title" id="lme-btn-submit-text">Imprimir LME e receita</span>
                  <span class="lme-print-sub" id="lme-btn-submit-sub">Preencha paciente, medicação e CID acima</span>
                </span>
                <span class="lme-kbd" aria-hidden="true">Ctrl P</span>
              </button>
              <button type="button" class="lme-btn-register-secondary" id="lme-btn-register-only" disabled title="Registrar este Alto-Custo no histórico do paciente sem imprimir agora">
                ${ICONS.save}
                <span>Registrar</span>
              </button>
            </div>
          </footer>
        `;

        sidebar.appendChild(panel);
        this.bindPanelEvents(panel);
      }

      // Barra flutuante superior no pré-visualizador (alterna entre Laudo LME SUS e Receita 6 meses)
      this.ensurePreviewSwitcherDOM();
      return panel;
    },

    ensurePreviewSwitcherDOM() {
      const pane = document.querySelector('.preview-pane');
      if (!pane) return null;
      let switcher = document.getElementById('lme-preview-switcher');
      if (!switcher) {
        switcher = document.createElement('div');
        switcher.id = 'lme-preview-switcher';
        switcher.className = 'lme-preview-switcher hidden';
        switcher.setAttribute('role', 'tablist');
        switcher.setAttribute('aria-label', 'Folhas do Alto Custo');
        pane.appendChild(switcher);

        switcher.addEventListener('click', (e) => {
          const btn = e.target.closest('.lme-sw-tab');
          if (!btn) return;
          e.preventDefault();
          e.stopPropagation();

          const groups = this.getLmeGroups();
          if (btn.dataset.lmeGroup !== undefined) {
            const gIdx = parseInt(btn.dataset.lmeGroup, 10) || 0;
            const curDoc = this.previewPageIdx % 2;
            this.setPreviewTab(gIdx * 2 + curDoc);
            return;
          }
          if (btn.dataset.lmeDoc !== undefined) {
            const docType = parseInt(btn.dataset.lmeDoc, 10) || 0;
            if (docType === 1 && groups.length === 0) {
              this.jumpToSection('medicamento', 'lme-med-search-input');
              this.showToast('Inclua ao menos 1 medicação para visualizar a receita de 6 meses.');
              return;
            }
            const curGroup = groups.length > 0 ? Math.min(groups.length - 1, Math.floor(this.previewPageIdx / 2)) : 0;
            this.setPreviewTab(curGroup * 2 + docType);
            return;
          }
          const tabIdx = parseInt(btn.dataset.lmeTab, 10) || 0;
          if (tabIdx === 1 && groups.length === 0) {
            this.jumpToSection('medicamento', 'lme-med-search-input');
            this.showToast('Inclua ao menos 1 medicação para visualizar a receita de 6 meses.');
            return;
          }
          this.setPreviewTab(tabIdx);
        });
      }
      this.syncPreviewSwitcherUI();
      return switcher;
    },

    bindOverlayScrollbar(panel, scrollBody) {
      const rail = panel.querySelector('#lme-overlay-scrollbar');
      const thumb = panel.querySelector('#lme-overlay-thumb');
      if (!scrollBody || !rail || !thumb) return;

      let hideTimer = null;
      let rafId = 0;
      let dragging = false;
      let dragStartY = 0;
      let dragStartScrollTop = 0;

      const updateThumb = () => {
        rafId = 0;
        const sh = scrollBody.scrollHeight;
        const ch = scrollBody.clientHeight;
        const maxScroll = sh - ch;
        if (maxScroll <= 2) {
          rail.classList.remove('has-overflow', 'is-visible');
          thumb.style.height = '0px';
          return;
        }
        rail.classList.add('has-overflow');
        const railH = rail.clientHeight || Math.max(40, ch - 18);
        const thumbH = Math.max(32, Math.round((ch / sh) * railH));
        const maxThumbY = Math.max(0, railH - thumbH);
        const ratio = Math.min(1, Math.max(0, scrollBody.scrollTop / maxScroll));
        const y = Math.round(ratio * maxThumbY);
        thumb.style.height = `${thumbH}px`;
        thumb.style.transform = `translate3d(0, ${y}px, 0)`;
      };

      const scheduleUpdate = () => {
        if (!rafId) rafId = requestAnimationFrame(updateThumb);
      };

      const showTemporarily = () => {
        scheduleUpdate();
        if (scrollBody.scrollHeight - scrollBody.clientHeight <= 2) return;
        rail.classList.add('is-visible');
        if (hideTimer) clearTimeout(hideTimer);
        if (!dragging) {
          hideTimer = setTimeout(() => {
            if (!dragging) rail.classList.remove('is-visible');
          }, 850);
        }
      };

      scrollBody.addEventListener('scroll', showTemporarily, { passive: true });
      scrollBody.addEventListener('wheel', showTemporarily, { passive: true });

      // Clique ou arraste na pílula / trilho
      rail.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const sh = scrollBody.scrollHeight;
        const ch = scrollBody.clientHeight;
        const maxScroll = sh - ch;
        if (maxScroll <= 2) return;

        if (e.target !== thumb) {
          const railRect = rail.getBoundingClientRect();
          const thumbH = thumb.offsetHeight || 40;
          const maxThumbY = Math.max(1, railRect.height - thumbH);
          const targetY = Math.min(maxThumbY, Math.max(0, e.clientY - railRect.top - thumbH / 2));
          scrollBody.scrollTop = (targetY / maxThumbY) * maxScroll;
        }

        dragging = true;
        dragStartY = e.clientY;
        dragStartScrollTop = scrollBody.scrollTop;
        rail.classList.add('is-dragging', 'is-visible');
        scrollBody.classList.add('is-scrollbar-dragging');
        if (hideTimer) clearTimeout(hideTimer);
        try { rail.setPointerCapture(e.pointerId); } catch (_) {}
      });

      rail.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const sh = scrollBody.scrollHeight;
        const ch = scrollBody.clientHeight;
        const maxScroll = sh - ch;
        const railH = rail.clientHeight || Math.max(40, ch - 18);
        const thumbH = thumb.offsetHeight || 40;
        const maxThumbY = Math.max(1, railH - thumbH);
        const dy = e.clientY - dragStartY;
        scrollBody.scrollTop = Math.min(maxScroll, Math.max(0, dragStartScrollTop + (dy / maxThumbY) * maxScroll));
        scheduleUpdate();
      });

      const stopDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        rail.classList.remove('is-dragging');
        scrollBody.classList.remove('is-scrollbar-dragging');
        try { rail.releasePointerCapture(e.pointerId); } catch (_) {}
        hideTimer = setTimeout(() => {
          if (!dragging) rail.classList.remove('is-visible');
        }, 850);
      };

      rail.addEventListener('pointerup', stopDrag);
      rail.addEventListener('pointercancel', stopDrag);

      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(scheduleUpdate);
        ro.observe(scrollBody);
      }
      if (typeof MutationObserver !== 'undefined') {
        const mo = new MutationObserver(scheduleUpdate);
        mo.observe(scrollBody, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      }
      scheduleUpdate();
    },

    /* ---------------- Eventos do Painel Integrado ---------------- */
    bindPanelEvents(panel) {
      const scrollBody = panel.querySelector('#lme-scroll-body');
      this.bindOverlayScrollbar(panel, scrollBody);

      // Limpar formulário
      panel.querySelector('#lme-btn-reset-form').addEventListener('click', () => this.resetForm());

      // Retorno rápido à receita aberta (preserva rascunho do LME)
      panel.querySelector('#lme-btn-back-to-rx')?.addEventListener('click', () => {
        this.exitMode({ returnToPrescription: true });
      });

      // Stepper navegação por clique
      panel.querySelectorAll('.lme-step-btn').forEach((btn) => {
        btn.addEventListener('click', () => this.jumpToSection(btn.dataset.step));
      });

      // Espelho do Laudo ao focar ou clicar em cada seção
      ['paciente', 'medicamento', 'diagnostico'].forEach((secKey) => {
        const secEl = panel.querySelector(`#lme-sec-${secKey}`);
        if (!secEl) return;
        secEl.addEventListener('focusin', () => this.setMirrorZone(secKey));
        secEl.addEventListener('pointerdown', () => this.setMirrorZone(secKey));
      });

      // Atualiza etapa ativa conforme scroll
      scrollBody.addEventListener('scroll', () => {
        const sections = ['paciente', 'medicamento', 'diagnostico'];
        const topOffset = scrollBody.scrollTop + 72;
        let current = 'paciente';
        for (const id of sections) {
          const el = document.getElementById(`lme-sec-${id}`);
          if (el && el.offsetTop <= topOffset) current = id;
        }
        if (current !== this.activeStep) this.setActiveStep(current);
      }, { passive: true });

      // Campos de Paciente + Autocomplete inline
      const nameIn = panel.querySelector('#lme-p-name');
      const cnsIn = panel.querySelector('#lme-p-cns');
      const telIn = panel.querySelector('#lme-tel');

      nameIn.addEventListener('focus', () => this.openPatientDropdown(nameIn.value));
      nameIn.addEventListener('click', (e) => { e.stopPropagation(); this.openPatientDropdown(nameIn.value); });
      nameIn.addEventListener('input', () => {
        this.state.patientName = nameIn.value;
        this.markDirty();
        this.openPatientDropdown(nameIn.value);
        this.checkPatientLinkAndRenewal();
        this.validateAndRefresh(false);
      });
      nameIn.addEventListener('keydown', (e) => this.handlePatientKeydown(e));
      nameIn.addEventListener('blur', () => {
        this.touched.name = true;
        setTimeout(() => this.closePatientDropdown(), 120);
        this.validateAndRefresh(false);
      });

      cnsIn.addEventListener('input', () => {
        const formatted = formatCNS(cnsIn.value);
        cnsIn.value = formatted;
        this.state.cns = formatted;
        this.markDirty();
        this.validateAndRefresh(false);
      });
      cnsIn.addEventListener('blur', () => { this.touched.cns = true; this.validateAndRefresh(false); });

      telIn.addEventListener('input', () => {
        const formatted = formatPhone(telIn.value);
        telIn.value = formatted;
        this.state.tel = formatted;
        this.markDirty();
        this.renderLiveWorkspacePreview();
      });

      // Toggle CNS & Telefone (ocultos por padrão)
      const extrasBtn = panel.querySelector('#lme-btn-toggle-patient-extras');
      const extrasWrap = panel.querySelector('#lme-patient-extra-fields');
      if (extrasBtn && extrasWrap) {
        extrasBtn.addEventListener('click', () => {
          this.patientExtrasOpen = !this.patientExtrasOpen;
          extrasBtn.setAttribute('aria-expanded', this.patientExtrasOpen ? 'true' : 'false');
          extrasWrap.classList.toggle('hidden', !this.patientExtrasOpen);
          if (this.patientExtrasOpen) {
            setTimeout(() => cnsIn?.focus(), 40);
          }
        });
      }

      // Repetir / Renovar LME selecionada do paciente
      panel.querySelector('#lme-btn-copy-last').addEventListener('click', () => {
        this.copyLastPatientLME(this._selectedHistoryLmeId || null);
      });

      // Desvincular selo de renovação / continuidade ativa
      const clearRenTag = panel.querySelector('#lme-btn-clear-renewal-tag');
      if (clearRenTag) {
        clearRenTag.addEventListener('click', () => {
          this._renewedFromId = null;
          this._renewedFromMeta = null;
          this._importedFromRxMeta = null;
          this.syncActiveRenewalPillUI();
        });
      }

      // Toggle incluir outra medicação
      panel.querySelector('#lme-btn-toggle-add-med').addEventListener('click', () => {
        this.addMedOpen = !this.addMedOpen;
        this.syncAddMedPanelVisibility();
        if (this.addMedOpen) {
          setTimeout(() => document.getElementById('lme-med-search-input')?.focus(), 40);
        }
      });

      // Combobox customizado de medicamentos de alto custo
      const medSearch = panel.querySelector('#lme-med-search-input');
      medSearch.addEventListener('focus', () => this.openMedDropdown(medSearch.value));
      medSearch.addEventListener('click', (e) => { e.stopPropagation(); this.openMedDropdown(medSearch.value); });
      medSearch.addEventListener('input', () => {
        this.medSelectedValue = '';
        this.updateComposerSummary();
        this.openMedDropdown(medSearch.value);
      });
      medSearch.addEventListener('keydown', (e) => this.handleMedKeydown(e));

      // Toggle Modo Frações (1/4, 1/2, 3/4)
      const fracBtn = panel.querySelector('#lme-btn-fraction-mode');
      if (fracBtn) {
        fracBtn.addEventListener('click', () => this.toggleFractionMode());
      }

      // Steppers táteis estilo Prescrição (cliques − / + + scroll do mouse na cápsula toda)
      panel.querySelectorAll('.lme-pro-spin-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const period = btn.dataset.stepTarget;
          const dir = parseFloat(btn.dataset.stepDelta) > 0 ? 1 : -1;
          const useFrac = this.fractionMode || e.shiftKey || this._shiftHeld;
          const next = stepDoseValue(this.composerDose[period], dir, useFrac);
          this.setComposerDose({ ...this.composerDose, [period]: next });
        });
      });

      panel.querySelectorAll('.lme-pro-stepper-capsule[data-wheel-period]').forEach((capsule) => {
        capsule.addEventListener('wheel', (e) => {
          e.preventDefault();
          const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
          if (!delta) return;
          const period = capsule.dataset.wheelPeriod;
          const dir = delta < 0 ? 1 : -1;
          const useFrac = this.fractionMode || e.shiftKey || this._shiftHeld;
          const next = stepDoseValue(this.composerDose[period], dir, useFrac);
          this.setComposerDose({ ...this.composerDose, [period]: next });
        }, { passive: false });
      });

      ['m', 't', 'n'].forEach((period) => {
        const inp = panel.querySelector(`#lme-dose-${period}`);
        if (!inp) return;
        inp.addEventListener('input', () => {
          this.composerDose[period] = parseDoseNum(inp.value);
          this.syncStepperCardHighlights();
          this.updateComposerSummary();
        });
        inp.addEventListener('blur', () => {
          inp.value = formatDoseNum(this.composerDose[period]);
        });
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const dir = e.key === 'ArrowUp' ? 1 : -1;
            const useFrac = this.fractionMode || e.shiftKey || this._shiftHeld;
            const next = stepDoseValue(this.composerDose[period], dir, useFrac);
            this.setComposerDose({ ...this.composerDose, [period]: next });
            return;
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            this.handleConfirmAddMed();
          }
        });
      });

      panel.querySelector('#lme-btn-confirm-add-med').addEventListener('click', () => this.handleConfirmAddMed());

      // Combobox customizado de CID
      const cidIn = panel.querySelector('#lme-cid-input');
      cidIn.addEventListener('focus', () => this.openCidDropdown(cidIn.value));
      cidIn.addEventListener('click', (e) => { e.stopPropagation(); this.openCidDropdown(cidIn.value); });
      cidIn.addEventListener('input', () => this.openCidDropdown(cidIn.value));
      cidIn.addEventListener('keydown', (e) => this.handleCidKeydown(e));

      // Anamnese com auto-altura e contador
      const anam = panel.querySelector('#lme-anamnese');
      anam.addEventListener('input', () => {
        this.state.anamnese = anam.value;
        this.autoAnamneseCid = null;
        this.syncRegenAnamneseButton();
        this.autoResizeTextarea(anam);
        this.updateAnamneseCounter();
        this.markDirty();
        this.renderLiveWorkspacePreview();
      });

      // Botão discreto para regenerar justificativa pelo CID atual caso usuário tenha editado antes
      const regenBtn = panel.querySelector('#lme-btn-regen-anamnese');
      if (regenBtn) {
        regenBtn.addEventListener('click', () => {
          if (!this.state.cidCode) return;
          this.applyAutoAnamneseForCurrentCid(true);
          this.markDirty();
          this.renderLiveWorkspacePreview();
        });
      }

      // Accordion Mais Informações (Peso, Altura, Observações)
      panel.querySelector('#lme-btn-more-info').addEventListener('click', (e) => {
        const btn = e.currentTarget;
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        panel.querySelector('#lme-more-info-panel').classList.toggle('hidden', expanded);
      });

      // Campos opcionais e Campos 12–13
      panel.querySelector('#lme-peso').addEventListener('input', (e) => {
        this.state.peso = e.target.value;
        this.markDirty();
        this.renderLiveWorkspacePreview();
      });
      panel.querySelector('#lme-altura').addEventListener('input', (e) => {
        this.state.altura = e.target.value;
        this.markDirty();
        this.renderLiveWorkspacePreview();
      });
      panel.querySelector('#lme-trat-desc').addEventListener('input', (e) => {
        this.state.tratamentoPrevioDesc = e.target.value;
        this.markDirty();
        this.renderLiveWorkspacePreview();
      });
      panel.querySelector('#lme-cap-resp').addEventListener('input', (e) => {
        this.state.capacidadeResponsavel = e.target.value;
        this.markDirty();
        this.renderLiveWorkspacePreview();
      });
      panel.querySelector('#lme-obs').addEventListener('input', (e) => {
        this.state.observacoes = e.target.value;
        this.markDirty();
      });

      // Campo 12: Tratamento prévio ou em uso (Não / Sim)
      panel.querySelectorAll('.lme-seg-opt[data-trat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.trat;
          this.state.tratamentoPrevio = val;
          panel.querySelectorAll('.lme-seg-opt[data-trat]').forEach((b) => {
            const sel = b.dataset.trat === val;
            b.classList.toggle('is-selected', sel);
            b.setAttribute('aria-checked', sel ? 'true' : 'false');
          });
          panel.querySelector('#lme-trat-desc-wrap').classList.toggle('hidden', val !== 'sim');
          if (val === 'sim') {
            this.renderTratQuickMeds();
            setTimeout(() => panel.querySelector('#lme-trat-desc')?.focus(), 40);
          }
          this.markDirty();
          this.renderLiveWorkspacePreview();
        });
      });

      // Campo 13: Atestado de capacidade (Não / Sim + Nome do responsável)
      panel.querySelectorAll('.lme-seg-opt[data-cap]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.cap;
          this.state.capacidadeIncapaz = val;
          panel.querySelectorAll('.lme-seg-opt[data-cap]').forEach((b) => {
            const sel = b.dataset.cap === val;
            b.classList.toggle('is-selected', sel);
            b.setAttribute('aria-checked', sel ? 'true' : 'false');
          });
          panel.querySelector('#lme-cap-resp-wrap').classList.toggle('hidden', val !== 'sim');
          if (val === 'sim') {
            setTimeout(() => panel.querySelector('#lme-cap-resp')?.focus(), 40);
          }
          this.markDirty();
          this.renderLiveWorkspacePreview();
        });
      });

      // Popover de Modelos
      panel.querySelector('#lme-btn-templates').addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleTemplatesPopover();
      });

      // Botão principal: Imprimir LME e receita (6 meses)
      panel.querySelector('#lme-btn-submit').addEventListener('click', () => this.printLME());

      // Botão secundário: Registrar Alto-Custo no histórico sem imprimir
      const regOnlyBtn = panel.querySelector('#lme-btn-register-only');
      if (regOnlyBtn) {
        regOnlyBtn.addEventListener('click', () => this.registerLmeOnly());
      }

      // Clique fora fecha dropdowns internos
      document.addEventListener('click', (e) => {
        if (!this.isOpen) return;
        if (!e.target.closest('#lme-patient-combobox')) this.closePatientDropdown();
        if (!e.target.closest('#lme-cid-combobox')) this.closeCidDropdown();
        if (!e.target.closest('#lme-med-combobox')) this.closeMedDropdown();
        if (!e.target.closest('#lme-btn-templates') && !e.target.closest('#lme-templates-popover')) {
          this.closeTemplatesPopover();
        }
        if (!e.target.closest('#lme-patient-link-wrap')) {
          const pp = document.getElementById('lme-patient-picker-pop');
          if (pp) pp.classList.remove('is-open');
        }
      });
    },

    /* ---------------- Hooks Globais de Navegação, Atalhos e Preview ---------------- */
    attachGlobalListeners() {
      if (this._globalListenersBound) return;
      this._globalListenersBound = true;

      // Navegação pelo menu lateral: sair do Alto-Custo ao escolher outro item
      document.addEventListener('click', (e) => {
        if (!this.isOpen) return;
        const navPresc = e.target.closest('#nav-item-prescription, #sidebar-brand-btn');
        if (navPresc) {
          this.exitMode({ returnToPrescription: true });
          return;
        }
        const otherNav = e.target.closest('#nav-item-patients, #nav-item-internamento, #nav-item-rt, #nav-item-agenda, #nav-item-meds');
        if (otherNav) {
          this.exitMode({ silent: true });
        }
      }, true);

      // Rastreia Shift para passo fracionado instantâneo + Alt+F para Modo Frações no Alto-Custo
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Shift' || e.shiftKey) this._shiftHeld = true;
      }, { capture: true, passive: true });
      window.addEventListener('keyup', (e) => {
        if (e.key === 'Shift' || !e.shiftKey) this._shiftHeld = false;
      }, { capture: true, passive: true });
      window.addEventListener('blur', () => { this._shiftHeld = false; }, { passive: true });

      // Salva automaticamente o CID do paciente mesmo se o usuário imprimir via menu do navegador
      window.addEventListener('beforeprint', () => {
        if (this.isOpen && this.state.patientName.trim() && this.state.cidCode) {
          this.savePatientCidRecord();
        }
      });

      // Sincronização em tempo real de LMEs vindos do Firestore ou de outro PC
      window.addEventListener('prescript:sync-lmes', () => {
        if (this.isOpen) {
          this.checkPatientLinkAndRenewal();
        }
      });

      // Quando o campo #patient-name da Prescrição mudar para outro paciente, libera herança novamente
      const bindMainPatientWatcher = () => {
        const mainPat = document.getElementById('patient-name');
        if (!mainPat || mainPat.__lmeWatched) return;
        mainPat.__lmeWatched = true;
        mainPat.addEventListener('input', () => {
          this._ignoredPatientAfterClear = null;
        });
      };
      bindMainPatientWatcher();
      setTimeout(bindMainPatientWatcher, 1200);

      // Atalhos de teclado quando em modo Alto-Custo (Ctrl+P / Ctrl+Enter imprimem LME, Alt+F frações)
      document.addEventListener('keydown', (e) => {
        if (!this.isOpen) return;
        if (e.key === 'Escape') {
          if (this.patientDropOpen) { this.closePatientDropdown(); e.stopPropagation(); return; }
          if (this.cidOpen) { this.closeCidDropdown(); e.stopPropagation(); return; }
          if (this.medDropOpen) { this.closeMedDropdown(); e.stopPropagation(); return; }
          this.closeTemplatesPopover();
          return;
        }
        if (e.altKey) {
          const fracKey = (window.App?.config?.shortcutFraction || 'f').toLowerCase();
          if (e.key.toLowerCase() === fracKey) {
            e.preventDefault();
            e.stopPropagation();
            this.toggleFractionMode();
            return;
          }
        }
        if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P' || e.key === 'Enter')) {
          e.preventDefault();
          e.stopPropagation();
          this.printLME();
        }
      }, true);

      // Observa mudanças no #preview-container (ex: troca de Unidade ou paginação pelo HUD)
      const bindPreviewObserver = () => {
        const container = document.getElementById('preview-container');
        if (!container || container.__lmeObserved) return;
        container.__lmeObserved = true;
        const mo = new MutationObserver(() => {
          if (!this.isOpen || this._renderingPreview) return;
          // Se um App.render externo limpou ou injetou folhas fora do Alto-Custo, re-injeta mantendo somente LME + 6 meses
          const children = Array.from(container.children);
          const allLmeWorkspace = children.length > 0 && children.every((el) => el.getAttribute('data-lme-workspace') === '1');
          if (!allLmeWorkspace) {
            if (!this._previewSyncPending) {
              this._previewSyncPending = true;
              Promise.resolve().then(() => {
                this._previewSyncPending = false;
                if (this.isOpen) this.renderLiveWorkspacePreview();
              });
            }
            return;
          }
          // Sincroniza aba do switcher superior quando o usuário usa as setas < > do HUD inferior
          const pages = Array.from(container.children);
          const visIdx = pages.findIndex((p) => !p.classList.contains('hidden') && !p.classList.contains('page-inactive-pro'));
          if (visIdx >= 0 && visIdx !== this.previewPageIdx) {
            this.previewPageIdx = visIdx;
            this.syncPreviewSwitcherUI();
          }
        });
        mo.observe(container, { childList: true, attributes: true, subtree: true, attributeFilter: ['class'] });
      };
      bindPreviewObserver();
      setTimeout(bindPreviewObserver, 1200);
    },

    /* ---------------- Abertura e Saída do Modo Integrado Alto-Custo ---------------- */
    closeCompetingModules() {
      try { if (window.PrescriptInternamento?.isActive?.()) window.PrescriptInternamento.exitMode(true); } catch (_) {}
      try { if (window.PrescriptAgenda?.ui?.close) window.PrescriptAgenda.ui.close(); } catch (_) {}
      try { if (window.PrescriptManual?.close) window.PrescriptManual.close(); } catch (_) {}
      try { if (window.ManualMedicamentos?.active && window.ManualMedicamentos.close) window.ManualMedicamentos.close(); } catch (_) {}
      try { if (window.PrescriptRT?.active || document.body.classList.contains('rt-mode-active')) window.PrescriptRT?.close?.(); } catch (_) {}
      try { if (window.ResidenciaTerapeutica?.active && window.ResidenciaTerapeutica.close) window.ResidenciaTerapeutica.close(); } catch (_) {}
      document.body.classList.remove('rt-mode-active', 'manual-mode-active', 'agenda-mode-active', 'prontuario-mobile-open', 'pront-privacy-locked');
      // Fecha Pacientes diretamente sem chamar switchView('prescricao') (evita expor Prescrição ou disparar App.render() antes do LME)
      if (window.ProntuarioPanel) {
        window.ProntuarioPanel.activeView = 'prescricao';
        try { window.ProntuarioPanel.closeAllPopovers?.(); } catch (_) {}
      }
      const panePront = document.getElementById('panel-view-prontuario');
      if (panePront) panePront.hidden = true;
      const panePresc = document.getElementById('panel-view-prescricao');
      if (panePresc) panePresc.hidden = false;
      const backBtn = document.getElementById('panel-header-back-btn');
      if (backBtn) backBtn.classList.add('hidden');
      const counter = document.getElementById('panel-header-counter');
      if (counter) counter.classList.add('hidden');
      const titleEl = document.getElementById('panel-header-title');
      if (titleEl && titleEl.textContent !== 'Prescrição médica') titleEl.textContent = 'Prescrição médica';
      const sb = document.getElementById('prescription-pro-sidebar');
      if (sb) {
        sb.classList.remove('is-prontuario-active');
        sb.setAttribute('data-pront-subview', 'prescricao');
      }
      const pill = document.getElementById('pront-a4-pill');
      if (pill) pill.classList.add('hidden');
      const emptyEl = document.getElementById('pront-a4-empty');
      if (emptyEl) emptyEl.classList.add('hidden');
      const syncChip = document.getElementById('panel-sync-chip');
      if (syncChip) syncChip.classList.add('hidden');
      const pane = document.querySelector('.preview-pane');
      if (pane) pane.classList.remove('is-history-empty', 'is-history-preview', 'is-mobile-fullscreen-preview');
    },

    setSidebarActive(navId) {
      document.querySelectorAll('.sidebar-nav-item').forEach((el) => el.classList.remove('active'));
      const target = document.getElementById(navId);
      if (target) target.classList.add('active');
      if (window.PrescriptSidebarMotion && typeof window.PrescriptSidebarMotion.syncIndicator === 'function') {
        try { window.PrescriptSidebarMotion.syncIndicator(); } catch (_) {}
      }
      const badge = document.getElementById('lme-nav-badge');
      if (badge) badge.classList.toggle('hidden', !this.isOpen);
    },

    open(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();

      const panel = this.ensureInlinePanelDOM();
      if (!panel) return;
      // Ativa lme-mode-active ANTES de fechar módulos concorrentes (Internamento/Pacientes)
      // para que Prescrição JAMAIS vaze por 1 único frame na transição!
      document.body.classList.add('lme-mode-active');
      const sidebarEarly = document.getElementById('prescription-pro-sidebar');
      if (sidebarEarly) sidebarEarly.classList.add('is-lme-active');
      panel.classList.remove('hidden');

      this.closeCompetingModules();
      this.attachGlobalListeners();

      this.dirty = false;
      this.editingMedIdx = -1;
      this.expandedMonths = new Set();
      this.autoAnamneseCid = null;
      this._cidAutoFilledFromPatient = false;
      this.touched = { name: false, cns: false, cid: false };

      const App = window.App;
      // 1. Puxa medicações de alto custo da receita atual se existirem
      const highCostItems = (App && Array.isArray(App.items))
        ? App.items.filter((it) => typeof App.isHighCost === 'function' && App.isHighCost(it.med))
        : [];

      if (App) App.lmeIsAutoImported = highCostItems.length > 0;

      const importedItems = highCostItems.map((it) => {
        const clone = JSON.parse(JSON.stringify(it));
        clone.poso = stripLeadingUso(clone.poso);
        const q = calcDefaultMonthlyQty(clone);
        clone.imported = true;
        clone.monthlyQtys = Array.isArray(clone.monthlyQtys) && clone.monthlyQtys.length === 6
          ? clone.monthlyQtys.slice()
          : [q, q, q, q, q, q];
        return clone;
      });

      // 2. Puxa paciente da receita atual + prontuário (respeitando limpeza recente pela lixeira)
      const rawMainPatient = (document.getElementById('patient-name')?.value || '').trim();
      const activePatientName = (
        this._ignoredPatientAfterClear &&
        normalizeText(rawMainPatient) === this._ignoredPatientAfterClear
      ) ? '' : rawMainPatient;
      const matchedPatient = this.findPatientInProntuario(activePatientName);

      // Isola estado quando o paciente ativo mudou (evita vazamento de CNS/CID/ID de outro paciente)
      const prevNormName = normalizeText(this.state?.patientName || '');
      const nextNormName = normalizeText(activePatientName);
      if (nextNormName && prevNormName && nextNormName !== prevNormName) {
        this._activeLmeRecordId = null;
        this._lastAutoCidPatient = null;
        this._cidAutoFilledFromPatient = false;
      }

      // 3. Restaura rascunho automático compatível
      const draft = readJSON(LS_DRAFT, null);
      const useDraft = draft && (!activePatientName || normalizeText(draft.patientName) === nextNormName);
      const appLmeSamePatient = !!(App?.lmeData && (!activePatientName || !App.lmeData.patientName || normalizeText(App.lmeData.patientName) === nextNormName));

      const initialName = activePatientName || (useDraft ? draft.patientName : '') || (appLmeSamePatient ? (App?.lmeData?.patientName || '') : '');
      const initialCns = formatCNS(
        (matchedPatient?.cns) ||
        (useDraft ? draft.cns : '') ||
        (appLmeSamePatient ? (App?.lmeData?.cns || '') : '')
      );
      const initialTel = formatPhone(
        (matchedPatient?.tel || matchedPatient?.phone) ||
        (useDraft ? draft.tel : '') ||
        (appLmeSamePatient ? (App?.lmeData?.tel || '') : '')
      );

      const savedLmeItems = (useDraft && Array.isArray(draft.items) && draft.items.length > 0)
        ? JSON.parse(JSON.stringify(draft.items))
        : ((appLmeSamePatient && App?.lmeData?.items && Array.isArray(App.lmeData.items))
            ? JSON.parse(JSON.stringify(App.lmeData.items))
            : []);

      // Preserva ajustes prévios do LME (quantidades mensais / meds extras) e inclui novas medicações de alto custo da receita
      let mergedItems;
      if (savedLmeItems.length > 0) {
        mergedItems = savedLmeItems.slice();
        importedItems.forEach((imp) => {
          const impNorm = normalizeText(imp.med);
          if (!mergedItems.some((ex) => normalizeText(ex.med) === impNorm)) {
            mergedItems.push(imp);
          }
        });
      } else {
        mergedItems = importedItems;
      }

      this.state = {
        patientName: initialName,
        cns: initialCns,
        tel: initialTel,
        linkedPatientId: matchedPatient ? matchedPatient.id : null,
        items: mergedItems,
        cidCode: (useDraft ? draft.cidCode : '') || (appLmeSamePatient ? (App?.lmeData?.cidCode || '') : ''),
        cidDesc: (useDraft ? draft.cidDesc : '') || (appLmeSamePatient ? (App?.lmeData?.cidName || '') : ''),
        anamnese: (useDraft ? draft.anamnese : '') || (appLmeSamePatient ? (App?.lmeData?.anamnese || '') : ''),
        peso: (useDraft ? draft.peso : '') || (appLmeSamePatient ? (App?.lmeData?.peso || '') : ''),
        altura: (useDraft ? draft.altura : '') || (appLmeSamePatient ? (App?.lmeData?.altura || '') : ''),
        tratamentoPrevio: (useDraft ? draft.tratamentoPrevio : '') || (appLmeSamePatient ? (App?.lmeData?.tratamentoPrevio || 'nao') : 'nao'),
        tratamentoPrevioDesc: (useDraft ? draft.tratamentoPrevioDesc : '') || (appLmeSamePatient ? (App?.lmeData?.tratamentoPrevioDesc || '') : ''),
        capacidadeIncapaz: (useDraft ? draft.capacidadeIncapaz : '') || (appLmeSamePatient ? (App?.lmeData?.capacidadeIncapaz || 'nao') : 'nao'),
        capacidadeResponsavel: (useDraft ? draft.capacidadeResponsavel : '') || (appLmeSamePatient ? (App?.lmeData?.capacidadeResponsavel || '') : ''),
        observacoes: (useDraft ? draft.observacoes : '') || (appLmeSamePatient ? (App?.lmeData?.observacoes || '') : '')
      };

      this.state.items.forEach((it) => {
        it.poso = stripLeadingUso(it.poso);
        if (!Array.isArray(it.monthlyQtys) || it.monthlyQtys.length !== 6) {
          const q = calcDefaultMonthlyQty(it);
          it.monthlyQtys = [q, q, q, q, q, q];
        }
      });

      this.syncAppTempItems();

      // Se o paciente já teve LME anteriormente, aproveita CNS/CID/anamnese/dados clínicos vazios sem sobrescrever doses novas da receita
      if (this.state.patientName.trim()) {
        this.hydrateClinicalFieldsFromLastLme(this.state.patientName, { force: false });
        if (!this.state.cidCode) {
          this.applySavedPatientCidIfAny(this.state.patientName, { force: true });
        }
      }

      // Mostra compositor aberto quando ainda não há itens
      this.addMedOpen = this.state.items.length === 0;
      this.medSelectedValue = '';
      this.patientExtrasOpen = false;
      const medSearchEl = document.getElementById('lme-med-search-input');
      if (medSearchEl) medSearchEl.value = '';
      this.setComposerDose({ m: 0, t: 0, n: 0 });
      this.syncAddMedPanelVisibility();

      // Ativa o modo integrado na coluna principal e no pré-visualizador à direita
      this.isOpen = true;
      this.previewPageIdx = 0; // Sempre abre exibindo o Laudo LME (SUS) em tempo real!
      document.body.classList.add('lme-mode-active');
      const sidebar = document.getElementById('prescription-pro-sidebar');
      if (sidebar) sidebar.classList.add('is-lme-active');
      panel.classList.remove('hidden');

      const switcher = document.getElementById('lme-preview-switcher');
      if (switcher) switcher.classList.remove('hidden');

      this.setSidebarActive('nav-item-lme');

      this.syncInputsFromState();
      this.renderMeds();
      this.renderSelectedCidChip();
      this.renderTratQuickMeds();
      this.checkPatientLinkAndRenewal();
      this.renderLastFinalizedRxBanner();
      this.syncReturnToRxButton();

      const firstStep = !this.state.patientName.trim()
        ? 'paciente'
        : (this.state.items.length === 0 ? 'medicamento' : 'diagnostico');
      this.activeStep = firstStep;
      this.mirrorZone = firstStep;
      this.setActiveStep(firstStep);

      this.validateAndRefresh(false);

      // Refita zoom vetorial para o A4 do LME sincronamente antes do primeiro frame de pintura
      if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
        window.PreviewZoom.syncVisibleLayout(true);
      }

      setTimeout(() => {
        if (!this.isOpen) return;
        if (!this.state.patientName.trim()) {
          document.getElementById('lme-p-name')?.focus();
          this.closePatientDropdown();
        } else if (this.state.items.length === 0) {
          document.getElementById('lme-med-search-input')?.focus();
          this.closeMedDropdown();
        } else if (!this.state.cidCode) {
          document.getElementById('lme-cid-input')?.focus();
          this.closeCidDropdown();
        }
      }, 90);
    },

    exitMode(opts = {}) {
      if (!this.isOpen) {
        // Garante que lmeData nunca fique ativo fora da aba Alto-Custo
        if (window.App && window.App.lmeData && window.App.lmeData.active) {
          window.App.lmeData.active = false;
        }
        return;
      }

      // Preserva o preenchimento atual em rascunho antes de sair para que o médico retome ao voltar à aba Alto-Custo
      if (this.hasAnyContent()) {
        this.lastSavedAt = Date.now();
        writeJSON(LS_DRAFT, { ...this.state, savedAt: this.lastSavedAt });
      }

      this.isOpen = false;
      this.closePatientDropdown();
      this.closeCidDropdown();
      this.closeMedDropdown();
      this.closeTemplatesPopover();

      // Desativa a anexação do LME no gerador de receitas normais (impressão fica isolada à aba Alto-Custo)
      if (window.App && window.App.lmeData) {
        window.App.lmeData.active = false;
      }

      document.body.classList.remove('lme-mode-active');
      const sidebar = document.getElementById('prescription-pro-sidebar');
      if (sidebar) sidebar.classList.remove('is-lme-active');
      const panel = document.getElementById('lme-inline-panel');
      if (panel) panel.classList.add('hidden');
      const switcher = document.getElementById('lme-preview-switcher');
      if (switcher) switcher.classList.add('hidden');
      const badge = document.getElementById('lme-nav-badge');
      if (badge) badge.classList.add('hidden');

      // Só limpa manualmente #preview-container se o chamador NÃO for substituir a folha sincronamente no mesmo tick
      if (!opts.keepPreviewUntilReplaced && !opts.returnToPrescription) {
        const previewContainer = document.getElementById('preview-container');
        if (previewContainer && previewContainer.querySelector(':scope > .lme-live-vec-page, :scope > .lme-bg-page, :scope > [data-lme-live-rx]')) {
          this._renderingPreview = true;
          previewContainer.innerHTML = '';
          this._renderingPreview = false;
        }
      }

      if (this.draftTicker) { clearInterval(this.draftTicker); this.draftTicker = null; }

      if (opts.returnToPrescription) {
        const App = window.App;
        if (App) {
          App.includeWardSheet = false;
          App.currentPage = 0;
          if (typeof App.render === 'function') App.render({ rxImmediate: true });
          if (typeof App.updatePrintButton === 'function') App.updatePrintButton();
          if (App._deferredControlledReminder && App._deferredControlledReminder.queue?.length > 0) {
            const def = App._deferredControlledReminder;
            App._deferredControlledReminder = null;
            setTimeout(() => {
              if (typeof App.showBlueRecipeReminder === 'function') {
                App.showBlueRecipeReminder(def.patientName, def.queue);
              }
            }, 350);
          }
        }
        if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
          window.PreviewZoom.syncVisibleLayout(true);
        }
        this.setSidebarActive('nav-item-prescription');
        requestAnimationFrame(() => {
          if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
            window.PreviewZoom.syncVisibleLayout(true);
          }
        });
      }
    },

    hasActivePrescriptionForCurrentPatient() {
      const App = window.App;
      if (!App || !Array.isArray(App.items) || App.items.length === 0) return false;
      const rxName = normalizeText(document.getElementById('patient-name')?.value || '');
      const lmeName = normalizeText(this.state?.patientName || '');
      return !rxName || !lmeName || rxName === lmeName;
    },

    syncReturnToRxButton() {
      const btn = document.getElementById('lme-btn-back-to-rx');
      const lbl = document.getElementById('lme-btn-back-to-rx-label');
      if (!btn) return;
      const App = window.App;
      const count = (App && Array.isArray(App.items)) ? App.items.length : 0;
      if (count > 0) {
        if (lbl) lbl.textContent = `Receita (${count})`;
        btn.classList.remove('hidden');
      } else {
        btn.classList.add('hidden');
      }
    },

    hydrateClinicalFieldsFromLastLme(patientName, opts = {}) {
      const norm = normalizeText(patientName);
      if (!norm) return { hydrated: false, latest: null };
      const list = this.getPatientLmes(patientName);
      const latest = Array.isArray(list) && list.length > 0 ? list[0] : null;
      if (!latest) return { hydrated: false, latest: null };

      const force = Boolean(opts && opts.force);
      let hydrated = false;

      if ((force || !this.state.cns) && latest.cns) {
        this.state.cns = formatCNS(latest.cns);
        hydrated = true;
      }
      if ((force || !this.state.tel) && latest.tel) {
        this.state.tel = formatPhone(latest.tel);
        hydrated = true;
      }
      if ((force || !this.state.cidCode) && latest.cidCode) {
        this.state.cidCode = latest.cidCode;
        this.state.cidDesc = latest.cidDesc || '';
        this._lastAutoCidPatient = norm;
        this._cidAutoFilledFromPatient = true;
        hydrated = true;
      }
      if ((force || !this.state.anamnese) && latest.anamnese) {
        this.state.anamnese = latest.anamnese;
        hydrated = true;
      }
      if ((force || !this.state.peso) && latest.peso) {
        this.state.peso = latest.peso;
        hydrated = true;
      }
      if ((force || !this.state.altura) && latest.altura) {
        this.state.altura = latest.altura;
        hydrated = true;
      }
      if ((force || this.state.tratamentoPrevio !== 'sim') && latest.tratamentoPrevio === 'sim') {
        this.state.tratamentoPrevio = 'sim';
        if (latest.tratamentoPrevioDesc) this.state.tratamentoPrevioDesc = latest.tratamentoPrevioDesc;
        hydrated = true;
      }
      if ((force || this.state.capacidadeIncapaz !== 'sim') && latest.capacidadeIncapaz === 'sim') {
        this.state.capacidadeIncapaz = 'sim';
        if (latest.capacidadeResponsavel) this.state.capacidadeResponsavel = latest.capacidadeResponsavel;
        hydrated = true;
      }
      if ((force || !this.state.observacoes) && latest.observacoes) {
        this.state.observacoes = latest.observacoes;
        hydrated = true;
      }

      return { hydrated, latest };
    },

    openWithPrescriptionContext(snapshot) {
      if (!snapshot || !String(snapshot.patientName || '').trim()) {
        this.open();
        return false;
      }

      this._ignoredPatientAfterClear = null;
      this._activeLmeRecordId = null;
      this._renewedFromId = null;
      this._renewedFromMeta = null;

      if (!this.isOpen) {
        this.open();
      }

      const patientName = String(snapshot.patientName || '').trim();
      const matchedPatient = this.findPatientInProntuario(patientName);
      const rawItems = Array.isArray(snapshot.items) ? snapshot.items : [];
      const importedItems = rawItems.map((it) => {
        const clone = JSON.parse(JSON.stringify(it));
        clone.poso = stripLeadingUso(clone.poso);
        const q = calcDefaultMonthlyQty(clone);
        clone.imported = true;
        clone.monthlyQtys = Array.isArray(clone.monthlyQtys) && clone.monthlyQtys.length === 6
          ? clone.monthlyQtys.slice()
          : [q, q, q, q, q, q];
        return clone;
      });

      this.state = {
        patientName,
        cns: formatCNS(matchedPatient?.cns || ''),
        tel: formatPhone(matchedPatient?.tel || matchedPatient?.phone || ''),
        linkedPatientId: matchedPatient ? matchedPatient.id : null,
        items: importedItems,
        cidCode: '',
        cidDesc: '',
        anamnese: '',
        peso: '',
        altura: '',
        tratamentoPrevio: 'nao',
        tratamentoPrevioDesc: '',
        capacidadeIncapaz: 'nao',
        capacidadeResponsavel: '',
        observacoes: ''
      };

      const { hydrated, latest } = this.hydrateClinicalFieldsFromLastLme(patientName, { force: true });
      if (!this.state.cidCode) {
        this.applySavedPatientCidIfAny(patientName, { force: true });
      }

      this._importedFromRxMeta = {
        patientName,
        medCount: importedItems.length,
        hydratedFromLastLme: hydrated,
        lastLmeDate: latest?.recency?.issuedStr || '',
        source: snapshot.source || 'rx'
      };

      this.addMedOpen = importedItems.length === 0;
      this.syncAppTempItems();
      this.syncInputsFromState();
      this.syncAddMedPanelVisibility();
      this.renderMeds();
      this.renderSelectedCidChip();
      this.renderTratQuickMeds();
      this.checkPatientLinkAndRenewal();
      this.renderLastFinalizedRxBanner();
      this.syncReturnToRxButton();
      this.markDirty();

      const nextStep = !this.state.cidCode ? 'diagnostico' : 'medicamento';
      this.activeStep = nextStep;
      this.mirrorZone = nextStep;
      this.setActiveStep(nextStep);
      this.validateAndRefresh(false);
      this.renderLiveWorkspacePreview();

      if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
        window.PreviewZoom.syncVisibleLayout(true);
      }

      if (!this.state.cidCode) {
        setTimeout(() => document.getElementById('lme-cid-input')?.focus(), 80);
      }
      return true;
    },

    renderLastFinalizedRxBanner() {
      const el = document.getElementById('lme-last-rx-banner');
      if (!el) return;
      const snap = window.App?._lastFinalizedHighCostRx || null;
      const isFresh = snap && !snap.completed && Array.isArray(snap.items) && snap.items.length > 0 && (Date.now() - (snap.savedAt || 0) < 2 * 60 * 60 * 1000);
      const curNameNorm = normalizeText(this.state?.patientName || '');
      const snapNameNorm = normalizeText(snap?.patientName || '');
      const alreadyLoaded = Boolean(curNameNorm && curNameNorm === snapNameNorm && this.state?.items?.length > 0);

      if (!isFresh || alreadyLoaded) {
        el.classList.add('hidden');
        el.innerHTML = '';
        return;
      }

      const medsShort = snap.items.slice(0, 2).map((it) => String(it.med || '').trim()).filter(Boolean).join(' · ')
        + (snap.items.length > 2 ? ` +${snap.items.length - 2}` : '');
      const hist = this.getPatientLmes(snap.patientName);
      const latestRec = hist[0]?.recency || null;
      const badgeHtml = latestRec
        ? `<span class="lme-renewal-item-badge ${latestRec.isRecent ? 'is-amber' : 'is-ready'}">${escapeHtml(latestRec.isRecent ? `Vigente · ${latestRec.daysRemaining}d` : 'Pronto p/ renovar')}</span>`
        : `<span class="lme-renewal-item-badge is-ready">Receita recente</span>`;

      el.innerHTML = `
        <div class="lme-last-rx-main">
          <div class="lme-last-rx-top">
            <span class="lme-last-rx-kicker">Última receita registrada</span>
            ${badgeHtml}
          </div>
          <div class="lme-last-rx-name">${escapeHtml(snap.patientName.toUpperCase())}</div>
          <div class="lme-last-rx-meds" title="${escapeHtml(medsShort)}">${escapeHtml(medsShort)}</div>
        </div>
        <div class="lme-last-rx-actions">
          <button type="button" class="lme-last-rx-cta" id="lme-btn-pull-last-rx">
            ${ICONS.repeat}<span>Puxar p/ LME</span>
          </button>
          <button type="button" class="lme-last-rx-dismiss" id="lme-btn-dismiss-last-rx" title="Dispensar" aria-label="Dispensar">${ICONS.close}</button>
        </div>
      `;
      el.classList.remove('hidden');

      el.querySelector('#lme-btn-pull-last-rx')?.addEventListener('click', () => {
        this.openWithPrescriptionContext({
          patientName: snap.patientName,
          items: snap.items,
          source: 'last-rx-banner'
        });
      });
      el.querySelector('#lme-btn-dismiss-last-rx')?.addEventListener('click', () => {
        if (window.App?._lastFinalizedHighCostRx) window.App._lastFinalizedHighCostRx.completed = true;
        this.renderLastFinalizedRxBanner();
      });
    },

    closeImmediate() {
      this.exitMode({ returnToPrescription: true });
    },

    clearFromExternalReset(opts = {}) {
      if (opts && opts.ignoreCurrentPatientInput) {
        const curMain = normalizeText(document.getElementById('patient-name')?.value || '');
        this._ignoredPatientAfterClear = curMain || null;
      } else {
        this._ignoredPatientAfterClear = null;
      }

      this.state = {
        patientName: '',
        cns: '',
        tel: '',
        linkedPatientId: null,
        items: [],
        cidCode: '',
        cidDesc: '',
        anamnese: '',
        peso: '',
        altura: '',
        tratamentoPrevio: 'nao',
        tratamentoPrevioDesc: '',
        capacidadeIncapaz: 'nao',
        capacidadeResponsavel: '',
        observacoes: ''
      };
      this.editingMedIdx = -1;
      this.expandedMonths = new Set();
      this.addMedOpen = true;
      this.medSelectedValue = '';
      this.patientExtrasOpen = false;
      this.autoAnamneseCid = null;
      this._lastAutoCidPatient = null;
      this._cidAutoFilledFromPatient = false;
      this.previewPageIdx = 0;
      this.touched = { name: false, cns: false, cid: false };
      this.dirty = false;
      this._activeLmeRecordId = null;
      this._renewedFromId = null;
      this._renewedFromMeta = null;
      this._importedFromRxMeta = null;
      this._selectedHistoryLmeId = null;

      try { localStorage.removeItem(LS_DRAFT); } catch (_) {}
      if (window.App) {
        window.App.lmeData = null;
        window.App.lmeTempItems = [];
        window.App.lmeIsAutoImported = false;
      }

      const medSearchEl = document.getElementById('lme-med-search-input');
      if (medSearchEl) medSearchEl.value = '';
      const cidIn = document.getElementById('lme-cid-input');
      if (cidIn) cidIn.value = '';

      if (document.getElementById('lme-inline-panel')) {
        this.setComposerDose({ m: 0, t: 0, n: 0 });
        this.syncAddMedPanelVisibility();
        this.syncInputsFromState();
        this.renderMeds();
        this.renderSelectedCidChip();
        this.renderTratQuickMeds();
        this.checkPatientLinkAndRenewal();
        this.renderLastFinalizedRxBanner();
        this.syncReturnToRxButton();
        if (this.isOpen) {
          this.validateAndRefresh(false);
        }
      }
    },

    resetForLogout(options = {}) {
      const keepOfflineData = options && options.keepOfflineData === true;
      this._memDraft = null;
      this._memTemplates = [];
      this._memRecords = [];
      this._importedFromRxMeta = null;
      if (window.App) {
        window.App._lastFinalizedHighCostRx = null;
        window.App._pendingAutoLmeAfterPrint = false;
        window.App._deferredControlledReminder = null;
      }
      this.exitMode({ silent: true });
      this.clearFromExternalReset();
      try {
        localStorage.removeItem(LS_DRAFT);
        if (!keepOfflineData) {
          localStorage.removeItem(LS_LME_RECORDS);
          localStorage.removeItem(LS_HISTORY);
          localStorage.removeItem(LS_PATIENT_CIDS);
        }
      } catch (_) {}
    },

    resetForm() {
      const hasAnyData = !!(
        this.state.patientName.trim() ||
        this.state.cns.trim() ||
        this.state.tel.trim() ||
        this.state.items.length > 0 ||
        this.state.cidCode ||
        this.state.anamnese.trim() ||
        this.state.tratamentoPrevioDesc.trim() ||
        this.state.capacidadeResponsavel.trim()
      );
      if (!hasAnyData) {
        this.showToast('O formulário de alto custo já está limpo.');
        return;
      }

      this.clearFromExternalReset();
      this.jumpToSection('paciente', 'lme-p-name');
      this.showToast('Formulário limpo para novo paciente.');
    },

    jumpToSection(stepKey, focusId) {
      this.setActiveStep(stepKey);
      this.setMirrorZone(stepKey);
      const sec = document.getElementById(`lme-sec-${stepKey}`);
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (stepKey === 'medicamento' && !this.addMedOpen && this.state.items.length === 0) {
        this.addMedOpen = true;
        this.syncAddMedPanelVisibility();
      }
      const targetId = focusId || (
        stepKey === 'paciente'
          ? 'lme-p-name'
          : (stepKey === 'medicamento' ? 'lme-med-search-input' : 'lme-cid-input')
      );
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) el.focus();
      }, 160);
    },

    /* ---------------- Sincronização Estado ↔ DOM ---------------- */
    syncInputsFromState() {
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
      setVal('lme-p-name', this.state.patientName);
      setVal('lme-p-cns', this.state.cns);
      setVal('lme-tel', this.state.tel);
      setVal('lme-anamnese', this.state.anamnese);
      setVal('lme-peso', this.state.peso);
      setVal('lme-altura', this.state.altura);
      setVal('lme-trat-desc', this.state.tratamentoPrevioDesc);
      setVal('lme-cap-resp', this.state.capacidadeResponsavel);
      setVal('lme-obs', this.state.observacoes);
      setVal('lme-cid-select-compat', this.state.cidCode);

      const anam = document.getElementById('lme-anamnese');
      if (anam) this.autoResizeTextarea(anam);
      this.updateAnamneseCounter();
      this.syncRegenAnamneseButton();
      this.syncPatientExtrasUI();
      this.syncFractionModeUI();

      const panel = document.getElementById('lme-inline-panel');
      if (panel) {
        panel.querySelectorAll('.lme-seg-opt[data-trat]').forEach((b) => {
          const sel = b.dataset.trat === this.state.tratamentoPrevio;
          b.classList.toggle('is-selected', sel);
          b.setAttribute('aria-checked', sel ? 'true' : 'false');
        });
        const tratWrap = panel.querySelector('#lme-trat-desc-wrap');
        if (tratWrap) tratWrap.classList.toggle('hidden', this.state.tratamentoPrevio !== 'sim');

        panel.querySelectorAll('.lme-seg-opt[data-cap]').forEach((b) => {
          const sel = b.dataset.cap === (this.state.capacidadeIncapaz || 'nao');
          b.classList.toggle('is-selected', sel);
          b.setAttribute('aria-checked', sel ? 'true' : 'false');
        });
        const capWrap = panel.querySelector('#lme-cap-resp-wrap');
        if (capWrap) capWrap.classList.toggle('hidden', this.state.capacidadeIncapaz !== 'sim');
      }
    },

    syncPatientExtrasUI() {
      const extrasBtn = document.getElementById('lme-btn-toggle-patient-extras');
      const extrasWrap = document.getElementById('lme-patient-extra-fields');
      const badge = document.getElementById('lme-patient-extras-badge');
      if (extrasBtn) extrasBtn.setAttribute('aria-expanded', this.patientExtrasOpen ? 'true' : 'false');
      if (extrasWrap) extrasWrap.classList.toggle('hidden', !this.patientExtrasOpen);
      if (badge) {
        const hasFilled = !!(this.state.cns.trim() || this.state.tel.trim());
        badge.classList.toggle('hidden', !hasFilled);
      }
    },

    syncAppTempItems() {
      if (window.App) window.App.lmeTempItems = this.state.items;
    },

    markDirty() {
      this.dirty = true;
      this.lastSavedAt = Date.now();
      writeJSON(LS_DRAFT, { ...this.state, savedAt: this.lastSavedAt });
    },

    /* ---------------- Prontuário, Autocomplete Inline & Renovação ---------------- */
    getProntuarioPatients() {
      return (window.ProntuarioPanel && Array.isArray(window.ProntuarioPanel.patientsCache))
        ? window.ProntuarioPanel.patientsCache
        : [];
    },

    getUnifiedPatientSuggestions(query) {
      const q = normalizeText(query);
      const history = readJSON(LS_HISTORY, {});
      const map = new Map();

      this.getProntuarioPatients().forEach((p) => {
        const name = (p.displayName || p.name || '').trim();
        const norm = normalizeText(name);
        if (!norm) return;
        const prevLme = history[norm] || null;
        // Chave inclui ID único (ou prontuário/CNS) para não colidir pacientes homônimos
        const uniqKey = p.id ? `id:${p.id}` : (p.prontuario ? `pr:${p.prontuario}` : norm);
        map.set(uniqKey, {
          id: p.id || norm,
          name,
          cns: p.cns || prevLme?.cns || '',
          tel: p.tel || p.phone || prevLme?.tel || '',
          prontuario: p.prontuario || '',
          hasHistory: !!prevLme,
          historyCid: prevLme?.cidCode || '',
          fromProntuario: true
        });
      });

      const existingNames = new Set(Array.from(map.values()).map((x) => normalizeText(x.name)));
      Object.keys(history).forEach((norm) => {
        const h = history[norm];
        const name = (h && h.patientName || '').trim();
        if (!name || existingNames.has(norm)) return;
        map.set(`hist:${norm}`, {
          id: `hist-${norm}`,
          name,
          cns: h.cns || '',
          tel: h.tel || '',
          hasHistory: true,
          historyCid: h.cidCode || '',
          fromProntuario: false
        });
      });

      const arr = Array.from(map.values());
      const filtered = q ? arr.filter((p) => normalizeText(p.name).includes(q)) : arr;

      filtered.sort((a, b) => {
        if (q) {
          const aStarts = normalizeText(a.name).startsWith(q) ? 1 : 0;
          const bStarts = normalizeText(b.name).startsWith(q) ? 1 : 0;
          if (aStarts !== bStarts) return bStarts - aStarts;
        }
        if (a.hasHistory !== b.hasHistory) return a.hasHistory ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      });

      return filtered.slice(0, 7);
    },

    openPatientDropdown(query) {
      const listEl = document.getElementById('lme-patient-listbox');
      const input = document.getElementById('lme-p-name');
      if (!listEl || !input) return;

      const matches = this.getUnifiedPatientSuggestions(query);
      if (matches.length === 0 || (matches.length === 1 && normalizeText(matches[0].name) === normalizeText(query))) {
        this.closePatientDropdown();
        return;
      }

      this.patientDropItems = matches;
      this.patientDropActiveIdx = 0;

      listEl.innerHTML = `
        <div class="lme-dropdown-group-label">Toque para preencher automaticamente</div>
        ${matches.map((p, idx) => `
          <div class="lme-med-option ${idx === 0 ? 'is-active' : ''}" role="option" data-pat-idx="${idx}">
            <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${highlightQuery(p.name, query)}</span>
            ${p.hasHistory ? `<span class="lme-pat-badge is-history">LME${p.historyCid ? ` · ${escapeHtml(p.historyCid)}` : ''}</span>` : ''}
            ${p.cns ? `<span class="lme-pat-badge">CNS</span>` : ''}
          </div>
        `).join('')}
      `;

      listEl.querySelectorAll('.lme-med-option').forEach((opt) => {
        opt.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const chosen = this.patientDropItems[parseInt(opt.dataset.patIdx, 10)];
          if (chosen) this.applyPatientSuggestion(chosen);
        });
      });

      listEl.classList.add('is-open');
      input.setAttribute('aria-expanded', 'true');
      this.patientDropOpen = true;
    },

    closePatientDropdown() {
      const listEl = document.getElementById('lme-patient-listbox');
      const input = document.getElementById('lme-p-name');
      if (listEl) listEl.classList.remove('is-open');
      if (input) input.setAttribute('aria-expanded', 'false');
      this.patientDropOpen = false;
    },

    handlePatientKeydown(e) {
      if (!this.patientDropOpen || !this.patientDropItems.length) return;
      const listEl = document.getElementById('lme-patient-listbox');
      const opts = Array.from(listEl.querySelectorAll('.lme-med-option'));
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.patientDropActiveIdx = (this.patientDropActiveIdx + 1) % opts.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.patientDropActiveIdx = (this.patientDropActiveIdx - 1 + opts.length) % opts.length;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = this.patientDropItems[Math.max(0, this.patientDropActiveIdx)];
        if (chosen) this.applyPatientSuggestion(chosen);
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closePatientDropdown();
        return;
      } else {
        return;
      }
      opts.forEach((o, i) => o.classList.toggle('is-active', i === this.patientDropActiveIdx));
      opts[this.patientDropActiveIdx]?.scrollIntoView({ block: 'nearest' });
    },

    savePatientCidRecord() {
      const norm = normalizeText(this.state.patientName);
      if (!norm || !this.state.cidCode) return;
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        window.PrescriptRealtimeSync.upsertPatient({
          nome: this.state.patientName.trim(),
          cidCode: this.state.cidCode,
          cidDesc: this.state.cidDesc || '',
          cns: this.state.cns || undefined,
          telefone: this.state.tel || undefined
        });
        return;
      }
      const map = readJSON(LS_PATIENT_CIDS, {});
      map[norm] = {
        patientName: this.state.patientName.trim(),
        cidCode: this.state.cidCode,
        cidDesc: this.state.cidDesc || '',
        anamnese: this.state.anamnese || '',
        updatedAt: new Date().toISOString()
      };
      writeJSON(LS_PATIENT_CIDS, map);
    },

    getSavedPatientCid(name) {
      const norm = normalizeText(name);
      if (!norm) return null;
      if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
        const pat = window.PrescriptRealtimeSync.getPatientByName(name);
        const lmes = window.PrescriptRealtimeSync.getLmes() || [];
        const latestLme = lmes.find((l) => l && normalizeText(l.pacienteNome) === norm);
        const cidCode = pat?.ultimoCidCode || latestLme?.cidCode || '';
        if (!cidCode) return null;
        let desc = pat?.ultimoCidDesc || latestLme?.cidDesc || '';
        if (!desc) {
          const found = this.getAllCids().find((c) => c.code === cidCode);
          if (found) desc = found.desc;
        }
        return {
          cidCode,
          cidDesc: desc,
          anamnese: latestLme?.anamnese || ''
        };
      }
      const cidMap = readJSON(LS_PATIENT_CIDS, {});
      const history = readJSON(LS_HISTORY, {});
      const rec = cidMap[norm] || history[norm] || null;
      if (!rec || !rec.cidCode) return null;
      let desc = rec.cidDesc || '';
      if (!desc) {
        const found = this.getAllCids().find((c) => c.code === rec.cidCode);
        if (found) desc = found.desc;
      }
      return {
        cidCode: rec.cidCode,
        cidDesc: desc,
        anamnese: rec.anamnese || ''
      };
    },

    applySavedPatientCidIfAny(patientName, opts = {}) {
      const norm = normalizeText(patientName);
      if (!norm) return false;
      const saved = this.getSavedPatientCid(patientName);
      if (!saved) return false;

      const switchedPatient = this._lastAutoCidPatient !== norm;
      if (!opts.force && !switchedPatient) return false;
      // Não sobrescreve se o médico já escolheu manualmente um CID para este mesmo paciente
      if (!opts.force && this.state.cidCode && !this._cidAutoFilledFromPatient && !switchedPatient) {
        return false;
      }

      this._lastAutoCidPatient = norm;
      this._cidAutoFilledFromPatient = true;
      this.state.cidCode = saved.cidCode;
      this.state.cidDesc = saved.cidDesc;

      const compatEl = document.getElementById('lme-cid-select-compat');
      if (compatEl) compatEl.value = saved.cidCode;

      // Preenche justificativa associada ao CID automaticamente se vazia ou auto-gerada
      if (!this.state.anamnese.trim() || this.autoAnamneseCid || switchedPatient) {
        const generated = buildAnamneseForCid(saved.cidCode, saved.cidDesc, this.getMedsSummaryText());
        this.state.anamnese = generated;
        this.autoAnamneseCid = saved.cidCode;
        const anam = document.getElementById('lme-anamnese');
        if (anam) {
          anam.value = generated;
          this.autoResizeTextarea(anam);
          this.updateAnamneseCounter();
        }
      }

      this.renderSelectedCidChip();
      this.syncRegenAnamneseButton();
      return true;
    },

    applyPatientSuggestion(p) {
      const switched = normalizeText(this.state.patientName) !== normalizeText(p.name || '') ||
        (p.id && this.state.linkedPatientId && p.id !== this.state.linkedPatientId);
      if (switched) {
        this._activeLmeRecordId = null;
        this._renewedFromId = null;
        this._renewedFromMeta = null;
        this._selectedHistoryLmeId = null;
        this._lastAutoCidPatient = null;
        this._cidAutoFilledFromPatient = false;
        this.autoAnamneseCid = null;
        this.editingMedIdx = -1;
        this.expandedMonths = new Set();
        this.state.items = [];
        this.state.cns = '';
        this.state.tel = '';
        this.state.cidCode = '';
        this.state.cidDesc = '';
        this.state.anamnese = '';
        this.state.peso = '';
        this.state.altura = '';
        this.state.tratamentoPrevio = 'nao';
        this.state.tratamentoPrevioDesc = '';
        this.state.capacidadeIncapaz = 'nao';
        this.state.capacidadeResponsavel = '';
        this.state.observacoes = '';
        this.addMedOpen = true;
      }
      this.state.patientName = p.name || '';
      this.state.linkedPatientId = p.fromProntuario ? (p.id || null) : null;
      if (p.cns) this.state.cns = formatCNS(p.cns);
      if (p.tel) this.state.tel = formatPhone(p.tel);
      this.closePatientDropdown();
      const autoCid = this.applySavedPatientCidIfAny(this.state.patientName, { force: switched });
      if (switched) {
        this.syncAppTempItems();
        this.syncAddMedPanelVisibility();
        this.renderMeds();
        this.renderSelectedCidChip();
        this.renderTratQuickMeds();
      }
      this.syncInputsFromState();
      this.markDirty();
      this.checkPatientLinkAndRenewal();
      this.validateAndRefresh(false);
      if (autoCid) {
        this.showToast(`CID ${this.state.cidCode} preenchido automaticamente para este paciente.`);
      }
    },

    findPatientInProntuario(name) {
      const norm = normalizeText(name);
      if (!norm) return null;
      return this.getProntuarioPatients().find((p) => normalizeText(p.displayName || p.name) === norm) || null;
    },

    checkPatientLinkAndRenewal() {
      const wrap = document.getElementById('lme-patient-link-wrap');
      if (!wrap) return;
      const matched = this.findPatientInProntuario(this.state.patientName);
      this.state.linkedPatientId = matched ? matched.id : null;
      const allPatients = this.getProntuarioPatients();

      if (matched) {
        wrap.innerHTML = `
          <span class="lme-linked-chip">${ICONS.link}<span>Vinculado</span></span>
          <button type="button" class="lme-link-btn" id="lme-btn-switch-patient">Trocar</button>
          <div class="lme-floating-popover" id="lme-patient-picker-pop"></div>
        `;
      } else if (allPatients.length > 0) {
        wrap.innerHTML = `
          <button type="button" class="lme-link-btn" id="lme-btn-switch-patient">${ICONS.link}<span>Prontuário</span></button>
          <div class="lme-floating-popover" id="lme-patient-picker-pop"></div>
        `;
      } else {
        wrap.innerHTML = '';
      }

      const switchBtn = document.getElementById('lme-btn-switch-patient');
      if (switchBtn) {
        switchBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.togglePatientPicker();
        });
      }

      // Histórico de Alto-Custo (LME) do paciente + alerta < 6 meses + seleção/renovação
      const bar = document.getElementById('lme-renewal-bar');
      const listEl = document.getElementById('lme-renewal-list');
      const titleEl = document.getElementById('lme-renewal-title');
      const textEl = document.getElementById('lme-renewal-text');
      const iconEl = document.getElementById('lme-renewal-icon');
      const ctaEl = document.getElementById('lme-btn-copy-last');
      const norm = normalizeText(this.state.patientName);

      if (norm && this._lastAutoCidPatient !== norm) {
        this.applySavedPatientCidIfAny(this.state.patientName);
      }

      this.syncActiveRenewalPillUI();

      const patientLmes = norm ? this.getPatientLmes(this.state.patientName) : [];
      if (patientLmes.length > 0 && bar) {
        // Garante que existe um registro selecionado para renovação
        if (!this._selectedHistoryLmeId || !patientLmes.some((r) => r.id === this._selectedHistoryLmeId)) {
          this._selectedHistoryLmeId = patientLmes[0].id;
        }
        const selectedRec = patientLmes.find((r) => r.id === this._selectedHistoryLmeId) || patientLmes[0];
        const recentLmes = patientLmes.filter((r) => r.recency && r.recency.isRecent);
        const mostRecent = recentLmes[0] || null;
        const hasRecentWarning = Boolean(mostRecent);

        bar.classList.toggle('is-recent-warning', hasRecentWarning);
        bar.classList.toggle('is-renewable', !hasRecentWarning);
        if (iconEl) iconEl.innerHTML = hasRecentWarning ? ICONS.warnTriangle : ICONS.history;

        if (hasRecentWarning) {
          const rec = mostRecent.recency;
          if (titleEl) {
            titleEl.textContent = 'Alto-Custo recente (< 6 meses)';
          }
          if (textEl) {
            const medsShort = mostRecent.items.slice(0, 2).map((it) => it.med).join(', ') + (mostRecent.items.length > 2 ? ` +${mostRecent.items.length - 2}` : '');
            textEl.textContent = `Emitido em ${rec.issuedStr} (${rec.elapsedText}) · ${rec.remainingText}.${mostRecent.cidCode ? ` CID ${mostRecent.cidCode}` : ''}${medsShort ? ` · ${medsShort}` : ''}`;
          }
          if (ctaEl) {
            ctaEl.innerHTML = `${ICONS.repeat}<span>Renovar</span>`;
            ctaEl.title = 'Selecionar e carregar este Alto-Custo para renovação';
          }
        } else {
          const rec = selectedRec.recency;
          if (titleEl) {
            titleEl.textContent = patientLmes.length === 1
              ? 'Alto-Custo anterior pronto para renovação'
              : `${patientLmes.length} Alto-Custos registrados`;
          }
          if (textEl) {
            textEl.textContent = `Último emitido em ${rec.issuedStr} (${rec.elapsedText})${selectedRec.cidCode ? ` · CID ${selectedRec.cidCode}` : ''} · 6 meses completos.`;
          }
          if (ctaEl) {
            ctaEl.innerHTML = `${ICONS.repeat}<span>Renovar LME</span>`;
            ctaEl.title = 'Carregar dados do Alto-Custo selecionado para renovação';
          }
        }

        if (listEl) {
          listEl.innerHTML = patientLmes.slice(0, 6).map((rec) => {
            const isSel = rec.id === this._selectedHistoryLmeId;
            const isRec = Boolean(rec.recency && rec.recency.isRecent);
            const medsLabel = rec.items.length > 0
              ? rec.items.slice(0, 2).map((it) => it.med).join(' · ') + (rec.items.length > 2 ? ` +${rec.items.length - 2}` : '')
              : 'Sem medicação listada';
            return `
              <div class="lme-renewal-item${isSel ? ' is-selected' : ''}${isRec ? ' is-recent' : ''}" role="option" aria-selected="${isSel ? 'true' : 'false'}" data-lme-hist-id="${escapeHtml(rec.id)}">
                <div class="lme-renewal-item-main">
                  <div class="lme-renewal-item-top">
                    <span class="lme-renewal-item-date">${escapeHtml(rec.recency.issuedStr)}</span>
                    ${rec.cidCode ? `<span class="lme-renewal-item-cid">CID ${escapeHtml(rec.cidCode)}</span>` : ''}
                    <span class="lme-renewal-item-badge ${isRec ? 'is-amber' : 'is-ready'}">${escapeHtml(rec.recency.shortBadge)}</span>
                  </div>
                  <div class="lme-renewal-item-meds" title="${escapeHtml(rec.medsSummary)}">${escapeHtml(medsLabel)}</div>
                </div>
                <button type="button" class="lme-renewal-item-btn" data-lme-renew-id="${escapeHtml(rec.id)}" title="Selecionar e renovar este Alto-Custo">
                  ${ICONS.repeat}<span>Renovar</span>
                </button>
              </div>
            `;
          }).join('');
          listEl.classList.remove('hidden');

          listEl.querySelectorAll('[data-lme-hist-id]').forEach((row) => {
            row.addEventListener('click', (e) => {
              if (e.target.closest('[data-lme-renew-id]')) return;
              this._selectedHistoryLmeId = row.dataset.lmeHistId;
              this.checkPatientLinkAndRenewal();
            });
          });
          listEl.querySelectorAll('[data-lme-renew-id]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              this.copyLastPatientLME(btn.dataset.lmeRenewId);
            });
          });
        }

        bar.classList.remove('hidden');
      } else if (bar) {
        bar.classList.remove('is-recent-warning', 'is-renewable');
        bar.classList.add('hidden');
        if (listEl) {
          listEl.innerHTML = '';
          listEl.classList.add('hidden');
        }
      }

      this.renderUnitHistoryCard();
      this.syncPatientExtrasUI();
    },

    syncActiveRenewalPillUI() {
      const pill = document.getElementById('lme-active-renewal-pill');
      const txt = document.getElementById('lme-active-renewal-text');
      if (!pill || !txt) return;
      if (this._renewedFromMeta) {
        const m = this._renewedFromMeta;
        txt.textContent = `Renovando Alto-Custo de ${m.dateStr || 'anterior'}${m.cidCode ? ` · CID ${m.cidCode}` : ''} (gerará novo registro)`;
        pill.classList.remove('hidden');
      } else if (this._importedFromRxMeta) {
        const m = this._importedFromRxMeta;
        const medTxt = `${m.medCount} ${m.medCount === 1 ? 'medicação' : 'medicações'} da receita`;
        const extra = m.hydratedFromLastLme ? ' · dados clínicos anteriores aproveitados' : '';
        txt.textContent = `Continuidade da receita · ${medTxt}${extra}`;
        pill.classList.remove('hidden');
      } else {
        pill.classList.add('hidden');
      }
    },

    renderUnitHistoryCard() {
      const card = document.getElementById('lme-unit-history-card');
      if (!card) return;
      const norm = normalizeText(this.state.patientName);
      // Quando já há paciente digitado com LME próprio, o card específico dele já está visível acima
      const allLmes = this.getAllLmeRecords();
      if (allLmes.length === 0 || (norm && this.getPatientLmes(this.state.patientName).length > 0)) {
        card.classList.add('hidden');
        card.innerHTML = '';
        return;
      }

      const visibleCount = this._unitHistoryExpanded ? Math.min(12, allLmes.length) : Math.min(3, allLmes.length);
      const slice = allLmes.slice(0, visibleCount);
      const recentTotal = allLmes.filter((r) => r.recency && r.recency.isRecent).length;

      card.innerHTML = `
        <div class="lme-uh-head">
          <div class="lme-uh-title-wrap">
            ${ICONS.history}
            <span class="lme-uh-title">Alto-Custos gerados (${allLmes.length})</span>
            ${recentTotal > 0 ? `<span class="lme-uh-pill is-amber">${recentTotal} &lt; 6m</span>` : ''}
          </div>
          ${allLmes.length > 3 ? `
            <button type="button" class="lme-uh-toggle" id="lme-uh-toggle-btn">
              ${this._unitHistoryExpanded ? 'Mostrar menos' : `Ver mais (${allLmes.length})`}
            </button>
          ` : ''}
        </div>
        <div class="lme-uh-list">
          ${slice.map((rec) => {
            const isRec = Boolean(rec.recency && rec.recency.isRecent);
            const medsShort = rec.items.slice(0, 2).map((it) => it.med).join(' · ') + (rec.items.length > 2 ? ` +${rec.items.length - 2}` : '');
            return `
              <div class="lme-uh-row" data-uh-lme-id="${escapeHtml(rec.id)}">
                <div class="lme-uh-row-info">
                  <div class="lme-uh-row-top">
                    <span class="lme-uh-row-name">${escapeHtml(rec.patientName)}</span>
                    <span class="lme-renewal-item-badge ${isRec ? 'is-amber' : 'is-ready'}">${escapeHtml(rec.recency.shortBadge)}</span>
                  </div>
                  <div class="lme-uh-row-sub">${escapeHtml(rec.recency.issuedStr)}${rec.cidCode ? ` · CID ${escapeHtml(rec.cidCode)}` : ''} · ${escapeHtml(medsShort || 'LME')}</div>
                </div>
                <button type="button" class="lme-renewal-item-btn" data-uh-renew-id="${escapeHtml(rec.id)}" title="Selecionar e renovar este Alto-Custo">
                  ${ICONS.repeat}<span>Renovar</span>
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
      card.classList.remove('hidden');

      card.querySelector('#lme-uh-toggle-btn')?.addEventListener('click', () => {
        this._unitHistoryExpanded = !this._unitHistoryExpanded;
        this.renderUnitHistoryCard();
      });
      card.querySelectorAll('[data-uh-renew-id]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.loadLmeRecordIntoForm(btn.dataset.uhRenewId, { asRenewal: true });
        });
      });
      card.querySelectorAll('[data-uh-lme-id]').forEach((row) => {
        row.addEventListener('click', (e) => {
          if (e.target.closest('[data-uh-renew-id]')) return;
          this.loadLmeRecordIntoForm(row.dataset.uhLmeId, { asRenewal: true });
        });
      });
    },

    evaluateLmeRecency(recordOrDate, nowDate) {
      return evaluateLmeRecency(recordOrDate, nowDate);
    },

    getAllLmeRecords() {
      return readAllStoredLmeRecords();
    },

    getPatientLmes(patientNameOrId) {
      const raw = String(patientNameOrId || '').trim();
      const norm = normalizeText(raw);
      if (!norm && !raw) return [];
      return readAllStoredLmeRecords().filter((rec) => {
        if (rec.pacienteId && rec.pacienteId === raw) return true;
        return Boolean(norm && rec.normalizedName === norm);
      });
    },

    getRecentPatientLmes(patientNameOrId, excludeId = null) {
      return this.getPatientLmes(patientNameOrId).filter((rec) => {
        if (excludeId && rec.id === excludeId) return false;
        return Boolean(rec.recency && rec.recency.isRecent);
      });
    },

    loadLmeRecordIntoForm(recordOrId, options = {}) {
      const asRenewal = options.asRenewal !== false;
      const rec = (recordOrId && typeof recordOrId === 'object')
        ? normalizeLmeRecord(recordOrId)
        : this.getAllLmeRecords().find((r) => r.id === String(recordOrId || ''));
      if (!rec) return false;

      this._ignoredPatientAfterClear = null;
      this.editingMedIdx = -1;
      this.expandedMonths = new Set();

      if (asRenewal) {
        // Renovação sempre gera um NOVO registro preservando o histórico anterior!
        this._activeLmeRecordId = null;
        this._renewedFromId = rec.id;
        this._renewedFromMeta = {
          id: rec.id,
          dateStr: rec.recency ? rec.recency.issuedStr : formatBrDate(rec.dateObj),
          cidCode: rec.cidCode || ''
        };
      } else {
        this._activeLmeRecordId = rec.id;
        this._renewedFromId = rec.renovadoDeId || null;
        this._renewedFromMeta = null;
      }

      this._selectedHistoryLmeId = rec.id;
      this._lastAutoCidPatient = rec.normalizedName;

      this.state.patientName = rec.patientName || '';
      this.state.cns = formatCNS(rec.cns || '');
      this.state.tel = formatPhone(rec.tel || '');
      this.state.items = Array.isArray(rec.items)
        ? JSON.parse(JSON.stringify(rec.items)).map((it) => {
            it.poso = stripLeadingUso(it.poso);
            if (!Array.isArray(it.monthlyQtys) || it.monthlyQtys.length !== 6) {
              const q = calcDefaultMonthlyQty(it);
              it.monthlyQtys = [q, q, q, q, q, q];
            }
            return it;
          })
        : [];
      this.addMedOpen = this.state.items.length === 0;
      this.state.cidCode = rec.cidCode || '';
      this.state.cidDesc = rec.cidDesc || '';
      this.state.anamnese = rec.anamnese || '';
      this.state.peso = rec.peso || '';
      this.state.altura = rec.altura || '';
      this.state.tratamentoPrevio = rec.tratamentoPrevio === 'sim' ? 'sim' : 'nao';
      this.state.tratamentoPrevioDesc = rec.tratamentoPrevioDesc || '';
      this.state.capacidadeIncapaz = rec.capacidadeIncapaz === 'sim' ? 'sim' : 'nao';
      this.state.capacidadeResponsavel = rec.capacidadeResponsavel || '';
      this.state.observacoes = rec.observacoes || '';

      this.syncAppTempItems();
      this.syncInputsFromState();
      this.syncAddMedPanelVisibility();
      this.renderMeds();
      this.renderSelectedCidChip();
      this.renderTratQuickMeds();
      this.checkPatientLinkAndRenewal();
      this.markDirty();
      this.validateAndRefresh(false);
      this.renderLiveWorkspacePreview();

      if (!options.silent) {
        const dtLabel = rec.recency ? rec.recency.issuedStr : '';
        this.showToast(
          asRenewal
            ? `Alto-Custo${dtLabel ? ` de ${dtLabel}` : ''} carregado para renovação! Revise e imprima ou registre.`
            : `Alto-Custo${dtLabel ? ` de ${dtLabel}` : ''} carregado.`
        );
      }
      return true;
    },

    openForRenewal(recordOrId) {
      const rec = (recordOrId && typeof recordOrId === 'object')
        ? normalizeLmeRecord(recordOrId)
        : this.getAllLmeRecords().find((r) => r.id === String(recordOrId || ''));
      if (!rec) return false;

      if (!this.isOpen) {
        this.open();
      }
      const loaded = this.loadLmeRecordIntoForm(rec, { asRenewal: true });
      if (loaded) {
        this.setActiveStep('medicamento');
        this.setMirrorZone('medicamento');
        if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
          window.PreviewZoom.syncVisibleLayout(true);
        }
      }
      return loaded;
    },

    togglePatientPicker() {
      const pop = document.getElementById('lme-patient-picker-pop');
      if (!pop) return;
      if (pop.classList.contains('is-open')) {
        pop.classList.remove('is-open');
        return;
      }
      const list = this.getProntuarioPatients().slice(0, 12);
      pop.innerHTML = `
        <div class="lme-dropdown-group-label" style="padding-top:2px;">Selecionar do prontuário</div>
        ${list.map((p) => `
          <button type="button" class="lme-pop-item" data-pid="${escapeHtml(p.id)}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p.displayName || p.name)}</span>
            <span style="font-size:11px;color:var(--lme-text-muted);flex-shrink:0;">${p.cns ? 'CNS' : `${(p.recipes || []).length} rec.`}</span>
          </button>
        `).join('')}
      `;
      pop.querySelectorAll('.lme-pop-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const p = this.getProntuarioPatients().find((x) => String(x.id) === btn.dataset.pid);
          if (!p) return;
          pop.classList.remove('is-open');
          this.applyPatientSuggestion({
            id: p.id,
            name: p.displayName || p.name || '',
            cns: p.cns || '',
            tel: p.tel || p.phone || '',
            fromProntuario: true
          });
        });
      });
      pop.classList.add('is-open');
    },

    copyLastPatientLME(recordId = null) {
      const patientLmes = this.getPatientLmes(this.state.patientName);
      const target = recordId
        ? (patientLmes.find((r) => r.id === recordId) || patientLmes[0])
        : patientLmes[0];
      if (!target) return;
      this.loadLmeRecordIntoForm(target, { asRenewal: true });
    },

    /* ---------------- Passo 2: Posologia estilo Prescrição, Frações & Scroll ---------------- */
    getHighCostCatalog() {
      return typeof ALTO_CUSTO_MEDS !== 'undefined' ? ALTO_CUSTO_MEDS : [];
    },

    syncAddMedPanelVisibility() {
      const panel = document.getElementById('lme-add-med-panel');
      const trigger = document.getElementById('lme-btn-toggle-add-med');
      if (!panel || !trigger) return;
      const hasItems = this.state.items.length > 0;
      if (!hasItems) {
        this.addMedOpen = true;
        panel.classList.remove('hidden');
        trigger.classList.add('hidden');
      } else {
        panel.classList.toggle('hidden', !this.addMedOpen);
        trigger.classList.remove('hidden');
        const span = trigger.querySelector('span');
        if (span) span.textContent = this.addMedOpen ? 'Ocultar busca' : 'Incluir outra medicação';
      }
    },

    toggleFractionMode(forceState) {
      this.fractionMode = typeof forceState === 'boolean' ? forceState : !this.fractionMode;
      this.syncFractionModeUI();
      if (this.isOpen) {
        this.showToast(
          this.fractionMode
            ? 'Modo frações ativado (1/4 · 1/2 · 3/4).'
            : 'Modo frações desativado (comprimidos inteiros).'
        );
      }
    },

    syncFractionModeUI() {
      const btn = document.getElementById('lme-btn-fraction-mode');
      const lbl = document.getElementById('lme-fraction-toggle-lbl');
      if (btn) {
        btn.classList.toggle('is-active', this.fractionMode);
        btn.setAttribute('aria-pressed', this.fractionMode ? 'true' : 'false');
      }
      if (lbl) {
        lbl.textContent = this.fractionMode ? 'Frações · ¼ ½' : 'Frações';
      }
    },

    setComposerDose(doseObj) {
      this.composerDose = {
        m: parseDoseNum(doseObj.m),
        t: parseDoseNum(doseObj.t),
        n: parseDoseNum(doseObj.n)
      };
      ['m', 't', 'n'].forEach((p) => {
        const inp = document.getElementById(`lme-dose-${p}`);
        if (inp) inp.value = formatDoseNum(this.composerDose[p]);
      });
      this.syncStepperCardHighlights();
      this.updateComposerSummary();
    },

    syncStepperCardHighlights() {
      ['m', 't', 'n'].forEach((p) => {
        const col = document.querySelector(`#lme-inline-panel .lme-pro-stepper-col[data-period="${p}"]`);
        const cap = col?.querySelector('.lme-pro-stepper-capsule');
        const active = (this.composerDose[p] || 0) > 0;
        if (col) col.classList.toggle('has-value', active);
        if (cap) cap.classList.toggle('is-dose-active', active);
      });
    },

    updateComposerSummary() {
      const calcEl = document.getElementById('lme-composer-calc');
      const addBtn = document.getElementById('lme-btn-confirm-add-med');
      if (!calcEl) return;

      const medVal = this.resolveComposerMedValue();
      const totalDay = (this.composerDose.m || 0) + (this.composerDose.t || 0) + (this.composerDose.n || 0);

      if (medVal && totalDay > 0) {
        const monthly = Math.max(1, Math.ceil(totalDay * 30));
        const total6m = monthly * 6;
        const parts = parseMedParts(medVal);
        const medShort = parts.conc ? `${parts.name} ${parts.conc}` : parts.name;
        calcEl.innerHTML = `<span class="lme-calc-ready">${escapeHtml(medShort)}</span> · <strong>${monthly}/mês</strong> (${total6m} em 6 meses)`;
        if (addBtn) addBtn.classList.add('is-ready');
      } else if (medVal) {
        const parts = parseMedParts(medVal);
        calcEl.textContent = `${parts.name} selecionado — ajuste a posologia acima.`;
        if (addBtn) addBtn.classList.remove('is-ready');
      } else if (totalDay > 0) {
        const monthly = Math.max(1, Math.ceil(totalDay * 30));
        calcEl.textContent = `Dose (${monthly}/mês) — busque a medicação acima.`;
        if (addBtn) addBtn.classList.remove('is-ready');
      } else {
        calcEl.textContent = 'Busque a medicação e ajuste a dose (role o mouse ou use − / +).';
        if (addBtn) addBtn.classList.remove('is-ready');
      }
    },

    resolveComposerMedValue() {
      const inp = document.getElementById('lme-med-search-input');
      const raw = inp ? inp.value : '';
      return this.medSelectedValue || this.getHighCostCatalog().find((m) => normalizeText(m) === normalizeText(raw)) || '';
    },

    renderMeds() {
      const container = document.getElementById('lme-added-meds');
      const countBadge = document.getElementById('lme-meds-count-badge');
      if (!container) return;

      const groups = this.getLmeGroups();
      const multiGroup = groups.length > 1;
      const groupIndexByKey = new Map();
      groups.forEach((g, idx) => groupIndexByKey.set(g.key, idx));

      if (countBadge) {
        if (this.state.items.length > 0) {
          const baseTxt = `${this.state.items.length} ${this.state.items.length === 1 ? 'incluída' : 'incluídas'}`;
          countBadge.textContent = multiGroup ? `${baseTxt} · ${groups.length} LMEs` : baseTxt;
        } else {
          countBadge.textContent = '';
        }
      }

      this.syncAddMedPanelVisibility();

      if (this.state.items.length === 0) {
        container.innerHTML = '';
        return;
      }

      const groupBannerHtml = multiGroup ? `
        <div class="lme-group-banner" role="status">
          ${ICONS.doc}
          <span><strong>${groups.length} LMEs separadas:</strong> fármacos diferentes geram laudo e receita de 6 meses independentes.</span>
        </div>
      ` : '';

      container.innerHTML = groupBannerHtml + this.state.items.map((item, idx) => {
        const parts = parseMedParts(item.med);
        const subst = extractActiveSubstance(item.med);
        const gIdx = groupIndexByKey.has(subst.key) ? groupIndexByKey.get(subst.key) : 0;
        const qtys = Array.isArray(item.monthlyQtys) && item.monthlyQtys.length === 6
          ? item.monthlyQtys
          : Array(6).fill(calcDefaultMonthlyQty(item));
        const total6m = qtys.reduce((acc, n) => acc + (parseInt(n, 10) || 0), 0);
        const allSame = qtys.every((q) => parseInt(q, 10) === parseInt(qtys[0], 10));
        const monthsExpanded = this.expandedMonths.has(idx);
        const isEditing = this.editingMedIdx === idx;
        const d = item.data || { m: 0, t: 0, n: 0 };

        const summaryText = allSame
          ? `<strong>${qtys[0]}/mês</strong> · Total 6m: <strong>${total6m}</strong>`
          : `Personalizado · Total: <strong>${total6m}</strong>`;

        return `
          <article class="lme-med-card" data-med-idx="${idx}">
            <div class="lme-med-card-top">
              <div class="lme-med-ident">
                <div class="lme-med-icon-box">${ICONS.pill}</div>
                <div class="lme-med-meta">
                  <div class="lme-med-title-row">
                    <span class="lme-med-name">${escapeHtml(parts.name)}</span>
                    ${parts.conc ? `<span class="lme-conc-chip">${escapeHtml(parts.conc)}</span>` : ''}
                    ${multiGroup ? `<button type="button" class="lme-group-chip" data-action="jump-group" data-group-idx="${gIdx}" title="Ver LME ${gIdx + 1} (${escapeHtml(subst.label)}) no pré-visualizador">LME ${gIdx + 1}</button>` : ''}
                    ${item.imported ? `<span class="lme-imported-chip">${ICONS.check}<span>Da receita</span></span>` : ''}
                  </div>
                  <div class="lme-med-poso">${escapeHtml(formatPosoClean(item.poso))}</div>
                </div>
              </div>
              <div class="lme-med-actions">
                <button type="button" class="lme-card-btn ${isEditing ? 'is-active' : ''}" data-action="edit-med" data-idx="${idx}">
                  ${ICONS.edit}<span>${isEditing ? 'Fechar' : 'Dose'}</span>
                </button>
                <button type="button" class="lme-card-btn is-danger" data-action="remove-med" data-idx="${idx}" aria-label="Remover ${escapeHtml(parts.name)}" title="Remover">
                  ${ICONS.trash}
                </button>
              </div>
            </div>

            ${isEditing ? `
              <div class="lme-med-inline-edit">
                ${(d.type === 'INJECT' || d.intervalDays) ? `
                  <div class="lme-pro-steppers-grid is-inline-edit" style="grid-template-columns:1fr 1fr;" title="Ajuste quantidade e intervalo em dias">
                    <div class="lme-pro-stepper-col has-value">
                      <span class="lme-pro-stepper-lbl"><span>Qtd. ampolas/frascos</span></span>
                      <div class="lme-pro-stepper-capsule is-compact is-dose-active">
                        <input type="number" min="0.5" step="0.5" class="lme-pro-stepper-input" data-edit-inj="qty" data-idx="${idx}" value="${parseFloat(d.m) || 1}">
                      </div>
                    </div>
                    <div class="lme-pro-stepper-col has-value">
                      <span class="lme-pro-stepper-lbl"><span>A cada (dias)</span></span>
                      <div class="lme-pro-stepper-capsule is-compact is-dose-active">
                        <input type="number" min="1" step="1" class="lme-pro-stepper-input" data-edit-inj="days" data-idx="${idx}" value="${parseInt(d.intervalDays || d.t, 10) || 30}">
                      </div>
                    </div>
                  </div>
                ` : `
                  <div class="lme-pro-steppers-grid is-inline-edit" title="Use − / + ou role o mouse sobre a dose">
                    ${[
                      { key: 'm', label: 'Manhã', icon: ICONS.sunrise, val: d.m || 0 },
                      { key: 't', label: 'Tarde', icon: ICONS.sun, val: d.t || 0 },
                      { key: 'n', label: 'Noite', icon: ICONS.moon, val: d.n || 0 }
                    ].map((p) => `
                      <div class="lme-pro-stepper-col ${parseDoseNum(p.val) > 0 ? 'has-value' : ''}">
                        <span class="lme-pro-stepper-lbl"><span class="lme-stepper-icon">${p.icon}</span><span>${p.label}</span></span>
                        <div class="lme-pro-stepper-capsule is-compact ${parseDoseNum(p.val) > 0 ? 'is-dose-active' : ''}" data-inline-wheel="${p.key}" data-idx="${idx}">
                          <button type="button" class="lme-pro-spin-btn" data-inline-op="${p.key}" data-delta="-1" data-idx="${idx}" aria-label="Diminuir ${p.label}">${ICONS.minus}</button>
                          <input type="text" inputmode="decimal" class="lme-pro-stepper-input" data-edit-dose="${p.key}" data-idx="${idx}" value="${formatDoseNum(p.val)}">
                          <button type="button" class="lme-pro-spin-btn" data-inline-op="${p.key}" data-delta="1" data-idx="${idx}" aria-label="Aumentar ${p.label}">${ICONS.plus}</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                `}
                <button type="button" class="lme-btn-include is-ready" data-action="apply-dose" data-idx="${idx}" style="height:34px !important;width:100% !important;">
                  ${ICONS.check}<span>Aplicar nova dose</span>
                </button>
              </div>
            ` : ''}

            <div class="lme-months-summary-bar">
              <div class="lme-months-summary-text" id="lme-summary-6m-${idx}">
                ${ICONS.calendar}
                <span>${summaryText}</span>
              </div>
              <button type="button" class="lme-months-toggle ${monthsExpanded ? 'is-open' : ''}" data-action="toggle-months" data-idx="${idx}" aria-expanded="${monthsExpanded ? 'true' : 'false'}">
                <span>${monthsExpanded ? 'Ocultar' : 'Mês a mês'}</span>
                ${ICONS.chevronDown}
              </button>
            </div>

            ${monthsExpanded ? `
              <div class="lme-months-block">
                <div class="lme-months-head">
                  <span class="lme-months-label">Quantidade por mês</span>
                  <button type="button" class="lme-card-btn" data-action="repeat-months" data-idx="${idx}" title="Copiar 1º mês para todos os 6 meses">
                    ${ICONS.repeat}<span>Igualar ao 1º</span>
                  </button>
                </div>
                <div class="lme-months-grid">
                  ${qtys.map((q, mIdx) => `
                    <div class="lme-month-cell">
                      <label class="lme-month-tag" for="lme-m-${idx}-${mIdx}">${mIdx + 1}º mês</label>
                      <input type="number" id="lme-m-${idx}-${mIdx}" class="lme-input lme-month-input" data-month-med="${idx}" data-month-idx="${mIdx}" min="0" step="1" value="${q}">
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </article>
        `;
      }).join('');

      container.querySelectorAll('[data-action="edit-med"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.idx, 10);
          this.editingMedIdx = this.editingMedIdx === i ? -1 : i;
          this.renderMeds();
        });
      });

      container.querySelectorAll('[data-action="toggle-months"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.idx, 10);
          if (this.expandedMonths.has(i)) this.expandedMonths.delete(i);
          else this.expandedMonths.add(i);
          this.renderMeds();
        });
      });

      container.querySelectorAll('[data-inline-op]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const i = parseInt(btn.dataset.idx, 10);
          const key = btn.dataset.inlineOp;
          const dir = parseFloat(btn.dataset.delta) > 0 ? 1 : -1;
          const card = container.querySelector(`.lme-med-card[data-med-idx="${i}"]`);
          const inp = card?.querySelector(`[data-edit-dose="${key}"]`);
          if (!inp) return;
          const useFrac = this.fractionMode || e.shiftKey || this._shiftHeld;
          const next = stepDoseValue(inp.value, dir, useFrac);
          inp.value = formatDoseNum(next);
          const cap = inp.closest('.lme-pro-stepper-capsule');
          if (cap) cap.classList.toggle('is-dose-active', next > 0);
        });
      });

      container.querySelectorAll('[data-inline-wheel]').forEach((cap) => {
        cap.addEventListener('wheel', (e) => {
          e.preventDefault();
          const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX;
          if (!delta) return;
          const key = cap.dataset.inlineWheel;
          const inp = cap.querySelector(`[data-edit-dose="${key}"]`);
          if (!inp) return;
          const dir = delta < 0 ? 1 : -1;
          const useFrac = this.fractionMode || e.shiftKey || this._shiftHeld;
          const next = stepDoseValue(inp.value, dir, useFrac);
          inp.value = formatDoseNum(next);
          cap.classList.toggle('is-dose-active', next > 0);
        }, { passive: false });
      });

      container.querySelectorAll('[data-action="jump-group"]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const gIdx = parseInt(btn.dataset.groupIdx, 10) || 0;
          this.setPreviewTab(gIdx * 2);
        });
      });

      container.querySelectorAll('[data-action="remove-med"]').forEach((btn) => {
        const i = Number(btn.dataset.idx);
        const med = this.state.items[i];
        window.RxSwipeItem.bindRemoval(btn, () => this.state.items[i] === med ? med : null, () => {
          this.state.items.splice(i, 1);
          this.editingMedIdx = -1;
          this.expandedMonths.clear();
          if (this.state.items.length === 0) this.previewPageIdx = 0;
          this.syncAppTempItems();
          this.refreshAutoAnamneseIfApplicable();
          this.renderMeds();
          this.renderTratQuickMeds();
          this.markDirty();
          this.validateAndRefresh(false);
        });
      });

      container.querySelectorAll('[data-action="apply-dose"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.idx, 10);
          const card = container.querySelector(`.lme-med-card[data-med-idx="${i}"]`);
          const item = this.state.items[i];
          if (!card || !item) return;
          const injQtyEl = card.querySelector('[data-edit-inj="qty"]');
          const injDaysEl = card.querySelector('[data-edit-inj="days"]');
          if (injQtyEl && injDaysEl) {
            const qty = Math.max(0.5, parseFloat(String(injQtyEl.value).replace(',', '.')) || 1);
            const days = Math.max(1, parseInt(injDaysEl.value, 10) || 30);
            item.data = { ...(item.data || {}), m: qty, t: days, n: 0, intervalDays: days, type: 'INJECT' };
            if (window.App && typeof window.App.calcPoso === 'function') {
              item.poso = stripLeadingUso(window.App.calcPoso(qty, days, 0, item.med, 'INJECT', { intervalDays: days }));
            }
          } else {
            const m = parseDoseNum(card.querySelector('[data-edit-dose="m"]').value);
            const t = parseDoseNum(card.querySelector('[data-edit-dose="t"]').value);
            const n = parseDoseNum(card.querySelector('[data-edit-dose="n"]').value);
            if (m + t + n <= 0) return;
            item.data = { ...(item.data || {}), m, t, n, q4: undefined, freq: undefined, dailyDose: undefined, type: item.data?.type || 'PILL' };
            if (window.App && typeof window.App.calcPoso === 'function') {
              item.poso = stripLeadingUso(window.App.calcPoso(m, t, n, item.med, item.data.type));
            }
          }
          const q = calcDefaultMonthlyQty(item);
          item.monthlyQtys = [q, q, q, q, q, q];
          this.editingMedIdx = -1;
          this.syncAppTempItems();
          this.renderMeds();
          this.markDirty();
          this.validateAndRefresh(false);
        });
      });

      container.querySelectorAll('[data-action="repeat-months"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = parseInt(btn.dataset.idx, 10);
          const item = this.state.items[i];
          const base = Math.max(0, parseInt(item.monthlyQtys[0], 10) || 0);
          item.monthlyQtys = [base, base, base, base, base, base];
          this.renderMeds();
          this.markDirty();
          this.renderLiveWorkspacePreview();
        });
      });

      container.querySelectorAll('[data-month-med]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const i = parseInt(inp.dataset.monthMed, 10);
          const mIdx = parseInt(inp.dataset.monthIdx, 10);
          const val = Math.max(0, parseInt(inp.value, 10) || 0);
          this.state.items[i].monthlyQtys[mIdx] = val;
          const qtys = this.state.items[i].monthlyQtys;
          const total = qtys.reduce((a, b) => a + (parseInt(b, 10) || 0), 0);
          const allSame = qtys.every((q) => parseInt(q, 10) === parseInt(qtys[0], 10));
          const sumEl = document.getElementById(`lme-summary-6m-${i}`);
          if (sumEl) {
            const span = sumEl.querySelector('span');
            if (span) {
              span.innerHTML = allSame
                ? `<strong>${qtys[0]}/mês</strong> · Total 6m: <strong>${total}</strong>`
                : `Personalizado · Total: <strong>${total}</strong>`;
            }
          }
          this.markDirty();
          this.renderLiveWorkspacePreview();
        });
      });
    },

    /* ---------------- Combobox Customizado de Medicações ---------------- */
    openMedDropdown(query) {
      const listEl = document.getElementById('lme-med-listbox');
      const input = document.getElementById('lme-med-search-input');
      if (!listEl || !input) return;
      const q = normalizeText(query);
      const matches = this.getHighCostCatalog().filter((m) => normalizeText(m).includes(q));
      this.medDropActiveIdx = matches.length ? 0 : -1;

      if (matches.length === 0) {
        listEl.innerHTML = `<div class="lme-dropdown-group-label" style="padding:12px;text-align:center;">Nenhum medicamento encontrado.</div>`;
      } else {
        listEl.innerHTML = matches.map((med, i) => {
          const parts = parseMedParts(med);
          return `
            <div class="lme-med-option ${i === 0 ? 'is-active' : ''}" role="option" data-med-val="${escapeHtml(med)}" data-opt-idx="${i}">
              <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${highlightQuery(parts.name, query)}</span>
              ${parts.conc ? `<span class="lme-conc-chip">${escapeHtml(parts.conc)}</span>` : ''}
            </div>
          `;
        }).join('');
        listEl.querySelectorAll('.lme-med-option').forEach((opt) => {
          opt.addEventListener('mousedown', (e) => {
            e.preventDefault();
            this.selectMedFromDropdown(opt.dataset.medVal);
          });
        });
      }

      listEl.classList.add('is-open');
      input.setAttribute('aria-expanded', 'true');
      this.medDropOpen = true;
    },

    closeMedDropdown() {
      const listEl = document.getElementById('lme-med-listbox');
      const input = document.getElementById('lme-med-search-input');
      if (listEl) listEl.classList.remove('is-open');
      if (input) input.setAttribute('aria-expanded', 'false');
      this.medDropOpen = false;
    },

    selectMedFromDropdown(med) {
      this.medSelectedValue = med;
      const parts = parseMedParts(med);
      document.getElementById('lme-med-search-input').value = parts.conc ? `${parts.name} ${parts.conc}` : parts.name;
      this.closeMedDropdown();

      // Bug #10: Não preencher dose unilateralmente ao selecionar medicamento — exige definição explícita pelo médico
      if (typeof this.updateComposerSummary === 'function') {
        this.updateComposerSummary();
      }
      const msgEl = document.getElementById('lme-add-med-msg');
      if (msgEl) msgEl.textContent = '';
    },

    handleMedKeydown(e) {
      const listEl = document.getElementById('lme-med-listbox');
      const opts = Array.from(listEl.querySelectorAll('.lme-med-option'));
      if (!this.medDropOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
        this.openMedDropdown(e.target.value);
        return;
      }
      if (!opts.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.medDropActiveIdx = (this.medDropActiveIdx + 1) % opts.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.medDropActiveIdx = (this.medDropActiveIdx - 1 + opts.length) % opts.length;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const cur = opts[Math.max(0, this.medDropActiveIdx)];
        if (cur) this.selectMedFromDropdown(cur.dataset.medVal);
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeMedDropdown();
        return;
      } else {
        return;
      }
      opts.forEach((o, i) => o.classList.toggle('is-active', i === this.medDropActiveIdx));
      opts[this.medDropActiveIdx]?.scrollIntoView({ block: 'nearest' });
    },

    handleConfirmAddMed() {
      const msgEl = document.getElementById('lme-add-med-msg');
      const medVal = this.resolveComposerMedValue();
      const m = parseDoseNum(this.composerDose.m);
      const t = parseDoseNum(this.composerDose.t);
      const n = parseDoseNum(this.composerDose.n);

      if (!medVal) {
        msgEl.textContent = 'Selecione uma medicação na busca acima.';
        document.getElementById('lme-med-search-input').focus();
        return;
      }
      if (m + t + n <= 0) {
        msgEl.textContent = 'Ajuste a posologia diária (use − / + ou role o mouse).';
        return;
      }
      // Limite físico oficial do formulário SUS LME: máximo de 6 apresentações por folha do mesmo fármaco
      const subst = extractActiveSubstance(medVal);
      const sameGroupCount = this.state.items.filter((it) => extractActiveSubstance(it.med).key === subst.key).length;
      if (sameGroupCount >= 6) {
        msgEl.textContent = `O formulário oficial SUS LME comporta até 6 apresentações de ${subst.label} por folha.`;
        return;
      }
      msgEl.textContent = '';

      const rawPoso = (window.App && typeof window.App.calcPoso === 'function')
        ? window.App.calcPoso(m, t, n, medVal, 'PILL')
        : `${m}-${t}-${n}`;
      const poso = stripLeadingUso(rawPoso);
      const newItem = { med: medVal, poso, data: { m, t, n, type: 'PILL' }, imported: false };
      const q = calcDefaultMonthlyQty(newItem);
      newItem.monthlyQtys = [q, q, q, q, q, q];

      this.state.items.push(newItem);
      this.medSelectedValue = '';
      document.getElementById('lme-med-search-input').value = '';
      this.setComposerDose({ m: 0, t: 0, n: 0 });
      this.addMedOpen = false;

      this.syncAppTempItems();
      this.refreshAutoAnamneseIfApplicable();
      this.renderMeds();
      this.renderTratQuickMeds();
      this.markDirty();
      this.validateAndRefresh(false);
    },

    /* ---------------- Passo 3: Busca CID-10, Justificativa Automática & Campos 12–13 ---------------- */
    getAllCids() {
      const list = typeof CIDS_VALIDOS !== 'undefined' ? CIDS_VALIDOS : [];
      return list.map((full) => {
        const parts = full.split(' - ');
        return { code: parts[0].trim(), desc: parts.slice(1).join(' - ').trim(), full };
      });
    },

    renderTratQuickMeds() {
      const wrap = document.getElementById('lme-trat-quick-meds');
      if (!wrap) return;
      const seen = new Set();
      const meds = [];
      const addCandidate = (rawMed) => {
        const clean = String(rawMed || '').trim();
        const key = normalizeText(clean);
        if (!key || seen.has(key)) return;
        seen.add(key);
        const parts = parseMedParts(clean);
        meds.push(parts.conc ? `${parts.name} ${parts.conc}` : parts.name);
      };

      // Medicações da receita atual + medicações do LME
      if (window.App && Array.isArray(window.App.items)) {
        window.App.items.forEach((it) => addCandidate(it.med));
      }
      if (Array.isArray(this.state.items)) {
        this.state.items.forEach((it) => addCandidate(it.med));
      }

      if (meds.length === 0) {
        wrap.innerHTML = '';
        wrap.classList.add('hidden');
        return;
      }

      wrap.classList.remove('hidden');
      wrap.innerHTML = `
        <span class="lme-trat-quick-lbl">Inserir rápido:</span>
        ${meds.slice(0, 6).map((label) => `
          <button type="button" class="lme-trat-med-chip" data-trat-add="${escapeHtml(label)}">+ ${escapeHtml(label)}</button>
        `).join('')}
      `;

      wrap.querySelectorAll('.lme-trat-med-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const medLabel = btn.dataset.tratAdd || '';
          if (!medLabel) return;
          const inp = document.getElementById('lme-trat-desc');
          const cur = (this.state.tratamentoPrevioDesc || '').trim();
          if (normalizeText(cur).includes(normalizeText(medLabel))) return;
          const next = cur ? `${cur.replace(/[.,;\s]+$/, '')}, ${medLabel}` : `Em uso de ${medLabel}`;
          this.state.tratamentoPrevioDesc = next;
          if (inp) inp.value = next;
          this.markDirty();
          this.renderLiveWorkspacePreview();
        });
      });
    },

    openCidDropdown(query) {
      const listbox = document.getElementById('lme-cid-listbox');
      const input = document.getElementById('lme-cid-input');
      if (!listbox || !input) return;
      const q = normalizeText(query);
      const all = this.getAllCids();
      const favs = new Set(readJSON(LS_CID_FAVS, []));
      const recents = readJSON(LS_CID_RECENT, []);

      const filtered = all.filter((c) => !q || normalizeText(c.full).includes(q));
      const flatOptions = [];
      let html = '';

      const renderRow = (c) => {
        const idx = flatOptions.length;
        flatOptions.push(c);
        const isFav = favs.has(c.code);
        return `
          <div class="lme-cid-option ${idx === 0 ? 'is-active' : ''}" id="lme-cid-opt-${idx}" role="option" aria-selected="${c.code === this.state.cidCode ? 'true' : 'false'}" data-cid-idx="${idx}">
            <span class="lme-cid-code-pill">${highlightQuery(c.code, query)}</span>
            <span class="lme-cid-option-desc">${highlightQuery(c.desc, query)}</span>
            <button type="button" class="lme-fav-star ${isFav ? 'is-fav' : ''}" data-fav-code="${escapeHtml(c.code)}" aria-label="${isFav ? 'Remover dos favoritos' : 'Favoritar CID'}" title="${isFav ? 'Remover favorito' : 'Favoritar'}">
              ${isFav ? ICONS.starFilled : ICONS.star}
            </button>
          </div>
        `;
      };

      if (!q) {
        const recentObjs = recents.map((code) => all.find((c) => c.code === code)).filter(Boolean);
        const favObjs = all.filter((c) => favs.has(c.code) && !recents.includes(c.code));
        const shownCodes = new Set([...recentObjs.map((x) => x.code), ...favObjs.map((x) => x.code)]);
        const rest = all.filter((c) => !shownCodes.has(c.code));

        if (recentObjs.length > 0) {
          html += `<div class="lme-dropdown-group-label">Usados recentemente</div>`;
          html += recentObjs.map(renderRow).join('');
        }
        if (favObjs.length > 0) {
          html += `<div class="lme-dropdown-group-label">Favoritos</div>`;
          html += favObjs.map(renderRow).join('');
        }
        html += `<div class="lme-dropdown-group-label">Todos os CIDs disponíveis</div>`;
        html += rest.map(renderRow).join('');
      } else if (filtered.length > 0) {
        html += filtered.map(renderRow).join('');
      } else {
        html = `<div class="lme-dropdown-group-label" style="padding:14px;text-align:center;">Nenhum CID encontrado para "${escapeHtml(query)}".</div>`;
      }

      this.cidOptions = flatOptions;
      this.cidActiveIdx = flatOptions.length > 0 ? 0 : -1;
      listbox.innerHTML = html;

      listbox.querySelectorAll('.lme-cid-option').forEach((row) => {
        row.addEventListener('mousedown', (e) => {
          if (e.target.closest('.lme-fav-star')) return;
          e.preventDefault();
          const c = this.cidOptions[parseInt(row.dataset.cidIdx, 10)];
          if (c) this.selectCid(c);
        });
      });

      listbox.querySelectorAll('.lme-fav-star').forEach((star) => {
        star.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.toggleCidFavorite(star.dataset.favCode);
          this.openCidDropdown(input.value);
        });
      });

      listbox.classList.add('is-open');
      input.setAttribute('aria-expanded', 'true');
      if (this.cidActiveIdx >= 0) input.setAttribute('aria-activedescendant', `lme-cid-opt-${this.cidActiveIdx}`);
      this.cidOpen = true;
    },

    closeCidDropdown() {
      const listbox = document.getElementById('lme-cid-listbox');
      const input = document.getElementById('lme-cid-input');
      if (listbox) listbox.classList.remove('is-open');
      if (input) {
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
      }
      this.cidOpen = false;
    },

    handleCidKeydown(e) {
      if (!this.cidOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
        e.preventDefault();
        this.openCidDropdown(e.target.value);
        return;
      }
      if (!this.cidOpen || !this.cidOptions.length) return;
      const listbox = document.getElementById('lme-cid-listbox');
      const rows = Array.from(listbox.querySelectorAll('.lme-cid-option'));

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.cidActiveIdx = (this.cidActiveIdx + 1) % rows.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.cidActiveIdx = (this.cidActiveIdx - 1 + rows.length) % rows.length;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = this.cidOptions[Math.max(0, this.cidActiveIdx)];
        if (chosen) this.selectCid(chosen);
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.closeCidDropdown();
        return;
      } else {
        return;
      }

      rows.forEach((r, i) => r.classList.toggle('is-active', i === this.cidActiveIdx));
      const activeRow = rows[this.cidActiveIdx];
      if (activeRow) {
        activeRow.scrollIntoView({ block: 'nearest' });
        e.target.setAttribute('aria-activedescendant', activeRow.id);
      }
    },

    toggleCidFavorite(code) {
      const favs = readJSON(LS_CID_FAVS, []);
      const idx = favs.indexOf(code);
      if (idx >= 0) favs.splice(idx, 1);
      else favs.unshift(code);
      writeJSON(LS_CID_FAVS, favs.slice(0, 15));
    },

    applyAutoAnamneseForCurrentCid(force = false) {
      if (!this.state.cidCode) return;
      if (!force && this.state.anamnese.trim() && !this.autoAnamneseCid) {
        this.syncRegenAnamneseButton();
        return;
      }
      const generated = buildAnamneseForCid(this.state.cidCode, this.state.cidDesc, this.getMedsSummaryText());
      this.state.anamnese = generated;
      this.autoAnamneseCid = this.state.cidCode;
      const anam = document.getElementById('lme-anamnese');
      if (anam) {
        anam.value = generated;
        this.autoResizeTextarea(anam);
        this.updateAnamneseCounter();
      }
      this.syncRegenAnamneseButton();
    },

    syncRegenAnamneseButton() {
      const btn = document.getElementById('lme-btn-regen-anamnese');
      if (!btn) return;
      const show = !!(this.state.cidCode && !this.autoAnamneseCid);
      btn.classList.toggle('hidden', !show);
    },

    refreshAutoAnamneseIfApplicable() {
      if (!this.autoAnamneseCid || !this.state.cidCode) return;
      this.applyAutoAnamneseForCurrentCid(true);
    },

    selectCid(cidObj) {
      this.state.cidCode = cidObj.code;
      this.state.cidDesc = cidObj.desc;
      this._cidAutoFilledFromPatient = false;
      document.getElementById('lme-cid-input').value = '';
      document.getElementById('lme-cid-select-compat').value = cidObj.code;
      this.closeCidDropdown();

      const rec = readJSON(LS_CID_RECENT, []).filter((c) => c !== cidObj.code);
      rec.unshift(cidObj.code);
      writeJSON(LS_CID_RECENT, rec.slice(0, 5));

      // Preenche automaticamente a anamnese associada ao CID escolhido (mantendo editável pelo médico)
      this.applyAutoAnamneseForCurrentCid(false);

      this.renderSelectedCidChip();
      this.markDirty();
      this.validateAndRefresh(false);
    },

    renderSelectedCidChip() {
      const wrap = document.getElementById('lme-cid-selected-wrap');
      if (!wrap) return;
      if (!this.state.cidCode) {
        wrap.innerHTML = '';
        wrap.classList.add('hidden');
        return;
      }
      wrap.classList.remove('hidden');
      wrap.innerHTML = `
        <span class="lme-cid-chip">
          <span class="lme-cid-code-pill">${escapeHtml(this.state.cidCode)}</span>
          <span class="lme-cid-chip-desc" title="${escapeHtml(this.state.cidDesc)}">${escapeHtml(this.state.cidDesc || 'CID selecionado')}</span>
          ${this._cidAutoFilledFromPatient ? `<span class="lme-cid-saved-tag" title="CID preenchido automaticamente da LME anterior deste paciente">Salvo</span>` : ''}
          <button type="button" class="lme-cid-chip-remove" id="lme-btn-clear-cid" aria-label="Remover CID selecionado" title="Remover CID">
            ${ICONS.close}
          </button>
        </span>
      `;
      document.getElementById('lme-btn-clear-cid').addEventListener('click', () => {
        this.state.cidCode = '';
        this.state.cidDesc = '';
        this._cidAutoFilledFromPatient = false;
        this._lastAutoCidPatient = normalizeText(this.state.patientName) || null;
        document.getElementById('lme-cid-select-compat').value = '';
        this.renderSelectedCidChip();
        this.syncRegenAnamneseButton();
        this.markDirty();
        this.validateAndRefresh(false);
        document.getElementById('lme-cid-input').focus();
      });
    },

    getMedsSummaryText() {
      return this.state.items.length > 0
        ? this.state.items.map((i) => {
            const p = parseMedParts(i.med);
            return p.conc ? `${p.name} ${p.conc}` : p.name;
          }).join(', ')
        : '(medicação solicitada)';
    },

    autoResizeTextarea(el) {
      el.style.height = 'auto';
      el.style.height = `${Math.max(82, Math.min(220, el.scrollHeight))}px`;
    },

    updateAnamneseCounter() {
      const el = document.getElementById('lme-anamnese-counter');
      if (!el) return;
      const len = (this.state.anamnese || '').length;
      el.textContent = `${len} car.`;
    },

    /* ---------------- Modelos Salvos ---------------- */
    toggleTemplatesPopover() {
      const pop = document.getElementById('lme-templates-popover');
      const btn = document.getElementById('lme-btn-templates');
      if (!pop || !btn) return;
      if (pop.classList.contains('is-open')) {
        this.closeTemplatesPopover();
        return;
      }
      this.renderTemplatesPopover();
      pop.classList.add('is-open');
      btn.setAttribute('aria-expanded', 'true');
    },

    closeTemplatesPopover() {
      const pop = document.getElementById('lme-templates-popover');
      const btn = document.getElementById('lme-btn-templates');
      if (pop) pop.classList.remove('is-open');
      if (btn) btn.setAttribute('aria-expanded', 'false');
    },

    renderTemplatesPopover() {
      const pop = document.getElementById('lme-templates-popover');
      if (!pop) return;
      const templates = readJSON(LS_TEMPLATES, []);
      pop.innerHTML = `
        <div style="display:flex;gap:6px;align-items:center;">
          <input type="text" id="lme-new-tpl-name" class="lme-input" placeholder="Nome do modelo..." style="height:34px !important;font-size:12.5px !important;">
          <button type="button" class="lme-ghost-pill is-active" id="lme-btn-save-tpl" style="height:34px !important;">Salvar</button>
        </div>
        <div class="lme-dropdown-group-label" style="padding:4px 4px 0 4px;">Modelos salvos</div>
        ${templates.length === 0
          ? `<div style="padding:10px 6px;font-size:12px;color:var(--lme-text-muted);">Nenhum modelo salvo ainda.</div>`
          : templates.map((t, i) => `
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="lme-pop-item" data-apply-tpl="${i}" style="flex:1;min-width:0;">
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.name)}</span>
                  <span class="lme-cid-code-pill" style="height:19px !important;font-size:10.5px !important;">${escapeHtml(t.cidCode || 'LME')}</span>
                </button>
                <button type="button" class="lme-cid-chip-remove" data-del-tpl="${i}" title="Excluir modelo" aria-label="Excluir modelo">${ICONS.trash}</button>
              </div>
            `).join('')
        }
      `;

      document.getElementById('lme-btn-save-tpl').addEventListener('click', () => {
        const nameInput = document.getElementById('lme-new-tpl-name');
        const label = (nameInput.value || '').trim() || `${this.state.cidCode || 'LME'} · ${this.getMedsSummaryText().slice(0, 24)}`;
        const list = readJSON(LS_TEMPLATES, []);
        list.unshift({
          name: label,
          items: JSON.parse(JSON.stringify(this.state.items)),
          cidCode: this.state.cidCode,
          cidDesc: this.state.cidDesc,
          anamnese: this.state.anamnese,
          tratamentoPrevio: this.state.tratamentoPrevio,
          tratamentoPrevioDesc: this.state.tratamentoPrevioDesc,
          capacidadeIncapaz: this.state.capacidadeIncapaz
        });
        writeJSON(LS_TEMPLATES, list.slice(0, 12));
        this.renderTemplatesPopover();
        this.showToast(`Modelo "${label}" salvo.`);
      });

      pop.querySelectorAll('[data-apply-tpl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = readJSON(LS_TEMPLATES, [])[parseInt(btn.dataset.applyTpl, 10)];
          if (!t) return;
          if (Array.isArray(t.items) && t.items.length > 0) {
            this.state.items = JSON.parse(JSON.stringify(t.items));
            this.state.items.forEach((it) => { it.imported = false; it.poso = stripLeadingUso(it.poso); });
            this.addMedOpen = false;
          }
          if (t.cidCode) { this.state.cidCode = t.cidCode; this.state.cidDesc = t.cidDesc || ''; }
          if (t.anamnese) {
            this.state.anamnese = t.anamnese;
            this.autoAnamneseCid = null;
          }
          if (t.tratamentoPrevio) this.state.tratamentoPrevio = t.tratamentoPrevio;
          if (t.tratamentoPrevioDesc) this.state.tratamentoPrevioDesc = t.tratamentoPrevioDesc;
          if (t.capacidadeIncapaz) this.state.capacidadeIncapaz = t.capacidadeIncapaz;
          if (t.capacidadeResponsavel) this.state.capacidadeResponsavel = t.capacidadeResponsavel;
          this.syncAppTempItems();
          this.syncInputsFromState();
          this.syncAddMedPanelVisibility();
          this.renderMeds();
          this.renderSelectedCidChip();
          this.renderTratQuickMeds();
          this.markDirty();
          this.validateAndRefresh(false);
          this.closeTemplatesPopover();
          this.showToast(`Modelo "${t.name}" aplicado.`);
        });
      });

      pop.querySelectorAll('[data-del-tpl]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const list = readJSON(LS_TEMPLATES, []);
          list.splice(parseInt(btn.dataset.delTpl, 10), 1);
          writeJSON(LS_TEMPLATES, list);
          this.renderTemplatesPopover();
        });
      });
    },

    /* ---------------- Validação, Stepper, Espelho e Pré-Visualizador Principal ---------------- */
    setActiveStep(step) {
      this.activeStep = step;
      const panel = document.getElementById('lme-inline-panel');
      if (!panel) return;
      panel.querySelectorAll('.lme-step-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.step === step);
      });
    },

    setMirrorZone(zone) {
      if (this.mirrorZone === zone) return;
      this.mirrorZone = zone;
      this.applyMirrorHighlight();
    },

    getLmeGroups() {
      return groupItemsByActiveSubstance(this.state.items);
    },

    applyMirrorHighlight() {
      const sheets = document.querySelectorAll('#preview-container .lme-live-vec-page');
      sheets.forEach((sheet) => {
        sheet.querySelectorAll('.lme-mirror-zone[data-lme-zone]').forEach((el) => {
          el.classList.toggle('lme-mirror-active', el.dataset.lmeZone === this.mirrorZone);
        });
      });
    },

    setPreviewTab(tabIdx) {
      const groups = this.getLmeGroups();
      const totalPages = groups.length > 0 ? groups.length * 2 : 1;
      this.previewPageIdx = Math.max(0, Math.min(totalPages - 1, tabIdx));
      if (window.App) window.App.currentPage = this.previewPageIdx;
      const container = document.getElementById('preview-container');
      if (container) {
        this._renderingPreview = true;
        try {
          const pages = Array.from(container.children);
          pages.forEach((p, idx) => {
            const active = idx === this.previewPageIdx;
            p.classList.toggle('hidden', !active);
            p.classList.toggle('page-inactive-pro', !active);
            p.style.display = '';
          });
          const pageInd = document.getElementById('page-indicator');
          if (pageInd) pageInd.innerText = `Página ${this.previewPageIdx + 1} de ${pages.length || 1}`;
          const prevBtn = document.getElementById('prev-page');
          if (prevBtn) prevBtn.disabled = this.previewPageIdx === 0;
          const nextBtn = document.getElementById('next-page');
          if (nextBtn) nextBtn.disabled = this.previewPageIdx >= (pages.length || 1) - 1;
          if (typeof window.updatePageNavPills === 'function') window.updatePageNavPills();
        } finally {
          this._renderingPreview = false;
        }
      }
      this.syncPreviewSwitcherUI();
      // Sincroniza a escala vetorial no MESMO frame (evita 1 frame na escala antiga ao alternar LME <-> 6 meses)
      if (window.PreviewZoom && typeof window.PreviewZoom.syncVisibleLayout === 'function') {
        window.PreviewZoom.syncVisibleLayout(true);
      }
    },

    syncPreviewSwitcherUI() {
      const switcher = document.getElementById('lme-preview-switcher');
      if (!switcher) return;
      const groups = this.getLmeGroups();
      const medCount = this.state.items.length;

      if (groups.length <= 1) {
        const isLmeActive = this.previewPageIdx === 0;
        const isRxActive = this.previewPageIdx === 1;
        switcher.innerHTML = `
          <button type="button" class="lme-sw-tab ${isLmeActive ? 'is-active' : ''}" data-lme-tab="0" role="tab" aria-selected="${isLmeActive ? 'true' : 'false'}">
            ${ICONS.doc}<span>Laudo LME (SUS)</span>
          </button>
          <button type="button" class="lme-sw-tab ${isRxActive ? 'is-active' : ''} ${medCount === 0 ? 'is-muted' : ''}" data-lme-tab="1" role="tab" aria-selected="${isRxActive ? 'true' : 'false'}">
            ${ICONS.pill}<span>Receita 6 meses</span>
            <span class="lme-sw-count ${medCount === 0 ? 'hidden' : ''}" id="lme-sw-med-count">${medCount}</span>
          </button>
        `;
        return;
      }

      const activeGroupIdx = Math.min(groups.length - 1, Math.floor(this.previewPageIdx / 2));
      const activeDocType = this.previewPageIdx % 2; // 0 = LME, 1 = Receita 6m
      const activeGroup = groups[activeGroupIdx];

      const groupBtnsHtml = groups.map((g, gIdx) => {
        const isAct = gIdx === activeGroupIdx;
        return `
          <button type="button" class="lme-sw-tab is-group ${isAct ? 'is-active' : ''}" data-lme-group="${gIdx}" role="tab" aria-selected="${isAct ? 'true' : 'false'}" title="LME ${gIdx + 1}: ${escapeHtml(g.label)} (${g.items.length} ${g.items.length === 1 ? 'dose' : 'doses'})">
            <span>${escapeHtml(g.label)}</span>
            ${g.items.length > 1 ? `<span class="lme-sw-count">${g.items.length}</span>` : ''}
          </button>
        `;
      }).join('');

      switcher.innerHTML = `
        <div class="lme-sw-group-row" role="group" aria-label="Medicações separadas em LME">
          ${groupBtnsHtml}
        </div>
        <span class="lme-sw-sep" aria-hidden="true"></span>
        <div class="lme-sw-doc-row" role="group" aria-label="Tipo de folha">
          <button type="button" class="lme-sw-tab ${activeDocType === 0 ? 'is-active' : ''}" data-lme-doc="0" role="tab" aria-selected="${activeDocType === 0 ? 'true' : 'false'}">
            ${ICONS.doc}<span>Laudo LME</span>
          </button>
          <button type="button" class="lme-sw-tab ${activeDocType === 1 ? 'is-active' : ''}" data-lme-doc="1" role="tab" aria-selected="${activeDocType === 1 ? 'true' : 'false'}">
            ${ICONS.pill}<span>Receita 6m</span>
            <span class="lme-sw-count">${activeGroup ? activeGroup.items.length : 0}</span>
          </button>
        </div>
      `;
    },

    validateAndRefresh(showInlineErrors) {
      const nameVal = (this.state.patientName || '').trim();
      const cnsRes = validateCNS(this.state.cns);
      const hasMeds = this.state.items.length > 0;
      const hasCid = !!(this.state.cidCode || '').trim();

      if (showInlineErrors) {
        this.touched = { name: true, cns: true, cid: true };
      }

      // Feedback Nome
      const nameIn = document.getElementById('lme-p-name');
      const nameMsg = document.getElementById('lme-p-name-msg');
      if (nameIn && nameMsg) {
        nameIn.classList.toggle('is-filled', nameVal.length > 0);
        if (this.touched.name && !nameVal) {
          nameIn.classList.add('is-error');
          nameIn.setAttribute('aria-invalid', 'true');
          nameMsg.className = 'lme-field-msg is-error';
          nameMsg.textContent = 'Informe o nome completo do paciente.';
        } else {
          nameIn.classList.remove('is-error');
          nameIn.setAttribute('aria-invalid', 'false');
          nameMsg.textContent = '';
        }
      }

      // Feedback CNS (opcional)
      const cnsIn = document.getElementById('lme-p-cns');
      const cnsMsg = document.getElementById('lme-p-cns-msg');
      const cnsIcon = document.getElementById('lme-cns-status-icon');
      const cnsDigits = (this.state.cns || '').replace(/\D/g, '');
      if (cnsIn && cnsMsg && cnsIcon) {
        cnsIn.classList.toggle('is-filled', cnsDigits.length > 0);
        if (cnsRes.state === 'valid') {
          cnsIn.classList.remove('is-error');
          cnsIn.classList.add('is-valid');
          cnsIn.setAttribute('aria-invalid', 'false');
          cnsIcon.className = 'lme-input-status-icon is-valid';
          cnsIcon.innerHTML = ICONS.checkCircle;
          cnsMsg.className = 'lme-field-msg is-valid';
          cnsMsg.textContent = '';
        } else if (cnsDigits.length > 0 && (cnsRes.state === 'invalid' || (this.touched.cns && cnsRes.state === 'incomplete'))) {
          cnsIn.classList.remove('is-valid');
          cnsIn.classList.add('is-error');
          cnsIn.setAttribute('aria-invalid', 'true');
          cnsIcon.className = 'lme-input-status-icon is-error';
          cnsIcon.innerHTML = ICONS.alert;
          cnsMsg.className = 'lme-field-msg is-error';
          cnsMsg.textContent = cnsRes.msg;
        } else {
          cnsIn.classList.remove('is-valid', 'is-error');
          cnsIn.setAttribute('aria-invalid', 'false');
          cnsIcon.className = 'lme-input-status-icon';
          cnsIcon.innerHTML = '';
          cnsMsg.textContent = '';
        }
      }

      // Feedback CID
      const cidIn = document.getElementById('lme-cid-input');
      const cidMsg = document.getElementById('lme-cid-msg');
      if (cidIn && cidMsg) {
        if (this.touched.cid && !hasCid) {
          cidIn.classList.add('is-error');
          cidIn.setAttribute('aria-invalid', 'true');
          cidMsg.className = 'lme-field-msg is-error';
          cidMsg.textContent = 'Toque em um CID rápido acima ou busque o código.';
        } else {
          cidIn.classList.remove('is-error');
          cidIn.setAttribute('aria-invalid', 'false');
          cidMsg.textContent = '';
        }
      }

      // 3 Etapas com micro-feedback tátil ao concluir e preenchimento da trilha
      const step1Done = !!nameVal;
      const step2Done = hasMeds;
      const step3Done = hasCid;
      if (!this._prevStepDone) {
        this._prevStepDone = { paciente: step1Done, medicamento: step2Done, diagnostico: step3Done };
      }

      const updateStepIndicator = (key, num, done) => {
        const wasDone = !!this._prevStepDone[key];
        this._prevStepDone[key] = done;
        const btn = document.querySelector(`#lme-inline-panel .lme-step-btn[data-step="${key}"]`);
        const dot = document.getElementById(`lme-step-dot-${key}`);
        const secNum = document.getElementById(`lme-sec-num-${key}`);
        if (btn) btn.classList.toggle('is-done', done);
        if (dot) {
          const nextHtml = done ? ICONS.check : String(num);
          if (dot.dataset.lastState !== (done ? 'done' : 'num')) {
            dot.dataset.lastState = done ? 'done' : 'num';
            dot.innerHTML = nextHtml;
          }
          if (done && !wasDone) {
            dot.classList.remove('is-just-done');
            void dot.offsetWidth;
            dot.classList.add('is-just-done');
            setTimeout(() => dot.classList.remove('is-just-done'), 260);
          }
        }
        if (secNum) {
          secNum.classList.toggle('is-done', done);
          const nextSecHtml = done ? ICONS.check : String(num);
          if (secNum.dataset.lastState !== (done ? 'done' : 'num')) {
            secNum.dataset.lastState = done ? 'done' : 'num';
            secNum.innerHTML = nextSecHtml;
          }
        }
      };

      updateStepIndicator('paciente', 1, step1Done);
      updateStepIndicator('medicamento', 2, step2Done);
      updateStepIndicator('diagnostico', 3, step3Done);

      // Anima conectores entre as etapas do stepper
      const seps = document.querySelectorAll('#lme-inline-panel .lme-step-sep');
      if (seps[0]) seps[0].classList.toggle('is-filled', step1Done);
      if (seps[1]) seps[1].classList.toggle('is-filled', step1Done && step2Done);

      // Guia interativo no rodapé (diff suave: selos concluídos saem com fade + shrink)
      const missingSteps = [];
      if (!step1Done) missingSteps.push({ step: 'paciente', label: '1. Paciente', focus: 'lme-p-name' });
      if (!step2Done) missingSteps.push({ step: 'medicamento', label: '2. Medicação', focus: 'lme-med-search-input' });
      if (!step3Done) missingSteps.push({ step: 'diagnostico', label: '3. CID-10', focus: 'lme-cid-input' });

      const groups = this.getLmeGroups();
      const groupCount = groups.length;
      const totalSheets = groupCount > 0 ? groupCount * 2 : 2;

      const guideEl = document.getElementById('lme-footer-guide');
      if (guideEl) {
        const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const missingSig = missingSteps.map((m) => m.step).join(',');
        if (missingSteps.length === 0) {
          const readyLabel = groupCount > 1
            ? `Tudo pronto: ${groupCount} LMEs + ${groupCount} receitas de 6 meses (separadas por fármaco)`
            : 'Tudo pronto para imprimir (LME + receita 6 meses)';
          if (guideEl.dataset.guideSig !== `ready:${groupCount}`) {
            guideEl.dataset.guideSig = `ready:${groupCount}`;
            const oldPills = Array.from(guideEl.querySelectorAll('.lme-guide-pill:not(.is-exiting)'));
            const mountReady = () => {
              if (guideEl.dataset.guideSig !== `ready:${groupCount}`) return;
              guideEl.innerHTML = `<span class="lme-guide-ready">${ICONS.checkCircle}<span>${escapeHtml(readyLabel)}</span></span>`;
            };
            if (!reduced && oldPills.length > 0) {
              oldPills.forEach((p) => p.classList.add('is-exiting'));
              setTimeout(mountReady, 150);
            } else {
              mountReady();
            }
          }
        } else if (guideEl.dataset.guideSig !== missingSig) {
          guideEl.dataset.guideSig = missingSig;
          const missingSet = new Set(missingSteps.map((m) => m.step));
          const existingPills = new Map();
          guideEl.querySelectorAll('.lme-guide-pill').forEach((p) => {
            existingPills.set(p.dataset.jumpStep, p);
          });

          // Remove estado pronto anterior, se houver
          guideEl.querySelector('.lme-guide-ready')?.remove();

          // Garante rótulo "Falta:"
          if (!guideEl.querySelector('.lme-guide-lbl')) {
            const lbl = document.createElement('span');
            lbl.className = 'lme-guide-lbl';
            lbl.textContent = 'Falta:';
            guideEl.insertBefore(lbl, guideEl.firstChild);
          }

          // Saída suave (fade + shrink) nos selos recém-concluídos
          existingPills.forEach((pill, stepKey) => {
            if (!missingSet.has(stepKey)) {
              if (reduced) {
                pill.remove();
              } else if (!pill.classList.contains('is-exiting')) {
                pill.classList.add('is-exiting');
                setTimeout(() => pill.remove(), 160);
              }
            }
          });

          // Garante presença de cada selo pendente na ordem correta
          missingSteps.forEach((m) => {
            let pill = existingPills.get(m.step);
            if (!pill) {
              pill = document.createElement('button');
              pill.type = 'button';
              pill.className = 'lme-guide-pill';
              pill.dataset.jumpStep = m.step;
              pill.dataset.jumpFocus = m.focus;
              pill.textContent = m.label;
              pill.addEventListener('click', () => {
                this.jumpToSection(m.step, m.focus);
              });
              guideEl.appendChild(pill);
            } else if (pill.classList.contains('is-exiting')) {
              pill.classList.remove('is-exiting');
            }
          });
        }
      }

      // Botão principal de impressão + botão secundário Registrar
      const submitBtn = document.getElementById('lme-btn-submit');
      const regOnlyBtn = document.getElementById('lme-btn-register-only');
      const titleEl = document.getElementById('lme-btn-submit-text');
      const subEl = document.getElementById('lme-btn-submit-sub');
      if (submitBtn) {
        submitBtn.disabled = missingSteps.length > 0;
        submitBtn.classList.toggle('is-ready', missingSteps.length === 0);
      }
      if (regOnlyBtn) {
        regOnlyBtn.disabled = missingSteps.length > 0;
        regOnlyBtn.classList.toggle('is-ready', missingSteps.length === 0);
      }
      if (titleEl) {
        titleEl.textContent = groupCount > 1
          ? `Imprimir ${groupCount} LMEs e receitas`
          : 'Imprimir LME e receita';
      }
      if (subEl) {
        if (missingSteps.length === 0) {
          const n = this.state.items.length;
          subEl.textContent = `${n} ${n === 1 ? 'medicação' : 'medicações'} · 6 meses · ${totalSheets} folhas A4`;
        } else {
          subEl.textContent = `Falta: ${missingSteps.map((m) => m.label.replace(/^\d+\.\s*/, '')).join(', ')}`;
        }
      }

      this.renderLiveWorkspacePreview();
      return missingSteps.length === 0;
    },

    /* ---------------- Construção da Folha Oficial LME (Imagem Oficial SUS + Campos Calibrados) ---------------- */
    buildOfficialLmeMarkup({ items, patientName, cidCode, cidDesc, anamnese, cns, tel, peso, altura, tratamentoPrevio, tratamentoPrevioDesc, capacidadeIncapaz = 'nao', capacidadeResponsavel = '', showDate = true, isHidden = false, withMirror = true }) {
      const cfg = (window.App && window.App.config) ? window.App.config : {};
      const rawBg = cfg.lmeBg && cfg.lmeBg !== 'assets/img/lme-bg.jpg' ? cfg.lmeBg : 'assets/img/lme-bg.jpg?v=20261216_official_v1';
      const dateRaw = new Date();
      const dd = String(dateRaw.getDate()).padStart(2, '0');
      const mm = String(dateRaw.getMonth() + 1).padStart(2, '0');
      const yyyy = String(dateRaw.getFullYear());

      const list = Array.isArray(items) ? items : [];
      const groupName = list.length > 0
        ? list.map((it) => String(it.med || '').trim()).filter(Boolean).join(', ')
        : '';

      const safeName = String(patientName || '').trim().toUpperCase();
      const anamneseResolved = String(anamnese || '').replace(/\(Medicações prescritas\)/g, groupName).toUpperCase();
      const tratSim = tratamentoPrevio === 'sim';
      const tratDescStr = tratSim && tratamentoPrevioDesc ? String(tratamentoPrevioDesc).trim().toUpperCase() : '';
      const capSim = capacidadeIncapaz === 'sim';
      const capRespStr = capSim && capacidadeResponsavel ? String(capacidadeResponsavel).trim().toUpperCase() : '';
      const hiddenCls = isHidden ? 'hidden page-inactive-pro' : '';
      const visDateCls = showDate ? '' : 'invisible';

      const medFieldsHtml = list.slice(0, 6).map((it, i) => {
        const qtys = Array.isArray(it.monthlyQtys) && it.monthlyQtys.length === 6
          ? it.monthlyQtys
          : Array(6).fill(calcDefaultMonthlyQty(it));
        let cols = '';
        for (let c = 1; c <= 6; c++) {
          cols += `<div class="lme-overlay-field pos-qty${c}-${i + 1}">${escapeHtml(String(qtys[c - 1] ?? 0))}</div>`;
        }
        return `<div class="lme-overlay-field pos-med-${i + 1}">${escapeHtml(String(it.med || '').toUpperCase())}</div>` + cols;
      }).join('');

      const safeUrl = (u) => {
        if (!u) return '';
        if (window.PrescriptSanitize && typeof window.PrescriptSanitize.safeUrl === 'function') {
          return window.PrescriptSanitize.safeUrl(u, { allowDataImage: true });
        }
        const s = String(u).trim();
        return (/^(?:https?:|data:image\/(?:png|jpeg|jpg|webp|gif);base64,|\/|assets\/)/i.test(s)) ? s : '';
      };
      const safeBgUrl = safeUrl(rawBg) || 'assets/img/lme-bg.jpg?v=20261216_official_v1';
      const safeSigUrl = safeUrl(cfg.signature);
      const tratClass = tratSim ? 'pos-check-trat-sim' : 'pos-check-trat-nao';
      const capClass = capSim ? 'pos-check-cap-sim' : 'pos-check-cap-nao';
      const sigOverlay = safeSigUrl ? `<img src="${escapeHtml(safeSigUrl)}" class="lme-signature-overlay" decoding="sync" loading="eager" alt="Assinatura">` : '';

      const zPac = withMirror && this.mirrorZone === 'paciente' ? 'lme-mirror-active' : '';
      const zMed = withMirror && this.mirrorZone === 'medicamento' ? 'lme-mirror-active' : '';
      const zDiag = withMirror && this.mirrorZone === 'diagnostico' ? 'lme-mirror-active' : '';

      const mirrorZonesHtml = withMirror ? `
        <div class="lme-mirror-zone lme-mz-paciente ${zPac}" data-lme-zone="paciente" aria-hidden="true"></div>
        <div class="lme-mirror-zone lme-mz-tel-cns ${zPac}" data-lme-zone="paciente" aria-hidden="true"></div>
        <div class="lme-mirror-zone lme-mz-meds ${zMed}" data-lme-zone="medicamento" aria-hidden="true"></div>
        <div class="lme-mirror-zone lme-mz-diag ${zDiag}" data-lme-zone="diagnostico" aria-hidden="true"></div>
      ` : '';

      const activeUnit = (window.App && window.App.UnitsDB && typeof window.App.UnitsDB.getActiveUnit === 'function')
        ? window.App.UnitsDB.getActiveUnit()
        : null;
      const resolvedCnes = String(
        (activeUnit && activeUnit.cnes) ||
        cfg.cnes ||
        (/^CAPS\s*III\b/i.test(String((activeUnit && activeUnit.title) || cfg.title || '')) ? '3427234' : '')
      ).trim();

      return `
        <div class="lme-bg-page lme-live-vec-page lme-official-form-page ${hiddenCls}" aria-label="Formulário oficial SUS LME">
          <img src="${escapeHtml(safeBgUrl)}" class="lme-img-layer" decoding="sync" loading="eager" alt="Formulário oficial SUS LME">
          ${mirrorZonesHtml}
          <div class="lme-overlay-field pos-cnes">${escapeHtml(resolvedCnes)}</div>
          <div class="lme-overlay-field pos-estab">${escapeHtml((cfg.title || '').toUpperCase())}</div>
          <div class="lme-overlay-field pos-paciente">${escapeHtml(safeName)}</div>
          ${peso ? `<div class="lme-overlay-field pos-peso">${escapeHtml(peso)}</div>` : ''}
          ${altura ? `<div class="lme-overlay-field pos-altura">${escapeHtml(altura)}</div>` : ''}
          ${medFieldsHtml}
          <div class="lme-overlay-field pos-cid">${escapeHtml((cidCode || '').toUpperCase())}</div>
          <div class="lme-overlay-field pos-diag">${escapeHtml((cidDesc || '').toUpperCase())}</div>
          <div class="lme-overlay-field pos-anamnese">${escapeHtml(anamneseResolved)}</div>
          <div class="lme-overlay-field ${tratClass}">X</div>
          ${tratDescStr ? `<div class="lme-overlay-field pos-trat-desc">${escapeHtml(tratDescStr)}</div>` : ''}
          <div class="lme-overlay-field ${capClass}">X</div>
          ${capRespStr ? `<div class="lme-overlay-field pos-cap-resp">${escapeHtml(capRespStr)}</div>` : ''}
          <div class="lme-overlay-field pos-medico">${escapeHtml((cfg.docname || '').toUpperCase())}</div>
          <div class="lme-overlay-field pos-cns-med">${escapeHtml(cfg.doccns || '')}</div>
          <div class="lme-overlay-field pos-data-dd ${visDateCls}">${escapeHtml(dd)}</div>
          <div class="lme-overlay-field pos-data-mm ${visDateCls}">${escapeHtml(mm)}</div>
          <div class="lme-overlay-field pos-data-yyyy ${visDateCls}">${escapeHtml(yyyy)}</div>
          <div class="lme-overlay-field pos-tel">${escapeHtml(tel || '')}</div>
          <div class="lme-overlay-field pos-cns-pac">${escapeHtml(cns || '')}</div>
          ${sigOverlay}
        </div>
      `;
    },

    buildLiveLmePageHtml(isHidden, groupItems, groupAnamnese) {
      return this.buildOfficialLmeMarkup({
        items: Array.isArray(groupItems) ? groupItems : this.state.items,
        patientName: this.state.patientName,
        cidCode: this.state.cidCode,
        cidDesc: this.state.cidDesc,
        anamnese: typeof groupAnamnese === 'string' ? groupAnamnese : this.state.anamnese,
        cns: this.state.cns,
        tel: this.state.tel,
        peso: this.state.peso,
        altura: this.state.altura,
        tratamentoPrevio: this.state.tratamentoPrevio,
        tratamentoPrevioDesc: this.state.tratamentoPrevioDesc,
        capacidadeIncapaz: this.state.capacidadeIncapaz,
        capacidadeResponsavel: this.state.capacidadeResponsavel,
        showDate: true,
        isHidden,
        withMirror: true
      });
    },

    /* ---------------- Renderização em Tempo Real no Pré-Visualizador Principal ---------------- */
    renderLiveWorkspacePreview() {
      if (!this.isOpen) return;
      const container = document.getElementById('preview-container');
      if (!container) return;

      const App = window.App;
      const groups = this.getLmeGroups();
      const totalPages = groups.length > 0 ? groups.length * 2 : 1;
      if (this.previewPageIdx >= totalPages) this.previewPageIdx = totalPages - 1;
      if (this.previewPageIdx < 0) this.previewPageIdx = 0;

      this._renderingPreview = true;
      try {
        container.innerHTML = '';

        if (groups.length === 0) {
          container.insertAdjacentHTML('beforeend', this.buildLiveLmePageHtml(false, [], this.state.anamnese));
          const emptyPage = container.lastElementChild;
          if (emptyPage) emptyPage.setAttribute('data-lme-workspace', '1');
        } else {
          const prevLmeData = App ? App.lmeData : null;
          const autoDate = App && App.config ? App.config.autoDateDefault !== false : true;

          groups.forEach((group, gIdx) => {
            const lmePageIdx = gIdx * 2;
            const rxPageIdx = gIdx * 2 + 1;

            // Se a anamnese for automática do CID, personaliza com as medicações específicas deste LME
            const groupAnamnese = (this.autoAnamneseCid && this.state.cidCode)
              ? buildAnamneseForCid(this.state.cidCode, this.state.cidDesc, formatGroupMedsSummary(group.items))
              : this.state.anamnese;

            // Folha LME oficial deste princípio ativo
            container.insertAdjacentHTML(
              'beforeend',
              this.buildLiveLmePageHtml(this.previewPageIdx !== lmePageIdx, group.items, groupAnamnese)
            );
            const lmePage = container.lastElementChild;
            if (lmePage) {
              lmePage.setAttribute('data-lme-workspace', '1');
              lmePage.setAttribute('data-lme-group-key', group.key);
              lmePage.setAttribute('data-lme-group-idx', String(gIdx));
              lmePage.setAttribute('data-lme-group-label', group.label);
            }

            // Folha de Receita de 6 meses exclusiva deste princípio ativo
            if (App && typeof App.renderSixMonthRecipe === 'function') {
              const cleanGroupItems = group.items.map((it) => ({
                ...it,
                poso: stripLeadingUso(it.poso)
              }));
              App.lmeData = {
                ...(prevLmeData || {}),
                active: false,
                patientName: (this.state.patientName || '').trim().toUpperCase()
              };
              App.currentPage = this.previewPageIdx;
              App.renderSixMonthRecipe(cleanGroupItems, rxPageIdx, autoDate);

              const rxPage = container.lastElementChild;
              if (rxPage && rxPage !== lmePage) {
                rxPage.setAttribute('data-lme-live-rx', '1');
                rxPage.setAttribute('data-lme-workspace', '1');
                rxPage.setAttribute('data-lme-group-key', group.key);
                rxPage.setAttribute('data-lme-group-idx', String(gIdx));
                rxPage.setAttribute('data-lme-group-label', group.label);
                rxPage.classList.toggle('hidden', this.previewPageIdx !== rxPageIdx);
                rxPage.classList.toggle('page-inactive-pro', this.previewPageIdx !== rxPageIdx);
              }
            }
          });

          // Restaura referência sem ativar anexação no receituário normal
          if (App) {
            App.lmeData = prevLmeData;
            App.currentPage = this.previewPageIdx;
          }
        }

        // Atualiza controles de página do HUD inferior
        if (App) App.currentPage = this.previewPageIdx;
        const navControls = document.getElementById('nav-controls');
        if (navControls) navControls.classList.remove('hidden');
        const pageInd = document.getElementById('page-indicator');
        if (pageInd) pageInd.innerText = `Página ${this.previewPageIdx + 1} de ${totalPages}`;
        const prevBtn = document.getElementById('prev-page');
        if (prevBtn) prevBtn.disabled = this.previewPageIdx === 0;
        const nextBtn = document.getElementById('next-page');
        if (nextBtn) nextBtn.disabled = this.previewPageIdx >= totalPages - 1;
        if (typeof window.updatePageNavPills === 'function') window.updatePageNavPills();
      } finally {
        this._renderingPreview = false;
      }

      this.syncPreviewSwitcherUI();
      // Pré-decodifica imagens das folhas montadas (formulário LME + brasões) para troca 100% sem flash
      if (container) {
        container.querySelectorAll('img').forEach((img) => {
          img.decoding = 'sync';
          img.loading = 'eager';
          if (typeof img.decode === 'function') img.decode().catch(() => {});
        });
      }
    },

    /* ---------------- Impressão Direta (LME Oficial + Receita de 6 Meses) ---------------- */
    syncLmeDataToAppForPreview() {
      const App = window.App;
      if (!App) return [];
      const cleanItems = JSON.parse(JSON.stringify(this.state.items)).map((it) => ({
        ...it,
        poso: stripLeadingUso(it.poso)
      }));
      App.lmeTempItems = cleanItems;
      // Mantém active: false para impedir que o gerador de receitas normais ou timers legados acoplem o LME fora da aba Alto-Custo
      App.lmeData = {
        active: false,
        patientName: this.state.patientName.trim().toUpperCase(),
        cidCode: this.state.cidCode,
        cidName: this.state.cidDesc || '',
        anamnese: this.state.anamnese || '',
        cns: this.state.cns || '',
        tel: this.state.tel || '',
        peso: this.state.peso || '',
        altura: this.state.altura || '',
        tratamentoPrevio: this.state.tratamentoPrevio || 'nao',
        tratamentoPrevioDesc: this.state.tratamentoPrevioDesc || '',
        capacidadeIncapaz: this.state.capacidadeIncapaz || 'nao',
        capacidadeResponsavel: this.state.capacidadeResponsavel || '',
        observacoes: this.state.observacoes || '',
        items: cleanItems
      };
      return cleanItems;
    },

    // Bug #15: aguarda a gravação antes de limpar o rascunho e usa ID estável para evitar duplicatas
    async commitStateToApp() {
      if (this._savingLme) return { ok: false, busy: true };
      this._savingLme = true;
      try {
        const cleanItems = this.syncLmeDataToAppForPreview();
        const norm = normalizeText(this.state.patientName);
        if (!norm) return { ok: false, error: 'Paciente não informado.' };

        if (!this._activeLmeRecordId) {
          this._activeLmeRecordId = (window.PrescriptDbPaths?.generateId)
            ? window.PrescriptDbPaths.generateId('lme')
            : ('lme_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7));
        }

        const nowIso = new Date().toISOString();
        const activeUnit = window.App?.UnitsDB?.getActiveUnit?.() || null;
        const activeProf = window.App?.currentProfile || null;
        const unitName = activeUnit?.name || '';
        const doctorName = activeProf?.name || '';
        const doctorCrm = activeProf?.crm || '';
        const renovadoDeId = this._renewedFromId || '';

        if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
          const res = await window.PrescriptRealtimeSync.saveLme({
            ...this.state,
            id: this._activeLmeRecordId,
            items: cleanItems,
            emitidoEmIso: nowIso,
            unidadeNome: unitName,
            renovadoDeId
          });
          if (!res || !res.ok) {
            return { ok: false, blockedOffline: Boolean(res?.blockedOffline), error: res?.error };
          }
        } else {
          const recordObj = {
            ...this.state,
            id: this._activeLmeRecordId,
            patientName: String(this.state.patientName || '').trim(),
            items: cleanItems,
            date: nowIso,
            emitidoEmIso: nowIso,
            unidadeNome: unitName,
            medicoNome: doctorName,
            medicoCrm: doctorCrm,
            renovadoDeId,
            status: 'ativo'
          };
          const hist = readJSON(LS_HISTORY, {});
          hist[norm] = recordObj;
          writeJSON(LS_HISTORY, hist);

          if (typeof LS_LME_RECORDS !== 'undefined') {
            const existingList = readJSON(LS_LME_RECORDS, []);
            const nextList = Array.isArray(existingList) ? existingList.slice() : [];
            const idx = nextList.findIndex((r) => r && r.id === recordObj.id);
            if (idx >= 0) {
              // Preserva a data original de emissão em re-salvamentos do mesmo ID
              recordObj.emitidoEmIso = nextList[idx].emitidoEmIso || nextList[idx].date || nowIso;
              recordObj.date = recordObj.emitidoEmIso;
              nextList[idx] = recordObj;
            } else {
              nextList.unshift(recordObj);
            }
            writeJSON(LS_LME_RECORDS, nextList.slice(0, 300));
          }
          if (typeof this.savePatientCidRecord === 'function') {
            this.savePatientCidRecord();
          }
        }

        // Só remove o rascunho e marca limpo APÓS confirmação real da gravação
        this._memDraft = null;
        try { localStorage.removeItem(LS_DRAFT); } catch (_) {}
        this.dirty = false;
        this._importedFromRxMeta = null;

        // Marca snapshot pós-receita como concluído se corresponder ao mesmo paciente
        if (window.App?._lastFinalizedHighCostRx) {
          if (normalizeText(window.App._lastFinalizedHighCostRx.patientName) === normalizeText(this.state.patientName)) {
            window.App._lastFinalizedHighCostRx.completed = true;
          }
        }

        // Atualiza imediatamente histórico na aba Alto-Custo e na aba Pacientes
        try {
          if (typeof this.checkPatientLinkAndRenewal === 'function') {
            this.checkPatientLinkAndRenewal();
          }
          if (typeof this.renderLastFinalizedRxBanner === 'function') {
            this.renderLastFinalizedRxBanner();
          }
        } catch (_) {}
        try {
          if (window.ProntuarioPanel && typeof window.ProntuarioPanel.onRealtimeSyncUpdate === 'function') {
            window.ProntuarioPanel.onRealtimeSyncUpdate();
          }
        } catch (_) {}
        try {
          if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('prescript:lme-saved', {
              detail: { id: this._activeLmeRecordId, patientName: this.state.patientName }
            }));
          }
        } catch (_) {}

        return { ok: true, id: this._activeLmeRecordId };
      } finally {
        this._savingLme = false;
      }
    },

    showRecentLmeWarningModal(recentLmes, actionType) {
      const existing = document.getElementById('lme-recent-warning-modal');
      if (existing) existing.remove();

      const latest = recentLmes[0];
      const rec = latest.recency;
      const medsPreview = latest.items.slice(0, 3).map((it) => it.med).join(' · ') + (latest.items.length > 3 ? ` +${latest.items.length - 3}` : '');
      const actionVerb = actionType === 'register' ? 'Registrar mesmo assim' : 'Imprimir e gerar mesmo assim';
      const canOfferRenew = this._renewedFromId !== latest.id;

      const modal = document.createElement('div');
      modal.id = 'lme-recent-warning-modal';
      modal.className = 'lme-modal-backdrop';
      modal.setAttribute('role', 'alertdialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'lme-rw-title');
      modal.innerHTML = `
        <div class="lme-alert-card is-amber">
          <div class="lme-alert-glow" aria-hidden="true"></div>
          <div class="lme-alert-head">
            <div class="lme-alert-icon-ring">${ICONS.warnTriangle}</div>
            <div class="lme-alert-titles">
              <span class="lme-alert-kicker">Aviso clínico · Vigência CEAF (6 meses)</span>
              <h3 id="lme-rw-title">Alto-Custo recente detectado</h3>
            </div>
          </div>

          <div class="lme-alert-patient-pill">
            <span>${escapeHtml(this.state.patientName.trim().toUpperCase())}</span>
            ${latest.cidCode ? `<span class="lme-alert-cid-tag">CID ${escapeHtml(latest.cidCode)}</span>` : ''}
          </div>

          <p class="lme-alert-copy">
            Já foi gerado um Alto-Custo (LME) para este paciente em <strong>${escapeHtml(rec.issuedStr)}</strong> (${escapeHtml(rec.elapsedText)}). Ainda <strong>${escapeHtml(rec.remainingText)}</strong>.
          </p>

          <div class="lme-alert-summary-box">
            <div class="lme-alert-summary-row">
              <span class="lme-alert-summary-lbl">Medicação anterior</span>
              <span class="lme-alert-summary-val">${escapeHtml(medsPreview || 'Não informada')}</span>
            </div>
            <div class="lme-alert-summary-row">
              <span class="lme-alert-summary-lbl">Conclusão dos 6 meses</span>
              <span class="lme-alert-summary-val">${escapeHtml(rec.expiresStr)} (${rec.daysRemaining} ${rec.daysRemaining === 1 ? 'dia restante' : 'dias restantes'})</span>
            </div>
            ${latest.doctorName ? `
              <div class="lme-alert-summary-row">
                <span class="lme-alert-summary-lbl">Prescritor anterior</span>
                <span class="lme-alert-summary-val">${escapeHtml(latest.doctorName)}</span>
              </div>
            ` : ''}
          </div>

          <div class="lme-alert-actions">
            <button type="button" class="lme-alert-btn is-primary" id="lme-rw-cancel">Revisar antes</button>
            ${canOfferRenew ? `<button type="button" class="lme-alert-btn is-secondary" id="lme-rw-renew">${ICONS.repeat}<span>Carregar p/ renovar</span></button>` : ''}
            <button type="button" class="lme-alert-btn is-override" id="lme-rw-proceed">${escapeHtml(actionVerb)}</button>
          </div>
          <p class="lme-alert-footnote">Prossiga apenas em casos justificados (ajuste de dose, novo fármaco, perda ou solicitação específica).</p>
        </div>
      `;
      document.body.appendChild(modal);

      const close = () => {
        document.removeEventListener('keydown', onKey);
        modal.remove();
      };
      const onKey = (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          close();
        }
      };
      document.addEventListener('keydown', onKey);

      const cancelBtn = modal.querySelector('#lme-rw-cancel');
      cancelBtn.addEventListener('click', close);
      setTimeout(() => cancelBtn?.focus(), 20);

      modal.querySelector('#lme-rw-renew')?.addEventListener('click', () => {
        close();
        this.loadLmeRecordIntoForm(latest, { asRenewal: true });
      });

      modal.querySelector('#lme-rw-proceed').addEventListener('click', () => {
        close();
        if (actionType === 'register') {
          this.executeRegisterOnly();
        } else {
          this.executePrintLME();
        }
      });
    },

    showLmeAfterPrintConfirm() {
      const existing = document.getElementById('lme-after-print-modal');
      if (existing) existing.remove();

      const gCount = this.getLmeGroups().length;
      const summary = gCount > 1
        ? `${gCount} laudos LME e ${gCount} receitas de 6 meses`
        : 'Laudo LME e receita de 6 meses';

      const hasPendingRx = this.hasActivePrescriptionForCurrentPatient();
      const pendingRxCount = hasPendingRx ? (window.App?.items?.length || 0) : 0;

      const modal = document.createElement('div');
      modal.id = 'lme-after-print-modal';
      modal.className = 'lme-modal-backdrop';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Confirmar registro da LME');
      modal.innerHTML = `
        <div class="lme-alert-card is-blue">
          <div class="lme-alert-head">
            <div class="lme-alert-icon-ring">${ICONS.doc}</div>
            <div class="lme-alert-titles">
              <span class="lme-alert-kicker">Registro no histórico do paciente</span>
              <h3>Confirmar impressão e registrar LME?</h3>
            </div>
          </div>
          <p class="lme-alert-copy">
            ${escapeHtml(summary)} para <strong>${escapeHtml(this.state.patientName.trim().toUpperCase())}</strong>. O registro ficará salvo em <strong>Pacientes</strong> e em <strong>Alto-Custo</strong> para consulta e renovação futura.${hasPendingRx ? ` A receita com ${pendingRxCount} ${pendingRxCount === 1 ? 'medicação' : 'medicações'} continua pronta na aba Prescrição.` : ''}
          </p>
          <div class="lme-alert-actions">
            <button type="button" class="lme-alert-btn is-secondary" id="lme-ap-cancel">Manter rascunho</button>
            ${hasPendingRx ? `<button type="button" class="lme-alert-btn is-secondary" id="lme-ap-confirm">Apenas salvar</button>` : ''}
            <button type="button" class="lme-alert-btn is-primary" id="${hasPendingRx ? 'lme-ap-confirm-return' : 'lme-ap-confirm'}">${hasPendingRx ? 'Salvar e voltar à receita' : 'Confirmar e salvar'}</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const close = () => modal.remove();
      const onKey = (e) => { if (e.key === 'Escape') { document.removeEventListener('keydown', onKey); close(); } };
      document.addEventListener('keydown', onKey);

      modal.querySelector('#lme-ap-cancel').addEventListener('click', () => {
        document.removeEventListener('keydown', onKey);
        close();
      });

      const handleConfirmSave = async (btnEl, returnToRx) => {
        if (btnEl) {
          btnEl.disabled = true;
          btnEl.textContent = 'Salvando...';
        }
        const res = await this.commitStateToApp();
        document.removeEventListener('keydown', onKey);
        close();
        if (res && res.ok) {
          this._renewedFromId = null;
          this._renewedFromMeta = null;
          this.syncActiveRenewalPillUI();
          if (returnToRx) {
            this.exitMode({ returnToPrescription: true });
            this.showToast('Alto-Custo (LME) registrado! Receita pronta para impressão.');
          } else {
            this.showToast('Alto-Custo (LME) registrado com sucesso no histórico do paciente.');
          }
        } else {
          const notify = window.PrescriptNotify || window.App?.showNotification;
          if (typeof notify === 'function') {
            notify('Não foi possível salvar a LME agora. Seu rascunho foi preservado para nova tentativa.', 'error');
          }
        }
      };

      const confirmReturnBtn = modal.querySelector('#lme-ap-confirm-return');
      const confirmBtn = modal.querySelector('#lme-ap-confirm');
      setTimeout(() => (confirmReturnBtn || confirmBtn)?.focus(), 20);
      confirmReturnBtn?.addEventListener('click', () => handleConfirmSave(confirmReturnBtn, true));
      confirmBtn?.addEventListener('click', () => handleConfirmSave(confirmBtn, false));
    },

    async executeRegisterOnly() {
      const regBtn = document.getElementById('lme-btn-register-only');
      if (regBtn) {
        regBtn.disabled = true;
        regBtn.classList.add('is-busy');
      }
      try {
        const hasPendingRx = this.hasActivePrescriptionForCurrentPatient();
        const res = await this.commitStateToApp();
        if (res && res.ok) {
          this._renewedFromId = null;
          this._renewedFromMeta = null;
          this.syncActiveRenewalPillUI();
          if (hasPendingRx) {
            const notify = window.PrescriptNotify || window.App?.showNotification;
            if (typeof notify === 'function') {
              notify(
                `Alto-Custo (LME) registrado para ${this.state.patientName.trim().toUpperCase()}.`,
                'success',
                {
                  duration: 6000,
                  actionLabel: 'Voltar à receita',
                  onAction: () => this.exitMode({ returnToPrescription: true })
                }
              );
            }
          } else {
            this.showToast(`Alto-Custo (LME) registrado para ${this.state.patientName.trim().toUpperCase()}.`);
          }
        } else {
          const notify = window.PrescriptNotify || window.App?.showNotification;
          if (typeof notify === 'function') {
            notify('Não foi possível registrar o Alto-Custo agora. Seu rascunho foi preservado.', 'error');
          }
        }
      } finally {
        if (regBtn) {
          regBtn.classList.remove('is-busy');
          this.validateAndRefresh(false);
        }
      }
    },

    registerLmeOnly() {
      if (!this.validateAndRefresh(true)) {
        if (!this.state.patientName.trim()) this.jumpToSection('paciente', 'lme-p-name');
        else if (this.state.items.length === 0) this.jumpToSection('medicamento', 'lme-med-search-input');
        else if (!this.state.cidCode) this.jumpToSection('diagnostico', 'lme-cid-input');
        return;
      }
      const recent = this.getRecentPatientLmes(this.state.patientName, this._activeLmeRecordId);
      if (recent.length > 0) {
        this.showRecentLmeWarningModal(recent, 'register');
        return;
      }
      this.executeRegisterOnly();
    },

    executePrintLME() {
      // 1. Gera prévia sem apagar rascunho nem salvar antes da impressão
      this.syncLmeDataToAppForPreview();
      this.renderLiveWorkspacePreview();

      // Avisa se algum grupo exceder o limite físico de 6 linhas do formulário oficial SUS LME
      const overflowGroup = this.getLmeGroups().find((g) => Array.isArray(g.items) && g.items.length > 6);
      if (overflowGroup && window.App?.showNotification) {
        window.App.showNotification(`⚠️ O formulário oficial LME comporta até 6 apresentações por folha ("${overflowGroup.label}" possui ${overflowGroup.items.length}). Revise antes de imprimir.`, 'warning');
      }

      // Garante remoção temporária do destaque azul de espelho durante a impressão
      const mirrors = document.querySelectorAll('#preview-container .lme-mirror-active');
      mirrors.forEach((el) => el.classList.remove('lme-mirror-active'));

      let handled = false;
      let fallbackTimer = null;
      const finishAfterPrint = () => {
        if (handled) return;
        handled = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        window.removeEventListener('afterprint', finishAfterPrint);
        window.removeEventListener('focus', onReturnFocus);
        this.applyMirrorHighlight();
        this.showLmeAfterPrintConfirm();
      };
      const onReturnFocus = () => { setTimeout(finishAfterPrint, 250); };
      window.addEventListener('afterprint', finishAfterPrint);
      window.addEventListener('focus', onReturnFocus);
      fallbackTimer = setTimeout(finishAfterPrint, 30000);

      // 2. Envia à impressora; confirmação e gravação acontecem depois
      window.print();
    },

    printLME() {
      if (!this.validateAndRefresh(true)) {
        // Leva o médico direto ao primeiro campo faltante
        if (!this.state.patientName.trim()) this.jumpToSection('paciente', 'lme-p-name');
        else if (this.state.items.length === 0) this.jumpToSection('medicamento', 'lme-med-search-input');
        else if (!this.state.cidCode) this.jumpToSection('diagnostico', 'lme-cid-input');
        return;
      }

      const recent = this.getRecentPatientLmes(this.state.patientName, this._activeLmeRecordId);
      if (recent.length > 0) {
        this.showRecentLmeWarningModal(recent, 'print');
        return;
      }

      this.executePrintLME();
    },

    submitLME() {
      this.printLME();
    },

    showToast(message, onUndo) {
      const notify = window.PrescriptNotify || window.App?.showNotification;
      if (typeof notify === 'function') {
        notify(
          message,
          'success',
          typeof onUndo === 'function'
            ? { actionLabel: 'Desfazer', onAction: onUndo, duration: 6000 }
            : { duration: 4000 }
        );
      }
    },

    /* ---------------- Integração com o App existente ---------------- */
    attachToApp() {
      const bind = () => {
        if (!window.App) return false;
        window.App.openBatchLME = (e) => this.open(e);
        window.App.closeLMEModal = () => this.exitMode({ returnToPrescription: true });
        window.App.initLMEData = () => { this.ensureInlinePanelDOM(); };
        window.App.generateLMEPreview = () => this.printLME();
        window.App.fillAnamnese = () => {};
        // Unifica App.renderLMEPage e protege App.renderSixMonthRecipe para só renderizarem dentro da aba Alto-Custo
        const installOfficialLmeRenderer = () => {
          const oldSigCss = document.getElementById('lme-signature-css');
          if (oldSigCss) oldSigCss.remove();
          if (!window.App) return;

          if (!LmeStudio.isOpen && window.App.lmeData && window.App.lmeData.active) {
            window.App.lmeData.active = false;
          }

          if (!window.App.renderLMEPage || !window.App.renderLMEPage.__officialLmeV2) {
            const unifiedRenderLME = function (items, groupName, pageIndex, showDate) {
              if (!LmeStudio.isOpen) return;
              const ld = this.lmeData || {};
              const isHidden = pageIndex !== this.currentPage;
              const fallbackName = (this.DOM && this.DOM.patientInput ? this.DOM.patientInput.value : '');
              const pageHtml = LmeStudio.buildOfficialLmeMarkup({
                items: Array.isArray(items) ? items : (ld.items || []),
                patientName: ld.patientName || fallbackName,
                cidCode: ld.cidCode || '',
                cidDesc: ld.cidName || '',
                anamnese: ld.anamnese || '',
                cns: ld.cns || '',
                tel: ld.tel || '',
                peso: ld.peso || '',
                altura: ld.altura || '',
                tratamentoPrevio: ld.tratamentoPrevio || 'nao',
                tratamentoPrevioDesc: ld.tratamentoPrevioDesc || '',
                capacidadeIncapaz: ld.capacidadeIncapaz || 'nao',
                capacidadeResponsavel: ld.capacidadeResponsavel || '',
                showDate: showDate !== false,
                isHidden,
                withMirror: false
              });
              if (this.DOM && this.DOM.outputContainer) {
                this.DOM.outputContainer.insertAdjacentHTML('beforeend', pageHtml);
              }
            };
            unifiedRenderLME.__officialLmeV2 = true;
            try {
              Object.defineProperty(window.App, 'renderLMEPage', {
                get() { return unifiedRenderLME; },
                set() {},
                configurable: true,
                enumerable: true
              });
            } catch (_) {
              window.App.renderLMEPage = unifiedRenderLME;
            }
          }

          if (typeof window.App.renderSixMonthRecipe === 'function' && !window.App.renderSixMonthRecipe.__lmeTabGuarded) {
            const origSixMonth = window.App.renderSixMonthRecipe;
            const guardedSixMonth = function (...args) {
              if (!LmeStudio.isOpen) return;
              return origSixMonth.apply(this, args);
            };
            guardedSixMonth.__lmeTabGuarded = true;
            try {
              Object.defineProperty(window.App, 'renderSixMonthRecipe', {
                get() { return guardedSixMonth; },
                set() {},
                configurable: true,
                enumerable: true
              });
            } catch (_) {
              window.App.renderSixMonthRecipe = guardedSixMonth;
            }
          }
        };
        installOfficialLmeRenderer();
        [800, 2600, 4800, 6500].forEach((ms) => setTimeout(installOfficialLmeRenderer, ms));

        // Limpa automaticamente o Alto-Custo ao acionar Alt+X / App.confirmClear()
        const wrapConfirmClear = () => {
          if (window.App && typeof window.App.confirmClear === 'function' && !window.App.confirmClear.__lmeClearWrapped) {
            const origClear = window.App.confirmClear;
            const wrapped = function (...args) {
              const res = origClear.apply(this, args);
              LmeStudio.clearFromExternalReset();
              return res;
            };
            wrapped.__lmeClearWrapped = true;
            window.App.confirmClear = wrapped;
          }
        };
        wrapConfirmClear();
        [600, 2200, 5000].forEach((ms) => setTimeout(wrapConfirmClear, ms));

        // Protege syncDOMToItems contra leitura acidental da Receita de 6 meses ao vivo
        const wrapSyncDOM = () => {
          if (window.App && typeof window.App.syncDOMToItems === 'function' && !window.App.syncDOMToItems.__lmeGuarded) {
            const orig = window.App.syncDOMToItems;
            const guarded = function (...args) {
              if (LmeStudio.isOpen || document.body.classList.contains('lme-mode-active') || document.querySelector('#preview-container > .lme-live-vec-page')) {
                return;
              }
              return orig.apply(this, args);
            };
            guarded.__lmeGuarded = true;
            if (orig.__wardGuarded) guarded.__wardGuarded = true;
            window.App.syncDOMToItems = guarded;
          }
        };
        wrapSyncDOM();
        [600, 2200, 5000].forEach((ms) => setTimeout(wrapSyncDOM, ms));
        this.attachGlobalListeners();
        return true;
      };
      if (!bind()) {
        const iv = setInterval(() => {
          if (bind()) clearInterval(iv);
        }, 120);
        setTimeout(() => clearInterval(iv), 8000);
      }
    }
  };

  window.LmeStudio = LmeStudio;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LmeStudio.attachToApp());
  } else {
    LmeStudio.attachToApp();
  }
})();
