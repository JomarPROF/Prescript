#!/usr/bin/env node
/**
 * ============================================================================
 * IMPORTADOR OFICIAL DE FONTES — MANUAL DE MEDICAMENTOS (PRESCRIPT)
 * ============================================================================
 * Baixa e/ou normaliza fontes oficiais brasileiras para gerar o conjunto de
 * dados versionado (data/manual-medicamentos.json) e o Relatório de Proveniência
 * (data/provenance-report.json), garantindo ZERO campos clínicos sem fonte.
 *
 * Fontes oficiais suportadas:
 *  1. Dados Abertos da Anvisa — "Produtos registrados no Brasil - Medicamentos"
 *     (CSV mensal oficial: https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv)
 *  2. Bulário Eletrônico da Anvisa (monografias JSON extraídas da bula profissional)
 *  3. RENAME 2024 + Formulário Terapêutico Nacional (FTN)
 *  4. Portaria SVS/MS 344/98 e atualizações vigentes (Anvisa)
 *  5. ISMP Brasil (Medicamentos Potencialmente Perigosos e LASA com Tall Man Lettering)
 *  6. Classificação ATC (OMS) — apenas código/classe (DDD NÃO é exibida como dose)
 *
 * Uso:
 *   node scripts/import-manual-anvisa.mjs --download-anvisa --out data/manual-medicamentos.json
 *   node scripts/import-manual-anvisa.mjs --anvisa-csv ./DADOS_ABERTOS_MEDICAMENTOS.csv \
 *     --rename ./rename-2024.json --p344 ./portaria-344.json --ismp ./ismp-brasil.json \
 *     --monographs ./bulas-profissionais.json --strict
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';

const ANVISA_OPEN_DATA_CSV_URL = 'https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv';
const ANVISA_BULARIO_BASE = 'https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) args[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) args[k] = argv[++i];
      else args[k] = true;
    }
  }
  return args;
}

function normalizeKey(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function slugId(str) {
  return normalizeKey(str).replace(/\s+/g, '-');
}

function titleCasePt(str) {
  const lowerWords = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'com', 'para', 'por']);
  return String(str || '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, idx) => (idx > 0 && lowerWords.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

function parseCsvSemicolon(raw) {
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const parseLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ';' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseLine(lines[0]).map((h) => h.replace(/^\uFEFF/, '').trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseLine(lines[i]);
    if (cols.length < 2) continue;
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = cols[idx] ?? ''; });
    rows.push(obj);
  }
  return rows;
}

function mapCategoria(raw) {
  const n = normalizeKey(raw);
  if (n.includes('generico')) return 'generico';
  if (n.includes('similar')) return 'similar';
  if (n.includes('novo') || n.includes('referencia') || n.includes('biologico')) return 'referencia';
  return 'similar';
}

function readJsonIfExists(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/**
 * Valida proveniência estrita: todo campo clínico preenchido DEVE possuir
 * fonte.nome, fonte.url, versao e data. Nenhum registro fictício pode passar em --strict.
 */
export function buildProvenanceReport(dataset) {
  const report = {
    geradoEm: new Date().toISOString(),
    versaoDataset: dataset.meta?.versao || 'sem-versao',
    totalSubstancias: (dataset.substancias || []).length,
    totalMedicamentos: (dataset.medicamentos || []).length,
    totalMonografias: Object.keys(dataset.monografias || {}).length,
    exemplosFicticios: 0,
    camposClinicosVerificados: 0,
    camposSemFonte: 0,
    errosProveniência: [],
    fontesContagem: {},
    publicavel: false
  };

  const clinicalFields = [
    'indicacoes', 'contraindicacoes', 'precaucoes', 'posologia', 'doseMaximaDiaria',
    'janelaTerapeutica', 'ajusteRenal', 'ajusteHepatico', 'gestacao', 'lactacao',
    'idosos', 'pediatria', 'efeitosAdversos', 'interacoes', 'superdosagem',
    'administracao', 'armazenamento'
  ];

  for (const sub of dataset.substancias || []) {
    if (sub.isExemploFicticio) report.exemplosFicticios++;
    if (sub.mecanismoAcao) {
      report.camposClinicosVerificados++;
      if (!sub.mecanismoAcao.fonte?.nome || !sub.mecanismoAcao.fonte?.url || !sub.mecanismoAcao.data) {
        report.camposSemFonte++;
        report.errosProveniência.push(`Substancia ${sub.id}: mecanismoAcao sem fonte completa`);
      } else {
        const k = sub.mecanismoAcao.fonte.nome;
        report.fontesContagem[k] = (report.fontesContagem[k] || 0) + 1;
      }
    }
  }

  for (const [subId, mono] of Object.entries(dataset.monografias || {})) {
    if (mono.isExemploFicticio) report.exemplosFicticios++;
    for (const field of clinicalFields) {
      const val = mono[field];
      if (val === undefined || val === null) continue;
      report.camposClinicosVerificados++;
      if (!val.fonte?.nome || !val.fonte?.url || !val.versao || !val.data) {
        report.camposSemFonte++;
        report.errosProveniência.push(`Monografia ${subId}.${field}: campo clínico sem fonte/versão/data`);
      } else {
        const k = val.fonte.nome;
        report.fontesContagem[k] = (report.fontesContagem[k] || 0) + 1;
      }
    }
  }

  report.publicavel = !dataset.meta?.publicationBlocked && report.exemplosFicticios === 0 && report.camposSemFonte === 0;
  return report;
}

async function main() {
  const args = parseArgs(process.argv);
  const outPath = path.resolve(args.out || 'data/manual-medicamentos.json');
  const reportPath = path.resolve(args.report || 'data/provenance-report.json');
  const todayIso = new Date().toISOString().slice(0, 10);

  let csvRaw = '';
  if (args['download-anvisa']) {
    console.log(`[Importador] Baixando Dados Abertos da Anvisa: ${ANVISA_OPEN_DATA_CSV_URL}`);
    const resp = await fetch(ANVISA_OPEN_DATA_CSV_URL);
    if (!resp.ok) throw new Error(`Falha ao baixar Anvisa CSV: HTTP ${resp.status}`);
    const buf = Buffer.from(await resp.arrayBuffer());
    // Dados Abertos Anvisa costuma ser ISO-8859-1 / Latin1
    csvRaw = buf.toString('latin1');
  } else if (args['anvisa-csv']) {
    const buf = fs.readFileSync(path.resolve(args['anvisa-csv']));
    csvRaw = buf.toString('latin1');
  } else {
    console.log('Uso: node scripts/import-manual-anvisa.mjs [--download-anvisa | --anvisa-csv caminho.csv] [--rename rename.json] [--p344 p344.json] [--ismp ismp.json] [--monographs bulas.json] [--strict]');
    process.exit(0);
  }

  const renameMap = readJsonIfExists(args.rename) || {};
  const p344Map = readJsonIfExists(args.p344) || {};
  const ismpMap = readJsonIfExists(args.ismp) || {};
  const monographsMap = readJsonIfExists(args.monographs) || {};

  const rows = parseCsvSemicolon(csvRaw);
  const substanciasById = new Map();
  const medicamentos = [];

  for (const row of rows) {
    const situacao = normalizeKey(row.SITUACAO_REGISTRO || row['SITUACAO_REGISTRO']);
    if (situacao && !situacao.includes('valido') && !situacao.includes('ativo')) continue;

    const rawAtivo = (row.PRINCIPIO_ATIVO || '').trim();
    const rawNome = (row.NOME_PRODUTO || '').trim();
    const registro = (row.NUMERO_REGISTRO_PRODUTO || '').trim();
    if (!rawAtivo || !rawNome) continue;

    const ativos = rawAtivo.split(/\s*\+\s*/).map((s) => s.trim()).filter(Boolean);
    const subIds = [];

    for (const ativo of ativos) {
      const id = slugId(ativo);
      subIds.push(id);
      if (!substanciasById.has(id)) {
        const key = normalizeKey(ativo);
        const renameInfo = renameMap[key] || null;
        const p344Info = p344Map[key] || null;
        const ismpInfo = ismpMap[key] || null;
        substanciasById.set(id, {
          id,
          nomeDCB: titleCasePt(ativo),
          sinonimos: [],
          atc: row.CODIGO_ATC || '',
          classeTerapeutica: titleCasePt(row.CLASSE_TERAPEUTICA || 'Não classificada na fonte'),
          subclasse: '',
          mecanismoAcao: null,
          flags: {
            rename: !!renameInfo,
            renameComponente: renameInfo?.componente || null,
            renameFonte: renameInfo?.fonte || null,
            controladoLista: p344Info?.lista || null,
            tipoReceita: p344Info?.tipoReceita || null,
            controladoFonte: p344Info?.fonte || null,
            mpp: !!(ismpInfo && ismpInfo.mpp),
            mppFonte: ismpInfo?.fonte || null,
            indiceTerapeuticoEstreito: !!(ismpInfo && ismpInfo.ite),
            lasa: ismpInfo?.lasa || []
          },
          atualizadoEm: todayIso
        });
      }
    }

    medicamentos.push({
      registroAnvisa: registro,
      nome: titleCasePt(rawNome),
      empresa: titleCasePt(row.EMPRESA_DETENTORA_REGISTRO || ''),
      categoria: mapCategoria(row.CATEGORIA_REGULATORIA || ''),
      substanciaId: subIds,
      apresentacoes: [],
      linkBula: `${ANVISA_BULARIO_BASE}${encodeURIComponent(rawNome)}`,
      fonte: {
        nome: 'Dados Abertos da Anvisa — Produtos registrados no Brasil (Medicamentos)',
        url: ANVISA_OPEN_DATA_CSV_URL
      },
      atualizadoEm: todayIso
    });
  }

  const dataset = {
    meta: {
      versao: `anvisa-${todayIso}`,
      rotuloVersao: `Dados de ${new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' }).format(new Date()).replace('.', '')}`,
      atualizadoEm: todayIso,
      isDevExampleDataset: false,
      publicationBlocked: false,
      fontesOficiais: [
        { nome: 'Dados Abertos da Anvisa — Medicamentos', url: ANVISA_OPEN_DATA_CSV_URL, data: todayIso },
        { nome: 'Bulário Eletrônico da Anvisa', url: 'https://consultas.anvisa.gov.br/#/bulario/', data: todayIso }
      ]
    },
    substancias: Array.from(substanciasById.values()),
    medicamentos,
    monografias: monographsMap
  };

  const report = buildProvenanceReport(dataset);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2), 'utf8');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');

  console.log(`[Importador] Concluído: ${report.totalSubstancias} substâncias, ${report.totalMedicamentos} medicamentos, camposSemFonte=${report.camposSemFonte}, publicavel=${report.publicavel}`);
  if (args.strict && !report.publicavel) {
    console.error('[Importador] FALHA NO GATE ESTRITO:', report.errosProveniência.slice(0, 10));
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('import-manual-anvisa.mjs')) {
  main().catch((err) => {
    console.error('[Importador] Erro fatal:', err);
    process.exit(1);
  });
}
