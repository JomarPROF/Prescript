/**
 * ============================================================================
 * WEB WORKER DE BUSCA — MANUAL DE MEDICAMENTOS (PRESCRIPT)
 * - Busca por substância (DCB), nome comercial, sinônimo, ATC, classe,
 *   indicação e empresa fabricante.
 * - Tolerância a erros: sem acento/caixa, prefixos, trigramas, distância de
 *   edição (Levenshtein) e normalização fonética em português brasileiro.
 * - Resultados agrupados (Substâncias + Nomes comerciais) com relação explícita.
 * ============================================================================
 */

'use strict';

let INDEX = {
  substancias: [],
  medicamentos: [],
  monografias: {},
  subMap: new Map(),
  medsBySub: new Map(),
  classes: []
};

function norm(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Aproximação fonética simples voltada ao português médico (ex: dipirona/dipyrone, clonasepam/clonazepam, tylenol/tailenol) */
function phoneticPt(str) {
  let s = norm(str).replace(/\s+/g, '');
  if (!s) return '';
  s = s
    .replace(/ph/g, 'f')
    .replace(/th/g, 't')
    .replace(/ch/g, 'x')
    .replace(/sh/g, 'x')
    .replace(/lh/g, 'l')
    .replace(/nh/g, 'n')
    .replace(/qu([ei])/g, 'k$1')
    .replace(/c([ei])/g, 's$1')
    .replace(/c/g, 'k')
    .replace(/ç/g, 's')
    .replace(/z/g, 's')
    .replace(/ss/g, 's')
    .replace(/y/g, 'i')
    .replace(/w/g, 'v')
    .replace(/g([ei])/g, 'j$1')
    .replace(/^h/, '')
    .replace(/(.)\1+/g, '$1');
  return s;
}

function trigrams(str) {
  const s = `  ${norm(str)} `;
  const set = new Set();
  for (let i = 0; i <= s.length - 3; i++) {
    set.add(s.slice(i, i + 3));
  }
  return set;
}

function trigramSim(aSet, bSet) {
  if (!aSet.size || !bSet.size) return 0;
  let inter = 0;
  aSet.forEach((t) => { if (bSet.has(t)) inter++; });
  return (2 * inter) / (aSet.size + bSet.size);
}

function levenshteinBounded(a, b, maxDist) {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[n];
}

function scoreTokenMatch(qNorm, qPhon, qTri, targetNorm, targetPhon, targetTri) {
  if (!targetNorm) return 0;
  if (targetNorm === qNorm) return 100;
  if (targetNorm.startsWith(qNorm)) return 88;
  if (targetNorm.includes(qNorm)) return 74;

  // Match por prefixo de palavras internas (abreviações / nomes compostos)
  const words = targetNorm.split(' ');
  for (const w of words) {
    if (w.startsWith(qNorm)) return 80;
  }

  // Match fonético
  if (qPhon.length >= 3 && targetPhon) {
    if (targetPhon === qPhon) return 72;
    if (targetPhon.startsWith(qPhon)) return 64;
    if (targetPhon.includes(qPhon)) return 52;
  }

  // Tolerância a erros de digitação (Levenshtein + trigramas)
  if (qNorm.length >= 4) {
    const maxDist = qNorm.length >= 7 ? 2 : 1;
    for (const w of words) {
      if (w.length >= 3) {
        const d = levenshteinBounded(qNorm, w, maxDist);
        if (d <= maxDist) return 60 - d * 12;
      }
    }
    const sim = trigramSim(qTri, targetTri);
    if (sim >= 0.36) return Math.round(sim * 65);
  }
  return 0;
}

function buildIndex(dataset) {
  const substancias = Array.isArray(dataset?.substancias) ? dataset.substancias : [];
  const medicamentos = Array.isArray(dataset?.medicamentos) ? dataset.medicamentos : [];
  const monografias = dataset?.monografias || {};

  const subMap = new Map();
  const medsBySub = new Map();
  const classCount = new Map();

  for (const m of medicamentos) {
    const sIds = Array.isArray(m.substanciaId) ? m.substanciaId : [m.substanciaId];
    for (const sid of sIds) {
      if (!medsBySub.has(sid)) medsBySub.set(sid, []);
      medsBySub.get(sid).push(m);
    }
  }

  const indexedSubs = substancias.map((s) => {
    const mono = monografias[s.id] || {};
    const linkedMeds = medsBySub.get(s.id) || [];
    const vias = new Set();
    const formas = new Set();
    const categorias = new Set();
    let apresentacoesCount = 0;

    for (const m of linkedMeds) {
      if (m.categoria) categorias.add(m.categoria);
      for (const ap of m.apresentacoes || []) {
        apresentacoesCount++;
        if (ap.via) vias.add(norm(ap.via));
        if (ap.forma) formas.add(norm(ap.forma));
      }
    }

    const populacoes = new Set();
    const posoArr = mono.posologia?.estrutura || [];
    for (const p of posoArr) {
      const pop = norm(p.populacao);
      if (pop.includes('adulto')) populacoes.add('adulto');
      if (pop.includes('pediatr') || pop.includes('crianc') || pop.includes('neonat')) populacoes.add('pediatrico');
    }
    if (mono.pediatria?.texto) populacoes.add('pediatrico');
    if (populacoes.size === 0) populacoes.add('adulto');

    const indText = mono.indicacoes?.texto || '';
    const dcbN = norm(s.nomeDCB);
    const synNs = (s.sinonimos || []).map(norm);
    const classN = norm(`${s.classeTerapeutica || ''} ${s.subclasse || ''}`);
    const atcN = norm(s.atc || '');
    const indN = norm(indText);

    if (s.classeTerapeutica) {
      classCount.set(s.classeTerapeutica, (classCount.get(s.classeTerapeutica) || 0) + 1);
    }

    const rec = {
      raw: s,
      apresentacoesCount,
      comerciaisCount: linkedMeds.length,
      vias: Array.from(vias),
      formas: Array.from(formas),
      categorias: Array.from(categorias),
      populacoes: Array.from(populacoes),
      dcbN,
      dcbP: phoneticPt(s.nomeDCB),
      dcbTri: trigrams(s.nomeDCB),
      synNs,
      synPs: (s.sinonimos || []).map(phoneticPt),
      classN,
      atcN,
      indN
    };
    subMap.set(s.id, rec);
    return rec;
  });

  const indexedMeds = medicamentos.map((m) => {
    const sIds = Array.isArray(m.substanciaId) ? m.substanciaId : [m.substanciaId];
    const subNames = sIds.map((id) => subMap.get(id)?.raw?.nomeDCB || id);
    const vias = new Set();
    const formas = new Set();
    for (const ap of m.apresentacoes || []) {
      if (ap.via) vias.add(norm(ap.via));
      if (ap.forma) formas.add(norm(ap.forma));
    }
    return {
      raw: m,
      primarySubId: sIds[0],
      subNames,
      vias: Array.from(vias),
      formas: Array.from(formas),
      nomeN: norm(m.nome),
      nomeP: phoneticPt(m.nome),
      nomeTri: trigrams(m.nome),
      empN: norm(m.empresa)
    };
  });

  const classes = Array.from(classCount.entries())
    .map(([nome, count]) => ({ nome, count }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

  INDEX = {
    substancias: indexedSubs,
    medicamentos: indexedMeds,
    monografias,
    subMap,
    medsBySub,
    classes
  };

  return {
    substanciasCount: indexedSubs.length,
    medicamentosCount: indexedMeds.length,
    classes
  };
}

function passesSubFilters(subRec, filters) {
  if (!filters) return true;
  const s = subRec.raw;
  const f = s.flags || {};
  if (filters.classe && s.classeTerapeutica !== filters.classe) return false;
  if (filters.rename && !f.rename) return false;
  if (filters.controlado && !f.controladoLista) return false;
  if (filters.mpp && !f.mpp) return false;
  if (filters.via && !subRec.vias.some((v) => v.includes(norm(filters.via)))) return false;
  if (filters.forma && !subRec.formas.some((fm) => fm.includes(norm(filters.forma)))) return false;
  if (filters.categoria && !subRec.categorias.includes(filters.categoria)) return false;
  if (filters.populacao && !subRec.populacoes.includes(filters.populacao)) return false;
  return true;
}

function runSearch(query, filters) {
  const t0 = performance.now();
  const qNorm = norm(query);
  const qPhon = phoneticPt(query);
  const qTri = trigrams(query);
  const hasQuery = qNorm.length > 0;

  const subHits = [];
  const comHits = [];

  for (const subRec of INDEX.substancias) {
    if (!passesSubFilters(subRec, filters)) continue;

    if (!hasQuery) {
      subHits.push({
        id: subRec.raw.id,
        nomeDCB: subRec.raw.nomeDCB,
        classeTerapeutica: subRec.raw.classeTerapeutica,
        atc: subRec.raw.atc,
        flags: subRec.raw.flags,
        apresentacoesCount: subRec.apresentacoesCount,
        comerciaisCount: subRec.comerciaisCount,
        isExemploFicticio: !!subRec.raw.isExemploFicticio,
        matchReason: '',
        score: 10
      });
      continue;
    }

    let best = scoreTokenMatch(qNorm, qPhon, qTri, subRec.dcbN, subRec.dcbP, subRec.dcbTri);
    let reason = best > 0 ? 'DCB' : '';

    for (let i = 0; i < subRec.synNs.length; i++) {
      const sc = scoreTokenMatch(qNorm, qPhon, qTri, subRec.synNs[i], subRec.synPs[i], trigrams(subRec.synNs[i])) - 4;
      if (sc > best) {
        best = sc;
        reason = `Sinônimo: ${subRec.raw.sinonimos[i]}`;
      }
    }

    if (subRec.atcN && subRec.atcN.startsWith(qNorm)) {
      const sc = 82;
      if (sc > best) { best = sc; reason = `ATC ${subRec.raw.atc}`; }
    }

    if (subRec.classN && subRec.classN.includes(qNorm) && qNorm.length >= 3) {
      const sc = 56;
      if (sc > best) { best = sc; reason = `Classe: ${subRec.raw.classeTerapeutica}`; }
    }

    if (subRec.indN && subRec.indN.includes(qNorm) && qNorm.length >= 4) {
      const sc = 46;
      if (sc > best) { best = sc; reason = 'Indicação'; }
    }

    if (best > 0) {
      subHits.push({
        id: subRec.raw.id,
        nomeDCB: subRec.raw.nomeDCB,
        classeTerapeutica: subRec.raw.classeTerapeutica,
        atc: subRec.raw.atc,
        flags: subRec.raw.flags,
        apresentacoesCount: subRec.apresentacoesCount,
        comerciaisCount: subRec.comerciaisCount,
        isExemploFicticio: !!subRec.raw.isExemploFicticio,
        matchReason: reason,
        score: best
      });
    }
  }

  if (hasQuery) {
    for (const medRec of INDEX.medicamentos) {
      const parentSub = INDEX.subMap.get(medRec.primarySubId);
      if (!parentSub || !passesSubFilters(parentSub, filters)) continue;
      // T08.11: valida filtros de categoria, via e forma também sobre o registro comercial individual
      if (filters) {
        if (filters.categoria && medRec.raw.categoria !== filters.categoria) continue;
        if (filters.via && !medRec.vias.some((v) => v.includes(norm(filters.via)))) continue;
        if (filters.forma && !medRec.formas.some((fm) => fm.includes(norm(filters.forma)))) continue;
      }

      let best = scoreTokenMatch(qNorm, qPhon, qTri, medRec.nomeN, medRec.nomeP, medRec.nomeTri);
      let reason = best > 0 ? 'Nome comercial' : '';

      if (medRec.empN && medRec.empN.includes(qNorm) && qNorm.length >= 3) {
        const sc = 48;
        if (sc > best) { best = sc; reason = `Empresa: ${medRec.raw.empresa}`; }
      }

      if (best > 0) {
        comHits.push({
          registroAnvisa: medRec.raw.registroAnvisa,
          nome: medRec.raw.nome,
          empresa: medRec.raw.empresa,
          categoria: medRec.raw.categoria,
          substanciaId: medRec.primarySubId,
          substanciaNome: medRec.subNames.join(' + '),
          apresentacoesCount: (medRec.raw.apresentacoes || []).length,
          flags: parentSub.raw.flags,
          matchReason: reason,
          score: best
        });
      }
    }
  }

  subHits.sort((a, b) => b.score - a.score || a.nomeDCB.localeCompare(b.nomeDCB, 'pt-BR'));
  comHits.sort((a, b) => b.score - a.score || a.nome.localeCompare(b.nome, 'pt-BR'));

  return {
    substancias: subHits,
    comerciais: comHits.slice(0, 40),
    elapsedMs: Math.round((performance.now() - t0) * 10) / 10
  };
}

self.onmessage = function (ev) {
  const msg = ev.data || {};
  if (msg.type === 'INDEX') {
    const summary = buildIndex(msg.dataset);
    self.postMessage({ type: 'INDEX_READY', summary });
  } else if (msg.type === 'SEARCH') {
    const result = runSearch(msg.query || '', msg.filters || null);
    self.postMessage({ type: 'SEARCH_RESULT', reqId: msg.reqId, result });
  }
};
