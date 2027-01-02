/* ============================================================================
   PRESCRIPT — AUTOCORRETOR CLÍNICO DE GRAFIA DE MEDICAMENTOS (LASA-SAFE)
   Compara o nome prescrito contra o banco oficial do Prescript (MED_LIBRARY +
   ALTO_CUSTO_MEDS + marcas + Minhas Medicações sincronizadas) usando distância
   Damerau-Levenshtein ponderada por adjacência do teclado ABNT2/QWERTY.

   REGRAS DE SEGURANÇA CLÍNICA:
   1. NUNCA inventa ou altera concentração, unidade, via ou posologia.
   2. NUNCA altera um nome já válido no banco oficial ou nas marcas conhecidas.
   3. NUNCA cruza pares LASA (Look-Alike, Sound-Alike: Clozapina/Clonazepam,
      Citalopram/Escitalopram, Amitriptilina/Nortriptilina, etc.).
   4. Exige vencedor único com margem segura; em caso de ambiguidade, preserva
      exatamente o texto original.
   ============================================================================ */
(() => {
  'use strict';

  const DEFAULT_MED_BASES = [
    // Princípios ativos oficiais do banco Prescript (src/scripts/dados.js)
    'ACETILCISTEÍNA', 'ACICLOVIR', 'ÁCIDO ACETILSALICÍLICO', 'ÁCIDO FÓLICO', 'ÁCIDO VALPROICO',
    'ADRENALINA', 'ALBENDAZOL', 'ALOPURINOL', 'ALPRAZOLAM', 'AMANTADINA', 'AMBROXOL', 'AMIODARONA',
    'AMITRIPTILINA', 'AMOXICILINA', 'AMOXICILINA + CLAVULANATO', 'AMPICILINA', 'ANLODIPINO',
    'APIXABANA', 'ARIPIPRAZOL', 'ATENOLOL', 'ATOMOXETINA', 'ATORVASTATINA', 'ATROPINA', 'AZITROMICINA',
    'BACLOFENO', 'BENZILPENICILINA BENZATINA', 'BENZILPENICILINA POTÁSSICA', 'BICARBONATO DE SÓDIO',
    'BIPERIDENO', 'BISOPROLOL', 'BROMAZEPAM', 'BROMETO DE IPRATRÓPIO', 'BROMOPRIDA', 'BUDESONIDA',
    'BUPROPIONA', 'BUSPIRONA', 'CANDESARTANA', 'CAPTOPRIL', 'CARBAMAZEPINA', 'CARBONATO DE CÁLCIO',
    'CARBONATO DE LÍTIO', 'CARVEDILOL', 'CEFADROXILA', 'CEFALEXINA', 'CEFAZOLINA', 'CEFEPIMA',
    'CEFTRIAXONA', 'CEFUROXIMA', 'CELECOXIBE', 'CETIRIZINA', 'CETOPROFENO', 'CIANOCOBALAMINA',
    'CICLOBENZAPRINA', 'CIPROFIBRATO', 'CIPROFLOXACINO', 'CITALOPRAM', 'CLARITROMICINA', 'CLINDAMICINA',
    'CLOBAZAM', 'CLOMIPRAMINA', 'CLONAZEPAM', 'CLOPIDOGREL', 'CLORETO DE POTÁSSIO', 'CLORPROMAZINA',
    'CLORTALIDONA', 'CLOXAZOLAM', 'CLOZAPINA', 'CODEÍNA', 'COLECALCIFEROL', 'COMPLEXO B',
    'DABIGATRANA', 'DAPAGLIFLOZINA', 'DESLORATADINA', 'DESVENLAFAXINA', 'DEXAMETASONA',
    'DEXCLORFENIRAMINA', 'DIAZEPAM', 'DICLOFENACO DE SÓDIO', 'DICLOFENACO POTÁSSICO',
    'DICLOFENACO SÓDICO', 'DIGOXINA', 'DILTIAZEM', 'DIMESILATO DE LISDEXANFETAMINA',
    'DINITRATO DE ISOSSORBIDA', 'DIPIRONA', 'DIPIRONA SÓDICA', 'DIVALPROATO DE SÓDIO', 'DOBUTAMINA',
    'DOMPERIDONA', 'DONEPEZILA', 'DOPAMINA', 'DOXICICLINA', 'DULOXETINA', 'EMPAGLIFLOZINA',
    'ENALAPRIL', 'ENOXAPARINA SÓDICA', 'ESCITALOPRAM', 'ESCOPOLAMINA', 'ESOMEPRAZOL',
    'ESPIRONOLACTONA', 'ESZOPICLONA', 'ETORICOXIBE', 'EZETIMIBA', 'FENITOÍNA', 'FENOBARBITAL',
    'FENOFIBRATO', 'FENOTEROL', 'FENTANILA', 'FEXOFENADINA', 'FITOMENADIONA', 'FLUCONAZOL',
    'FLUFENAZINA', 'FLUFENAZINA DECANOATO', 'FLUMAZENIL', 'FLUNITRAZEPAM', 'FLUOXETINA',
    'FLUVOXAMINA', 'FUROSEMIDA', 'GABAPENTINA', 'GALANTAMINA', 'GENTAMICINA', 'GLIBENCLAMIDA',
    'GLICLAZIDA', 'GLICOSE', 'GLIMEPIRIDA', 'GLUCONATO DE CÁLCIO', 'HALOPERIDOL',
    'HALOPERIDOL DECANOATO', 'HEPARINA SÓDICA', 'HIDRALAZINA', 'HIDROCLOROTIAZIDA', 'HIDROCORTISONA',
    'HIOSCINA', 'IBUPROFENO', 'IMIPRAMINA', 'INDAPAMIDA', 'INSULINA NPH', 'INSULINA REGULAR',
    'ITRACONAZOL', 'IVERMECTINA', 'LACOSAMIDA', 'LACTULOSE', 'LAMOTRIGINA', 'LEVETIRACETAM',
    'LEVODOPA + BENSERAZIDA', 'LEVODOPA + CARBIDOPA', 'LEVOFLOXACINO', 'LEVOMEPROMAZINA',
    'LEVOTIROXINA', 'LEVOTIROXINA SÓDICA', 'LISDEXANFETAMINA', 'LISINOPRIL', 'LÍTIO', 'LORATADINA',
    'LORAZEPAM', 'LOSARTANA', 'LOSARTANA POTÁSSICA', 'LURASIDONA', 'MEBENDAZOL', 'MELATONINA',
    'MELOXICAM', 'MEMANTINA', 'MEROPENEM', 'METADONA', 'METFORMINA', 'METILDOPA', 'METILFENIDATO',
    'METILPREDNISOLONA', 'METIMAZOL', 'METOCLOPRAMIDA', 'METOPROLOL SUCCINATO', 'METRONIDAZOL',
    'MIDAZOLAM', 'MIRTAZAPINA', 'MODAFINILA', 'MONONITRATO DE ISOSSORBIDA', 'MORFINA',
    'MOXIFLOXACINO', 'NALOXONA', 'NEBIVOLOL', 'NIFEDIPINO', 'NIMESULIDA', 'NISTATINA', 'NITRAZEPAM',
    'NITROFURANTOÍNA', 'NITROGLICERINA', 'NITROPRUSSIATO DE SÓDIO', 'NORADRENALINA', 'NORTRIPTILINA',
    'OLANZAPINA', 'OLMESARTANA', 'OMEPRAZOL', 'ONDANSETRONA', 'OXCARBAZEPINA', 'OXICODONA',
    'PALIPERIDONA', 'PALIPERIDONA PALMITATO', 'PANTOPRAZOL', 'PARACETAMOL', 'PARACETAMOL + CODEÍNA',
    'PAROXETINA', 'PERICIAZINA', 'PIMOZIDA', 'PIPOTIAZINA', 'PIROXICAM', 'PRAMIPEXOL',
    'PREDNISOLONA', 'PREDNISONA', 'PREGABALINA', 'PRIMIDONA', 'PROMETAZINA', 'PROPAFENONA',
    'PROPILTIOURACILA', 'PROPRANOLOL', 'QUETIAPINA', 'RAMIPRIL', 'RANITIDINA', 'RISPERIDONA',
    'RIVAROXABANA', 'RIVASTIGMINA', 'ROSUVASTATINA', 'SALBUTAMOL', 'SELEGILINA', 'SERTRALINA',
    'SIMETICONA', 'SINVASTATINA', 'SITAGLIPTINA', 'SOTALOL', 'SULFAMETOXAZOL + TRIMETOPRIMA',
    'SULFATO DE MAGNÉSIO', 'SULFATO FERROSO', 'SULPIRIDA', 'TELMISARTANA', 'TENOXICAM', 'TICAGRELOR',
    'TIORIDAZINA', 'TIZANIDINA', 'TOPIRAMATO', 'TRAMADOL', 'TRANILCIPROMINA', 'TRAZODONA',
    'TRIEXIFENIDIL', 'VALPROATO DE SÓDIO', 'VALSARTANA', 'VANCOMICINA', 'VARFARINA',
    'VARFARINA SÓDICA', 'VENLAFAXINA', 'VERAPAMIL', 'VIGABATRINA', 'VILDAGLIPTINA',
    'VITAMINA B1', 'VITAMINA B6', 'VITAMINA B12', 'VITAMINA C', 'VITAMINA D', 'VITAMINA D3',
    'VORTIOXETINA', 'ZIPRASIDONA', 'ZOLPIDEM', 'ZOPICLONA', 'ZUCLOPENTIXOL', 'ZUCLOPENTIXOL DECANOATO',
    // Marcas comerciais frequentes no CAPS (preservadas quando válidas; corrigidas quando têm erro de grafia)
    'ABILIFY', 'AKINETON', 'ALDACTONE', 'AMITRIL', 'AMPLICTIL', 'AMYTRIL', 'ANAFRANIL', 'ARISTAB',
    'AROPAX', 'ARTANE', 'ASSERT', 'ATENTAH', 'BENZETACIL', 'BRINTELLIX', 'BUSCOPAN', 'CARBOLITIO',
    'CARBOLITIUM', 'CATAFLAM', 'CEBRILIN', 'CIPRAMIL', 'CLOPIXOL', 'CONCERTA', 'CYMBALTA', 'DAFORIN',
    'DEPAKENE', 'DEPAKOTE', 'DONAREN', 'DORMONID', 'DRAMIN', 'EFEXOR', 'EXODUS', 'FENERGAN',
    'FRONTAL', 'GARDENAL', 'GEODON', 'HALDOL', 'HALDOL DECANOATO', 'HIDANTAL', 'INVEGA', 'KEPPRA',
    'LAMICTAL', 'LASIX', 'LATUDA', 'LEPONEX', 'LEXAPRO', 'LEXOTAN', 'LORAX', 'LYRICA', 'NEOZINE',
    'NEULEPTIL', 'NEURONTIN', 'NOCTIDEM', 'NOVALGINA', 'PAMELOR', 'PATZ', 'PIPORTIL', 'PLASIL',
    'PONDERA', 'PRISTIQ', 'PROZAC', 'RECONTER', 'REMERON', 'RISPERDAL', 'RITALINA', 'RIVOTRIL',
    'ROHYPNOL', 'SEROQUEL', 'STILNOX', 'TEGRETOL', 'TOFRANIL', 'TOPAMAX', 'TRILEPTAL', 'TRYPTANOL',
    'TYLENOL', 'VALIUM', 'VELIJA', 'VENVANSE', 'VOLTAREN', 'VONAU', 'WELLBUTRIN', 'ZETRON', 'ZOLOFT', 'ZYPREXA'
  ];

  // Erros ortográficos consagrados em evoluções clínicas (M->N no final, letras omitidas comuns)
  const COMMON_TYPOS = {
    'CLONAZEPAN': 'CLONAZEPAM',
    'DIAZEPAN': 'DIAZEPAM',
    'BROMAZEPAN': 'BROMAZEPAM',
    'LORAZEPAN': 'LORAZEPAM',
    'NITRAZEPAN': 'NITRAZEPAM',
    'FLUNITRAZEPAN': 'FLUNITRAZEPAM',
    'CITALOPRAN': 'CITALOPRAM',
    'ESCITALOPRAN': 'ESCITALOPRAM',
    'RESPERIDONA': 'RISPERIDONA',
    'RISPERIDON': 'RISPERIDONA',
    'RISPERIDNA': 'RISPERIDONA',
    'HALOPRIDOL': 'HALOPERIDOL',
    'HALOPERIDOL DECANOAT': 'HALOPERIDOL DECANOATO',
    'HALDOL DECANOAT': 'HALDOL DECANOATO',
    'CLORPROMAZIN': 'CLORPROMAZINA',
    'LEVOMEPROMAZIN': 'LEVOMEPROMAZINA',
    'AMITRIPTILIN': 'AMITRIPTILINA',
    'AMITRIPTILINE': 'AMITRIPTILINA',
    'NORTRIPTILIN': 'NORTRIPTILINA',
    'SERTRALIN': 'SERTRALINA',
    'SERTRALNA': 'SERTRALINA',
    'FLUOXETIN': 'FLUOXETINA',
    'PAROXETIN': 'PAROXETINA',
    'QUETIAPIN': 'QUETIAPINA',
    'QUETAPINA': 'QUETIAPINA',
    'OLANZAPIN': 'OLANZAPINA',
    'OLANZAPNA': 'OLANZAPINA',
    'CLOZAPIN': 'CLOZAPINA',
    'BUPROPRIONA': 'BUPROPIONA',
    'BUPROPION': 'BUPROPIONA',
    'CARBAMEZEPINA': 'CARBAMAZEPINA',
    'CARBAMAZEPIN': 'CARBAMAZEPINA',
    'CARBAMAZEPNA': 'CARBAMAZEPINA',
    'PREGABALNA': 'PREGABALINA',
    'LAMOTRIGIN': 'LAMOTRIGINA',
    'BIPERIDEN': 'BIPERIDENO',
    'ZOLPIDAN': 'ZOLPIDEM',
    'VITMINA': 'VITAMINA',
    'VITAMNA': 'VITAMINA',
    'VITMINA D': 'VITAMINA D',
    'VITMINA D3': 'VITAMINA D3',
    'VITMINA B12': 'VITAMINA B12',
    'VITMINA C': 'VITAMINA C',
    'VITAMNA D': 'VITAMINA D',
    'VITAMNA B12': 'VITAMINA B12'
  };

  // Pares LASA (Look-Alike, Sound-Alike) — NUNCA auto-corrigir entre si!
  const LASA_PAIRS = [
    ['CLONAZEPAM', 'CLOZAPINA'],
    ['CLONAZEPAM', 'LORAZEPAM'],
    ['CLONAZEPAM', 'DIAZEPAM'],
    ['CLONAZEPAM', 'BROMAZEPAM'],
    ['CLONAZEPAM', 'CLOBAZAM'],
    ['LORAZEPAM', 'DIAZEPAM'],
    ['ALPRAZOLAM', 'MIDAZOLAM'],
    ['CLOZAPINA', 'OLANZAPINA'],
    ['CLOZAPINA', 'QUETIAPINA'],
    ['OLANZAPINA', 'QUETIAPINA'],
    ['FLUOXETINA', 'FLUVOXAMINA'],
    ['FLUOXETINA', 'PAROXETINA'],
    ['HALOPERIDOL', 'HALOPERIDOL DECANOATO'],
    ['AMITRIPTILINA', 'NORTRIPTILINA'],
    ['IMIPRAMINA', 'CLOMIPRAMINA'],
    ['CITALOPRAM', 'ESCITALOPRAM'],
    ['VENLAFAXINA', 'DESVENLAFAXINA'],
    ['BUSPIRONA', 'BUPROPIONA'],
    ['VALPROATO', 'DIVALPROATO'],
    ['DEPAKENE', 'DEPAKOTE'],
    ['CARBAMAZEPINA', 'OXCARBAZEPINA'],
    ['CLORPROMAZINA', 'LEVOMEPROMAZINA'],
    ['PREDNISONA', 'PREDNISOLONA'],
    ['AMOXICILINA', 'AMPICILINA']
  ];

  // Símbolos/teclas mortas do teclado brasileiro ABNT2 que frequentemente substituem letras adjacentes por erro de digitação
  const ABNT2_CORRUPT_NEIGHBORS = {
    '´': new Set(['P', 'O', 'L', 'C', 'A', 'E']),
    '`': new Set(['P', 'O', 'L', 'C', 'A', 'E']),
    "'": new Set(['P', 'O', 'L', 'C', 'A', 'Q']),
    '‘': new Set(['P', 'O', 'L', 'C']),
    '’': new Set(['P', 'O', 'L', 'C']),
    '[': new Set(['P', 'O', 'L']),
    ']': new Set(['P', 'L', 'C']),
    '~': new Set(['L', 'C', 'P', 'A', 'O']),
    '^': new Set(['L', 'C', 'P', 'A', 'O']),
    ';': new Set(['L', 'P', 'K', 'M']),
    ',': new Set(['M', 'K', 'L', 'N']),
    '.': new Set(['L', 'M', 'K', 'C'])
  };

  const QWERTY_NEIGHBORS = {
    Q: 'WA', W: 'QESA', E: 'WRDS', R: 'ETFD', T: 'RYGF', Y: 'TUHG', U: 'YIJH', I: 'UOKJ', O: 'IPLK', P: 'OL',
    A: 'QWSZ', S: 'AWEDXZ', D: 'SERFCX', F: 'DRTGVC', G: 'FTYHBV', H: 'GYUJNB', J: 'HUIKMN', K: 'JIOLM', L: 'KOP',
    Z: 'ASX', X: 'ZSDC', C: 'XDFV', V: 'CFGB', B: 'VGHN', N: 'BHJM', M: 'NJKL'
  };

  const CONC_OR_TAIL_START_RE = /\s+(?:(?:\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:MG\/ML|MCG\/ML|MG\/5\s*ML|MG\/2\s*ML|G\/2\s*ML|MG\/24H|MCG\/H|UI\/ML|MG|MCG|µG|UG|G|UI|%|ML)\b)|(?:(?:0?\d|1\/2|1\/4|3\/4)\s*[-xX]\s*(?:0?\d|1\/2|1\/4|3\/4)\s*[-xX]\s*(?:\d{1,2}(?:1\/2|1\/4|3\/4|[.,]\d+)?|1\/2|1\/4|3\/4)\b)|(?:\d+\s*(?:x|ve(?:z|zes|az)|comp(?:rimido)?s?|c[aá]ps(?:ula)?s?|cp\b|gotas?|gts\b|amp(?:ola)?s?|frasco|ml\b)\b)|(?:tomar|usar|aplicar|manh[ãa]|tarde|noite|ao\s+deitar|ao\s+dormir|ao\s+dia|por\s+semana|semanal|diariamente|12\/12|8\/8|6\/6|24\/24|30\/30|15\/15|21\/21|im\b|intramuscular|via\s+oral|uso\s+cont[ií]nuo|s\.?o\.?s\.?|se\s+necess[aá]rio)\b)/i;

  const CONC_STRIP_CATALOG_RE = /\s+(?:\d+(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*(?:(?:MG|MCG|µG|UG|G|UI|U|MEQ|MMOL|ML)\s*\/\s*(?:[\d.,]+\s*)?(?:ML|L|G|MG|DOSE|H|24H|DIA)|MG|MCG|µG|UG|G|KG|ML|L|UI|U|%|MEQ|MMOL)|INJET[AÁ]VEL)\b.*$/i;

  function stripAccentsUpper(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isLasaConflict(a, b) {
    const ua = stripAccentsUpper(a);
    const ub = stripAccentsUpper(b);
    for (let i = 0; i < LASA_PAIRS.length; i++) {
      const p0 = LASA_PAIRS[i][0];
      const p1 = LASA_PAIRS[i][1];
      if ((ua.includes(p0) && ub.includes(p1)) || (ua.includes(p1) && ub.includes(p0))) {
        return true;
      }
    }
    return false;
  }

  function substitutionCost(ca, cb) {
    if (ca === cb) return 0;
    const abnt = ABNT2_CORRUPT_NEIGHBORS[ca];
    if (abnt) return abnt.has(cb) ? 0.35 : 0.65;
    const abntB = ABNT2_CORRUPT_NEIGHBORS[cb];
    if (abntB) return abntB.has(ca) ? 0.35 : 0.65;
    if (QWERTY_NEIGHBORS[ca] && QWERTY_NEIGHBORS[ca].includes(cb)) return 0.85;
    return 1;
  }

  function weightedDamerauLevenshtein(a, b) {
    const al = a.length;
    const bl = b.length;
    if (al === 0) return bl;
    if (bl === 0) return al;
    if (Math.abs(al - bl) > 3) return 99;

    const dp = Array.from({ length: al + 1 }, () => new Array(bl + 1).fill(0));
    for (let i = 0; i <= al; i++) dp[i][0] = i;
    for (let j = 0; j <= bl; j++) dp[0][j] = j;

    for (let i = 1; i <= al; i++) {
      const ca = a[i - 1];
      for (let j = 1; j <= bl; j++) {
        const cb = b[j - 1];
        const sub = substitutionCost(ca, cb);
        let best = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + sub
        );
        if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) {
          best = Math.min(best, dp[i - 2][j - 2] + 0.85);
        }
        dp[i][j] = best;
      }
    }
    return dp[al][bl];
  }

  // Catálogo unificado (norm -> grafia canônica preservando acentos oficiais)
  const catalogMap = new Map();

  function addCatalogEntry(rawName) {
    const clean = String(rawName || '')
      .replace(CONC_STRIP_CATALOG_RE, '')
      .replace(/\s+(?:CR|XR|SR|MR|LA|SL|RETARD)\b/gi, '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
    if (!clean || clean.length < 3 || /^\d+$/.test(clean)) return;
    const norm = stripAccentsUpper(clean);
    if (!norm || norm.length < 3) return;
    if (!catalogMap.has(norm)) catalogMap.set(norm, clean);
  }

  for (let i = 0; i < DEFAULT_MED_BASES.length; i++) {
    addCatalogEntry(DEFAULT_MED_BASES[i]);
  }

  function mergeCatalogBases(list) {
    if (!Array.isArray(list)) return catalogMap.size;
    for (let i = 0; i < list.length; i++) {
      addCatalogEntry(list[i]);
    }
    return catalogMap.size;
  }

  function splitMedHeadAndTail(rawLine) {
    const clean = String(rawLine || '').replace(/\s+/g, ' ').trim();
    if (!clean) return { head: '', tail: '' };
    const m = clean.match(CONC_OR_TAIL_START_RE);
    if (m && typeof m.index === 'number' && m.index >= 3) {
      return {
        head: clean.slice(0, m.index).trim(),
        tail: clean.slice(m.index).trim()
      };
    }
    // Fallback para dose colada ao nome sem espaço (ex.: "ESCITALO´RAM10MG 01-00-00")
    const glued = clean.match(/^([A-ZÀ-Ýa-zà-ý´'`\[\]~^;.,-]{4,}?)(\d+(?:[.,]\d+)?\s*(?:MG|MCG|G|ML|UI|%)\b.*)$/i);
    if (glued) {
      return { head: glued[1].trim(), tail: glued[2].trim() };
    }
    return { head: clean, tail: '' };
  }

  function resolveDrugHeadTypo(rawHead) {
    const originalHead = String(rawHead || '').trim();
    if (!originalHead || originalHead.length < 5) {
      return { resolved: originalHead, corrected: false };
    }

    // Preserva símbolos ABNT2 encravados dentro da palavra (ex.: ESCITALO´RAM -> ESCITALO´RAM)
    const normHead = stripAccentsUpper(originalHead);
    if (!normHead || normHead.length < 5) {
      return { resolved: originalHead, corrected: false };
    }

    // 1. Já existe exatamente no banco de medicamentos do Prescript (ou marcas conhecidas) -> JAMAIS altera!
    if (catalogMap.has(normHead)) {
      return { resolved: catalogMap.get(normHead), corrected: false };
    }

    // 2. Dicionário explícito de erros consagrados
    if (COMMON_TYPOS[normHead]) {
      const target = COMMON_TYPOS[normHead];
      const canonical = catalogMap.get(stripAccentsUpper(target)) || target;
      return {
        resolved: canonical,
        corrected: stripAccentsUpper(canonical) !== normHead,
        fromName: originalHead,
        toName: canonical,
        matchedBy: 'TYPO_DICT'
      };
    }

    // 3. Correção da primeira palavra quando há qualificador (ex.: "VITMINA B12" -> "VITAMINA B12", "CARBONATO DE LITO")
    //    Primeiro tenta match completo na frase (funciona para 1 palavra ou nomes compostos), usando Damerau-Levenshtein ponderado
    const hasEmbeddedSymbol = /[A-Z][´'`‘’\[\]~^;,.][A-Z]/.test(normHead);
    const len = normHead.length;
    const maxAllowed = len >= 9 ? 1.7 : (hasEmbeddedSymbol ? 1.15 : 1.05);

    let bestNorm = '';
    let bestOrig = '';
    let bestScore = Infinity;
    let secondBestScore = Infinity;

    for (const [candNorm, candOrig] of catalogMap.entries()) {
      if (Math.abs(candNorm.length - len) > 2) continue;
      if (isLasaConflict(normHead, candNorm)) continue;

      const score = weightedDamerauLevenshtein(normHead, candNorm);
      if (score < bestScore) {
        secondBestScore = bestScore;
        bestScore = score;
        bestNorm = candNorm;
        bestOrig = candOrig;
      } else if (score < secondBestScore) {
        secondBestScore = score;
      }
    }

    if (!bestOrig || bestScore > maxAllowed) {
      return { resolved: originalHead, corrected: false };
    }

    // Regras de segurança clínica por faixa de comprimento e margem de unicidade
    const firstSame = normHead[0] === bestNorm[0];
    const firstTwoSwapped = normHead.length >= 2 && bestNorm.length >= 2 && normHead[0] === bestNorm[1] && normHead[1] === bestNorm[0];
    if (!firstSame && !firstTwoSwapped) {
      return { resolved: originalHead, corrected: false };
    }

    // Se a correção exigiu mais de 1 edição (1.05 < score <= 1.7), exige palavra longa (>= 9),
    // 3 primeiros caracteres idênticos, diferença de tamanho <= 1 e margem ampla contra o 2º colocado
    if (bestScore > 1.05) {
      const samePrefix3 = normHead.slice(0, 3) === bestNorm.slice(0, 3);
      if (len < 9 || !samePrefix3 || Math.abs(len - bestNorm.length) > 1) {
        return { resolved: originalHead, corrected: false };
      }
      if (secondBestScore - bestScore < 1.35) {
        return { resolved: originalHead, corrected: false };
      }
    } else {
      // Para distância <= 1.05, ainda exige margem clara contra qualquer empate (protege contra ambiguidade LASA!)
      if (secondBestScore - bestScore < 0.7) {
        return { resolved: originalHead, corrected: false };
      }
    }

    // Proteção extra: garante que nenhum outro fármaco de um par LASA com o vencedor está próximo do texto digitado
    for (let i = 0; i < LASA_PAIRS.length; i++) {
      const [p0, p1] = LASA_PAIRS[i];
      const has0 = bestNorm === p0 || (bestNorm.includes(p0) && !bestNorm.includes(p1));
      const has1 = bestNorm === p1 || (bestNorm.includes(p1) && (p1.length >= p0.length || !bestNorm.includes(p0)));
      let rival = '';
      if (has1 && !has0) rival = p0;
      else if (has0 && !has1) rival = p1;
      if (rival && rival !== bestNorm && weightedDamerauLevenshtein(normHead, rival) <= bestScore + 1.0) {
        return { resolved: originalHead, corrected: false };
      }
    }

    return {
      resolved: bestOrig,
      corrected: true,
      fromName: originalHead,
      toName: bestOrig,
      score: Math.round(bestScore * 100) / 100,
      matchedBy: hasEmbeddedSymbol ? 'ABNT2_FUZZY' : 'CATALOG_FUZZY'
    };
  }

  function correctMedLine(rawLine) {
    const clean = String(rawLine || '').replace(/\s+/g, ' ').trim();
    if (!clean) return { line: '', corrected: false };
    const { head, tail } = splitMedHeadAndTail(clean);
    if (!head) return { line: clean, corrected: false };

    const res = resolveDrugHeadTypo(head);
    if (!res.corrected) {
      return { line: clean, corrected: false };
    }

    const rebuilt = tail ? `${res.resolved} ${tail}` : res.resolved;
    return {
      line: rebuilt,
      corrected: true,
      fromName: res.fromName,
      toName: res.toName,
      matchedBy: res.matchedBy
    };
  }

  function isKnownOrTypoDrugHead(rawLine) {
    const { head } = splitMedHeadAndTail(rawLine);
    if (!head || head.length < 5) return false;
    const norm = stripAccentsUpper(head);
    if (catalogMap.has(norm)) return true;
    const res = resolveDrugHeadTypo(head);
    return Boolean(res && res.corrected);
  }

  const api = {
    DEFAULT_MED_BASES,
    LASA_PAIRS,
    mergeCatalogBases,
    getCatalogSize: () => catalogMap.size,
    splitMedHeadAndTail,
    resolveDrugHeadTypo,
    correctMedLine,
    isKnownOrTypoDrugHead,
    weightedDamerauLevenshtein
  };

  window.PrescriptMedAutocorrect = api;
})();
