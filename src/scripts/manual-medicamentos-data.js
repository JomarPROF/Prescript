/**
 * ============================================================================
 * MANUAL DE MEDICAMENTOS — MODELO DE DADOS, VALIDADOR DE PROVENIÊNCIA E
 * CONJUNTO DE DEMONSTRAÇÃO (EXEMPLO FICTÍCIO — NÃO USAR CLINICAMENTE)
 * ============================================================================
 *
 * MODELO DE DADOS OFICIAL:
 *
 * Substancia:
 * {
 *   id: string,                     // slug normalizado da DCB (ex: "paracetamol")
 *   nomeDCB: string,                // Denominação Comum Brasileira em Title Case
 *   sinonimos: string[],            // nomes alternativos / abreviações / internacionais
 *   atc: string,                    // código ATC (OMS) — SOMENTE classificação (DDD não é dose)
 *   classeTerapeutica: string,
 *   subclasse: string,
 *   mecanismoAcao: CampoComFonte | null,
 *   flags: {
 *     rename: boolean,
 *     renameComponente: string | null,
 *     renameFonte: FonteRef | null,
 *     controladoLista: string | null,     // ex: "B1", "C1", "A1" (Portaria SVS/MS 344/98)
 *     tipoReceita: string | null,         // ex: "Notificação de Receita B (Azul)"
 *     controladoFonte: FonteRef | null,
 *     mpp: boolean,                       // Medicamento Potencialmente Perigoso (ISMP Brasil)
 *     mppFonte: FonteRef | null,
 *     indiceTerapeuticoEstreito: boolean,
 *     lasa: Array<{ termo: string, alerta: string, fonte: FonteRef }> // Tall Man Lettering
 *   },
 *   atualizadoEm: string,                 // ISO YYYY-MM-DD
 *   isExemploFicticio?: boolean           // bloqueia publicação se true
 * }
 *
 * Medicamento (nome comercial / apresentação registrada):
 * {
 *   registroAnvisa: string,
 *   nome: string,
 *   empresa: string,
 *   categoria: 'referencia' | 'generico' | 'similar',
 *   substanciaId: string[],
 *   apresentacoes: Array<{ forma: string, concentracao: string, via: string, embalagem: string, tarja: string }>,
 *   linkBula: string,
 *   fonte: FonteRef,
 *   atualizadoEm: string
 * }
 *
 * Monografia (por substância; TODO campo clínico carrega fonte, versão e data):
 * CampoComFonte<T> = {
 *   texto?: string,
 *   estrutura?: T,
 *   fonte: { nome: string, url: string },
 *   versao: string,
 *   data: string // dd/mm/aaaa
 * }
 * {
 *   indicacoes, contraindicacoes, precaucoes,
 *   posologia: CampoComFonte<Array<{ populacao, via, indicacao, dose, frequencia, duracao, observacao }>>,
 *   doseMaximaDiaria: CampoComFonte<Array<{ populacao, via, valor, unidade, observacao? }>>,
 *   janelaTerapeutica: CampoComFonte<{ faixaDose, faixaNivelSerico, monitorizacao[], alvo }>,
 *   ajusteRenal, ajusteHepatico, gestacao, lactacao, idosos, pediatria,
 *   efeitosAdversos: CampoComFonte<Array<{ descricao, frequencia }>>,
 *   interacoes: CampoComFonte<Array<{ com, gravidade: 'Contraindicada'|'Grave'|'Moderada'|'Leve', mecanismo, conduta }>>,
 *   superdosagem,
 *   administracao: CampoComFonte<{ diluicao, velocidade, compatibilidade }>,
 *   armazenamento,
 *   alertas: Array<{ tipo, texto, fonte }>
 * }
 *
 * REGRA DE OURO (ITEM 0.5):
 * Enquanto qualquer registro possuir isExemploFicticio === true, o dataset carrega
 * publicationBlocked: true e exibe faixa fixa "EXEMPLO FICTÍCIO — NÃO USAR CLINICAMENTE".
 * O conteúdo clínico real entra exclusivamente via importação de fontes oficiais
 * (scripts/import-manual-anvisa.mjs) e revisão por farmacêutico/profissional habilitado.
 * ============================================================================
 */

(function (global) {
  'use strict';

  const OFFICIAL_LINKS = {
    bulario: 'https://consultas.anvisa.gov.br/#/bulario/',
    dadosAbertos: 'https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv',
    rename: 'https://www.gov.br/saude/pt-br/composicao/sectics/rename',
    portaria344: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/controlados',
    ismp: 'https://www.ismp-brasil.org/site/medicamentos-potencialmente-perigosos/',
    atc: 'https://atcddd.fhi.no/atc_ddd_index/'
  };

  function bularioQuery(term) {
    return `https://consultas.anvisa.gov.br/#/bulario/q/?nomeProduto=${encodeURIComponent(term)}`;
  }

  function devSource(label, url) {
    return {
      fonte: { nome: `${label} [EXEMPLO FICTÍCIO DE DESENVOLVIMENTO]`, url: url || OFFICIAL_LINKS.bulario },
      versao: 'dev-exemplo-0.1',
      data: '22/11/2026'
    };
  }

  /**
   * Validador de proveniência e gate de publicação (Regra 0.1 e 0.5)
   */
  const ManualDatasetValidator = {
    CLINICAL_FIELDS: [
      'indicacoes', 'contraindicacoes', 'precaucoes', 'posologia', 'doseMaximaDiaria',
      'janelaTerapeutica', 'ajusteRenal', 'ajusteHepatico', 'gestacao', 'lactacao',
      'idosos', 'pediatria', 'efeitosAdversos', 'interacoes', 'superdosagem',
      'administracao', 'armazenamento'
    ],

    validate(dataset) {
      const issues = [];
      let exemplosFicticios = 0;
      let camposSemFonte = 0;
      let camposValidados = 0;

      if (!dataset || typeof dataset !== 'object') {
        return { valid: false, publishable: false, exemplosFicticios: 0, camposSemFonte: 1, issues: ['Dataset inválido'] };
      }

      const isSafeHttpUrl = (u) => {
        if (!u || typeof u !== 'string') return false;
        try {
          const parsed = new URL(u.trim());
          return parsed.protocol === 'https:' || parsed.protocol === 'http:';
        } catch (_) {
          return false;
        }
      };

      if (!Array.isArray(dataset.substancias) || dataset.substancias.length === 0) {
        return {
          valid: false,
          publishable: false,
          exemplosFicticios: 0,
          camposSemFonte: 1,
          camposValidados: 0,
          issues: ['Dataset vazio: "substancias" deve ser uma lista não vazia.']
        };
      }

      const subs = dataset.substancias;
      const subIds = new Set(subs.map((s) => s && s.id).filter(Boolean));
      const meds = Array.isArray(dataset.medicamentos) ? dataset.medicamentos : [];
      const monos = dataset.monografias || {};

      for (const s of subs) {
        if (!s || !s.id || !s.nomeDCB) {
          camposSemFonte++;
          issues.push('Substância sem id ou nomeDCB obrigatório.');
          continue;
        }
        if (s.isExemploFicticio) exemplosFicticios++;
        if (s.mecanismoAcao) {
          camposValidados++;
          if (!s.mecanismoAcao.fonte?.nome || !isSafeHttpUrl(s.mecanismoAcao.fonte?.url) || !s.mecanismoAcao.data) {
            camposSemFonte++;
            issues.push(`Substância ${s.id}: mecanismoAcao sem fonte/URL HTTP(S) completa.`);
          }
        }
        if (s.flags && typeof s.flags === 'object') {
          for (const fk of ['mppFonte', 'controladoFonte']) {
            const fo = s.flags[fk];
            if (fo && (!fo.nome || (fo.url && !isSafeHttpUrl(fo.url)))) {
              camposSemFonte++;
              issues.push(`Substância ${s.id}: flags.${fk} com fonte ou URL inválida.`);
            }
          }
        }
      }

      for (const m of meds) {
        if (!m || typeof m !== 'object') continue;
        camposValidados++;
        const linked = Array.isArray(m.substanciaId) ? m.substanciaId : [m.substanciaId];
        if (!linked.length || !linked.some((id) => subIds.has(id))) {
          camposSemFonte++;
          issues.push(`Medicamento "${m.nome || 'sem nome'}": substanciaId inválido ou inexistente.`);
        }
        if (!m.fonte?.nome || !isSafeHttpUrl(m.fonte?.url)) {
          camposSemFonte++;
          issues.push(`Medicamento "${m.nome || 'sem nome'}": fonte oficial ou URL HTTP(S) ausente/inválida.`);
        }
        if (m.linkBula && !isSafeHttpUrl(m.linkBula)) {
          camposSemFonte++;
          issues.push(`Medicamento "${m.nome || 'sem nome'}": linkBula deve usar protocolo http:// ou https://.`);
        }
      }

      for (const [subId, m] of Object.entries(monos)) {
        if (!m || typeof m !== 'object') continue;
        if (m.isExemploFicticio) exemplosFicticios++;
        for (const key of this.CLINICAL_FIELDS) {
          const v = m[key];
          if (v === undefined || v === null) continue;
          camposValidados++;
          if (!v.fonte?.nome || !isSafeHttpUrl(v.fonte?.url) || !v.versao || !v.data) {
            camposSemFonte++;
            issues.push(`Monografia ${subId}.${key}: campo clínico sem fonte/URL HTTP(S)/versão/data.`);
          }
        }
      }

      const publishable = !dataset.meta?.publicationBlocked && !dataset.meta?.isDevExampleDataset && exemplosFicticios === 0 && camposSemFonte === 0;
      return {
        valid: camposSemFonte === 0,
        publishable,
        exemplosFicticios,
        camposSemFonte,
        camposValidados,
        issues
      };
    },

    assertPublishable(dataset) {
      const res = this.validate(dataset);
      if (!res.publishable) {
        throw new Error(
          `PUBLICAÇÃO BLOQUEADA: exemplosFicticios=${res.exemplosFicticios}, camposSemFonte=${res.camposSemFonte}. Importe fontes oficiais e conclua a revisão farmacêutica.`
        );
      }
      return res;
    }
  };

  /**
   * Dataset inicial de DESENVOLVIMENTO (estritamente marcado como EXEMPLO FICTÍCIO).
   * Não contém recomendações clínicas reais geradas de memória: demonstra toda a
   * arquitetura, busca, filtros, tabelas, verificador de dose, cartão de segurança,
   * LASA, gravidade de interações e fallback de campos ausentes na fonte.
   */
  const DEV_EXAMPLE_DATASET = {
    meta: {
      versao: 'dev-exemplo-2026.11',
      rotuloVersao: 'Dados de nov/2026 (Exemplo)',
      atualizadoEm: '2026-11-22',
      isDevExampleDataset: true,
      publicationBlocked: true,
      motivoBloqueio: 'Conjunto de desenvolvimento com registros de exemplo fictício. Substitua via scripts/import-manual-anvisa.mjs e revisão por profissional habilitado.',
      fontesOficiais: [
        { nome: 'Bulário Eletrônico da Anvisa', url: OFFICIAL_LINKS.bulario, data: '22/11/2026' },
        { nome: 'Dados Abertos da Anvisa — Medicamentos', url: OFFICIAL_LINKS.dadosAbertos, data: '22/11/2026' },
        { nome: 'RENAME 2024 / FTN (Ministério da Saúde)', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
        { nome: 'Portaria SVS/MS 344/98 (Anvisa)', url: OFFICIAL_LINKS.portaria344, data: '22/11/2026' },
        { nome: 'ISMP Brasil — MPP e LASA', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' }
      ]
    },

    substancias: [
      {
        id: 'paracetamol',
        nomeDCB: 'Paracetamol',
        sinonimos: ['Acetaminofeno', 'Acetaminophen', 'PCM'],
        atc: 'N02BE01',
        classeTerapeutica: 'Analgésicos e Antipiréticos',
        subclasse: 'Anilidas',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para o mecanismo de ação importado integralmente da seção de características farmacológicas da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Básico (Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: null,
          tipoReceita: 'Medicamento isento de prescrição / Receita simples conforme apresentação (confirmar na bula)',
          controladoFonte: null,
          mpp: false,
          mppFonte: null,
          indiceTerapeuticoEstreito: false,
          lasa: []
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'clonazepam',
        nomeDCB: 'Clonazepam',
        sinonimos: ['Clonazepan', 'Rivotril (ref.)'],
        atc: 'N03AE01',
        classeTerapeutica: 'Ansiolíticos e Anticonvulsivantes',
        subclasse: 'Derivados benzodiazepínicos',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para o mecanismo de ação oficial extraído da bula profissional da Anvisa (modulação GABAérgica descrita na fonte).',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Básico (Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: 'B1',
          tipoReceita: 'Notificação de Receita B (Azul) — confirmar enquadramento vigente na lista da Anvisa',
          controladoFonte: { nome: 'Portaria SVS/MS 344/98 — Lista B1 [EXEMPLO]', url: OFFICIAL_LINKS.portaria344, data: '22/11/2026' },
          mpp: false,
          mppFonte: null,
          indiceTerapeuticoEstreito: false,
          lasa: [
            {
              termo: 'clonaZEPAM × loraZEPAM / clobaZAM',
              alerta: 'Grafia e som semelhantes (técnica Tall Man Lettering).',
              fonte: { nome: 'ISMP Brasil — Lista LASA [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' }
            }
          ]
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'carbonato-de-litio',
        nomeDCB: 'Carbonato de Lítio',
        sinonimos: ['Litio', 'Lítio', 'Carbolitium (ref.)'],
        atc: 'N05AN01',
        classeTerapeutica: 'Estabilizadores do Humor',
        subclasse: 'Sais de lítio',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para descrição farmacodinâmica oficial da bula profissional aprovada pela Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Básico (Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: 'C1',
          tipoReceita: 'Receita de Controle Especial em 2 vias — confirmar atualização vigente',
          controladoFonte: { nome: 'Portaria SVS/MS 344/98 — Lista C1 [EXEMPLO]', url: OFFICIAL_LINKS.portaria344, data: '22/11/2026' },
          mpp: true,
          mppFonte: { nome: 'ISMP Brasil — MPP [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' },
          indiceTerapeuticoEstreito: true,
          lasa: []
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'risperidona',
        nomeDCB: 'Risperidona',
        sinonimos: ['Risperdal (ref.)'],
        atc: 'N05AX08',
        classeTerapeutica: 'Antipsicóticos',
        subclasse: 'Antipsicóticos atípicos',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para o texto oficial da bula profissional (Anvisa) após importação e revisão.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Risperidona'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Especializado (CEAF / LME — Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: 'C1',
          tipoReceita: 'Receita de Controle Especial em 2 vias (+ LME quando CEAF)',
          controladoFonte: { nome: 'Portaria SVS/MS 344/98 — Lista C1 [EXEMPLO]', url: OFFICIAL_LINKS.portaria344, data: '22/11/2026' },
          mpp: false,
          mppFonte: null,
          indiceTerapeuticoEstreito: false,
          lasa: [
            {
              termo: 'risperiDONA × ropiniROL',
              alerta: 'Nomes semelhantes — conferir apresentação e indicação.',
              fonte: { nome: 'ISMP Brasil — Lista LASA [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' }
            }
          ]
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'sertralina',
        nomeDCB: 'Cloridrato de Sertralina',
        sinonimos: ['Sertralina', 'Zoloft (ref.)'],
        atc: 'N06AB06',
        classeTerapeutica: 'Antidepressivos',
        subclasse: 'Inibidores seletivos da recaptação de serotonina (ISRS)',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para texto oficial da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Sertralina'))
        },
        flags: {
          rename: false,
          renameComponente: null,
          renameFonte: null,
          controladoLista: 'C1',
          tipoReceita: 'Receita de Controle Especial em 2 vias',
          controladoFonte: { nome: 'Portaria SVS/MS 344/98 — Lista C1 [EXEMPLO]', url: OFFICIAL_LINKS.portaria344, data: '22/11/2026' },
          mpp: false,
          mppFonte: null,
          indiceTerapeuticoEstreito: false,
          lasa: [
            {
              termo: 'SERTRALINA × CETIRIZINA',
              alerta: 'Atenção à semelhança gráfica e sonora na dispensação.',
              fonte: { nome: 'ISMP Brasil — Lista LASA [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' }
            }
          ]
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'amoxicilina',
        nomeDCB: 'Amoxicilina',
        sinonimos: ['Amoxil (ref.)', 'Amox'],
        atc: 'J01CA04',
        classeTerapeutica: 'Antimicrobianos',
        subclasse: 'Penicilinas de amplo espectro',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para o mecanismo oficial importado da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Amoxicilina'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Básico (Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: 'Antimicrobiano (RDC 471/2021)',
          tipoReceita: 'Receita de Antimicrobiano em 2 vias (validade conforme RDC vigente)',
          controladoFonte: { nome: 'Anvisa — Controle de Antimicrobianos [EXEMPLO]', url: OFFICIAL_LINKS.portaria344, data: '22/11/2026' },
          mpp: false,
          mppFonte: null,
          indiceTerapeuticoEstreito: false,
          lasa: []
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'varfarina-sodica',
        nomeDCB: 'Varfarina Sódica',
        sinonimos: ['Warfarina', 'Marevan (ref.)'],
        atc: 'B01AA03',
        classeTerapeutica: 'Anticoagulantes',
        subclasse: 'Antagonistas da vitamina K',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para descrição oficial da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Varfarina'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Básico (Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: null,
          tipoReceita: 'Venda sob prescrição médica',
          controladoFonte: null,
          mpp: true,
          mppFonte: { nome: 'ISMP Brasil — MPP [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' },
          indiceTerapeuticoEstreito: true,
          lasa: []
        },
        atualizadoEm: '2026-11-22'
      },
      {
        id: 'dopamina',
        nomeDCB: 'Cloridrato de Dopamina',
        sinonimos: ['Dopamina', 'Revivan (ref.)'],
        atc: 'C01CA04',
        classeTerapeutica: 'Cardiovasculares e Vasoativos',
        subclasse: 'Agentes adrenérgicos e dopaminérgicos',
        isExemploFicticio: true,
        mecanismoAcao: {
          texto: '[EXEMPLO FICTÍCIO] Campo reservado para descrição oficial da bula profissional (Anvisa).',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Dopamina'))
        },
        flags: {
          rename: true,
          renameComponente: 'Componente Hospitalar / Básico (Exemplo)',
          renameFonte: { nome: 'RENAME 2024 [EXEMPLO]', url: OFFICIAL_LINKS.rename, data: '22/11/2026' },
          controladoLista: null,
          tipoReceita: 'Uso restrito a hospitais / prescrição médica',
          controladoFonte: null,
          mpp: true,
          mppFonte: { nome: 'ISMP Brasil — MPP [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' },
          indiceTerapeuticoEstreito: true,
          lasa: [
            {
              termo: 'DOPAmina × DOBUtamina',
              alerta: 'Alto risco de troca em preparo parenteral (Tall Man Lettering ISMP).',
              fonte: { nome: 'ISMP Brasil — Lista LASA [EXEMPLO]', url: OFFICIAL_LINKS.ismp, data: '22/11/2026' }
            }
          ]
        },
        atualizadoEm: '2026-11-22'
      }
    ],

    medicamentos: [
      {
        registroAnvisa: 'EXEMPLO-0001',
        nome: 'Tylenol',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['paracetamol'],
        apresentacoes: [
          { forma: 'Comprimido revestido', concentracao: '500 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Isento (exemplo)' },
          { forma: 'Solução oral (gotas)', concentracao: '200 mg/mL (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Isento (exemplo)' }
        ],
        linkBula: bularioQuery('Tylenol'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0002',
        nome: 'Paracetamol Genérico',
        empresa: 'Laboratório Genérico Exemplo',
        categoria: 'generico',
        substanciaId: ['paracetamol'],
        apresentacoes: [
          { forma: 'Comprimido', concentracao: '500 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Isento (exemplo)' }
        ],
        linkBula: bularioQuery('Paracetamol'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0003',
        nome: 'Rivotril',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['clonazepam'],
        apresentacoes: [
          { forma: 'Comprimido', concentracao: '2 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Preta (B1)' },
          { forma: 'Solução oral (gotas)', concentracao: '2,5 mg/mL (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Preta (B1)' }
        ],
        linkBula: bularioQuery('Rivotril'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0004',
        nome: 'Clonazepam Genérico',
        empresa: 'Laboratório Genérico Exemplo',
        categoria: 'generico',
        substanciaId: ['clonazepam'],
        apresentacoes: [
          { forma: 'Comprimido', concentracao: '0,5 mg / 2 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Preta (B1)' }
        ],
        linkBula: bularioQuery('Clonazepam'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0005',
        nome: 'Carbolitium',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['carbonato-de-litio'],
        apresentacoes: [
          { forma: 'Comprimido', concentracao: '300 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha (C1)' },
          { forma: 'Comprimido liberação prolongada', concentracao: '450 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha (C1)' }
        ],
        linkBula: bularioQuery('Carbolitium'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0006',
        nome: 'Risperdal',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['risperidona'],
        apresentacoes: [
          { forma: 'Comprimido revestido', concentracao: '1 mg / 2 mg / 3 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha (C1)' }
        ],
        linkBula: bularioQuery('Risperdal'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0007',
        nome: 'Zoloft',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['sertralina'],
        apresentacoes: [
          { forma: 'Comprimido revestido', concentracao: '50 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha (C1)' }
        ],
        linkBula: bularioQuery('Zoloft'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0008',
        nome: 'Amoxil',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['amoxicilina'],
        apresentacoes: [
          { forma: 'Cápsula', concentracao: '500 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha (Antimicrobiano)' },
          { forma: 'Pó para suspensão oral', concentracao: '250 mg/5 mL (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha (Antimicrobiano)' }
        ],
        linkBula: bularioQuery('Amoxil'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0009',
        nome: 'Marevan',
        empresa: 'Empresa Exemplo Referência',
        categoria: 'referencia',
        substanciaId: ['varfarina-sodica'],
        apresentacoes: [
          { forma: 'Comprimido', concentracao: '5 mg (exemplo)', via: 'Oral', embalagem: 'Exemplo — consultar registro Anvisa', tarja: 'Tarja Vermelha' }
        ],
        linkBula: bularioQuery('Marevan'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      },
      {
        registroAnvisa: 'EXEMPLO-0010',
        nome: 'Revivan',
        empresa: 'Empresa Exemplo Hospitalar',
        categoria: 'referencia',
        substanciaId: ['dopamina'],
        apresentacoes: [
          { forma: 'Solução injetável', concentracao: '5 mg/mL (exemplo)', via: 'Intravenosa', embalagem: 'Ampola 10 mL (exemplo)', tarja: 'Uso restrito a hospitais' }
        ],
        linkBula: bularioQuery('Dopamina'),
        fonte: { nome: 'Dados Abertos da Anvisa [EXEMPLO]', url: OFFICIAL_LINKS.dadosAbertos },
        atualizadoEm: '2026-11-22'
      }
    ],

    monografias: {
      paracetamol: {
        isExemploFicticio: true,
        indicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pelo texto integral da seção "1. Indicações" da bula do profissional aprovada pela Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        contraindicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pelas contraindicações oficiais da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        precaucoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pelas advertências e precauções oficiais da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        posologia: {
          estrutura: [
            {
              populacao: 'Adulto (exemplo)',
              via: 'Oral',
              indicacao: '[EXEMPLO FICTÍCIO — consultar bula]',
              dose: 'Valor conforme bula',
              frequencia: 'Intervalo conforme bula',
              duracao: 'Conforme bula',
              observacao: 'Substituir via importador oficial antes de uso clínico.'
            },
            {
              populacao: 'Pediátrico (exemplo)',
              via: 'Oral',
              indicacao: '[EXEMPLO FICTÍCIO — consultar bula]',
              dose: 'Por peso (mg/kg) conforme bula',
              frequencia: 'Intervalo conforme bula',
              duracao: 'Conforme bula',
              observacao: 'Conferir concentração exata em mg/mL na bula.'
            }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        doseMaximaDiaria: {
          estrutura: [
            { populacao: 'Adulto (exemplo demonstrativo do verificador)', via: 'Oral', valor: 4000, unidade: 'mg/dia', observacao: 'EXEMPLO FICTÍCIO — validar limite exato na bula vigente.' }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        janelaTerapeutica: null,
        ajusteRenal: {
          texto: '[EXEMPLO FICTÍCIO] Preencher exclusivamente a partir da seção de insuficiência renal da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        ajusteHepatico: {
          texto: '[EXEMPLO FICTÍCIO] Preencher exclusivamente a partir da seção de insuficiência hepática da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        gestacao: {
          texto: '[EXEMPLO FICTÍCIO] Consultar categoria e orientações exatas da bula profissional vigente.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        lactacao: null,
        idosos: null,
        pediatria: {
          texto: '[EXEMPLO FICTÍCIO] Consultar faixas etárias e doses exatas por peso na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        efeitosAdversos: {
          estrutura: [
            { descricao: '[EXEMPLO FICTÍCIO] Reações adversas devem ser importadas com a frequência exata da bula profissional.', frequencia: 'Rara (exemplo)' }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        interacoes: {
          estrutura: [
            { com: 'Exemplo de interação (ex.: Anticoagulantes cumarínicos)', gravidade: 'Moderada', mecanismo: '[EXEMPLO FICTÍCIO — importar da bula]', conduta: 'Consultar seção de interações da bula profissional.' },
            { com: 'Exemplo de interação (ex.: Álcool em uso crônico)', gravidade: 'Grave', mecanismo: '[EXEMPLO FICTÍCIO — importar da bula]', conduta: 'Consultar seção de interações da bula profissional.' }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        superdosagem: {
          texto: '[EXEMPLO FICTÍCIO] Importar condutas oficiais da seção "Superdose" da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        },
        administracao: null,
        armazenamento: {
          texto: '[EXEMPLO FICTÍCIO] Importar temperatura e cuidados de conservação da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Paracetamol'))
        }
      },

      'carbonato-de-litio': {
        isExemploFicticio: true,
        indicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Campo demonstrativo de medicamento com Índice Terapêutico Estreito e Alta Vigilância (MPP). Substituir pela bula oficial.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        contraindicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Importar contraindicações integrais da bula profissional da Anvisa.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        precaucoes: {
          texto: '[EXEMPLO FICTÍCIO] Monitorização laboratorial conforme bula profissional (litemia, função renal e tireoidiana).',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        posologia: {
          estrutura: [
            {
              populacao: 'Adulto (exemplo)',
              via: 'Oral',
              indicacao: '[EXEMPLO FICTÍCIO — consultar bula]',
              dose: 'Titulação guiada por litemia conforme bula',
              frequencia: 'Conforme bula',
              duracao: 'Uso contínuo conforme avaliação médica',
              observacao: 'Substituir por dados importados da bula profissional.'
            }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        doseMaximaDiaria: null,
        janelaTerapeutica: {
          estrutura: {
            faixaDose: '[EXEMPLO FICTÍCIO] Individualizada conforme bula profissional',
            faixaNivelSerico: '[EXEMPLO FICTÍCIO] Consultar faixa sérica exata (mEq/L) na bula profissional',
            monitorizacao: ['Litemia sérica (vale)', 'Creatinina / TFG e eletrólitos', 'TSH / função tireoidiana'],
            alvo: 'Definido conforme indicação na bula profissional e protocolo da unidade'
          },
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        ajusteRenal: {
          texto: '[EXEMPLO FICTÍCIO] Excreção renal predominante — consultar tabela de ajuste/contraindicação na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        ajusteHepatico: null,
        gestacao: {
          texto: '[EXEMPLO FICTÍCIO] Consultar alertas oficiais de risco gestacional na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        lactacao: {
          texto: '[EXEMPLO FICTÍCIO] Consultar orientações oficiais de aleitamento na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        idosos: {
          texto: '[EXEMPLO FICTÍCIO] Consultar recomendações específicas para idosos na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        pediatria: null,
        efeitosAdversos: {
          estrutura: [
            { descricao: '[EXEMPLO FICTÍCIO] Importar eventos adversos classificados por frequência da bula profissional.', frequencia: 'Muito comum (exemplo)' },
            { descricao: '[EXEMPLO FICTÍCIO] Sinais de toxicidade devem constar exatamente como na bula.', frequencia: 'Comum (exemplo)' }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        interacoes: {
          estrutura: [
            { com: 'Exemplo (AINEs / Diuréticos tiazídicos / IECA)', gravidade: 'Grave', mecanismo: '[EXEMPLO FICTÍCIO — consultar bula]', conduta: 'Consultar seção de interações da bula profissional.' },
            { com: 'Exemplo de associação contraindicada na fonte', gravidade: 'Contraindicada', mecanismo: '[EXEMPLO FICTÍCIO — consultar bula]', conduta: 'Consultar seção de contraindicações/interações da bula.' },
            { com: 'Exemplo de interação de menor relevância', gravidade: 'Leve', mecanismo: '[EXEMPLO FICTÍCIO — consultar bula]', conduta: 'Acompanhamento conforme bula.' }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        superdosagem: {
          texto: '[EXEMPLO FICTÍCIO] Importar sinais e conduta oficial de intoxicação da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        },
        administracao: null,
        armazenamento: {
          texto: '[EXEMPLO FICTÍCIO] Importar conservação oficial da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Carbonato de Litio'))
        }
      },

      clonazepam: {
        isExemploFicticio: true,
        indicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pelas indicações oficiais da bula profissional (Anvisa).',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        contraindicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pelas contraindicações oficiais da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        precaucoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pelas precauções oficiais da bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        posologia: {
          estrutura: [
            {
              populacao: 'Adulto (exemplo)',
              via: 'Oral',
              indicacao: '[EXEMPLO FICTÍCIO — consultar bula]',
              dose: 'Conforme bula profissional',
              frequencia: 'Conforme bula',
              duracao: 'Conforme bula',
              observacao: 'Substituir via importação oficial.'
            }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        doseMaximaDiaria: null,
        janelaTerapeutica: null,
        ajusteRenal: null,
        ajusteHepatico: {
          texto: '[EXEMPLO FICTÍCIO] Consultar seção de insuficiência hepática na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        gestacao: {
          texto: '[EXEMPLO FICTÍCIO] Consultar alertas gestacionais na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        lactacao: null,
        idosos: {
          texto: '[EXEMPLO FICTÍCIO] Consultar cuidados em idosos na bula profissional.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        pediatria: null,
        efeitosAdversos: null,
        interacoes: {
          estrutura: [
            { com: 'Exemplo (Depressores do SNC / Opioides)', gravidade: 'Grave', mecanismo: '[EXEMPLO FICTÍCIO — consultar bula]', conduta: 'Consultar seção de interações da bula profissional.' }
          ],
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Clonazepam'))
        },
        superdosagem: null,
        administracao: null,
        armazenamento: null
      },

      dopamina: {
        isExemploFicticio: true,
        indicacoes: {
          texto: '[EXEMPLO FICTÍCIO] Substituir pela bula oficial da Anvisa. Destaque de segurança para LASA (DOPAmina × DOBUtamina) e MPP.',
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Dopamina'))
        },
        contraindicacoes: null,
        precaucoes: null,
        posologia: null,
        doseMaximaDiaria: null,
        janelaTerapeutica: {
          estrutura: {
            faixaDose: '[EXEMPLO FICTÍCIO] Infusão contínua titulada conforme bula profissional',
            faixaNivelSerico: 'Não aplicável / consultar bula',
            monitorizacao: ['Pressão arterial contínua', 'ECG / frequência cardíaca', 'Débito urinário e perfusão periférica'],
            alvo: 'Parâmetros hemodinâmicos conforme protocolo institucional e bula'
          },
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Dopamina'))
        },
        ajusteRenal: null,
        ajusteHepatico: null,
        gestacao: null,
        lactacao: null,
        idosos: null,
        pediatria: null,
        efeitosAdversos: null,
        interacoes: null,
        superdosagem: null,
        administracao: {
          estrutura: {
            diluicao: '[EXEMPLO FICTÍCIO] Consultar diluentes compatíveis e concentração exata na bula profissional.',
            velocidade: '[EXEMPLO FICTÍCIO] Bomba de infusão contínua conforme tabela da bula profissional.',
            compatibilidade: '[EXEMPLO FICTÍCIO] Consultar incompatibilidades (ex.: soluções alcalinas) na bula profissional.'
          },
          ...devSource('Bula do profissional (Anvisa)', bularioQuery('Dopamina'))
        },
        armazenamento: null
      }
    }
  };

  global.PrescriptManualData = {
    OFFICIAL_LINKS,
    DEV_EXAMPLE_DATASET,
    ManualDatasetValidator
  };
})(window);
