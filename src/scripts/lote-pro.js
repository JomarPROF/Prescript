/* ==========================================================================
   LOTE PRO — MOTOR INTELIGENTE, FLEXÍVEL & CLÍNICO DE PRESCRIÇÃO EM LOTE
   ==========================================================================
   Recursos:
   1. Autocomplete Inline (IntelliSense) no próprio editor com navegação por teclado.
   2. Parser Ultra-Flexível: aceita 1-0-1, 1/0/1, 1x0x1, 2MG sem espaço, horários,
      expressões "ao dormir", "em jejum", "de 12/12h", etc.
   3. Auto-Correção de Grafia e Marcas Comerciais (com salvaguarda LASA).
   4. Higienizador de Textos de Prontuários (e-SUS, SoulMV, Tasy).
   5. Protocolos & Combos Clínicos Rápidos (presets + salvar personalizados).
   6. Barra de Ferramentas (Colar, Higienizar, Protocolos, Formatar, Limpar).
   7. Live Status Footer com estimativa de páginas em tempo real.
   ========================================================================== */

(function () {
    'use strict';

    // ──────────────────────────────────────────────────────────────────────────
    // 1. DICIONÁRIOS CLÍNICOS, MARCAS E PREVENÇÃO DE ERROS (LASA)
    // ──────────────────────────────────────────────────────────────────────────

    const BRAND_SYNONYMS = {
        // Benzodiazepínicos e Sedativos
        "RIVOTRIL": "CLONAZEPAM",
        "VALIUM": "DIAZEPAM",
        "LEXOTAN": "BROMAZEPAM",
        "FRONTAL": "ALPRAZOLAM",
        "LORAX": "LORAZEPAM",
        "STILNOX": "ZOLPIDEM",
        "NOCTIDEM": "ZOLPIDEM",
        "PATZ": "ZOLPIDEM",
        "ROHYPNOL": "FLUNITRAZEPAM",
        "DORMONID": "MIDAZOLAM",
        "GARDENAL": "FENOBARBITAL",

        // Antipsicóticos
        "HALDOL": "HALOPERIDOL",
        "HALDOL DECANOATO": "HALOPERIDOL DECANOATO",
        "AMPLICTIL": "CLORPROMAZINA",
        "NEOZINE": "LEVOMEPROMAZINA",
        "PIPORTIL": "PIPOTIAZINA",
        "PIPORTIL L4": "PALMITATO DE PIPOTIAZINA",
        "CLOPIXOL": "ZUCLOPENTIXOL",
        "CLOPIXOL DECANOATO": "ZUCLOPENTIXOL DECANOATO",
        "RISPERDAL": "RISPERIDONA",
        "ZYPREXA": "OLANZAPINA",
        "SEROQUEL": "QUETIAPINA",
        "LEPONEX": "CLOZAPINA",
        "ABILIFY": "ARIPIPRAZOL",
        "INVEGA": "PALIPERIDONA",
        "GEODON": "ZIPRASIDONA",
        "NEULEPTIL": "PERICIAZINA",
        "LATUDA": "LURASIDONA",

        // Antidepressivos
        "PROZAC": "FLUOXETINA",
        "DAFORIN": "FLUOXETINA",
        "ZOLOFT": "SERTRALINA",
        "ASSERT": "SERTRALINA",
        "LEXAPRO": "ESCITALOPRAM",
        "CIPRAMIL": "CITALOPRAM",
        "CEBRILIN": "PAROXETINA",
        "AROPAX": "PAROXETINA",
        "EFEXOR": "VENLAFAXINA",
        "PRISTIQ": "DESVENLAFAXINA",
        "CYMBALTA": "DULOXETINA",
        "VELIJA": "DULOXETINA",
        "WELLBUTRIN": "BUPROPIONA",
        "ZETRON": "BUPROPIONA",
        "BUP": "BUPROPIONA",
        "DONAREN": "TRAZODONA",
        "REMERON": "MIRTAZAPINA",
        "TRYPTANOL": "AMITRIPTILINA",
        "AMYTRIL": "AMITRIPTILINA",
        "AMITRIL": "AMITRIPTILINA",
        "TOFRANIL": "IMIPRAMINA",
        "ANAFRANIL": "CLOMIPRAMINA",
        "PAMELOR": "NORTRIPTILINA",
        "BRINTELLIX": "VORTIOXETINA",

        // Estabilizadores e Anticonvulsivantes
        "CARBOLITIO": "CARBONATO DE LÍTIO",
        "LITIO": "CARBONATO DE LÍTIO",
        "DEPAKENE": "VALPROATO DE SÓDIO",
        "DEPAKOTE": "DIVALPROATO DE SÓDIO",
        "TEGRETOL": "CARBAMAZEPINA",
        "TRILEPTAL": "OXCARBAZEPINA",
        "LAMICTAL": "LAMOTRIGINA",
        "TOPAMAX": "TOPIRAMATO",
        "KEPPRA": "LEVETIRACETAM",
        "HIDANTAL": "FENITOÍNA",
        "LYRICA": "PREGABALINA",
        "NEURONTIN": "GABAPENTINA",

        // Antiparkinsonianos / Anticolinérgicos
        "AKINETON": "BIPERIDENO",
        "ARTANE": "TRIEXIFENIDIL",

        // Psicoestimulantes
        "RITALINA": "METILFENIDATO",
        "CONCERTA": "METILFENIDATO",
        "VENVANSE": "DIMESILATO DE LISDEXANFETAMINA",
        "ATENTAH": "ATOMOXETINA",

        // Analgésicos e Gerais
        "NOVALGINA": "DIPIRONA SÓDICA",
        "TYLENOL": "PARACETAMOL",
        "VOLTAREN": "DICLOFENACO SÓDICO",
        "CATAFLAM": "DICLOFENACO POTÁSSICO",
        "BUSCOPAN": "ESCOPOLAMINA",
        "PLASIL": "METOCLOPRAMIDA",
        "DRAMIN": "DIMENIDRINATO",
        "VONAU": "ONDANSETRONA",
        "AAS": "ÁCIDO ACETILSALICÍLICO",
        "LASIX": "FUROSEMIDA",
        "ALDACTONE": "ESPIRONOLACTONA",
        "FENERGAN": "PROMETAZINA",
        "EXODUS": "ESCITALOPRAM",
        "RECONTER": "ESCITALOPRAM",
        "ARISTAB": "ARIPIPRAZOL",
        "CARBOLITIUM": "CARBONATO DE LÍTIO",
        "BENZETACIL": "BENZILPENICILINA BENZATINA"
    };

    // Ordena chaves do termo mais longo para o mais curto (ex.: HALDOL DECANOATO antes de HALDOL)
    const BRAND_KEYS_DESC = Object.keys(BRAND_SYNONYMS).sort((a, b) => b.length - a.length);

    function escHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    const COMMON_TYPOS = {
        "CLONAZEPAN": "CLONAZEPAM",
        "DIAZEPAN": "DIAZEPAM",
        "BROMAZEPAN": "BROMAZEPAM",
        "LORAZEPAN": "LORAZEPAM",
        "NITRAZEPAN": "NITRAZEPAM",
        "FLUNITRAZEPAN": "FLUNITRAZEPAM",
        "RESPERIDONA": "RISPERIDONA",
        "RISPERIDON": "RISPERIDONA",
        "HALOPRIDOL": "HALOPERIDOL",
        "HALOPERIDOL DECANOAT": "HALOPERIDOL DECANOATO",
        "HALDOL DECANOAT": "HALOPERIDOL DECANOATO",
        "CLORPROMAZIN": "CLORPROMAZINA",
        "LEVOMEPROMAZIN": "LEVOMEPROMAZINA",
        "AMITRIPTILIN": "AMITRIPTILINA",
        "AMITRIPTILINE": "AMITRIPTILINA",
        "NORTRIPTILIN": "NORTRIPTILINA",
        "SERTRALIN": "SERTRALINA",
        "FLUOXETIN": "FLUOXETINA",
        "PAROXETIN": "PAROXETINA",
        "CITALOPRAN": "CITALOPRAM",
        "ESCITALOPRAN": "ESCITALOPRAM",
        "QUETIAPIN": "QUETIAPINA",
        "QUETAPINA": "QUETIAPINA",
        "OLANZAPIN": "OLANZAPINA",
        "OLANZAPNA": "OLANZAPINA",
        "CLOZAPIN": "CLOZAPINA",
        "BUPROPRIONA": "BUPROPIONA",
        "BUPROPION": "BUPROPIONA",
        "CARBAMEZEPINA": "CARBAMAZEPINA",
        "CARBAMAZEPIN": "CARBAMAZEPINA",
        "CARBAMAZEPNA": "CARBAMAZEPINA",
        "PREGABALNA": "PREGABALINA",
        "SERTRALNA": "SERTRALINA",
        "RISPERIDNA": "RISPERIDONA",
        "LAMOTRIGIN": "LAMOTRIGINA",
        "VALPROAT": "VALPROATO DE SÓDIO",
        "BIPERIDEN": "BIPERIDENO",
        "ZOLPIDAN": "ZOLPIDEM",
        "DIPIRON": "DIPIRONA SÓDICA",
        "VITMINA": "VITAMINA",
        "VITAMNA": "VITAMINA"
    };

    // Pares perigosos (LASA - Look-Alike, Sound-Alike) onde NUNCA se deve fazer fuzzy automático cego
    const LASA_PAIRS = [
        ["CLONAZEPAM", "CLOZAPINA"],
        ["CLONAZEPAM", "LORAZEPAM"],
        ["CLONAZEPAM", "DIAZEPAM"],
        ["CLONAZEPAM", "BROMAZEPAM"],
        ["LORAZEPAM", "DIAZEPAM"],
        ["ALPRAZOLAM", "MIDAZOLAM"],
        ["CLOZAPINA", "OLANZAPINA"],
        ["CLOZAPINA", "QUETIAPINA"],
        ["OLANZAPINA", "QUETIAPINA"],
        ["FLUOXETINA", "FLUVOXAMINA"],
        ["FLUOXETINA", "PAROXETINA"],
        ["HALOPERIDOL", "HALOPERIDOL DECANOATO"],
        ["AMITRIPTILINA", "NORTRIPTILINA"],
        ["IMIPRAMINA", "CLOMIPRAMINA"],
        ["CITALOPRAM", "ESCITALOPRAM"],
        ["VENLAFAXINA", "DESVENLAFAXINA"],
        ["BUSPIRONA", "BUPROPIONA"],
        ["VALPROATO", "DIVALPROATO"],
        ["CARBAMAZEPINA", "OXCARBAZEPINA"],
        ["CLORPROMAZINA", "LEVOMEPROMAZINA"],
        ["PREDNISONA", "PREDNISOLONA"],
        ["AMOXICILINA", "AMPICILINA"]
    ];

    function isLasaConflict(a, b) {
        const ua = a.toUpperCase();
        const ub = b.toUpperCase();
        for (let pair of LASA_PAIRS) {
            if ((ua.includes(pair[0]) && ub.includes(pair[1])) || (ua.includes(pair[1]) && ub.includes(pair[0]))) {
                return true;
            }
        }
        return false;
    }

    function removeAccents(str) {
        return str.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    }

    // Mapa de teclas mortas/símbolos adjacentes no teclado brasileiro ABNT2 (ex.: Escitalo´ram -> Escitalopram)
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

    function weightedSubstitutionCost(ca, cb) {
        if (ca === cb) return 0;
        if (ABNT2_CORRUPT_NEIGHBORS[ca]) return ABNT2_CORRUPT_NEIGHBORS[ca].has(cb) ? 0.35 : 0.65;
        if (ABNT2_CORRUPT_NEIGHBORS[cb]) return ABNT2_CORRUPT_NEIGHBORS[cb].has(ca) ? 0.35 : 0.65;
        if (QWERTY_NEIGHBORS[ca] && QWERTY_NEIGHBORS[ca].includes(cb)) return 0.85;
        return 1;
    }

    function weightedDamerauLevenshtein(a, b) {
        const al = a.length, bl = b.length;
        if (al === 0) return bl;
        if (bl === 0) return al;
        if (Math.abs(al - bl) > 3) return 99;
        const matrix = [];
        for (let i = 0; i <= al; i++) matrix[i] = [i];
        for (let j = 0; j <= bl; j++) matrix[0][j] = j;
        for (let i = 1; i <= al; i++) {
            const ca = a[i - 1];
            for (let j = 1; j <= bl; j++) {
                const cb = b[j - 1];
                const cost = weightedSubstitutionCost(ca, cb);
                let best = Math.min(
                    matrix[i - 1][j] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j - 1] + cost
                );
                if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) {
                    best = Math.min(best, matrix[i - 2][j - 2] + 0.85);
                }
                matrix[i][j] = best;
            }
        }
        return matrix[al][bl];
    }

    // Distância de Damerau-Levenshtein (trata transposição adjacente como distância 1, ex.: CLONAZEPMA -> CLONAZEPAM)
    function levenshtein(a, b) {
        const al = a.length, bl = b.length;
        if (al === 0) return bl;
        if (bl === 0) return al;
        const matrix = [];
        for (let i = 0; i <= al; i++) matrix[i] = [i];
        for (let j = 0; j <= bl; j++) matrix[0][j] = j;
        for (let i = 1; i <= al; i++) {
            for (let j = 1; j <= bl; j++) {
                const cost = a[i - 1] === b[j - 1] ? 0 : 1;
                let best = Math.min(
                    matrix[i - 1][j] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j - 1] + cost
                );
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                    best = Math.min(best, matrix[i - 2][j - 2] + 1);
                }
                matrix[i][j] = best;
            }
        }
        return matrix[al][bl];
    }

    // Normaliza qualquer entrada de catálogo (string ou objeto {name/nome}) — Bug #23
    function normalizeCatalogMedName(entry) {
        if (typeof entry === 'string') return entry.trim().toUpperCase();
        if (entry && typeof entry === 'object') {
            const raw = entry.name || entry.nome || entry.med || entry.label || '';
            return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
        }
        return '';
    }

    // Lista unificada com todos os medicamentos cadastrados
    function getAllCatalogMeds() {
        const medsSet = new Set();
        const pushEntry = (m) => {
            const clean = normalizeCatalogMedName(m);
            if (clean) medsSet.add(clean);
        };
        const lib = (typeof MED_LIBRARY !== 'undefined' ? MED_LIBRARY : (window.MED_LIBRARY || null));
        if (lib) {
            for (let cat in lib) {
                if (Array.isArray(lib[cat])) {
                    lib[cat].forEach(pushEntry);
                }
            }
        }
        const alto = (typeof ALTO_CUSTO_MEDS !== 'undefined' ? ALTO_CUSTO_MEDS : (window.ALTO_CUSTO_MEDS || null));
        if (alto && Array.isArray(alto)) {
            alto.forEach(pushEntry);
        }
        if (window.App && window.App.config && Array.isArray(window.App.config.customMeds)) {
            window.App.config.customMeds.forEach(pushEntry);
        }
        return Array.from(medsSet);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 2. PARSER FLEXÍVEL & RESOLVEDOR INTELIGENTE
    // ──────────────────────────────────────────────────────────────────────────

    const TYPO_KEYS_DESC = Object.keys(COMMON_TYPOS).sort((a, b) => b.length - a.length);
    const CONC_TAIL_RE = /\s+(\d+(?:[.,]\d+)?\s*(?:(?:MG|MCG|µG|UG|G|UI|U|MEQ|MMOL|ML)\s*\/\s*(?:[\d.,]+\s*)?(?:ML|L|G|MG|DOSE|JATO(?:-DOSE)?|PUFF|GOTA(?:S)?|AMP(?:OLA)?|FRASCO|SACH[EÊ]|CAPS(?:ULA)?|COMP(?:RIMIDO)?|H|24H|DIA)|MG|MCG|µG|UG|G|KG|ML|L|UI|U|%|MEQ|MMOL|UFC|KCAL))\s*$/i;

    // Normaliza espaços em unidades coladas (ex: 2MG -> 2 MG, 500MG -> 500 MG)
    function normalizeUnitsSpacing(str) {
        return str
            .replace(/(\d+(?:[.,]\d+)?)(MG|MCG|µG|UG|G|UI|U|%|ML|GTS|GT|CP|COMP|AMP|MEQ|MMOL)\b/gi, '$1 $2')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Tenta encontrar a medicação oficial ou sugerir correção segura (NUNCA inventa nem troca concentração!)
    function resolveMedicationName(rawName) {
        let clean = removeAccents(rawName).trim().toUpperCase();
        clean = normalizeUnitsSpacing(clean);
        if (!clean) return { original: rawName, resolved: '', matchedBy: 'NONE' };

        // 1. Verificação de sinônimo comercial exato (mais longo primeiro: HALDOL DECANOATO antes de HALDOL)
        let pendingMatchedBy = null;
        let pendingNote = '';
        const allowTradenames = localStorage.getItem('cerebrum_lote_tradename_convert') !== 'false';
        if (allowTradenames) {
            for (let brand of BRAND_KEYS_DESC) {
                if (clean === brand || clean.startsWith(brand + ' ')) {
                    const replacement = BRAND_SYNONYMS[brand];
                    const rest = clean.slice(brand.length).trim();
                    clean = (replacement + (rest ? ' ' + rest : '')).trim();
                    pendingMatchedBy = 'BRAND';
                    pendingNote = `Marca: ${brand} → ${replacement}`;
                    break;
                }
            }
        }

        // 2. Verificação de erros ortográficos comuns mapeados (mais longo primeiro)
        if (!pendingMatchedBy) {
            for (let typo of TYPO_KEYS_DESC) {
                if (clean === typo || clean.startsWith(typo + ' ')) {
                    const correction = COMMON_TYPOS[typo];
                    const rest = clean.slice(typo.length).trim();
                    clean = (correction + (rest ? ' ' + rest : '')).trim();
                    pendingMatchedBy = 'TYPO';
                    pendingNote = `Correção: ${typo} → ${correction}`;
                    break;
                }
            }
        }

        // 3. Correspondência EXATA completa no catálogo (NUNCA faz startsWith para não inventar concentração!)
        const catalog = getAllCatalogMeds();
        const exactFull = catalog.find(m => removeAccents(m) === clean);
        if (exactFull) {
            return {
                original: rawName,
                resolved: exactFull,
                matchedBy: pendingMatchedBy || 'EXACT',
                note: pendingNote || undefined
            };
        }

        // 4. Auto-resolução segura se o médico digitou número sem unidade (ex: RISPERIDONA 2 ou RIVOTRIL 2 -> CLONAZEPAM 2 MG)
        //    Só aplica se existir UMA ÚNICA apresentação compatível no catálogo (zero ambiguidade MG vs MCG vs MG/ML)
        const numberEndingMatch = clean.match(/^([A-Z\s]+?)[\s\-]+(\d+(?:[.,]\d+)?)$/);
        if (numberEndingMatch) {
            const baseDrug = numberEndingMatch[1].trim();
            const doseNumComma = numberEndingMatch[2].replace('.', ',');
            const doseNumDot = numberEndingMatch[2].replace(',', '.');
            const candidates = catalog.filter(m => {
                const normM = removeAccents(m);
                const baseM = normM.replace(CONC_TAIL_RE, '').trim();
                if (baseM !== baseDrug) return false;
                return new RegExp(`\\b(?:${doseNumComma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|${doseNumDot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\s*(?:MG|MCG|G|UI|%)\\b`, 'i').test(normM);
            });
            if (candidates.length === 1) {
                return {
                    original: rawName,
                    resolved: candidates[0],
                    matchedBy: pendingMatchedBy || 'AUTO_DOSE',
                    note: pendingNote || `Unidade inferida: ${candidates[0]}`
                };
            }
        }

        if (pendingMatchedBy) {
            return {
                original: rawName,
                resolved: clean,
                matchedBy: pendingMatchedBy,
                note: pendingNote
            };
        }

        // 5. Fuzzy Match SOMENTE no nome-base (Damerau-Levenshtein ponderado por teclado ABNT2,
        //    blindagem LASA rigorosa, NUNCA altera nome já exato no catálogo e SEMPRE preserva a concentração!)
        const concTailMatch = clean.match(CONC_TAIL_RE);
        const concPart = concTailMatch ? concTailMatch[1].trim() : '';
        const cleanNoConc = concTailMatch ? clean.slice(0, concTailMatch.index).trim() : clean;

        if (cleanNoConc.length >= 6) {
            const seenBases = new Map();
            for (let item of catalog) {
                const origBase = item.replace(CONC_TAIL_RE, '').trim();
                const normBase = removeAccents(origBase);
                if (normBase && !seenBases.has(normBase)) seenBases.set(normBase, origBase);
            }
            ['VITAMINA D', 'VITAMINA D3', 'VITAMINA B12', 'VITAMINA C', 'COMPLEXO B', 'ÁCIDO FÓLICO', 'SULFATO FERROSO', 'MELATONINA'].forEach((extra) => {
                const normExtra = removeAccents(extra);
                if (!seenBases.has(normExtra)) seenBases.set(normExtra, extra);
            });

            // Se o nome-base já existe grafado corretamente no catálogo (ex.: CLONAZEPAM), JAMAIS aplica fuzzy!
            if (seenBases.has(cleanNoConc)) {
                const canonicalBase = seenBases.get(cleanNoConc);
                const resolved = concPart ? `${canonicalBase} ${concPart}` : canonicalBase;
                return { original: rawName, resolved, matchedBy: 'EXACT_BASE' };
            }

            const hasEmbeddedSymbol = /[A-Z][´'`‘’\[\]~^;,.][A-Z]/.test(cleanNoConc);
            const maxAllowed = cleanNoConc.length >= 9 ? 1.7 : (hasEmbeddedSymbol ? 1.15 : 1.05);

            let bestNorm = null;
            let bestBase = null;
            let bestScore = Infinity;
            let secondBestScore = Infinity;

            for (let [normBase, origBase] of seenBases.entries()) {
                if (Math.abs(normBase.length - cleanNoConc.length) > 2) continue;
                if (isLasaConflict(cleanNoConc, normBase)) continue; // Blindagem LASA
                const score = weightedDamerauLevenshtein(cleanNoConc, normBase);
                if (score < bestScore) {
                    secondBestScore = bestScore;
                    bestScore = score;
                    bestNorm = normBase;
                    bestBase = origBase;
                } else if (score < secondBestScore) {
                    secondBestScore = score;
                }
            }

            if (bestBase && bestScore <= maxAllowed) {
                const firstSame = cleanNoConc[0] === bestNorm[0];
                const firstTwoSwapped = cleanNoConc.length >= 2 && bestNorm.length >= 2
                    && cleanNoConc[0] === bestNorm[1] && cleanNoConc[1] === bestNorm[0];
                const validPrefix = firstSame || firstTwoSwapped;
                const safeMargin = bestScore > 1.05
                    ? (cleanNoConc.length >= 9 && cleanNoConc.slice(0, 3) === bestNorm.slice(0, 3)
                        && Math.abs(cleanNoConc.length - bestNorm.length) <= 1
                        && (secondBestScore - bestScore >= 1.35))
                    : (secondBestScore - bestScore >= 0.7);

                let lasaRivalTooClose = false;
                for (let pair of LASA_PAIRS) {
                    const [p0, p1] = pair;
                    const has0 = bestNorm === p0 || (bestNorm.includes(p0) && !bestNorm.includes(p1));
                    const has1 = bestNorm === p1 || (bestNorm.includes(p1) && (p1.length >= p0.length || !bestNorm.includes(p0)));
                    let rival = '';
                    if (has1 && !has0) rival = p0;
                    else if (has0 && !has1) rival = p1;
                    if (rival && rival !== bestNorm && weightedDamerauLevenshtein(cleanNoConc, rival) <= bestScore + 1.0) {
                        lasaRivalTooClose = true;
                        break;
                    }
                }

                if (validPrefix && safeMargin && !lasaRivalTooClose) {
                    const resolved = concPart ? `${bestBase} ${concPart}` : bestBase;
                    return {
                        original: rawName,
                        resolved: resolved,
                        matchedBy: 'FUZZY',
                        note: `Correção de grafia: ${bestBase}`
                    };
                }
            }
        }

        // Retorna o próprio texto higienizado caso não haja catálogo equivalente
        return { original: rawName, resolved: clean, matchedBy: 'NONE' };
    }

    // Converte frações mistas coladas usadas em evoluções PEP/IDS (ex.: 00-00-11/2 -> 00-00-1,5; 00-00-01/2 -> 00-00-1/2)
    function normalizeGluedMixedFractions(str) {
        return String(str || '')
            .replace(/(^|[\s\-xX])0(1\/2|1\/4|3\/4)(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2')
            .replace(/(^|[\s\-xX])([1-4])1\/2(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2,5')
            .replace(/(^|[\s\-xX])([1-4])1\/4(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2,25')
            .replace(/(^|[\s\-xX])([1-4])3\/4(?=$|[\s\-xX,;]|CP\b|COMP)/gi, '$1$2,75');
    }

    // Normaliza posologias flexíveis (1-0-1, 1/0/1, 1x0x1, "ao dormir", "até 6/6h", etc.)
    function normalizePosologyString(rawPoso, medNameHint = '') {
        let p = normalizeGluedMixedFractions(String(rawPoso || '').trim().toUpperCase());
        if (!p) return '';

        // 1. Expressões de horário comuns em clínica (apenas quando não há unidade/dose customizada à frente)
        if (/^(?:1\s*CP\s*)?(?:À\s*NOITE|A\s*NOITE|AO\s*DORMIR|AO\s*DEITAR|NOTURNO)$/i.test(p)) {
            return "00 00 01";
        }
        if (/^(?:1\s*CP\s*)?(?:PELA\s*MANH[AÃ]|DE\s*MANH[AÃ]|EM\s*JEJUM|MATUTINO)$/i.test(p)) {
            return "01 00 00";
        }
        if (/^(?:1\s*CP\s*)?(?:AP[OÓ]S\s*O\s*ALMO[CÇ]O|[AÀ]\s*TARDE|VESPERTINO)$/i.test(p)) {
            return "00 01 00";
        }
        if (/^(?:MANH[AÃ]\s*E\s*NOITE|MANHA\s*E\s*NOITE|12\/12\s*H(?:ORAS)?)$/i.test(p)) {
            return "01 00 01";
        }

        // 1.5 Quádruplas numéricas (6/6h): 1-1-1-1, 01-01-01-01, 1/2-1/2-1/2-1/2 (sem "." como separador)
        const padSlot = (v) => {
            if (v.includes('/') || v.includes('E') || v.includes('.') || v.includes(',')) return v;
            const n = parseInt(v, 10);
            return (!isNaN(n) && n < 10) ? `0${n}` : v;
        };
        const quadMatch = p.match(/^((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)\s*(?:[-xX]|\s+)\s*((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)\s*(?:[-xX]|\s+)\s*((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)\s*(?:[-xX]|\s+)\s*((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)$/);
        if (quadMatch) {
            return `${padSlot(quadMatch[1])}-${padSlot(quadMatch[2])}-${padSlot(quadMatch[3])}-${padSlot(quadMatch[4])}`;
        }

        // 2. Tríades numéricas: 1-0-1, 1x0x1, 0.25-0-0, 1,5-0-0 (ou inteiros 1/0/1) — NUNCA usar "." como separador
        const triadMatch = p.match(/^((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)\s*[-xX]\s*((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)\s*[-xX]\s*((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)$/)
            || p.match(/^(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/);
        if (triadMatch) {
            return `${padSlot(triadMatch[1])}-${padSlot(triadMatch[2])}-${padSlot(triadMatch[3])}`;
        }

        // 3. Duplas comuns: 1-1 -> manhã e noite (sem "." como separador)
        const duoMatch = p.match(/^(\d+)\s*[-xX]\s*(\d+)$/);
        if (duoMatch) {
            return `${padSlot(duoMatch[1])}-00-${padSlot(duoMatch[2])}`;
        }

        // 4. Intervalo horário (com suporte opcional a ATÉ e POR X DIAS): exige espaço após dose/unidade para não quebrar "08H 10 GTS"
        const intMatch = p.match(/^(?:TOMAR\s*)?((?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)(?:\s*(CP|COMP|COMPRIMIDOS?|CAPS?(?:ULAS?)?|GTS?|GOTAS?|ML|AMP|JATOS?|SACH[EÊ]S?|UI|U))?\s+(?:(AT[EÉ])\s+)?(?:(?:A\s+CADA|DE)\s+)?(\d+)(?:\s*\/\s*(\d+)|\s+EM\s+(\d+))?\s*H(?:ORAS?)?(.*)$/i);
        if (intMatch) {
            const h1 = parseInt(intMatch[4], 10);
            const h2Raw = intMatch[5] || intMatch[6];
            const h2 = h2Raw != null ? parseInt(h2Raw, 10) : h1;
            if (h1 === h2 && [4, 6, 8, 12, 24].includes(h1)) {
                const dose = intMatch[1];
                let defaultUnit = "CP";
                if (!intMatch[2] && medNameHint) {
                    const mn = String(medNameHint).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
                    if (/(?:MG|G|MCG|UI)\s*\/\s*(?:[2-9]|\d{2,})(?:[.,]\d+)?\s*ML\b/i.test(mn) || /\b(XAROPE|SUSPENSAO|ELIXIR)\b/.test(mn)) {
                        defaultUnit = "ML";
                    } else if (/(?:MG|G|MCG|UI)\s*\/\s*(?:1\s*)?ML\b/i.test(mn) || /\b(GOTAS?|GTS|SOLUCAO|NEULEPTIL|PERICIAZINA)\b/.test(mn)) {
                        defaultUnit = "GTS";
                    }
                }
                const unit = intMatch[2] || defaultUnit;
                const ate = intMatch[3] ? 'ATÉ ' : '';
                const tail = (intMatch[7] || '').trim();
                return `${dose} ${unit} ${ate}A CADA ${h1}/${h1}H${tail ? ' ' + tail : ''}`.trim();
            }
            return p; // Preserva inválido para ser rejeitado na validação
        }

        return p;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 2.1 NORMALIZADOR GLOBAL DE LINHA (MEDICAÇÃO + CONCENTRAÇÃO + POSOLOGIA + OBS)
    // ──────────────────────────────────────────────────────────────────────────

    const STRUCTURED_POSO_HINT_RE = /^(?:(?:\d+\s+E\s+)?\d+\/\d+|\d+(?:[.,]\d+)?)\s*(?:[-xX\s]+\d|CP|COMP|COMPRIMIDOS?|CAPS?(?:ULAS?)?|GTS?|GOTAS?|ML|AMP(?:OLAS?)?|FR(?:ASCOS?)?|JATOS?|SACH[EÊ]S?|UI|U|H\b|A\s+CADA|AT[EÉ]\s+\d|DE\s+\d|NO\s+MOMENTO|DOSE\s+[UÚ]NICA|PELA\s+MANH[AÃ]|[AÀ]\s+NOITE|AO\s+DORMIR|(?:[1-4]\s*(?:X|VEZ(?:ES)?)\s+)?(?:AO|POR)\s+DIA)/i;

    function normalizeFullLine(rawLine) {
        if (!rawLine || !rawLine.trim()) return { original: rawLine, normalized: '', valid: true, type: 'EMPTY' };

        let line = rawLine.replace(/^[\s\-•*]+/, '').replace(/[.;]+$/, '').trim();
        if (!line) return { original: rawLine, normalized: '', valid: true, type: 'EMPTY' };

        // 0. Suporte a múltiplos itens separados por ";" na mesma linha (exceto se for uso livre com ":")
        if (line.includes(';') && !/^(.*?)(?:\s*[:—]\s*|\s+USO:\s*)(.+)$/i.test(line)) {
            const semiParts = line.split(';').map(p => p.trim()).filter(Boolean);
            if (semiParts.length > 1) {
                const normParts = semiParts.map(p => normalizeFullLine(p).normalized).filter(Boolean);
                return { original: rawLine, normalized: normParts.join('; '), valid: true };
            }
        }

        // 1. Grupos com " OU " (case-insensitive)
        if (/\s+OU\s+/i.test(line)) {
            const parts = line.split(/\s+OU\s+/i);
            const normParts = parts.map(p => normalizeFullLine(p).normalized);
            return { original: rawLine, normalized: normParts.join(' OU '), valid: true };
        }

        // 2. Linhas com forma de uso personalizada explícita (apenas ":", "—" ou "USO:" — nunca confundir "-" de posologia estruturada!)
        const customMatch = line.match(/^(.*?)(?:\s*[:—]\s*|\s+USO:\s*)(.+)$/i);
        if (customMatch && !customMatch[2].trim().match(/^[\d\s\-\/xX.,]+$/)) {
            let m = normalizeUnitsSpacing(customMatch[1].trim());
            let resMed = resolveMedicationName(m);
            let finalMed = (resMed.matchedBy !== 'NONE') ? resMed.resolved : m;
            let u = customMatch[2].trim();
            return {
                original: rawLine,
                normalized: `${finalMed} : ${u}`,
                valid: true,
                type: 'CUSTOM',
                correctionNote: resMed.note
            };
        }

        // 2.5 Se houver hífen separando medicação e posologia estruturada (ex.: RISPERIDONA 2 MG - 1 CP 12/12H), remove o hífen separador
        const hyphenDelim = line.match(/^(.*?)\s+[-–]\s+(.+)$/);
        if (hyphenDelim && STRUCTURED_POSO_HINT_RE.test(hyphenDelim[2].trim())) {
            line = `${hyphenDelim[1].trim()} ${hyphenDelim[2].trim()}`;
        }

        let text = normalizeGluedMixedFractions(normalizeUnitsSpacing(line).toUpperCase());

        // 3. Extrai observação/condição médica no final se houver (ex: SE DOR, SOS, S/N, SE NECESSÁRIO)
        let obs = '';
        const obsRegex = /\s+(SE\s+DOR|SE\s+FEBRE|SE\s+AGITA[CÇ][AÃ]O|SE\s+INS[OÔ]NIA|SE\s+NECESS[AÁ]RIO|S\s*\/\s*N|S\.?O\.?S\.?|PRN|SE\s+N[AÁ]USEA|SE\s+ANSIEDADE|SE\s+CRISE|SE\s+APM|SE\s+PRECISAR)\s*$/i;
        const obsMatch = text.match(obsRegex);
        if (obsMatch) {
            obs = ' ' + obsMatch[1];
            text = text.replace(obsRegex, '').trim();
        }

        // 4. Divide concentração e posologia (cobrindo MG/ML, MG/5ML, MCG/JATO-DOSE, UI/ML, MEQ, etc.)
        const concSplitRegex = /^(.*?\b\d+(?:[.,]\d+)?\s*(?:(?:MG|MCG|µG|UG|G|UI|U|MEQ|MMOL|ML)\s*\/\s*(?:[\d.,]+\s*)?(?:ML|L|G|MG|DOSE|JATO(?:-DOSE)?|PUFF|GOTA(?:S)?|AMP(?:OLA)?|FRASCO|SACH[EÊ]|CAPS(?:ULA)?|COMP(?:RIMIDO)?|H|24H|DIA)|MG|MCG|µG|UG|G|KG|ML|L|UI|U|%|MEQ|MMOL|UFC|KCAL))\s+(.+)$/i;
        const matchConc = text.match(concSplitRegex);

        let medPart = text;
        let posoPart = '';

        if (matchConc) {
            medPart = matchConc[1].trim();
            posoPart = matchConc[2].trim();
        } else {
            // Sem "." como separador de turno para nunca quebrar decimais como 0.5
            const trailingPosoRegex = /\s+((?:\d+\/\d+|\d+(?:[.,]\d+)?)(?:[\-xX](?:\d+\/\d+|\d+(?:[.,]\d+)?)){2,3}|\d+\/\d+\/\d+|\d+[\-xX]\d+|AO\s+DORMIR|AO\s+DEITAR|[AÀ]\s+NOITE|A\s+NOITE|PELA\s+MANH[AÃ]|DE\s+MANH[AÃ]|EM\s+JEJUM|NO\s+ALMO[CÇ]O|12\/12\s*H(?:ORAS)?|8\/8\s*H(?:ORAS)?|6\/6\s*H(?:ORAS)?)\s*$/i;
            const trailMatch = text.match(trailingPosoRegex);
            if (trailMatch) {
                medPart = text.slice(0, trailMatch.index).trim();
                posoPart = trailMatch[1].trim();
            }
        }

        // Resolve nome e concentração da medicação (marcas comerciais, erros comuns e fuzzy seguro sem trocar concentração)
        const resolvedMed = resolveMedicationName(medPart);
        let finalMedName = (resolvedMed.matchedBy !== 'NONE') ? resolvedMed.resolved : medPart;

        // Normaliza a posologia (1-0-1, 1/0/1, ao dormir, 8/8h, etc.) preservando unidade correta (GTS/ML/CP)
        let finalPoso = posoPart ? normalizePosologyString(posoPart, finalMedName) : '';

        let normalizedResult = (finalMedName + (finalPoso ? ' ' + finalPoso : '') + obs).trim();

        return {
            original: rawLine,
            normalized: normalizedResult,
            resolvedMed: resolvedMed,
            correctionNote: resolvedMed.note,
            valid: true
        };
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 3. INTELLISENSE INLINE NO MODO LOTE
    // ──────────────────────────────────────────────────────────────────────────

    function isIntellisenseEnabled() {
        return localStorage.getItem('cerebrum_lote_intellisense') !== 'false';
    }

    let intellisensePopup = null;
    let activeSuggestionIndex = 0;
    let currentSuggestions = [];
    let intellisenseActive = false;
    let suppressIntellisense = false;

    // ──────────────────────────────────────────────────────────────────────────
    // 3.1 ASSISTENTE DE POSOLOGIA INTERATIVO VIA TECLADO (0X-0Y-0Z)
    // ──────────────────────────────────────────────────────────────────────────

    let posologyActive = false;
    let posologyMode = 'standard'; // 'standard' (Manhã/Tarde/Noite) | 'inject' (Ampolas / Dias)
    let posologySlot = 0; // standard: 0=Manhã, 1=Tarde, 2=Noite | inject: 0=Ampolas, 1=Dias
    let posologyValues = [0, 0, 0];
    let posologyMedName = '';
    let posologyLineStart = 0;
    let slotDigitBuffer = '';
    let posologyIndicator = null;

    function isInjectableMed(medName) {
        const raw = String(medName || '').trim();
        if (!raw) return false;
        const clean = raw.toUpperCase();
        const norm = removeAccents(clean);

        if (typeof MED_LIBRARY !== 'undefined' && Array.isArray(MED_LIBRARY['💉 INJETÁVEIS / DEPOT'])) {
            const matchLib = MED_LIBRARY['💉 INJETÁVEIS / DEPOT'].some(m => {
                const mNorm = removeAccents(String(m || '').toUpperCase());
                return mNorm === norm || norm.startsWith(mNorm);
            });
            if (matchLib) return true;
        }
        if (window.App && typeof window.App.getMedType === 'function') {
            if (window.App.getMedType(raw) === 'INJECT') return true;
        }
        return /\b(DECANOATO|DEPOT|INJETAVEL|AMPOLA|AMP|PALMITATO|ENANTATO)\b/.test(norm);
    }

    function getPosologyMaxSlot() {
        return posologyMode === 'inject' ? 1 : 2;
    }

    function formatPosologyString() {
        const pad2 = (n) => String(Math.max(0, parseInt(n, 10) || 0)).padStart(2, '0');
        if (posologyMode === 'inject') {
            const ampStr = pad2(posologyValues[0]);
            const daysVal = Math.max(0, parseInt(posologyValues[1], 10) || 0);
            const daysStr = daysVal >= 100 ? String(daysVal) : pad2(daysVal);
            return `${ampStr} AMP A CADA ${daysStr} DIAS`;
        }
        return `${pad2(posologyValues[0])}-${pad2(posologyValues[1])}-${pad2(posologyValues[2])}`;
    }

    function getPosologySlotOffsets() {
        const medLen = posologyMedName.length;
        const pad2 = (n) => String(Math.max(0, parseInt(n, 10) || 0)).padStart(2, '0');
        if (posologyMode === 'inject') {
            const ampStr = pad2(posologyValues[0]);
            const daysVal = Math.max(0, parseInt(posologyValues[1], 10) || 0);
            const daysStr = daysVal >= 100 ? String(daysVal) : pad2(daysVal);
            // "${medName} ${ampStr} AMP A CADA ${daysStr} DIAS"
            const ampStart = medLen + 1;
            const ampEnd = ampStart + ampStr.length;
            const daysStart = ampEnd + ' AMP A CADA '.length;
            const daysEnd = daysStart + daysStr.length;
            return [
                [ampStart, ampEnd],
                [daysStart, daysEnd]
            ];
        }
        return [
            [medLen + 1, medLen + 3],
            [medLen + 4, medLen + 6],
            [medLen + 7, medLen + 9]
        ];
    }

    function getRecommendedPosologyPreset(medName) {
        if (isInjectableMed(medName)) {
            return [1, 30]; // Padrão injetável: 01 ampola a cada 30 dias
        }
        // Sem prescrição automática: o médico define a posologia manualmente via Tab e Setas
        return [0, 0, 0];
    }

    function createPosologyIndicator() {
        if (document.getElementById('lote-posology-indicator')) return;
        posologyIndicator = document.createElement('div');
        posologyIndicator.id = 'lote-posology-indicator';
        posologyIndicator.className = 'lote-posology-indicator hidden';
        document.body.appendChild(posologyIndicator);
    }

    function hidePosologyIndicator() {
        if (posologyIndicator) {
            posologyIndicator.classList.add('hidden');
            posologyIndicator.innerHTML = '';
        }
    }

    // Mede a posição visual EXATA (Y) da linha do cursor no textarea, contabilizando quebras automáticas (word-wrap)
    function getCaretVisualRect(textarea, charIndex) {
        const rect = textarea.getBoundingClientRect();
        const cs = window.getComputedStyle(textarea);
        const fontSize = parseFloat(cs.fontSize) || 14;
        const lineHeight = parseFloat(cs.lineHeight) || (fontSize * 1.75);

        let mirror = document.getElementById('lote-caret-mirror');
        if (!mirror) {
            mirror = document.createElement('div');
            mirror.id = 'lote-caret-mirror';
            mirror.setAttribute('aria-hidden', 'true');
            document.body.appendChild(mirror);
        }

        mirror.style.cssText = [
            'position:fixed',
            'top:-9999px',
            'left:-9999px',
            'visibility:hidden',
            'pointer-events:none',
            'white-space:pre-wrap',
            'word-wrap:break-word',
            'overflow-wrap:break-word',
            'box-sizing:border-box',
            `width:${textarea.clientWidth}px`,
            `padding:${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
            'border:0',
            `font-family:${cs.fontFamily}`,
            `font-size:${cs.fontSize}`,
            `font-weight:${cs.fontWeight}`,
            `font-style:${cs.fontStyle}`,
            `line-height:${cs.lineHeight}`,
            `letter-spacing:${cs.letterSpacing}`,
            `text-transform:${cs.textTransform}`,
            `tab-size:${cs.tabSize || 4}`
        ].join(';');

        const safeIdx = Math.max(0, Math.min(charIndex, textarea.value.length));
        mirror.textContent = textarea.value.slice(0, safeIdx);

        const marker = document.createElement('span');
        marker.textContent = '\u200b';
        mirror.appendChild(marker);

        // offsetTop já inclui paddingTop e TODAS as quebras de linha suaves (word-wrap) acima do cursor
        const caretTopInTextarea = marker.offsetTop;
        const currentLineTop = rect.top + caretTopInTextarea - textarea.scrollTop;
        const currentLineBottom = currentLineTop + lineHeight;

        return { rect, currentLineTop, currentLineBottom, lineHeight };
    }

    function positionPosologyIndicator() {
        if (!posologyActive) return;
        if (!posologyIndicator) createPosologyIndicator();
        if (!posologyIndicator) return;
        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        // Mede a linha visual final da posologia (considerando quebras de linha anteriores e da própria linha)
        const posoEndIdx = Math.min(textarea.value.length, posologyLineStart + posologyMedName.length + 1 + formatPosologyString().length);
        const { rect, currentLineTop, currentLineBottom } = getCaretVisualRect(textarea, posoEndIdx);

        if (currentLineBottom < rect.top + 4 || currentLineTop > rect.bottom - 4) {
            hidePosologyIndicator();
            return;
        }

        let topPos = currentLineBottom + 6;
        if (topPos + 38 > window.innerHeight) {
            topPos = Math.max(10, currentLineTop - 36);
        }

        const leftPos = Math.max(16, Math.min(rect.left + 18, window.innerWidth - 380));
        posologyIndicator.style.top = `${Math.round(topPos)}px`;
        posologyIndicator.style.left = `${Math.round(leftPos)}px`;
        posologyIndicator.classList.remove('hidden');
    }

    function updatePosologyIndicator() {
        if (!posologyIndicator || !posologyActive) return;
        const pad = (n) => String(Math.max(0, parseInt(n, 10) || 0)).padStart(2, '0');

        if (posologyMode === 'inject') {
            const ampVal = Math.max(0, parseInt(posologyValues[0], 10) || 0);
            const daysVal = Math.max(0, parseInt(posologyValues[1], 10) || 0);
            const ampStr = pad(ampVal);
            const daysStr = daysVal >= 100 ? String(daysVal) : pad(daysVal);

            posologyIndicator.innerHTML = `
                <span class="lote-pos-slot ${posologySlot === 0 ? 'is-active' : ''}">💉 Ampolas: <b>${ampStr}</b></span>
                <span class="lote-pos-sep">•</span>
                <span class="lote-pos-slot ${posologySlot === 1 ? 'is-active' : ''}">🗓️ A cada: <b>${daysStr} ${daysVal === 1 ? 'dia' : 'dias'}</b></span>
                <span class="lote-pos-hint">| ↑↓ Ajustar • Tab Próximo • ↵ Concluir</span>
            `;
        } else {
            const v0 = pad(posologyValues[0]);
            const v1 = pad(posologyValues[1]);
            const v2 = pad(posologyValues[2]);

            posologyIndicator.innerHTML = `
                <span class="lote-pos-slot ${posologySlot === 0 ? 'is-active' : ''}">☀️ Manhã: <b>${v0}</b></span>
                <span class="lote-pos-sep">•</span>
                <span class="lote-pos-slot ${posologySlot === 1 ? 'is-active' : ''}">🍽️ Tarde: <b>${v1}</b></span>
                <span class="lote-pos-sep">•</span>
                <span class="lote-pos-slot ${posologySlot === 2 ? 'is-active' : ''}">🌙 Noite: <b>${v2}</b></span>
                <span class="lote-pos-hint">| ↑↓ Ajustar • Tab Próximo • ↵ Concluir</span>
            `;
        }

        positionPosologyIndicator();
    }

    function startPosologyMode(medName, initialValues, initialSlot, lineStartPos) {
        if (!isIntellisenseEnabled()) return;
        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        posologyActive = true;
        posologyMedName = medName.trim();
        posologyMode = isInjectableMed(posologyMedName) ? 'inject' : 'standard';
        if (posologyMode === 'inject') {
            posologyValues = (Array.isArray(initialValues) && initialValues.length >= 2) ? [initialValues[0], initialValues[1]] : [1, 30];
        } else {
            posologyValues = (Array.isArray(initialValues) && initialValues.length >= 3) ? [...initialValues] : [0, 0, 0];
        }
        posologySlot = typeof initialSlot === 'number' ? Math.max(0, Math.min(getPosologyMaxSlot(), initialSlot)) : 0;
        slotDigitBuffer = '';
        suppressIntellisense = true;
        hideIntellisense();

        const text = textarea.value;
        const cursor = typeof lineStartPos === 'number' ? lineStartPos : textarea.selectionStart;
        const lastNewline = text.lastIndexOf('\n', cursor - 1);
        posologyLineStart = lastNewline === -1 ? 0 : lastNewline + 1;

        let lineEnd = text.indexOf('\n', posologyLineStart);
        if (lineEnd === -1) lineEnd = text.length;

        const newLine = `${posologyMedName} ${formatPosologyString()}`;

        textarea.value = text.slice(0, posologyLineStart) + newLine + text.slice(lineEnd);

        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        if (window.App && typeof window.App.updateLoteHighlights === 'function') {
            window.App.updateLoteHighlights();
        }

        selectPosologySlotInTextarea(posologySlot);
        updatePosologyIndicator();
    }

    function selectPosologySlotInTextarea(slot) {
        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        posologySlot = Math.max(0, Math.min(getPosologyMaxSlot(), slot));
        const slotOffsets = getPosologySlotOffsets();

        const [startOff, endOff] = slotOffsets[posologySlot] || slotOffsets[0];
        const absStart = posologyLineStart + startOff;
        const absEnd = posologyLineStart + endOff;

        textarea.focus();
        textarea.setSelectionRange(absStart, absEnd);
    }

    function setPosologySlot(slot) {
        posologySlot = Math.max(0, Math.min(getPosologyMaxSlot(), slot));
        slotDigitBuffer = '';
        selectPosologySlotInTextarea(posologySlot);
        updatePosologyIndicator();
    }

    function handlePosologyDigitInput(digitChar) {
        const maxDigits = (posologyMode === 'inject' && posologySlot === 1) ? 3 : 2;
        const maxVal = (posologyMode === 'inject' && posologySlot === 1) ? 365 : 99;
        slotDigitBuffer += digitChar;
        if (slotDigitBuffer.length > maxDigits) slotDigitBuffer = slotDigitBuffer.slice(-maxDigits);
        const val = parseInt(slotDigitBuffer, 10) || 0;
        posologyValues[posologySlot] = Math.max(0, Math.min(maxVal, val));
        updatePosologyTextAndSelection();
    }

    function adjustPosologySlotValue(delta) {
        slotDigitBuffer = '';
        const currentVal = posologyValues[posologySlot] || 0;
        const minVal = posologyMode === 'inject' ? 1 : 0;
        const maxVal = (posologyMode === 'inject' && posologySlot === 1) ? 365 : 99;
        const nextVal = Math.max(minVal, Math.min(maxVal, currentVal + delta));
        posologyValues[posologySlot] = nextVal;
        updatePosologyTextAndSelection();
    }

    function resetPosologySlotValue() {
        slotDigitBuffer = '';
        posologyValues[posologySlot] = posologyMode === 'inject' ? 1 : 0;
        updatePosologyTextAndSelection();
    }

    function handlePosologyBackspace() {
        // T01.14: em injetáveis, o valor mínimo seguro de reset é 1 (evita gerar 00 AMP / 00 DIAS)
        const resetVal = posologyMode === 'inject' ? 1 : 0;
        // 1. Se o usuário digitou algum número no slot atual (buffer) ou o valor é diferente do valor mínimo:
        if (slotDigitBuffer !== '' || posologyValues[posologySlot] !== resetVal) {
            slotDigitBuffer = '';
            posologyValues[posologySlot] = resetVal;
            updatePosologyTextAndSelection();
            return;
        }

        // 2. No valor mínimo e sem buffer: volta para o slot anterior ou para o nome da medicação
        if (posologySlot > 0) {
            setPosologySlot(posologySlot - 1);
        } else {
            revertPosologyToMedication();
        }
    }

    function revertPosologyToMedication() {
        posologyActive = false;
        slotDigitBuffer = '';
        hidePosologyIndicator();

        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        const text = textarea.value;
        let lineEnd = text.indexOf('\n', posologyLineStart);
        if (lineEnd === -1) lineEnd = text.length;

        // Remove a parte da posologia mantendo o nome e concentração da medicação
        const newLine = posologyMedName;
        textarea.value = text.slice(0, posologyLineStart) + newLine + text.slice(lineEnd);

        // Posiciona o cursor imediatamente ao final da medicação
        const newCursorPos = posologyLineStart + newLine.length;
        textarea.focus();
        textarea.setSelectionRange(newCursorPos, newCursorPos);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));

        setTimeout(() => {
            suppressIntellisense = false;
        }, 150);
    }

    function updatePosologyTextAndSelection() {
        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        const text = textarea.value;
        let lineEnd = text.indexOf('\n', posologyLineStart);
        if (lineEnd === -1) lineEnd = text.length;

        const newLine = `${posologyMedName} ${formatPosologyString()}`;

        textarea.value = text.slice(0, posologyLineStart) + newLine + text.slice(lineEnd);

        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        if (window.App && typeof window.App.updateLoteHighlights === 'function') {
            window.App.updateLoteHighlights();
        }

        selectPosologySlotInTextarea(posologySlot);
        updatePosologyIndicator();
    }

    function finishPosologyMode(moveToNextLine) {
        posologyActive = false;
        slotDigitBuffer = '';
        hidePosologyIndicator();

        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        const text = textarea.value;
        let lineEnd = text.indexOf('\n', posologyLineStart);
        if (lineEnd === -1) lineEnd = text.length;

        if (moveToNextLine) {
            if (lineEnd >= text.length) {
                textarea.value = text + '\n';
                const nextPos = textarea.value.length;
                textarea.setSelectionRange(nextPos, nextPos);
            } else {
                const nextPos = lineEnd + 1;
                textarea.setSelectionRange(nextPos, nextPos);
            }
        } else {
            textarea.setSelectionRange(lineEnd, lineEnd);
        }

        textarea.focus();
        textarea.dispatchEvent(new Event('input', { bubbles: true }));

        if (window.App && typeof window.App.updateLoteHighlights === 'function') {
            window.App.updateLoteHighlights();
        }

        setTimeout(() => {
            suppressIntellisense = false;
        }, 150);
    }

    function cancelPosologyMode() {
        posologyActive = false;
        slotDigitBuffer = '';
        hidePosologyIndicator();

        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        const text = textarea.value;
        let lineEnd = text.indexOf('\n', posologyLineStart);
        if (lineEnd === -1) lineEnd = text.length;

        textarea.setSelectionRange(lineEnd, lineEnd);
        textarea.focus();

        setTimeout(() => {
            suppressIntellisense = false;
        }, 150);
    }

    function checkPosologyCursorPlacement() {
        if (!posologyActive) return;
        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        const cursor = textarea.selectionStart;
        const slotOffsets = getPosologySlotOffsets();

        const text = textarea.value;
        const lastNewline = text.lastIndexOf('\n', cursor - 1);
        const curLineStart = lastNewline === -1 ? 0 : lastNewline + 1;

        if (curLineStart !== posologyLineStart) {
            finishPosologyMode(false);
            return;
        }

        const rel = cursor - posologyLineStart;
        const matchedIdx = slotOffsets.findIndex(([s, e]) => rel >= s && rel <= e);
        if (matchedIdx !== -1) {
            setPosologySlot(matchedIdx);
        } else {
            finishPosologyMode(false);
        }
    }

    function createIntellisensePopup() {
        if (document.getElementById('lote-intellisense-popup')) return;
        intellisensePopup = document.createElement('div');
        intellisensePopup.id = 'lote-intellisense-popup';
        intellisensePopup.className = 'lote-intellisense-popup hidden';
        document.body.appendChild(intellisensePopup);

        createPosologyIndicator();

        // Fecha ao clicar fora do popup e do textarea
        document.addEventListener('pointerdown', (e) => {
            if (!intellisensePopup || intellisensePopup.classList.contains('hidden')) return;
            const textarea = document.getElementById('fast-input');
            if (!intellisensePopup.contains(e.target) && e.target !== textarea) {
                hideIntellisense();
            }
        });

        // Reposiciona/fecha ao rolar (ignora rolagem interna do próprio popup ou do textarea)
        window.addEventListener('scroll', (e) => {
            if (intellisensePopup && intellisensePopup.contains(e.target)) return;
            const textarea = document.getElementById('fast-input');
            if (e.target === textarea) {
                if (intellisenseActive) positionIntellisensePopup(textarea);
                if (posologyActive) positionPosologyIndicator();
                return;
            }
            if (intellisenseActive) hideIntellisense();
            if (posologyActive) positionPosologyIndicator();
        }, true);
    }

    function positionIntellisensePopup(textarea) {
        if (!intellisensePopup || !textarea || !intellisenseActive) return;

        const { rect, currentLineTop, currentLineBottom } = getCaretVisualRect(textarea, textarea.selectionStart);

        // Esconde apenas se a linha real do cursor estiver fora da área visível do textarea
        if (currentLineBottom < rect.top + 4 || currentLineTop > rect.bottom - 4) {
            hideIntellisense();
            return;
        }

        const measuredH = intellisensePopup.offsetHeight || Math.min(currentSuggestions.length * 38 + 36, 256);
        const spaceBelow = window.innerHeight - currentLineBottom;
        const spaceAbove = currentLineTop;

        let topPosition;
        if (spaceBelow >= measuredH + 12 || spaceBelow >= spaceAbove) {
            topPosition = currentLineBottom + 6;
        } else {
            topPosition = Math.max(10, currentLineTop - measuredH - 6);
        }

        const popupWidth = Math.min(rect.width - 24, 400);
        const leftPosition = Math.max(12, Math.min(rect.left + 12, window.innerWidth - popupWidth - 12));

        intellisensePopup.style.left = `${Math.round(leftPosition)}px`;
        intellisensePopup.style.top = `${Math.round(topPosition)}px`;
        intellisensePopup.style.width = `${Math.round(popupWidth)}px`;
    }

    function hideIntellisense() {
        if (intellisensePopup) {
            intellisensePopup.classList.add('hidden');
            intellisensePopup.innerHTML = '';
        }
        intellisenseActive = false;
        currentSuggestions = [];
        activeSuggestionIndex = 0;
    }

    function showIntellisense(textarea, suggestions, tokenStart, tokenText) {
        if (!isIntellisenseEnabled() || !suggestions || suggestions.length === 0 || suppressIntellisense || posologyActive) {
            hideIntellisense();
            return;
        }

        if (!intellisensePopup) createIntellisensePopup();
        if (!intellisensePopup) return;

        currentSuggestions = suggestions;
        activeSuggestionIndex = 0;
        intellisenseActive = true;

        renderIntellisenseSuggestions();
        intellisensePopup.classList.remove('hidden');
        positionIntellisensePopup(textarea);
    }

    function renderIntellisenseSuggestions() {
        if (!intellisensePopup) return;
        let html = '<div class="lote-intellisense-header"><span>💊 Sugestões Rápidas (Tab / Enter)</span><span class="lote-intellisense-kbr">↑↓ Navegar • Esc Fechar</span></div>';
        html += '<div class="lote-intellisense-list">';

        currentSuggestions.forEach((item, idx) => {
            const isSel = idx === activeSuggestionIndex ? 'is-selected' : '';
            let icon = '💊';
            if (isInjectableMed(item)) icon = '💉';
            else if (item.includes('ML') || item.includes('GTS') || item.includes('GOTAS')) icon = '💧';

            html += `
                <div class="lote-intellisense-item ${isSel}" data-idx="${idx}">
                    <span class="lote-item-icon">${icon}</span>
                    <span class="lote-item-name">${escHtml(item)}</span>
                </div>
            `;
        });

        html += '</div>';
        intellisensePopup.innerHTML = html;

        // Clique com o mouse
        const items = intellisensePopup.querySelectorAll('.lote-intellisense-item');
        items.forEach(el => {
            el.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const idx = parseInt(el.dataset.idx);
                applySuggestion(idx);
            });
        });
    }

    function applySuggestion(index) {
        const textarea = document.getElementById('fast-input');
        if (!textarea || !currentSuggestions[index]) return;

        const chosenMed = currentSuggestions[index];
        const text = textarea.value;
        const cursor = textarea.selectionStart;

        // Acha o início da linha atual
        const lastNewline = text.lastIndexOf('\n', cursor - 1);
        const lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
        
        // Acha o fim da linha atual
        let lineEnd = text.indexOf('\n', cursor);
        if (lineEnd === -1) lineEnd = text.length;

        const currentLine = text.slice(lineStart, lineEnd);
        
        // Se a linha já tem posologia digitada após a medicação
        const posoMatch = currentLine.match(/[\d.,]+\s*(?:MG|MCG|G|UI|U|%|(?:MG|G|MCG|UI|U)\/(?:[\d.,]+)?ML)\s+(.+)$/i);
        const existingPoso = posoMatch ? posoMatch[1].trim() : '';

        // Bloqueia reabertura imediata pelo evento de input que será emitido
        suppressIntellisense = true;
        hideIntellisense();

        if (existingPoso) {
            const newLine = `${chosenMed} ${existingPoso}`;
            const newText = text.slice(0, lineStart) + newLine + text.slice(lineEnd);
            textarea.value = newText;
            const newCursorPos = lineStart + chosenMed.length + 1;
            textarea.setSelectionRange(newCursorPos, newCursorPos);
            textarea.focus();
            textarea.dispatchEvent(new Event('input', { bubbles: true }));

            if (window.App && typeof window.App.updateLoteHighlights === 'function') {
                window.App.updateLoteHighlights();
            }

            setTimeout(() => {
                hideIntellisense();
                suppressIntellisense = false;
            }, 120);
        } else {
            // 🚀 Inicia Assistente de Posologia interativo (Ampolas/Dias para injetáveis ou 00-00-00 para demais)
            if (isIntellisenseEnabled()) {
                startPosologyMode(chosenMed, getRecommendedPosologyPreset(chosenMed), 0, lineStart);
            }
        }
    }

    function handleIntellisenseInput(textarea) {
        if (!isIntellisenseEnabled() || suppressIntellisense || posologyActive) {
            hideIntellisense();
            return;
        }

        const text = textarea.value;
        const cursor = textarea.selectionStart;

        // Identifica a linha onde o cursor está
        const lastNewline = text.lastIndexOf('\n', cursor - 1);
        const lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
        const currentLine = text.slice(lineStart, cursor).trim();

        // 1. Linha muito curta ou vazia -> fecha imediatamente
        if (currentLine.length < 2) {
            hideIntellisense();
            return;
        }

        // 2. Se já tem concentração médica completa na linha (ex: 2 MG, 500MG, 10MG/ML, 50MCG/JATO-DOSE, 5%)
        //    significa que o médico já concluiu o nome do remédio -> fecha imediatamente!
        const hasConcentrationComplete = /[\d.,]+\s*(?:MG|MCG|µG|UG|G|KG|ML|L|UI|U|%|MEQ|MMOL|UFC|KCAL)(?:\s*\/\s*(?:[\d.,]+\s*)?(?:ML|L|G|MG|DOSE|JATO(?:-DOSE)?|PUFF|GOTA(?:S)?|AMP(?:OLA)?|H|24H))?\b/i.test(currentLine);
        if (hasConcentrationComplete) {
            hideIntellisense();
            return;
        }

        // 3. Se já tem posologia ou horário na linha -> fecha imediatamente
        const hasPosologyAlready = /(?:\d+[\-\/xX\.]\d+|\bAO\s+DORMIR\b|\bAO\s+DEITAR\b|\b[AÀ]\s+NOITE\b|\bDE\s+MANH[AÃ]\b|\bPELA\s+MANH[AÃ]\b|\bEM\s+JEJUM\b|\b\d+\/\d+\s*H\b|\bSE\s+DOR\b)/i.test(currentLine);
        if (hasPosologyAlready) {
            hideIntellisense();
            return;
        }

        // 4. Busca correspondências no catálogo
        const token = removeAccents(currentLine).toUpperCase();
        const catalog = getAllCatalogMeds();

        // Se o texto digitado já é idêntico a um medicamento exato do catálogo -> fecha imediatamente
        if (catalog.some(m => removeAccents(m) === token)) {
            hideIntellisense();
            return;
        }

        const matches = [];

        // Prioridade 1: Inicia com o texto
        for (let m of catalog) {
            const norm = removeAccents(m);
            if (norm.startsWith(token)) {
                matches.push(m);
                if (matches.length >= 6) break;
            }
        }

        // Prioridade 2: Contém o texto
        if (matches.length < 6) {
            for (let m of catalog) {
                const norm = removeAccents(m);
                if (!norm.startsWith(token) && norm.includes(token)) {
                    matches.push(m);
                    if (matches.length >= 6) break;
                }
            }
        }

        // Prioridade 3: Sinônimos comerciais
        const allowTradenames = localStorage.getItem('cerebrum_lote_tradename_convert') !== 'false';
        if (matches.length < 6 && allowTradenames) {
            for (let brand in BRAND_SYNONYMS) {
                if (brand.startsWith(token) || removeAccents(brand).includes(token)) {
                    const generic = BRAND_SYNONYMS[brand];
                    const found = catalog.filter(m => m.startsWith(generic));
                    found.forEach(f => {
                        if (!matches.includes(f) && matches.length < 6) matches.push(f);
                    });
                }
            }
        }

        if (matches.length > 0) {
            showIntellisense(textarea, matches, lineStart, currentLine);
        } else {
            hideIntellisense();
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 4. HIGIENIZADOR DE PRONTUÁRIOS (PEP SANITIZER — PRESERVA INJETÁVEIS E DOSES)
    // ──────────────────────────────────────────────────────────────────────────

    function sanitizePepPrescription(rawText) {
        if (!rawText || !rawText.trim()) return "";
        const lines = rawText.split(/\r?\n/);
        const cleanedLines = [];
        const padSlot = (v) => {
            const s = String(v).trim();
            if (s.includes('/') || s.includes('.') || s.includes(',')) return s;
            const n = parseInt(s, 10);
            return (!isNaN(n) && n < 10) ? `0${n}` : s;
        };

        lines.forEach(line => {
            let l = line.trim();
            if (!l) return;

            // Remove marcadores de lista (ex.: "1.", "Item 2:", "•", "- ")
            l = l.replace(/^(?:item\s*\d+[\s:.\-]*|\d+[\s:.\-\)]+|[•*\-–—]+\s*)/i, '').trim();

            // Remove descritores redundantes de prontuário SEM apagar unidades clínicas (AMPOLA, FRASCO, ML, GOTAS)
            l = l.replace(/\b(?:VIA\s+ORAL|USO\s+ORAL|USO\s+CONTINUO|USO\s+CONT[IÍ]NUO|USO\s+INTERNO|SOLU[CÇ][AÃ]O\s+INJET[AÁ]VEL)\b/gi, '');
            // Remove "COMPRIMIDO(S) / CÁPSULA(S)" apenas quando for forma farmacêutica após concentração (não após dose numérica de posologia)
            l = l.replace(/(\b\d+(?:[.,]\d+)?\s*(?:MG|MCG|µG|UG|G|UI|U|%))\s*(?:COMPRIMIDOS?(?:\s+REVESTIDOS?)?|C[AÁ]PSULAS?(?:\s+DURAS?)?)\b/gi, '$1');
            l = l.replace(/\s*[-–—]+\s*/g, ' ');
            l = normalizeGluedMixedFractions(normalizeUnitsSpacing(l));

            // Extrai condição clínica no final (SOS / SE DOR / SE NECESSÁRIO) para preservar após a conversão
            let condSuffix = '';
            const condMatch = l.match(/\s+(SE\s+NECESS[AÁ]RIO|S\s*\/\s*N|S\.?O\.?S\.?|PRN|SE\s+DOR|SE\s+FEBRE|SE\s+AGITA[CÇ][AÃ]O|SE\s+INS[OÔ]NIA|SE\s+ANSIEDADE|SE\s+CRISE)\s*$/i);
            if (condMatch) {
                condSuffix = ' ' + condMatch[1].toUpperCase();
                l = l.slice(0, condMatch.index).trim();
            }

            // Remove verbo "APLICAR" / "ADMINISTRAR" antes de injetáveis preservando AMPOLA / FRASCO / via / intervalo
            l = l.replace(/\b(?:APLICAR|ADMINISTRAR)\s+(?=\d+\s*(?:AMP|FRASCO|FR|ML|UI))/gi, '');

            // Converte posologias descritivas com qualquer quantidade (1, 2, 1/2, 0.5...)
            const Q = '((?:\\d+\\s+E\\s+)?\\d+\\/\\d+|\\d+(?:[.,]\\d+)?)';
            const CP_OPT = '(?:\\s*(?:COMPRIMIDOS?|COMP|C[AÁ]PSULAS?|CAPS?|CP))?';

            const mMultiTurn = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:PELA\\s+MANH[ÃA]|DE\\s+MANH[ÃA])\\s+E\\s+${Q}${CP_OPT}\\s+(?:[ÀA]\\s*NOITE|AO\\s+DORMIR|AO\\s+DEITAR)\\b`, 'i'));
            const mNoite = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:[ÀA]\\s*NOITE|AO\\s+DORMIR|AO\\s+DEITAR|NOTURNO)\\b`, 'i'));
            const mManha = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:PELA\\s+MANH[ÃA]|DE\\s+MANH[ÃA]|EM\\s+JEJUM|MATUTINO)\\b`, 'i'));
            const mTarde = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:[ÀA]\\s*TARDE|PELA\\s+TARDE|AP[ÓO]S\\s+O\\s+ALMO[ÇC]O|VESPERTINO)\\b`, 'i'));
            const m12 = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:(?:DE|A\\s+CADA)\\s+)?(?:12\\/12|12\\s+EM\\s+12)\\s*H(?:ORAS?)?|\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:PELA\\s+)?MANH[ÃA]\\s+E\\s+(?:[ÀA]\\s+)?NOITE\\b`, 'i'));
            const m8 = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:(?:DE|A\\s+CADA)\\s+)?(?:8\\/8|8\\s+EM\\s+8)\\s*H(?:ORAS?)?`, 'i'));
            const m6 = l.match(new RegExp(`\\bTOMAR\\s+${Q}${CP_OPT}\\s+(?:(?:DE|A\\s+CADA)\\s+)?(?:6\\/6|6\\s+EM\\s+6)\\s*H(?:ORAS?)?`, 'i'));
            const mGts = l.match(new RegExp(`\\b(?:TOMAR\\s+)?${Q}\\s*GOTAS?\\s+(?:([ÀA]\\s*NOITE|AO\\s+DORMIR|AO\\s+DEITAR|PELA\\s+MANH[ÃA]|DE\\s+MANH[ÃA]|[ÀA]\\s*TARDE|PELA\\s+TARDE))`, 'i'));

            if (mMultiTurn) {
                l = l.replace(mMultiTurn[0], `${padSlot(mMultiTurn[1])}-00-${padSlot(mMultiTurn[2])}`);
            } else if (m12) {
                const q = padSlot(m12[1] || m12[2]);
                l = l.replace(m12[0], `${q}-00-${q}`);
            } else if (m8) {
                const q = padSlot(m8[1]);
                l = l.replace(m8[0], `${q}-${q}-${q}`);
            } else if (m6) {
                const q = padSlot(m6[1]);
                l = l.replace(m6[0], `${q}-${q}-${q}-${q}`);
            } else if (mGts) {
                l = l.replace(mGts[0], `${mGts[1]} GTS ${mGts[2].toUpperCase()}`);
            } else if (mNoite) {
                l = l.replace(mNoite[0], `00-00-${padSlot(mNoite[1])}`);
            } else if (mManha) {
                l = l.replace(mManha[0], `${padSlot(mManha[1])}-00-00`);
            } else if (mTarde) {
                l = l.replace(mTarde[0], `00-${padSlot(mTarde[1])}-00`);
            } else {
                // Remove apenas o verbo "TOMAR" solto se seguido de posologia já numérica
                l = l.replace(/\bTOMAR\s+(?=\d)/i, '');
            }

            l = (l.replace(/[\-–—\s]+$/, '').replace(/\s+/g, ' ').trim() + condSuffix).trim().toUpperCase();
            if (l) cleanedLines.push(l);
        });

        return cleanedLines.join('\n');
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 5. PROTOCOLOS E COMBOS CLÍNICOS RÁPIDOS
    // ──────────────────────────────────────────────────────────────────────────

    const CLINICAL_PRESETS = [
        {
            title: "🟢 Ansiedade & Pânico",
            badge: "Ambulatório",
            items: [
                "SERTRALINA 50 MG 01 00 00",
                "CLONAZEPAM 2 MG 00 00 1/2"
            ]
        },
        {
            title: "🔵 Esquizofrenia (Manutenção)",
            badge: "CAPS III",
            items: [
                "RISPERIDONA 3 MG 01 00 01",
                "BIPERIDENO 2 MG 01 00 00"
            ]
        },
        {
            title: "🟣 Transtorno Bipolar (TAB)",
            badge: "Estabilização",
            items: [
                "CARBONATO DE LÍTIO 300 MG 01 01 01",
                "QUETIAPINA 100 MG 00 00 01"
            ]
        },
        {
            title: "🟡 Depressão Maior & Insônia",
            badge: "Ambulatório",
            items: [
                "ESCITALOPRAM 10 MG 01 00 00",
                "TRAZODONA 50 MG 00 00 01"
            ]
        },
        {
            title: "💉 Antipsicótico Depot Mensal",
            badge: "Injetável",
            items: [
                "HALOPERIDOL DECANOATO 50 MG/ML 1 AMP A CADA 30 DIAS",
                "BIPERIDENO 2 MG 01 00 00"
            ]
        },
        {
            title: "🔴 Agitação / Emergência SOS",
            badge: "SOS",
            items: [
                "HALOPERIDOL 5 MG/ML 1 AMP IM NO MOMENTO",
                "PROMETAZINA 50 MG/2ML 1 AMP IM NO MOMENTO"
            ]
        },
        {
            title: "🟤 Desmame de Benzodiazepínico",
            badge: "Desmame",
            items: [
                "DIAZEPAM 10 MG 00 00 01",
                "CLONAZEPAM 0,5 MG 00 00 01"
            ]
        }
    ];

    function getCustomProtocols() {
        if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
            const meds = window.PrescriptRealtimeSync.getMyMedications?.() || [];
            return meds.filter((m) => m && m._isProtocol && Array.isArray(m.items));
        }
        try {
            return JSON.parse(localStorage.getItem('cerebrum_custom_protocols')) || [];
        } catch (e) {
            return [];
        }
    }

    function saveCustomProtocol(title, text) {
        if (!title || !text) return false;
        const cleanTitle = String(title).trim();
        const items = text.split('\n').map(l => l.trim()).filter(Boolean);
        if (!cleanTitle || items.length === 0) return false;
        const id = 'proto_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
            if (!window.PrescriptRealtimeSync.assertOnlineForWrite().ok) return false;
            window.PrescriptRealtimeSync.saveMyMedication({
                id,
                name: cleanTitle.toUpperCase(),
                displayName: cleanTitle,
                _isProtocol: true,
                title: cleanTitle,
                badge: "Personalizado",
                items
            });
            return true;
        }
        const current = getCustomProtocols();
        current.unshift({ id, title: cleanTitle, badge: "Personalizado", items, _isProtocol: true });
        localStorage.setItem('cerebrum_custom_protocols', JSON.stringify(current));
        return true;
    }

    function deleteCustomProtocol(proto) {
        if (!proto) return;
        if (window.PrescriptRealtimeSync?.isCloudActive?.()) {
            if (!window.PrescriptRealtimeSync.assertOnlineForWrite().ok) return;
            if (proto.id && typeof window.PrescriptRealtimeSync.archiveMyMedication === 'function') {
                window.PrescriptRealtimeSync.archiveMyMedication(proto.id);
            }
            return;
        }
        const current = getCustomProtocols();
        const next = current.filter(p => (proto.id ? p.id !== proto.id : p.title !== proto.title));
        localStorage.setItem('cerebrum_custom_protocols', JSON.stringify(next));
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 6. BARRA DE FERRAMENTAS & LIVE STATUS FOOTER
    // ──────────────────────────────────────────────────────────────────────────

    function injectLoteToolbarAndFooter() {
        const fastUi = document.getElementById('fast-ui');
        if (!fastUi) return;

        // Limpeza de toolbar, ribbon ou footers antigos se existirem
        const existingToolbar = document.getElementById('lote-dock-toolbar');
        if (existingToolbar) existingToolbar.remove();
        const existingRibbon = document.getElementById('lote-syntax-ribbon');
        if (existingRibbon) existingRibbon.remove();
        const existingFooter = document.getElementById('lote-live-footer');
        if (existingFooter) existingFooter.remove();

        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        // Garante que o wrapper #lote-editor-wrapper e #fast-input-highlights existam de forma consistente
        let wrapper = textarea.closest('#lote-editor-wrapper');
        if (!wrapper) {
            wrapper = document.createElement('div');
            wrapper.id = 'lote-editor-wrapper';
            
            let highlights = document.getElementById('fast-input-highlights');
            if (!highlights) {
                highlights = document.createElement('div');
                highlights.id = 'fast-input-highlights';
            }

            textarea.parentNode.insertBefore(wrapper, textarea);
            wrapper.appendChild(highlights);
            wrapper.appendChild(textarea);

            textarea.addEventListener('scroll', () => {
                highlights.scrollTop = textarea.scrollTop;
                highlights.scrollLeft = textarea.scrollLeft;
            });
        }

        // Placeholder minimalista e elegante estilo Apple
        textarea.placeholder = "Digite ou cole as medicações (uma por linha)\nEx: Clonazepam 2mg 01-00-01";

        // 1. Barra de ferramentas Minimalista Apple (estilo macOS Notes / Pages)
        const toolbar = document.createElement('div');
        toolbar.id = 'lote-dock-toolbar';
        toolbar.className = 'lote-apple-toolbar';
        toolbar.innerHTML = `
            <div class="lote-apple-tb-left">
                <button type="button" class="lote-apple-btn" id="btn-lote-paste" title="Colar da área de transferência (Ctrl+V)">
                    <svg viewBox="0 0 24 24" class="lote-apple-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path>
                        <rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect>
                    </svg>
                    <span>Colar</span>
                </button>
                <button type="button" class="lote-apple-btn" id="btn-lote-clean-pep" title="Higienizar texto de prontuários eletrônicos (e-SUS, SoulMV, Tasy)">
                    <svg viewBox="0 0 24 24" class="lote-apple-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                        <path d="m12 3-1.9 4.2a2 2 0 0 1-1 1L5 10l4.1 1.8a2 2 0 0 1 1 1L12 17l1.9-4.2a2 2 0 0 1 1-1L19 10l-4.1-1.8a2 2 0 0 1-1-1L12 3z"></path>
                    </svg>
                    <span>Higienizar</span>
                </button>
                <button type="button" class="lote-apple-btn" id="btn-lote-protocols" title="Protocolos clínicos rápidos">
                    <svg viewBox="0 0 24 24" class="lote-apple-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
                    </svg>
                    <span>Protocolos</span>
                </button>
                <button type="button" class="lote-apple-btn" id="btn-lote-format" title="Auto-alinhar e formatar texto">
                    <svg viewBox="0 0 24 24" class="lote-apple-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                        <line x1="21" y1="6" x2="3" y2="6"></line>
                        <line x1="15" y1="12" x2="3" y2="12"></line>
                        <line x1="19" y1="18" x2="3" y2="18"></line>
                    </svg>
                    <span>Formatar</span>
                </button>
            </div>
            <div class="lote-apple-tb-right">
                <button type="button" class="lote-apple-btn lote-apple-btn-icon lote-apple-btn-danger" id="btn-lote-clear" title="Limpar editor">
                    <svg viewBox="0 0 24 24" class="lote-apple-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
        `;

        // 2. Rodapé Minimalista Apple (Metadados + Botão Manual Clínico em Pílula de Vidro)
        const footer = document.createElement('div');
        footer.id = 'lote-live-footer';
        footer.className = 'lote-apple-footer';
        footer.innerHTML = `
            <div class="lote-apple-footer-meta">
                <span id="lote-badge-count" class="lote-apple-meta-item">0 medicações</span>
                <span class="lote-apple-meta-sep">•</span>
                <span id="lote-badge-sheets" class="lote-apple-meta-item">Folha 1 (0/5)</span>
                <span class="lote-apple-meta-sep">•</span>
                <span id="lote-badge-status" class="lote-apple-status-pill">
                    <span class="lote-apple-dot"></span>
                    <span class="lote-apple-status-text">Em espera</span>
                </span>
            </div>
            <div class="lote-apple-footer-actions">
                <button type="button" class="lote-apple-guide-pill" id="btn-lote-guide-footer" title="Abrir manual de sintaxe e exemplos do Modo Lote">
                    <svg viewBox="0 0 24 24" class="lote-guide-pill-icon" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <line x1="12" y1="16" x2="12" y2="12"></line>
                        <line x1="12" y1="8" x2="12.01" y2="8"></line>
                    </svg>
                    <span>Manual Clínico</span>
                </button>
            </div>
        `;

        // Inserção no DOM: Toolbar antes do editor, Footer após o editor
        if (wrapper && wrapper.parentNode === fastUi) {
            fastUi.insertBefore(toolbar, wrapper);
            if (wrapper.nextSibling) {
                fastUi.insertBefore(footer, wrapper.nextSibling);
            } else {
                fastUi.appendChild(footer);
            }
        } else {
            fastUi.prepend(toolbar);
            fastUi.appendChild(footer);
        }

        setupToolbarEvents();
    }

    function setupToolbarEvents() {
        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        const shouldAutoCleanOnPaste = () => localStorage.getItem('cerebrum_lote_autoclean') !== 'false';
        const looksLikePepPaste = (raw) => {
            if (!raw || raw.trim().length < 6) return false;
            // Se TODAS as linhas coladas já estão em sintaxe limpa válida do Lote, não altera nada!
            const nonEmpty = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
            if (nonEmpty.length > 0 && window.App && typeof window.App.validateLoteLine === 'function') {
                const allAlreadyClean = nonEmpty.every(l => {
                    const r = window.App.validateLoteLine(l);
                    return r && r.valid && !/^\s*(?:item\s*\d+|\d+[\s:.\-\)]+|[•*\-–—]+\s+)/i.test(l) && !/\b(?:VIA\s+ORAL|USO\s+ORAL|USO\s+CONT[IÍ]NUO|TOMAR\s+\d)/i.test(l);
                });
                if (allAlreadyClean) return false;
            }
            return /^\s*(?:item\s*\d+|\d+[\s:.\-\)]+|[•*\-–—]+\s+)/im.test(raw) ||
                /\b(?:VIA\s+ORAL|USO\s+ORAL|USO\s+CONT[IÍ]NUO|USO\s+CONTINUO|USO\s+INTERNO|TOMAR\s+\d|COMPRIMIDO\s+REVESTIDO|C[AÁ]PSULA\s+DURA)\b/i.test(raw);
        };

        // Higienização instantânea ao colar diretamente com Ctrl+V no Modo Lote (inclui evolução completa do IDS Saúde)
        if (!textarea.dataset.loteAutoCleanBound) {
            textarea.dataset.loteAutoCleanBound = '1';
            textarea.addEventListener('paste', (ev) => {
                if (!shouldAutoCleanOnPaste()) return;
                const raw = (ev.clipboardData || window.clipboardData)?.getData('text');
                if (!raw) return;

                // 1. Detecta bloco completo de evolução do IDS Saúde (separa paciente/CNS/CID e ignora prosa clínica)
                if (window.PrescriptIdsBridge && typeof window.PrescriptIdsBridge.parseIdsEvolution === 'function') {
                    const parsed = window.PrescriptIdsBridge.parseIdsEvolution(raw);
                    if (parsed && parsed.isEvolutionBlock && parsed.medLines.length > 0) {
                        ev.preventDefault();
                        window.PrescriptIdsBridge.applyImportedContextToPrescript(parsed, { openLote: false, focusLote: true });
                        return;
                    }
                }

                if (!looksLikePepPaste(raw)) return;
                const cleaned = sanitizePepPrescription(raw);
                if (!cleaned || cleaned === raw.trim()) return;
                ev.preventDefault();
                const start = textarea.selectionStart ?? textarea.value.length;
                const end = textarea.selectionEnd ?? textarea.value.length;
                textarea.value = textarea.value.slice(0, start) + cleaned + textarea.value.slice(end);
                const nextPos = start + cleaned.length;
                try { textarea.setSelectionRange(nextPos, nextPos); } catch (e) {}
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                if (window.App && window.App.showNotification) {
                    window.App.showNotification("✨ Texto colado e higienizado automaticamente!", "info");
                }
            });
        }

        // Botão Colar
        const btnPaste = document.getElementById('btn-lote-paste');
        if (btnPaste) {
            btnPaste.addEventListener('click', async () => {
                try {
                    const text = await navigator.clipboard.readText();
                    if (text) {
                        if (shouldAutoCleanOnPaste() && window.PrescriptIdsBridge && typeof window.PrescriptIdsBridge.parseIdsEvolution === 'function') {
                            const parsed = window.PrescriptIdsBridge.parseIdsEvolution(text);
                            if (parsed && parsed.isEvolutionBlock && parsed.medLines.length > 0) {
                                window.PrescriptIdsBridge.applyImportedContextToPrescript(parsed, { openLote: false, focusLote: true });
                                return;
                            }
                        }
                        const autoClean = shouldAutoCleanOnPaste() && looksLikePepPaste(text);
                        const finalVal = autoClean ? (sanitizePepPrescription(text) || text) : text;
                        textarea.value = finalVal;
                        textarea.dispatchEvent(new Event('input', { bubbles: true }));
                        if (window.App && window.App.showNotification) {
                            window.App.showNotification(
                                autoClean ? "✨ Conteúdo colado e higienizado no Modo Lote!" : "📋 Conteúdo colado no Modo Lote!",
                                "info"
                            );
                        }
                    }
                } catch (e) {
                    textarea.focus();
                }
            });
        }

        // Botão Higienizar PEP (suporta também evolução completa do IDS Saúde)
        const btnClean = document.getElementById('btn-lote-clean-pep');
        if (btnClean) {
            btnClean.addEventListener('click', () => {
                const raw = textarea.value;
                if (!raw.trim()) {
                    if (window.App && window.App.showNotification) {
                        window.App.showNotification("Cole primeiro o texto do prontuário para higienizar.", "warning");
                    }
                    return;
                }
                if (window.PrescriptIdsBridge && typeof window.PrescriptIdsBridge.parseIdsEvolution === 'function') {
                    const parsed = window.PrescriptIdsBridge.parseIdsEvolution(raw);
                    if (parsed && parsed.isEvolutionBlock && parsed.medLines.length > 0) {
                        window.PrescriptIdsBridge.applyImportedContextToPrescript(parsed, { openLote: false, focusLote: true });
                        return;
                    }
                }
                const cleaned = sanitizePepPrescription(raw);
                textarea.value = cleaned;
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                if (window.App && window.App.showNotification) {
                    window.App.showNotification("✨ Prescrição higienizada e padronizada!", "success");
                }
            });
        }

        // Botão Protocolos Clínicos
        const btnProtocols = document.getElementById('btn-lote-protocols');
        if (btnProtocols) {
            btnProtocols.addEventListener('click', (e) => {
                e.stopPropagation();
                openProtocolsModal();
            });
        }

        // Botão Alinhar / Formatar (usa normalizeFullLine preservando 100% da posologia e das concentrações!)
        const btnFormat = document.getElementById('btn-lote-format');
        if (btnFormat) {
            btnFormat.addEventListener('click', () => {
                const text = textarea.value;
                if (!text.trim()) return;
                const lines = text.split('\n');
                const formatted = lines.map(line => {
                    let l = line.trim();
                    if (!l) return "";
                    const res = normalizeFullLine(l);
                    return (res && res.normalized) ? res.normalized : l;
                }).filter(Boolean);
                textarea.value = formatted.join('\n');
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                if (window.App && window.App.showNotification) {
                    window.App.showNotification("✨ Linhas formatadas preservando todas as posologias!", "info");
                }
            });
        }

        // Botão Instruções / Guia de Prescrição (Toolbar e Footer)
        const btnGuide = document.getElementById('btn-lote-guide');
        if (btnGuide) {
            btnGuide.addEventListener('click', (e) => {
                e.stopPropagation();
                openGuideModal();
            });
        }
        const btnGuideFooter = document.getElementById('btn-lote-guide-footer');
        if (btnGuideFooter) {
            btnGuideFooter.addEventListener('click', (e) => {
                e.stopPropagation();
                openGuideModal();
            });
        }

        // Botão Limpar
        const btnClear = document.getElementById('btn-lote-clear');
        if (btnClear) {
            btnClear.addEventListener('click', () => {
                textarea.value = '';
                textarea.dispatchEvent(new Event('input', { bubbles: true }));
                hideIntellisense();
            });
        }
    }

    // Modal de Protocolos Clínicos
    function openProtocolsModal() {
        let modal = document.getElementById('lote-protocols-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'lote-protocols-modal';
            modal.className = 'lote-protocols-modal';
            document.body.appendChild(modal);
        }

        const custom = getCustomProtocols();
        const all = [...custom.map(c => ({ ...c, _isCustom: true })), ...CLINICAL_PRESETS];

        let html = `
            <div class="lote-modal-backdrop" onclick="document.getElementById('lote-protocols-modal').classList.remove('is-open')"></div>
            <div class="lote-modal-content">
                <div class="lote-modal-header">
                    <div>
                        <h3 style="margin:0; font-size:1.05rem; color:#f8fafc; font-weight:600; letter-spacing:-0.1px;">Protocolos Clínicos</h3>
                        <span style="font-size:0.75rem; color:#8e8e93;">Modelos e combinações pré-configuradas</span>
                    </div>
                    <button type="button" class="lote-modal-close" onclick="document.getElementById('lote-protocols-modal').classList.remove('is-open')">×</button>
                </div>
                <div class="lote-protocols-grid">
        `;

        all.forEach((proto, idx) => {
            const delBtn = proto._isCustom
                ? `<button type="button" class="lote-proto-delete" data-del-idx="${idx}" title="Remover protocolo personalizado" style="margin-left:6px;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.28);color:#fca5a5;border-radius:6px;width:22px;height:22px;cursor:pointer;line-height:1;font-size:13px;">×</button>`
                : '';
            html += `
                <div class="lote-proto-card" data-idx="${idx}">
                    <div class="lote-proto-top">
                        <span class="lote-proto-title">${escHtml(proto.title)}</span>
                        <span style="display:inline-flex;align-items:center;">
                            <span class="lote-proto-badge">${escHtml(proto.badge)}</span>
                            ${delBtn}
                        </span>
                    </div>
                    <div class="lote-proto-items">
                        ${proto.items.map(it => `<div>• ${escHtml(it)}</div>`).join('')}
                    </div>
                </div>
            `;
        });

        html += `
                </div>
                <div class="lote-modal-footer" style="gap:8px;flex-wrap:wrap;">
                    <input type="text" id="lote-proto-name-input" placeholder="Nome do protocolo (ex.: Minha Rotina Bipolar)" maxlength="60" autocomplete="off" style="flex:1;min-width:200px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:10px;color:#f8fafc;font-size:12px;padding:8px 12px;outline:none;">
                    <button type="button" class="lote-btn-save-current" id="btn-save-custom-proto">
                        Salvar prescrição atual
                    </button>
                </div>
            </div>
        `;

        modal.innerHTML = html;
        modal.classList.add('is-open');

        // Exclusão de protocolo personalizado (sem propagar clique para inserção)
        modal.querySelectorAll('.lote-proto-delete').forEach(delBtn => {
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(delBtn.dataset.delIdx, 10);
                const target = all[idx];
                if (target && target._isCustom) {
                    deleteCustomProtocol(target);
                    if (window.App && window.App.showNotification) {
                        window.App.showNotification(`🗑️ Protocolo "${target.title}" removido.`, "info");
                    }
                    openProtocolsModal();
                }
            });
        });

        // Adiciona evento aos cards
        const cards = modal.querySelectorAll('.lote-proto-card');
        cards.forEach(card => {
            card.addEventListener('click', () => {
                const idx = parseInt(card.dataset.idx);
                const selected = all[idx];
                if (selected) {
                    const textarea = document.getElementById('fast-input');
                    if (textarea) {
                        const current = textarea.value.trim();
                        const toAppend = selected.items.join('\n');
                        textarea.value = current ? `${current}\n${toAppend}` : toAppend;
                        textarea.dispatchEvent(new Event('input', { bubbles: true }));
                        modal.classList.remove('is-open');
                        if (window.App && window.App.showNotification) {
                            window.App.showNotification(`⚡ Protocolo "${selected.title}" aplicado!`, "success");
                        }
                    }
                }
            });
        });

        // Salvar protocolo personalizado sem alert()/prompt() nativos
        const btnSaveCurrent = modal.querySelector('#btn-save-custom-proto');
        const nameInput = modal.querySelector('#lote-proto-name-input');
        const handleSaveProto = () => {
            const textarea = document.getElementById('fast-input');
            const text = textarea ? textarea.value.trim() : '';
            if (!text) {
                if (window.App && window.App.showNotification) {
                    window.App.showNotification("⚠️ Digite primeiro as medicações no editor para salvar como protocolo.", "warning");
                }
                return;
            }
            const title = nameInput ? nameInput.value.trim() : '';
            if (!title) {
                if (nameInput) {
                    nameInput.style.borderColor = '#f87171';
                    nameInput.focus();
                }
                if (window.App && window.App.showNotification) {
                    window.App.showNotification("⚠️ Informe um nome para o protocolo.", "warning");
                }
                return;
            }
            if (saveCustomProtocol(title, text)) {
                if (window.App && window.App.showNotification) {
                    window.App.showNotification(`✅ Protocolo "${title}" salvo!`, "success");
                }
                openProtocolsModal();
            }
        };
        if (btnSaveCurrent) btnSaveCurrent.addEventListener('click', handleSaveProto);
        if (nameInput) nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); handleSaveProto(); } });

        // T01.21: fecha o modal de Protocolos via Esc (com limpeza automática do listener)
        if (modal._escHandler) {
            document.removeEventListener('keydown', modal._escHandler, true);
        }
        modal._escHandler = (e) => {
            if (!modal.classList.contains('is-open')) {
                document.removeEventListener('keydown', modal._escHandler, true);
                modal._escHandler = null;
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                modal.classList.remove('is-open');
                document.removeEventListener('keydown', modal._escHandler, true);
                modal._escHandler = null;
            }
        };
        document.addEventListener('keydown', modal._escHandler, true);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 6.2 MODAL DE INSTRUÇÕES E GUIA CLÍNICO DO MODO LOTE
    // ──────────────────────────────────────────────────────────────────────────
    function openGuideModal(initialTab = 'geral') {
        let modal = document.getElementById('lote-guide-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'lote-guide-modal';
            modal.className = 'lote-guide-modal';
            document.body.appendChild(modal);
        }

        const tabsData = [
            { id: 'geral', label: 'Como Funciona' },
            { id: 'comprimidos', label: 'Comprimidos' },
            { id: 'gotas', label: 'Gotas & Líquidos' },
            { id: 'injetaveis', label: 'Injetáveis' },
            { id: 'livre', label: 'Uso Livre' }
        ];

        modal.innerHTML = `
            <div class="lote-modal-backdrop" onclick="document.getElementById('lote-guide-modal').classList.remove('is-open')"></div>
            <div class="lote-guide-content">
                <div class="lote-guide-header">
                    <div class="lote-guide-header-title">
                        <div>
                            <h2 class="lote-guide-title">Manual de Prescrição</h2>
                            <p class="lote-guide-subtitle">Sintaxe clínica e reconhecimento inteligente do Modo Lote</p>
                        </div>
                    </div>
                    <button type="button" class="lote-guide-close" onclick="document.getElementById('lote-guide-modal').classList.remove('is-open')" title="Fechar (Esc)">&times;</button>
                </div>

                <div class="lote-guide-nav">
                    ${tabsData.map(t => `
                        <button type="button" class="lote-guide-nav-btn ${t.id === initialTab ? 'is-active' : ''}" data-tab="${t.id}">
                            <span>${t.label}</span>
                        </button>
                    `).join('')}
                </div>

                <div class="lote-guide-body">
                    <!-- ABA 1: COMO FUNCIONA / GERAL -->
                    <div class="lote-guide-pane ${initialTab === 'geral' ? 'is-active' : ''}" id="pane-geral">
                        <div class="lote-guide-section-intro">
                            <h3>Como funciona a prescrição em lote</h3>
                            <p>O <b>Modo Lote</b> permite ao médico prescrever <b>múltiplas medicações ao mesmo tempo</b>, digitando ou colando o texto de forma contínua. O sistema reconhece automaticamente o nome do fármaco, a concentração, a forma farmacêutica e os horários de tomada.</p>
                        </div>

                        <div class="lote-guide-rules-grid">
                            <div class="lote-rule-card">
                                <div class="lote-rule-icon">1</div>
                                <div class="lote-rule-text">
                                    <b>Uma medicação por linha</b>
                                    <span>Pressione <code>Enter</code> para passar para a próxima medicação. Prescreva 3, 5 ou mais medicamentos em segundos.</span>
                                </div>
                            </div>
                            <div class="lote-rule-card">
                                <div class="lote-rule-icon">2️⃣</div>
                                <div class="lote-rule-text">
                                    <b>Sempre informe a concentração</b>
                                    <span>Ex: <code>500MG</code>, <code>20MG</code>, <code>2.5MG/ML</code>, <code>1G</code>. Sem a concentração, o sistema alerta em vermelho para proteger a segurança do paciente e evitar recusas na farmácia.</span>
                                </div>
                            </div>
                            <div class="lote-rule-card">
                                <div class="lote-rule-icon">3️⃣</div>
                                <div class="lote-rule-text">
                                    <b>Auto-Correção e Sinônimos</b>
                                    <span>Digite nomes comerciais (ex: <i>Rivotril, Haldol, Lexapro</i>) que o sistema converte automaticamente para o genérico oficial e corrige erros de digitação.</span>
                                </div>
                            </div>
                        </div>

                        <div class="lote-guide-lens-banner">
                            <h4>🔍 Significado das Cores da Lente em Tempo Real:</h4>
                            <div class="lote-lens-tags">
                                <span class="lote-tag tag-pill">💊 Azul: Comprimidos e Cápsulas válidos</span>
                                <span class="lote-tag tag-liquid">💧 Verde: Gotas, Xaropes e Soluções válidas</span>
                                <span class="lote-tag tag-inject">💉 Roxo: Injetáveis e Depot válidos</span>
                                <span class="lote-tag tag-error">🔴 Vermelho: Erro de sintaxe ou falta de concentração</span>
                            </div>
                        </div>

                        <div class="lote-guide-demo-box">
                            <div class="lote-demo-header">
                                <div>
                                    <span style="font-weight:700; color:#f8fafc; font-size:13px;">⚡ Quer testar agora mesmo?</span>
                                    <p style="margin:2px 0 0 0; color:#94a3b8; font-size:11px;">Insira um exemplo completo de 4 medicamentos com 1 clique:</p>
                                </div>
                                <button type="button" class="lote-btn-insert-demo" data-code="LOSARTANA POTÁSSICA 50MG 1 0 1&#10;HIDROCLOROTIAZIDA 25MG 1 0 0&#10;METFORMINA 850MG 1 0 1&#10;DIPIRONA 500MG 1 CP A CADA 6/6H SE DOR">
                                    Inserir Receita Completa de Teste
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- ABA 2: COMPRIMIDOS -->
                    <div class="lote-guide-pane ${initialTab === 'comprimidos' ? 'is-active' : ''}" id="pane-comprimidos">
                        <div class="lote-guide-section-intro">
                            <h3>💊 Prescrevendo Comprimidos e Cápsulas</h3>
                            <p>Existem duas formas fáceis: pelas <b>3 doses diárias</b> (Manhã, Tarde, Noite) ou por <b>intervalos em horas</b> (a cada 8/8h, etc.).</p>
                        </div>

                        <div class="lote-example-cards">
                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Padrão 1</span>
                                    <span class="lote-ex-desc">3 Tomadas Diárias (Manhã - Tarde - Noite)</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>SERTRALINA 50MG 1 0 0</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Tomar 01 comprimido por via oral pela manhã."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="SERTRALINA 50MG 1 0 0">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Padrão 1</span>
                                    <span class="lote-ex-desc">Dose Noturna ou Duas Vezes ao Dia (Manhã e Noite)</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>RISPERIDONA 1MG 0 0 1&#10;CARBONATO DE LÍTIO 300MG 1 0 1</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "01 cp à noite" e "01 cp pela manhã e 01 cp à noite".
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="RISPERIDONA 1MG 0 0 1&#10;CARBONATO DE LÍTIO 300MG 1 0 1">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Frações</span>
                                    <span class="lote-ex-desc">Meio Comprimido ou Quarto de Comprimido</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>CLONAZEPAM 2MG 1/2 0 1</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Tomar 1/2 comprimido pela manhã e 01 comprimido à noite." (Aceita também <code>0.5 0 1</code> ou <code>1/4</code>).
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="CLONAZEPAM 2MG 1/2 0 1">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Padrão 2</span>
                                    <span class="lote-ex-desc">Intervalos em Horas (A cada X/X h) + Duração</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>AMOXICILINA 500MG 1 CP DE 8/8H POR 7 DIAS&#10;DIPIRONA 500MG 1 CP A CADA 6/6H SE DOR</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Tomar 01 comprimido a cada 8 horas durante 7 dias" e "a cada 6 horas se dor".
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="AMOXICILINA 500MG 1 CP DE 8/8H POR 7 DIAS&#10;DIPIRONA 500MG 1 CP A CADA 6/6H SE DOR">⚡ Inserir no Editor</button>
                            </div>
                        </div>
                    </div>

                    <!-- ABA 3: GOTAS & LÍQUIDOS -->
                    <div class="lote-guide-pane ${initialTab === 'gotas' ? 'is-active' : ''}" id="pane-gotas">
                        <div class="lote-guide-section-intro">
                            <h3>💧 Prescrevendo Gotas, Xaropes e Soluções Orais</h3>
                            <p>O sistema reconhece termos como <code>GTS</code>, <code>GOTAS</code>, <code>ML</code>, <code>XAROPE</code> e concentrações em <code>MG/ML</code> ou <code>%</code>.</p>
                        </div>

                        <div class="lote-example-cards">
                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Gotas</span>
                                    <span class="lote-ex-desc">Gotas por Horário ou Dose Noturna</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>CLONAZEPAM 2.5MG/ML 5 GTS À NOITE</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Tomar 05 gotas por via oral à noite."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="CLONAZEPAM 2.5MG/ML 5 GTS À NOITE">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Gotas SOS</span>
                                    <span class="lote-ex-desc">Gotas em Intervalo com Condicional</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>DIPIRONA 500MG/ML 30 GTS ATÉ 6/6H SE DOR</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Tomar 30 gotas por via oral até de 6 em 6 horas se houver dor."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="DIPIRONA 500MG/ML 30 GTS ATÉ 6/6H SE DOR">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Xaropes / ML</span>
                                    <span class="lote-ex-desc">Mililitros com Horário e Duração</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>AMOXICILINA 250MG/5ML 5 ML DE 8/8 HORAS POR 10 DIAS&#10;PREDNISOLONA 3MG/ML 10 ML PELA MANHÃ POR 5 DIAS</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Tomar 5 ml por via oral a cada 8 horas por 10 dias."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="AMOXICILINA 250MG/5ML 5 ML DE 8/8 HORAS POR 10 DIAS&#10;PREDNISOLONA 3MG/ML 10 ML PELA MANHÃ POR 5 DIAS">⚡ Inserir no Editor</button>
                            </div>
                        </div>
                    </div>

                    <!-- ABA 4: INJETÁVEIS & DEPOT -->
                    <div class="lote-guide-pane ${initialTab === 'injetaveis' ? 'is-active' : ''}" id="pane-injetaveis">
                        <div class="lote-guide-section-intro">
                            <h3>💉 Prescrevendo Injetáveis e Medicações Depot</h3>
                            <p>Reconhecimento cirúrgico para ampolas, intervalos regulares em dias e vias (IM, EV/IV, SC).</p>
                        </div>

                        <div class="lote-example-cards">
                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Depot</span>
                                    <span class="lote-ex-desc">Intervalo Regular em Dias (A cada X dias)</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>HALDOL DECANOATO 50MG 1 AMPOLA A CADA 30 DIAS&#10;CLOPIXOL DECANOATO 200MG 1 AMPOLA A CADA 15 DIAS</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Aplicar 01 ampola por via intramuscular profunda a cada 30 dias."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="HALDOL DECANOATO 50MG 1 AMPOLA A CADA 30 DIAS">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Urgência / Momento</span>
                                    <span class="lote-ex-desc">Dose Imediata ou Dose Única</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>DIPIRONA 1G 1 AMPOLA IM NO MOMENTO&#10;BENZETACIL 1200000 UI 1 FRASCO IM DOSE ÚNICA</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Aplicar 01 ampola por via intramuscular imediatamente no momento."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="DIPIRONA 1G 1 AMPOLA IM NO MOMENTO">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Insulinas / SC</span>
                                    <span class="lote-ex-desc">Unidades Internacionais (UI) e Via Subcutânea</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>INSULINA NPH 100 UI/ML 20 UI PELA MANHÃ SC</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> "Aplicar 20 UI por via subcutânea pela manhã."
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="INSULINA NPH 100 UI/ML 20 UI PELA MANHÃ SC">⚡ Inserir no Editor</button>
                            </div>
                        </div>
                    </div>

                    <!-- ABA 5: USO LIVRE & SOS -->
                    <div class="lote-guide-pane ${initialTab === 'livre' ? 'is-active' : ''}" id="pane-livre">
                        <div class="lote-guide-section-intro">
                            <h3>✍️ Posologia Livre, Inalações e Casos Especiais</h3>
                            <p>Precisa de liberdade total? Use o separador de dois pontos <code>:</code> ou a palavra <code>OU</code> para escrever orientações personalizadas.</p>
                        </div>

                        <div class="lote-example-cards">
                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Dois Pontos (:)</span>
                                    <span class="lote-ex-desc">Escreva qualquer texto posológico livre</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>OMEPRAZOL 20MG : TOMAR 1 CÁPSULA EM JEJUM 30 MIN ANTES DO CAFÉ</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> O texto após os dois pontos é impresso exatamente como você escreveu na receita.
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="OMEPRAZOL 20MG : TOMAR 1 CÁPSULA EM JEJUM 30 MIN ANTES DO CAFÉ">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Inalatórios / Tópicos</span>
                                    <span class="lote-ex-desc">Sprays, Pomadas e Inalações</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>AEROLIN SPRAY : INALAR 2 JATOS SE CRISE DE FALTA DE AR&#10;DESONIDA POMADA : APLICAR NAS LESÕES 2X AO DIA</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> Orientações perfeitamente formatadas para o paciente.
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="AEROLIN SPRAY : INALAR 2 JATOS SE CRISE DE FALTA DE AR">⚡ Inserir no Editor</button>
                            </div>

                            <div class="lote-card-example">
                                <div class="lote-ex-header">
                                    <span class="lote-ex-badge">Alternativas "OU"</span>
                                    <span class="lote-ex-desc">Duas Opções de Medicação para o Paciente</span>
                                </div>
                                <div class="lote-code-block">
                                    <code>DIPIRONA 500MG 1 CP 6/6H SE DOR OU PARACETAMOL 750MG 1 CP 8/8H</code>
                                </div>
                                <div class="lote-ex-meaning">
                                    <b>Tradução na receita:</b> Imprime ambas as opções com destaque para o paciente optar pela disponível.
                                </div>
                                <button type="button" class="lote-btn-insert-ex" data-code="DIPIRONA 500MG 1 CP 6/6H SE DOR OU PARACETAMOL 750MG 1 CP 8/8H">⚡ Inserir no Editor</button>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="lote-guide-footer">
                    <span class="lote-guide-footer-tip">💡 <b>Dica:</b> Você pode clicar em qualquer botão "⚡ Inserir no Editor" para testar no seu paciente.</span>
                    <button type="button" class="lote-btn-close-guide" onclick="document.getElementById('lote-guide-modal').classList.remove('is-open')">
                        Entendi, voltar ao Editor
                    </button>
                </div>
            </div>
        `;

        modal.classList.add('is-open');

        // Navegação das Abas
        const navBtns = modal.querySelectorAll('.lote-guide-nav-btn');
        const panes = modal.querySelectorAll('.lote-guide-pane');
        navBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const tabId = btn.dataset.tab;
                navBtns.forEach(b => b.classList.remove('is-active'));
                panes.forEach(p => p.classList.remove('is-active'));
                btn.classList.add('is-active');
                const targetPane = modal.querySelector(`#pane-${tabId}`);
                if (targetPane) targetPane.classList.add('is-active');
            });
        });

        // Inserção dos Exemplos com 1 Clique
        const insertBtns = modal.querySelectorAll('.lote-btn-insert-ex, .lote-btn-insert-demo');
        insertBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const code = btn.getAttribute('data-code');
                if (code) {
                    const textarea = document.getElementById('fast-input');
                    if (textarea) {
                        const current = textarea.value.trim();
                        textarea.value = current ? `${current}\n${code}` : code;
                        textarea.dispatchEvent(new Event('input', { bubbles: true }));
                        modal.classList.remove('is-open');
                        if (window.App && window.App.showNotification) {
                            window.App.showNotification("✨ Exemplo inserido com sucesso no Modo Lote!", "success");
                        }
                    }
                }
            });
        });

        // T01.21: fecha o Manual do Modo Lote via Esc (com limpeza automática do listener)
        if (modal._escHandler) {
            document.removeEventListener('keydown', modal._escHandler, true);
        }
        modal._escHandler = (e) => {
            if (!modal.classList.contains('is-open')) {
                document.removeEventListener('keydown', modal._escHandler, true);
                modal._escHandler = null;
                return;
            }
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                modal.classList.remove('is-open');
                document.removeEventListener('keydown', modal._escHandler, true);
                modal._escHandler = null;
            }
        };
        document.addEventListener('keydown', modal._escHandler, true);
    }

    // Atualiza o rodapé de metadados e o botão primário (Minimalista Apple)
    function updateLiveStatusFooter(totalLines, validCount, errorCount, firstErrorReason = '') {
        const badgeCount = document.getElementById('lote-badge-count');
        const badgeSheets = document.getElementById('lote-badge-sheets');
        const badgeStatus = document.getElementById('lote-badge-status');
        const modeFastEl = document.getElementById('mode-fast');
        const isLote = modeFastEl && modeFastEl.checked;

        let limit = parseInt(localStorage.getItem('cerebrum_meds_limit')) || 5;

        if (badgeCount) {
            badgeCount.innerText = `${validCount} ${validCount === 1 ? 'medicação' : 'medicações'}`;
        }

        if (badgeSheets) {
            const pages = Math.max(1, Math.ceil(validCount / limit));
            if (validCount <= limit) {
                badgeSheets.innerText = `Folha 1 (${validCount}/${limit})`;
                badgeSheets.className = "lote-apple-meta-item";
            } else {
                badgeSheets.innerText = `${pages} Folhas (${validCount} itens)`;
                badgeSheets.className = "lote-apple-meta-item is-multi-page";
            }
        }

        if (badgeStatus) {
            const textSpan = badgeStatus.querySelector('.lote-apple-status-text');
            if (errorCount > 0) {
                if (textSpan) textSpan.innerText = `${errorCount} ${errorCount === 1 ? 'pendência' : 'pendências'}`;
                badgeStatus.className = "lote-apple-status-pill is-error";
                badgeStatus.title = firstErrorReason || 'Há pendências de sintaxe ou concentração.';
            } else if (validCount > 0) {
                if (textSpan) textSpan.innerText = `Pronto`;
                badgeStatus.className = "lote-apple-status-pill is-ok";
                badgeStatus.title = 'Todas as linhas estão válidas para prescrição.';
            } else {
                if (textSpan) textSpan.innerText = `Em espera`;
                badgeStatus.className = "lote-apple-status-pill";
                badgeStatus.title = 'Digite ou cole medicações para validar em tempo real.';
            }
        }

        // Botão de Ação: Liquid Glass unificado (ícone SVG + sentence case)
        const addBtn = document.getElementById('add-btn');
        const plusSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
        if (addBtn && isLote) {
            addBtn.classList.add('lote-apple-hero-btn');
            addBtn.classList.remove('lote-exec-hero-btn');
            addBtn.dataset.loteModeLabel = '1';
            if (validCount > 0) {
                addBtn.innerHTML = `${plusSvg}<span>Adicionar ${validCount} ${validCount === 1 ? 'medicação' : 'medicações'} à receita</span>`;
            } else {
                addBtn.innerHTML = `${plusSvg}<span>Adicionar à receita</span>`;
            }
        } else if (addBtn && !isLote) {
            addBtn.classList.remove('lote-apple-hero-btn', 'lote-exec-hero-btn');
            if (addBtn.dataset.loteModeLabel || !addBtn.querySelector('svg') || !addBtn.querySelector('span') || addBtn.innerText.includes('INCLUIR MEDICAMENTO') || addBtn.innerText.includes('Adicionar à') || addBtn.innerText.includes('à receita')) {
                addBtn.innerHTML = `${plusSvg}<span>Adicionar medicamento</span>`;
                delete addBtn.dataset.loteModeLabel;
            }
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 7. INJEÇÃO DE ESTILOS CSS E ENHANCER DO APP
    // ──────────────────────────────────────────────────────────────────────────

    function injectLoteProStyles() {
        if (document.getElementById('lote-pro-styles')) return;
        const style = document.createElement('style');
        style.id = 'lote-pro-styles';
        style.innerHTML = `
            /* ══════════════════════════════════════════════════════════════════════════════
               APPLE MINIMALIST DESIGN SYSTEM — MODO LOTE (MACOS SEQUOIA / IOS 18)
               ══════════════════════════════════════════════════════════════════════════════ */

            /* Controles Segmentados Estilo Apple Cupertino */
            .pro-segmented {
                display: flex !important;
                background: rgba(255, 255, 255, 0.05) !important;
                border: 1px solid rgba(255, 255, 255, 0.08) !important;
                border-radius: 9px !important;
                padding: 3px !important;
                gap: 3px !important;
                margin-bottom: 12px !important;
                box-shadow: none !important;
            }

            .pro-segment-item {
                flex: 1 !important;
                margin: 0 !important;
            }

            .pro-segment-label {
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 5px !important;
                padding: 6px 8px !important;
                border-radius: 6px !important;
                font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif !important;
                font-size: 11.5px !important;
                font-weight: 500 !important;
                letter-spacing: -0.1px !important;
                color: #8e8e93 !important;
                background: transparent !important;
                border: none !important;
                transition: all 0.18s ease !important;
                user-select: none !important;
                cursor: pointer !important;
                text-shadow: none !important;
                box-shadow: none !important;
                transform: none !important;
            }

            .pro-segment-item:hover .pro-segment-label {
                color: #f5f5f7 !important;
                background: rgba(255, 255, 255, 0.04) !important;
            }

            .pro-segment-item input:checked + .pro-segment-label {
                background: #0071e3 !important;
                color: #ffffff !important;
                font-weight: 600 !important;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25) !important;
                text-shadow: none !important;
                transform: none !important;
            }

            .pro-segment-item input:checked + .pro-segment-label::after {
                display: none !important;
            }

            /* Card de Prescrição com Modo Lote ativo (Sóbrio e sem luzes chamativas) */
            #section-prescription-main.modo-lote-active-card {
                border-color: rgba(255, 255, 255, 0.12) !important;
                box-shadow: none !important;
            }

            /* Em Modo Lote, esconde campos irrelevantes para manter foco e acabamento limpo */
            #section-prescription-main.modo-lote-active-card #pack-wrapper,
            #section-prescription-main.modo-lote-active-card #qty-wrapper,
            #section-prescription-main.modo-lote-active-card #med-obs {
                display: none !important;
            }

            /* Oculta completamente qualquer badge de indicação de lote no cabeçalho */
            .pro-lote-indicator-badge,
            #lote-mode-badge {
                display: none !important;
            }

            /* ── Barra de Ferramentas Minimalista Apple (1 linha limpa, estilo Notes) ── */
            .lote-apple-toolbar {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                background: rgba(255, 255, 255, 0.025) !important;
                border: 1px solid rgba(255, 255, 255, 0.07) !important;
                border-radius: 9px !important;
                padding: 3px 5px !important;
                margin-bottom: 7px !important;
                box-sizing: border-box !important;
                width: 100% !important;
                box-shadow: none !important;
                gap: 4px !important;
                overflow: hidden !important;
            }

            .lote-apple-tb-left {
                display: flex !important;
                align-items: center !important;
                gap: 2px !important;
                flex: 1 !important;
                min-width: 0 !important;
                overflow-x: auto !important;
                scrollbar-width: none !important;
            }
            .lote-apple-tb-left::-webkit-scrollbar { display: none !important; }

            .lote-apple-tb-right {
                display: flex !important;
                align-items: center !important;
                border-left: 1px solid rgba(255, 255, 255, 0.08) !important;
                padding-left: 4px !important;
                margin-left: auto !important;
                flex-shrink: 0 !important;
            }

            .lote-apple-btn {
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                gap: 4px !important;
                height: 26px !important;
                padding: 0 6px !important;
                border-radius: 6px !important;
                background: transparent !important;
                border: none !important;
                color: #8e8e93 !important;
                font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif !important;
                font-size: 11px !important;
                font-weight: 500 !important;
                letter-spacing: -0.1px !important;
                cursor: pointer !important;
                transition: all 0.15s ease !important;
                box-sizing: border-box !important;
                white-space: nowrap !important;
                user-select: none !important;
                box-shadow: none !important;
                outline: none !important;
                flex-shrink: 0 !important;
            }

            .lote-apple-btn:hover {
                background: rgba(255, 255, 255, 0.07) !important;
                color: #f5f5f7 !important;
            }

            .lote-apple-btn:active {
                background: rgba(255, 255, 255, 0.12) !important;
                transform: scale(0.97) !important;
            }

            .lote-apple-btn-icon {
                width: 26px !important;
                height: 26px !important;
                padding: 0 !important;
                flex-shrink: 0 !important;
            }

            .lote-apple-btn-danger:hover {
                background: rgba(255, 69, 58, 0.12) !important;
                color: #ff453a !important;
            }

            .lote-apple-icon {
                width: 13px !important;
                height: 13px !important;
                flex-shrink: 0 !important;
                stroke-width: 1.8 !important;
                color: currentColor !important;
            }

            /* ── Canvas do Editor Apple (Texto 100% Colorido e Nítido com Highlighting) ── */
            #lote-editor-wrapper {
                position: relative !important;
                width: 100% !important;
                min-height: 200px !important;
                max-height: 380px !important;
                background: #090e17 !important;
                border: 1px solid #1e293b !important;
                border-radius: 12px !important;
                box-sizing: border-box !important;
                box-shadow: inset 0 5px 15px rgba(0,0,0,0.6) !important;
                transition: border-color 0.18s ease, box-shadow 0.18s ease, background 0.18s ease !important;
                overflow: hidden !important;
                display: flex !important;
            }

            #lote-editor-wrapper:focus-within {
                background: #0f172a !important;
                border-color: #38bdf8 !important;
                box-shadow: 0 10px 30px rgba(0,0,0,0.5), inset 0 2px 10px rgba(0,0,0,0.5), 0 0 0 3px rgba(56, 189, 248, 0.15) !important;
            }

            #fast-input, #fast-input-highlights {
                position: absolute !important;
                top: 0 !important; left: 0 !important;
                width: 100% !important; height: 100% !important;
                padding: 16px !important; margin: 0 !important;
                border: none !important; box-sizing: border-box !important;
                font-family: 'JetBrains Mono', 'Consolas', 'Courier New', monospace !important;
                font-size: 14px !important; font-weight: 600 !important; line-height: 1.8 !important;
                letter-spacing: normal !important; white-space: pre-wrap !important;
                word-wrap: break-word !important; text-align: left !important;
                text-transform: uppercase !important;
                overflow-y: auto !important; overflow-x: hidden !important; border-radius: 12px !important;
            }

            #fast-input-highlights {
                color: #f1f5f9 !important;
                z-index: 1 !important;
                pointer-events: none !important;
                display: block !important;
            }

            #fast-input {
                color: transparent !important;
                background: transparent !important;
                caret-color: #38bdf8 !important;
                z-index: 2 !important;
                outline: none !important;
                resize: none !important;
                box-shadow: none !important;
            }

            #fast-input:focus, #fast-input:active {
                color: transparent !important;
                background: transparent !important;
                outline: none !important;
                box-shadow: none !important;
            }

            #fast-input::placeholder {
                color: #64748b !important;
                font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif !important;
                font-size: 12px !important;
                line-height: 1.5 !important;
                text-transform: none !important;
            }

            #fast-input::selection {
                background: rgba(56, 189, 248, 0.3) !important;
                color: transparent !important;
            }

            #fast-input-highlights::-webkit-scrollbar { display: none !important; }
            #fast-input::-webkit-scrollbar { width: 6px !important; }
            #fast-input::-webkit-scrollbar-track { background: transparent !important; }
            #fast-input::-webkit-scrollbar-thumb { background: rgba(56, 189, 248, 0.3) !important; border-radius: 10px !important; }
            #fast-input::-webkit-scrollbar-thumb:hover { background: rgba(56, 189, 248, 0.6) !important; }

            /* CORES MÁGICAS DAS MEDICAÇÕES */
            .lote-valid-pill { color: #38bdf8 !important; text-shadow: 0 0 8px rgba(56,189,248,0.3) !important; } 
            .lote-valid-liquid { color: #10b981 !important; text-shadow: 0 0 8px rgba(16,185,129,0.3) !important; } 
            .lote-valid-inject { color: #c084fc !important; text-shadow: 0 0 8px rgba(192,132,252,0.3) !important; } 
            .lote-error { 
                color: #ef4444 !important; 
                background: rgba(239, 68, 68, 0.15) !important; 
                border-bottom: 2px dashed #ef4444 !important; 
                padding-bottom: 2px !important;
                text-shadow: 0 0 8px rgba(239,68,68,0.4) !important;
            }

            /* ── Rodapé Minimalista Apple (Barra de Metadados + Botão Manual) ── */
            .lote-apple-footer {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                padding: 6px 4px 10px 4px !important;
                font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif !important;
                font-size: 11.5px !important;
                color: #86868b !important;
                user-select: none !important;
                box-sizing: border-box !important;
                width: 100% !important;
                gap: 8px !important;
            }

            .lote-apple-footer-meta {
                display: flex !important;
                align-items: center !important;
                gap: 5px !important;
                color: #86868b !important;
                font-weight: 500 !important;
                flex-wrap: wrap !important;
            }

            .lote-apple-meta-item {
                display: inline-block !important;
            }

            .lote-apple-meta-item.is-multi-page {
                color: #ff9f0a !important;
            }

            .lote-apple-meta-sep {
                opacity: 0.3 !important;
                font-size: 9px !important;
            }

            .lote-apple-footer-status {
                display: inline-flex !important;
                align-items: center !important;
                gap: 10px !important;
            }

            .lote-apple-status-pill {
                display: inline-flex !important;
                align-items: center !important;
                gap: 4px !important;
                font-size: 11px !important;
                font-weight: 500 !important;
                color: #86868b !important;
                transition: color 0.18s ease !important;
            }

            .lote-apple-dot {
                width: 5px !important;
                height: 5px !important;
                border-radius: 50% !important;
                background: #636366 !important;
                display: inline-block !important;
                transition: background 0.18s ease !important;
            }

            .lote-apple-status-pill.is-ok .lote-apple-dot {
                background: #30d158 !important;
            }
            .lote-apple-status-pill.is-ok {
                color: #30d158 !important;
            }

            .lote-apple-status-pill.is-error .lote-apple-dot {
                background: #ff453a !important;
            }
            .lote-apple-status-pill.is-error {
                color: #ff453a !important;
            }

            /* Botão Manual Clínico em Pílula de Vidro Apple */
            .lote-apple-footer-actions {
                display: flex !important;
                align-items: center !important;
                flex-shrink: 0 !important;
            }

            .lote-apple-guide-pill {
                display: inline-flex !important;
                align-items: center !important;
                gap: 5px !important;
                height: 25px !important;
                padding: 0 10px !important;
                border-radius: 999px !important;
                background: rgba(255, 255, 255, 0.04) !important;
                border: 1px solid rgba(255, 255, 255, 0.09) !important;
                color: #8e8e93 !important;
                font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif !important;
                font-size: 11px !important;
                font-weight: 500 !important;
                letter-spacing: -0.1px !important;
                cursor: pointer !important;
                transition: all 0.18s cubic-bezier(0.16, 1, 0.3, 1) !important;
                user-select: none !important;
                outline: none !important;
                box-shadow: none !important;
                white-space: nowrap !important;
            }

            .lote-apple-guide-pill:hover {
                background: rgba(255, 255, 255, 0.09) !important;
                border-color: rgba(255, 255, 255, 0.18) !important;
                color: #f5f5f7 !important;
                transform: translateY(-0.5px) !important;
            }

            .lote-apple-guide-pill:active {
                background: rgba(255, 255, 255, 0.14) !important;
                transform: scale(0.97) !important;
            }

            .lote-guide-pill-icon {
                width: 12px !important;
                height: 12px !important;
                stroke-width: 2 !important;
                color: currentColor !important;
                opacity: 0.8 !important;
            }

            /* Botão principal (#add-btn) estilizado exclusivamente em prescription-liquid-glass.css (sem sobrescrever altura/alinhamento) */

            /* IntelliSense Floating Popup (Design Anterior) */
            .lote-intellisense-popup {
                position: fixed !important;
                z-index: 999999 !important;
                background: rgba(15, 23, 42, 0.95) !important;
                backdrop-filter: blur(28px) saturate(180%) !important;
                -webkit-backdrop-filter: blur(28px) saturate(180%) !important;
                border: 1px solid rgba(56, 189, 248, 0.3) !important;
                border-radius: 14px !important;
                box-shadow: 0 16px 36px -8px rgba(0, 0, 0, 0.8), 0 0 20px rgba(56, 189, 248, 0.15) !important;
                overflow: hidden !important;
                font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif !important;
                animation: popIn 0.15s ease-out !important;
            }
            @keyframes popIn {
                from { opacity: 0; transform: translateY(-4px) scale(0.97); }
                to   { opacity: 1; transform: translateY(0) scale(1); }
            }
            .lote-intellisense-header {
                display: flex !important;
                align-items: center !important;
                justify-content: space-between !important;
                padding: 7px 12px !important;
                background: rgba(0, 0, 0, 0.35) !important;
                border-bottom: 1px solid rgba(255, 255, 255, 0.06) !important;
                font-size: 10px !important;
                font-weight: 700 !important;
                color: #38bdf8 !important;
                text-transform: uppercase !important;
                letter-spacing: 0.5px !important;
            }
            .lote-intellisense-kbr {
                color: #64748b !important;
                font-size: 10px !important;
            }
            .lote-intellisense-list {
                max-height: 220px !important;
                overflow-y: auto !important;
                padding: 4px !important;
            }
            .lote-intellisense-item {
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
                padding: 8px 10px !important;
                border-radius: 8px !important;
                font-size: 12px !important;
                font-weight: 600 !important;
                color: #cbd5e1 !important;
                cursor: pointer !important;
                transition: background 0.1s ease !important;
            }
            .lote-intellisense-item:hover,
            .lote-intellisense-item.is-selected {
                background: rgba(56, 189, 248, 0.16) !important;
                color: #ffffff !important;
            }
            .lote-item-icon {
                font-size: 13px !important;
                filter: drop-shadow(0 0 4px rgba(255,255,255,0.2)) !important;
            }
            .lote-item-name {
                flex: 1 !important;
                white-space: nowrap !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
            }

            /* Badges informativas nas linhas de highlights */
            .lote-norm-badge {
                display: inline-block;
                font-size: 0.72em;
                background: rgba(10, 132, 255, 0.15);
                color: #0a84ff;
                border: 1px solid rgba(10, 132, 255, 0.25);
                border-radius: 4px;
                padding: 1px 5px;
                margin-left: 6px;
                vertical-align: middle;
            }

            /* Modal de Protocolos Clínicos */
            .lote-protocols-modal {
                position: fixed;
                inset: 0;
                z-index: 100000;
                display: flex;
                align-items: center;
                justify-content: center;
                opacity: 0;
                pointer-events: none;
                transition: opacity 0.25s ease;
            }
            .lote-protocols-modal.is-open {
                opacity: 1;
                pointer-events: auto;
            }
            .lote-modal-backdrop {
                position: absolute;
                inset: 0;
                background: rgba(0, 0, 0, 0.75);
                backdrop-filter: blur(8px);
            }
            .lote-modal-content {
                position: relative;
                width: 90%;
                max-width: 580px;
                max-height: 85vh;
                background: rgba(15, 23, 42, 0.95);
                border: 1px solid rgba(255, 255, 255, 0.1);
                border-radius: 20px;
                box-shadow: 0 25px 60px rgba(0,0,0,0.8);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                transform: scale(0.96);
                transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            }
            .lote-protocols-modal.is-open .lote-modal-content {
                transform: scale(1);
            }
            .lote-modal-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 18px 22px;
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            .lote-modal-close {
                background: transparent;
                border: none;
                font-size: 1.5rem;
                color: #94a3b8;
                cursor: pointer;
            }
            .lote-protocols-grid {
                padding: 18px 22px;
                display: flex;
                flex-direction: column;
                gap: 10px;
                overflow-y: auto;
            }
            .lote-proto-card {
                background: rgba(255, 255, 255, 0.03);
                border: 1px solid rgba(255, 255, 255, 0.07);
                border-radius: 12px;
                padding: 12px 14px;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            .lote-proto-card:hover {
                background: rgba(0, 113, 227, 0.08);
                border-color: rgba(0, 113, 227, 0.3);
                transform: translateX(3px);
            }
            .lote-proto-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 6px;
            }
            .lote-proto-title {
                font-weight: 600;
                font-size: 13px;
                color: #f8fafc;
            }
            .lote-proto-badge {
                font-size: 10px;
                font-weight: 600;
                color: #0a84ff;
                background: rgba(10, 132, 255, 0.12);
                border-radius: 999px;
                padding: 2px 8px;
            }
            .lote-proto-items {
                font-size: 11px;
                color: #94a3b8;
                line-height: 1.4;
            }
            .lote-modal-footer {
                padding: 14px 22px;
                border-top: 1px solid rgba(255, 255, 255, 0.08);
                display: flex;
                justify-content: flex-end;
            }
            .lote-btn-save-current {
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 10px;
                color: #cbd5e1;
                font-size: 12px;
                font-weight: 600;
                padding: 8px 14px;
                cursor: pointer;
                transition: all 0.2s ease;
            }
            .lote-btn-save-current:hover {
                background: rgba(56, 189, 248, 0.15);
                color: #ffffff;
                border-color: #38bdf8;
            }


            /* ══════════════════════════════════════════════════════════════════════════════
               MODAL DE INSTRUÇÕES & MANUAL CLÍNICO DO MODO LOTE (APPLE EXECUTIVE)
               ══════════════════════════════════════════════════════════════════════════════ */
            .lote-guide-modal {
                position: fixed;
                inset: 0;
                z-index: 100000;
                display: flex;
                align-items: center;
                justify-content: center;
                opacity: 0;
                pointer-events: none;
                transition: opacity 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            }
            .lote-guide-modal.is-open {
                opacity: 1;
                pointer-events: auto;
            }
            .lote-guide-content {
                position: relative;
                width: 94%;
                max-width: 740px;
                max-height: 88vh;
                background: rgba(11, 16, 27, 0.96);
                backdrop-filter: blur(36px) saturate(190%);
                -webkit-backdrop-filter: blur(36px) saturate(190%);
                border: 1px solid rgba(56, 189, 248, 0.25);
                border-top: 1px solid rgba(255, 255, 255, 0.2);
                border-radius: 20px;
                box-shadow: 0 25px 65px -10px rgba(0, 0, 0, 0.9), 0 0 40px rgba(56, 189, 248, 0.15);
                display: flex;
                flex-direction: column;
                overflow: hidden;
                font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif;
                animation: appleModalPop 0.25s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes appleModalPop {
                from { opacity: 0; transform: scale(0.95) translateY(12px); }
                to   { opacity: 1; transform: scale(1) translateY(0); }
            }
            .lote-guide-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 18px 24px 14px 24px;
                background: rgba(15, 23, 42, 0.6);
                border-bottom: 1px solid rgba(255, 255, 255, 0.08);
            }
            .lote-guide-header-title {
                display: flex;
                align-items: center;
                gap: 12px;
            }
            .lote-guide-icon-badge {
                font-size: 26px;
                display: flex;
                align-items: center;
                justify-content: center;
                width: 44px;
                height: 44px;
                border-radius: 12px;
                background: rgba(56, 189, 248, 0.1);
                border: 1px solid rgba(56, 189, 248, 0.25);
                box-shadow: 0 0 15px rgba(56, 189, 248, 0.15);
            }
            .lote-guide-title {
                margin: 0;
                font-size: 1.15rem;
                font-weight: 700;
                color: #f8fafc;
                letter-spacing: -0.3px;
            }
            .lote-guide-subtitle {
                margin: 3px 0 0 0;
                font-size: 0.8rem;
                color: #94a3b8;
            }
            .lote-guide-close {
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.1);
                color: #94a3b8;
                font-size: 20px;
                line-height: 1;
                cursor: pointer;
                width: 32px;
                height: 32px;
                border-radius: 8px;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.2s ease;
            }
            .lote-guide-close:hover {
                background: rgba(239, 68, 68, 0.2);
                border-color: #ef4444;
                color: #ffffff;
            }

            /* Abas de Navegação */
            .lote-guide-nav {
                display: flex;
                gap: 6px;
                padding: 10px 20px;
                background: rgba(0, 0, 0, 0.35);
                border-bottom: 1px solid rgba(255, 255, 255, 0.06);
                overflow-x: auto;
            }
            .lote-guide-nav-btn {
                background: rgba(255, 255, 255, 0.04);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 10px;
                color: #94a3b8;
                font-family: inherit;
                font-size: 11.5px;
                font-weight: 600;
                padding: 7px 12px;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                cursor: pointer;
                transition: all 0.2s ease;
                white-space: nowrap;
                user-select: none;
            }
            .lote-guide-nav-btn:hover {
                background: rgba(255, 255, 255, 0.08);
                color: #f8fafc;
                border-color: rgba(255, 255, 255, 0.16);
            }
            .lote-guide-nav-btn.is-active {
                background: linear-gradient(135deg, rgba(56, 189, 248, 0.25) 0%, rgba(2, 132, 199, 0.25) 100%);
                border-color: #38bdf8;
                color: #ffffff;
                box-shadow: 0 0 15px rgba(56, 189, 248, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.2);
            }

            /* Corpo do Modal e Painéis */
            .lote-guide-body {
                flex: 1;
                overflow-y: auto;
                padding: 22px 24px;
            }
            .lote-guide-body::-webkit-scrollbar {
                width: 6px;
            }
            .lote-guide-body::-webkit-scrollbar-thumb {
                background: rgba(56, 189, 248, 0.3);
                border-radius: 999px;
            }
            .lote-guide-pane {
                display: none;
            }
            .lote-guide-pane.is-active {
                display: block;
                animation: fadeInPane 0.2s ease-out;
            }
            @keyframes fadeInPane {
                from { opacity: 0; transform: translateY(6px); }
                to   { opacity: 1; transform: translateY(0); }
            }

            .lote-guide-section-intro h3 {
                margin: 0 0 6px 0;
                font-size: 1.05rem;
                color: #f8fafc;
                font-weight: 700;
            }
            .lote-guide-section-intro p {
                margin: 0 0 18px 0;
                font-size: 0.85rem;
                color: #94a3b8;
                line-height: 1.5;
            }

            /* Grid de Regras de Ouro */
            .lote-guide-rules-grid {
                display: grid;
                grid-template-columns: 1fr;
                gap: 10px;
                margin-bottom: 18px;
            }
            .lote-rule-card {
                display: flex;
                align-items: flex-start;
                gap: 12px;
                background: rgba(255, 255, 255, 0.03);
                border: 1px solid rgba(255, 255, 255, 0.07);
                border-radius: 12px;
                padding: 12px 14px;
            }
            .lote-rule-icon {
                font-size: 1.3rem;
                line-height: 1;
            }
            .lote-rule-text b {
                display: block;
                color: #e2e8f0;
                font-size: 0.85rem;
                margin-bottom: 2px;
            }
            .lote-rule-text span {
                color: #94a3b8;
                font-size: 0.78rem;
                line-height: 1.4;
            }
            .lote-rule-text code {
                background: rgba(56, 189, 248, 0.15);
                color: #38bdf8;
                padding: 1px 5px;
                border-radius: 4px;
                font-family: monospace;
            }

            /* Banner da Lente */
            .lote-guide-lens-banner {
                background: rgba(15, 23, 42, 0.6);
                border: 1px solid rgba(56, 189, 248, 0.2);
                border-radius: 12px;
                padding: 14px;
                margin-bottom: 18px;
            }
            .lote-guide-lens-banner h4 {
                margin: 0 0 10px 0;
                font-size: 0.85rem;
                color: #cbd5e1;
            }
            .lote-lens-tags {
                display: flex;
                flex-wrap: wrap;
                gap: 8px;
            }
            .lote-tag {
                font-size: 0.75rem;
                font-weight: 600;
                padding: 4px 10px;
                border-radius: 999px;
            }
            .lote-tag.tag-pill { background: rgba(56, 189, 248, 0.15); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.3); }
            .lote-tag.tag-liquid { background: rgba(52, 211, 153, 0.15); color: #34d399; border: 1px solid rgba(52, 211, 153, 0.3); }
            .lote-tag.tag-inject { background: rgba(192, 132, 252, 0.15); color: #c084fc; border: 1px solid rgba(192, 132, 252, 0.3); }
            .lote-tag.tag-error { background: rgba(239, 68, 68, 0.15); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.3); }

            /* Demo Box */
            .lote-guide-demo-box {
                background: linear-gradient(135deg, rgba(56, 189, 248, 0.1) 0%, rgba(2, 132, 199, 0.05) 100%);
                border: 1px solid rgba(56, 189, 248, 0.3);
                border-radius: 12px;
                padding: 14px 18px;
            }
            .lote-demo-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
            }
            .lote-btn-insert-demo {
                background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%);
                border: none;
                border-radius: 8px;
                color: #ffffff;
                font-weight: 700;
                font-size: 11.5px;
                padding: 8px 14px;
                cursor: pointer;
                transition: all 0.2s ease;
                box-shadow: 0 4px 12px rgba(14, 165, 233, 0.35);
                white-space: nowrap;
            }
            .lote-btn-insert-demo:hover {
                transform: translateY(-1px);
                box-shadow: 0 6px 18px rgba(14, 165, 233, 0.5);
            }

            /* Cards de Exemplo */
            .lote-example-cards {
                display: flex;
                flex-direction: column;
                gap: 12px;
            }
            .lote-card-example {
                background: rgba(255, 255, 255, 0.03);
                border: 1px solid rgba(255, 255, 255, 0.07);
                border-radius: 14px;
                padding: 14px 16px;
                position: relative;
                transition: border-color 0.2s ease;
            }
            .lote-card-example:hover {
                border-color: rgba(56, 189, 248, 0.3);
                background: rgba(255, 255, 255, 0.04);
            }
            .lote-ex-header {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 8px;
            }
            .lote-ex-badge {
                font-size: 9.5px;
                font-weight: 700;
                text-transform: uppercase;
                background: rgba(56, 189, 248, 0.15);
                color: #38bdf8;
                border-radius: 6px;
                padding: 2px 7px;
                letter-spacing: 0.5px;
            }
            .lote-ex-desc {
                font-size: 0.8rem;
                font-weight: 600;
                color: #cbd5e1;
            }
            .lote-code-block {
                background: #060911;
                border: 1px solid rgba(56, 189, 248, 0.15);
                border-radius: 8px;
                padding: 10px 14px;
                margin-bottom: 8px;
            }
            .lote-code-block code {
                font-family: 'JetBrains Mono', 'Consolas', monospace;
                font-size: 13px;
                font-weight: 600;
                color: #38bdf8;
                white-space: pre-wrap;
                word-break: break-word;
            }
            .lote-ex-meaning {
                font-size: 0.78rem;
                color: #94a3b8;
                line-height: 1.4;
                margin-bottom: 10px;
            }
            .lote-ex-meaning b {
                color: #e2e8f0;
            }
            .lote-btn-insert-ex {
                background: rgba(56, 189, 248, 0.08);
                border: 1px solid rgba(56, 189, 248, 0.25);
                border-radius: 8px;
                color: #38bdf8;
                font-size: 11px;
                font-weight: 600;
                padding: 6px 12px;
                cursor: pointer;
                transition: all 0.2s ease;
                display: inline-flex;
                align-items: center;
                gap: 5px;
            }
            .lote-btn-insert-ex:hover {
                background: rgba(56, 189, 248, 0.2);
                color: #ffffff;
                border-color: #38bdf8;
                box-shadow: 0 0 12px rgba(56, 189, 248, 0.3);
                transform: translateY(-1px);
            }
            .lote-btn-insert-ex:active {
                transform: scale(0.96);
            }

            /* Rodapé do Modal */
            .lote-guide-footer {
                padding: 14px 24px;
                background: rgba(15, 23, 42, 0.6);
                border-top: 1px solid rgba(255, 255, 255, 0.08);
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
            }
            .lote-guide-footer-tip {
                font-size: 0.75rem;
                color: #94a3b8;
            }
            .lote-guide-footer-tip b {
                color: #fcd34d;
            }
            .lote-btn-close-guide {
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(255, 255, 255, 0.12);
                border-radius: 10px;
                color: #f8fafc;
                font-size: 12px;
                font-weight: 600;
                padding: 8px 18px;
                cursor: pointer;
                transition: all 0.2s ease;
                white-space: nowrap;
            }
            .lote-btn-close-guide:hover {
                background: rgba(255, 255, 255, 0.12);
                border-color: rgba(255, 255, 255, 0.25);
            }

            /* 🌟 Micro-Indicador Flutuante de Posologia */
            .lote-posology-indicator {
                position: fixed;
                z-index: 1000;
                pointer-events: none;
                display: inline-flex;
                align-items: center;
                gap: 8px;
                background: rgba(15, 23, 42, 0.94);
                backdrop-filter: blur(12px);
                border: 1px solid rgba(56, 189, 248, 0.4);
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4), 0 0 12px rgba(56, 189, 248, 0.2);
                border-radius: 20px;
                padding: 5px 14px;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 11.5px;
                color: #94a3b8;
                white-space: nowrap;
                transition: opacity 0.15s ease, transform 0.15s ease;
            }
            .lote-posology-indicator.hidden {
                display: none !important;
            }
            .lote-posology-indicator .lote-pos-slot {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 6px;
                border-radius: 6px;
                transition: all 0.15s ease;
            }
            .lote-posology-indicator .lote-pos-slot.is-active {
                color: #38bdf8;
                background: rgba(56, 189, 248, 0.18);
                font-weight: 700;
                box-shadow: 0 0 8px rgba(56, 189, 248, 0.25);
            }
            .lote-posology-indicator .lote-pos-sep {
                color: #475569;
                font-size: 10px;
            }
            .lote-posology-indicator .lote-pos-hint {
                color: #64748b;
                font-size: 10.5px;
                margin-left: 2px;
            }
        `;
        document.head.appendChild(style);
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 8. INTEGRAÇÃO COM O APP E SOBRECARGA DO PARSER
    // ──────────────────────────────────────────────────────────────────────────

    function initLotePro() {
        injectLoteProStyles();
        createIntellisensePopup();
        createPosologyIndicator();
        injectLoteToolbarAndFooter();

        const textarea = document.getElementById('fast-input');
        if (!textarea) return;

        // Monitor de digitação e navegação pelo teclado
        textarea.addEventListener('input', () => {
            handleIntellisenseInput(textarea);
            updateLiveStats();
            if (window.App && typeof window.App.updateLoteHighlights === 'function') {
                window.App.updateLoteHighlights();
            }
        });

        textarea.addEventListener('keydown', (e) => {
            // Se o IntelliSense estiver desativado pelo usuário, cancela estados pendentes e não intercepta teclas
            if (!isIntellisenseEnabled()) {
                if (posologyActive) cancelPosologyMode();
                hideIntellisense();
                return;
            }

            // 🌟 1. ASSISTENTE DE POSOLOGIA INTERATIVO ATIVO (0X-0Y-0Z)
            if (posologyActive) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelPosologyMode();
                    return;
                }
                if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    adjustPosologySlotValue(1);
                    return;
                }
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    adjustPosologySlotValue(-1);
                    return;
                }
                if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    if (posologySlot < getPosologyMaxSlot()) setPosologySlot(posologySlot + 1);
                    return;
                }
                if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    if (posologySlot > 0) setPosologySlot(posologySlot - 1);
                    return;
                }
                if (e.key === 'Tab') {
                    e.preventDefault();
                    if (e.shiftKey) {
                        if (posologySlot > 0) setPosologySlot(posologySlot - 1);
                    } else {
                        if (posologySlot < getPosologyMaxSlot()) {
                            setPosologySlot(posologySlot + 1);
                        } else {
                            finishPosologyMode(true);
                        }
                    }
                    return;
                }
                if (e.key === 'Enter') {
                    e.preventDefault();
                    finishPosologyMode(true);
                    return;
                }
                if (/^[0-9]$/.test(e.key)) {
                    e.preventDefault();
                    handlePosologyDigitInput(e.key);
                    return;
                }
                if (e.key === 'Backspace') {
                    e.preventDefault();
                    handlePosologyBackspace();
                    return;
                }
                if (e.key === 'Delete') {
                    e.preventDefault();
                    resetPosologySlotValue();
                    return;
                }
                return;
            }

            // 🌟 2. INTELLISENSE DE MEDICAÇÃO ATIVO
            if (e.key === 'Escape') {
                hideIntellisense();
                return;
            }
            if (intellisenseActive && currentSuggestions.length > 0) {
                if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    activeSuggestionIndex = (activeSuggestionIndex + 1) % currentSuggestions.length;
                    renderIntellisenseSuggestions();
                    return;
                }
                if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    activeSuggestionIndex = (activeSuggestionIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
                    renderIntellisenseSuggestions();
                    return;
                }
                if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault();
                    applySuggestion(activeSuggestionIndex);
                    return;
                }
            } else if (e.key === 'Enter') {
                hideIntellisense();
            } else if (e.key === 'Tab' && !e.shiftKey) {
                // 🌟 3. DISPARO POR TAB APÓS NOME + CONCENTRAÇÃO DIGITADOS MANUALMENTE
                const text = textarea.value;
                const cursor = textarea.selectionStart;
                const lastNewline = text.lastIndexOf('\n', cursor - 1);
                const lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
                let lineEnd = text.indexOf('\n', cursor);
                if (lineEnd === -1) lineEnd = text.length;
                const currentLine = text.slice(lineStart, lineEnd).trim();

                // Caso já tenha injetável (ex: HALOPERIDOL DECANOATO 50 MG/ML 01 AMP A CADA 30 DIAS) -> reabre para edição
                const injEditMatch = currentLine.match(/^(.*?)\s+(\d{1,2})\s+AMP(?:OLAS?)?\s+A\s+CADA\s+(\d{1,3})\s+DIAS?\s*$/i);
                if (injEditMatch) {
                    e.preventDefault();
                    const vals = [parseInt(injEditMatch[2], 10), parseInt(injEditMatch[3], 10)];
                    startPosologyMode(injEditMatch[1].trim(), vals, 0, lineStart);
                    return;
                }

                // Caso já tenha tríade (ex: CLONAZEPAM 2MG 01-00-01) -> reabre para edição
                const triadMatch = currentLine.match(/^(.*?)\s+(\d{1,2})[\-\/](\d{1,2})[\-\/](\d{1,2})\s*$/);
                if (triadMatch) {
                    e.preventDefault();
                    const vals = [parseInt(triadMatch[2], 10), parseInt(triadMatch[3], 10), parseInt(triadMatch[4], 10)];
                    startPosologyMode(triadMatch[1].trim(), vals, 0, lineStart);
                    return;
                }

                // Caso tenha apenas medicamento + concentração (ex: LOSARTANA 50MG ou HALOPERIDOL DECANOATO 50MG/ML)
                const concMatch = currentLine.match(/^(.*?\b\d+(?:[.,]\d+)?\s*(?:(?:MG|G|MCG|UI|U)\/(?:[\d.,]+)?ML|MG|MCG|G|UI|U|%))\s*$/i);
                if (concMatch) {
                    e.preventDefault();
                    const medName = concMatch[1].trim();
                    startPosologyMode(medName, getRecommendedPosologyPreset(medName), 0, lineStart);
                    return;
                }
            }
        });

        textarea.addEventListener('pointerdown', () => {
            if (!isIntellisenseEnabled()) {
                if (posologyActive) cancelPosologyMode();
                hideIntellisense();
                return;
            }
            if (posologyActive) {
                setTimeout(checkPosologyCursorPlacement, 50);
            }
        });

        textarea.addEventListener('scroll', () => {
            hideIntellisense();
            if (posologyActive) {
                positionPosologyIndicator();
            }
        });

        textarea.addEventListener('blur', () => {
            setTimeout(() => {
                hideIntellisense();
                if (posologyActive) {
                    finishPosologyMode(false);
                }
            }, 200);
        });

        // Ouvintes de reatividade imediata para alternância do IntelliSense
        window.addEventListener('cerebrum_lote_intellisense_change', (e) => {
            const enabled = !!(e.detail && e.detail.enabled);
            if (!enabled) {
                hideIntellisense();
                if (posologyActive) cancelPosologyMode();
            }
        });

        window.addEventListener('storage', (e) => {
            if (e.key === 'cerebrum_lote_intellisense' && e.newValue === 'false') {
                hideIntellisense();
                if (posologyActive) cancelPosologyMode();
            }
        });

        // ──────────────────────────────────────────────────────────────────────
        // Hook determinístico e resiliente na validação do Lote (preserva reason + sem corrupção no handleSave)
        // ──────────────────────────────────────────────────────────────────────
        function installSmartValidationHook() {
            if (!window.App) return;

            // Hook na validação inteligente de linha do Lote (dispara imediatamente via evento prescript-lote-validator-ready)
            if (typeof window.App.validateLoteLine === 'function' && !window.App.validateLoteLine._isLotePro) {
                const originalValidate = window.App.validateLoteLine;

                const loteProValidate = function (line) {
                    let text = (line || '').replace(/^[\s\-•*]+/, '').replace(/[.;]+$/, '').trim();
                    if (!text) return { valid: true, type: 'EMPTY' };

                    // 1. Tenta com o validador estrito original direto
                    const origRes = originalValidate.call(window.App, line);
                    if (origRes && origRes.valid) return origRes;

                    // 2. Normaliza totalmente a linha (medicação + concentração + posologia + observações) e revalida
                    const normInfo = normalizeFullLine(text);
                    let normRes = null;
                    if (normInfo && normInfo.normalized) {
                        normRes = originalValidate.call(window.App, normInfo.normalized);
                        if (normRes && normRes.valid) {
                            normRes.normalizedText = normInfo.normalized;
                            normRes.correctionNote = normInfo.correctionNote;
                            return normRes;
                        }
                    }

                    // 3. Linha de uso livre explícito (com ":", "—" ou "USO:" e conteúdo não vazio)
                    const explicitFree = text.match(/^(.*?)(?:\s*[:—]\s*|\s+USO:\s*)(.+)$/i);
                    if (explicitFree && /\S/.test(explicitFree[1]) && /\S/.test(explicitFree[2])) {
                        return { valid: true, type: 'CUSTOM', normalizedText: normInfo ? normInfo.normalized : text };
                    }

                    return {
                        valid: false,
                        reason: (normRes && normRes.reason) || (origRes && origRes.reason) || 'Formato não reconhecido. Ex.: CLONAZEPAM 2MG 00-00-01'
                    };
                };

                loteProValidate._isLotePro = true;
                window.App.validateLoteLine = loteProValidate;
                if (typeof window.App.updateLoteHighlights === 'function') {
                    window.App.updateLoteHighlights();
                }
                updateLiveStats();
            }
        }

        window.addEventListener('prescript-lote-validator-ready', installSmartValidationHook);
        installSmartValidationHook();
        setTimeout(installSmartValidationHook, 1100);
        setTimeout(installSmartValidationHook, 2200);

        textarea.addEventListener('focus', installSmartValidationHook);
        const modeFastEl = document.getElementById('mode-fast');

        function syncLoteModeVisuals() {
            const isLote = modeFastEl && modeFastEl.checked;
            const mainSection = document.getElementById('section-prescription-main');
            const badge = document.getElementById('lote-mode-badge');
            const addBtn = document.getElementById('add-btn');

            if (mainSection) {
                mainSection.classList.toggle('modo-lote-active-card', !!isLote);
            }
            if (badge) {
                badge.remove();
            }
            const plusSvg = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>';
            if (isLote) {
                if (addBtn) {
                    addBtn.classList.add('lote-apple-hero-btn');
                    addBtn.classList.remove('lote-hero-btn', 'lote-exec-hero-btn');
                    if (!addBtn.dataset.loteModeLabel) {
                        addBtn.innerHTML = plusSvg + '<span>Adicionar à receita</span>';
                        addBtn.dataset.loteModeLabel = '1';
                    }
                }
            } else if (addBtn) {
                addBtn.classList.remove('lote-hero-btn', 'lote-apple-hero-btn', 'lote-exec-hero-btn');
                if (addBtn.dataset.loteModeLabel || !addBtn.querySelector('svg') || !addBtn.querySelector('span') || addBtn.innerText.includes('INCLUIR MEDICAMENTO') || addBtn.innerText.includes('Adicionar à') || addBtn.innerText.includes('à receita')) {
                    addBtn.innerHTML = plusSvg + '<span>Adicionar medicamento</span>';
                    delete addBtn.dataset.loteModeLabel;
                }
            }
        }

        if (modeFastEl) {
            modeFastEl.addEventListener('change', () => {
                installSmartValidationHook();
                syncLoteModeVisuals();
                setTimeout(updateLiveStats, 100);
            });
        }

        function updateLiveStats() {
            syncLoteModeVisuals();
            if (!textarea) return;
            const lines = textarea.value.split('\n').filter(l => l.trim().length > 0);
            let valid = 0;
            let errors = 0;
            let firstErrorReason = '';

            lines.forEach(l => {
                if (window.App && typeof window.App.validateLoteLine === 'function') {
                    const r = window.App.validateLoteLine(l);
                    if (r && r.valid && r.type !== 'EMPTY') {
                        valid += (r.multiCount && r.multiCount > 1) ? r.multiCount : 1;
                    } else if (r && !r.valid) {
                        errors++;
                        if (!firstErrorReason && r.reason) firstErrorReason = r.reason;
                    }
                }
            });

            updateLiveStatusFooter(lines.length, valid, errors, firstErrorReason);
        }

        setTimeout(updateLiveStats, 100);
        setTimeout(syncLoteModeVisuals, 350);
    }

    // Inicialização segura
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(initLotePro, 300));
    } else {
        setTimeout(initLotePro, 300);
    }

    window.LotePro = {
        resolveMedicationName,
        normalizePosologyString,
        normalizeFullLine,
        sanitizePepPrescription,
        openProtocolsModal,
        openGuideModal,
        isIntellisenseEnabled
    };

})();
