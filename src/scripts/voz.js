/* ==========================================================================
   ARQUIVO: voz.js
   FUNÇÃO: Motor de Prescrição por Voz com Trava LASA, Concentração Segura
           e Validação Obrigatória de Sobredosagem (App.checkOverdose)
   ========================================================================== */

window.VoiceModule = {
    recognition: null,
    isListening: false,
    initialized: false,

    LASA_PAIRS: [
        ['CLONAZEPAM', 'CLOZAPINA'],
        ['CLONAZEPAM', 'LORAZEPAM'],
        ['CLONAZEPAM', 'CLOMIPRAMINA'],
        ['CLORPROMAZINA', 'CLOMIPRAMINA'],
        ['CARBAMAZEPINA', 'OXCARBAZEPINA'],
        ['FLUOXETINA', 'PAROXETINA'],
        ['FLUOXETINA', 'DULOXETINA'],
        ['OLANZAPINA', 'QUETIAPINA'],
        ['RISPERIDONA', 'ROPINIROL'],
        ['HALOPERIDOL', 'HALOPERIDOL DECANOATO'],
        ['AMITRIPTILINA', 'NORTRIPTILINA'],
        ['TRAZODONA', 'TRAMADOL'],
        ['DIAZEPAM', 'DILTIAZEM'],
        ['ALPRAZOLAM', 'LORAZEPAM'],
        ['LAMOTRIGINA', 'LEVOTIROXINA'],
        ['ZOLPIDEM', 'ZOPICLONA'],
        ['SERTRALINA', 'CETIRIZINA'],
        ['VENLAFAXINA', 'DESVENLAFAXINA'],
        ['VALPROATO', 'DIVALPROATO'],
        ['MORFINA', 'METADONA'],
        ['METFORMINA', 'METOCLOPRAMIDA'],
        ['HIDROXIZINA', 'HIDRALAZINA']
    ],

    init() {
        if (this.initialized) return;

        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            this.recognition.lang = 'pt-BR';
            this.recognition.continuous = false;
            this.recognition.interimResults = false;

            this.recognition.onstart = () => {
                this.isListening = true;
                if (window.App?.DOM?.btnVoicePrescribe) App.DOM.btnVoicePrescribe.classList.add('mic-listening');
                if (window.App?.showNotification) App.showNotification("🎙️ Ouvindo... Dite a medicação, concentração e horários.", "info");
            };

            this.recognition.onresult = (event) => {
                const transcript = event?.results?.[0]?.[0]?.transcript || '';
                if (transcript.trim()) this.process(transcript);
            };

            this.recognition.onerror = (event) => {
                let msg = "Não foi possível capturar o áudio.";
                if (event.error === 'not-allowed' || event.error === 'service-not-allowed') msg = "Permissão do microfone negada.";
                else if (event.error === 'no-speech') msg = "Nenhum som detectado. Fale mais perto do microfone.";
                else if (event.error === 'audio-capture') msg = "Nenhum microfone encontrado neste computador.";
                else if (event.error === 'network') msg = "Sem conexão com o serviço de reconhecimento de voz.";
                else if (event.error === 'aborted') { this.stop(); return; }
                if (window.App?.showNotification) App.showNotification(`⚠️ Voz: ${msg}`, "error");
                this.stop();
            };

            this.recognition.onend = () => this.stop();
            this.initialized = true;
        }
    },

    toggle() {
        if (!this.initialized) this.init();

        const patientInput = window.App?.DOM?.patientInput || document.getElementById('patient-name');
        if (!patientInput || !patientInput.value.trim()) {
            if (window.App?.showNotification) {
                App.showNotification("Adicione o nome do paciente primeiro.", "warning", { ephemeral: true, title: "Campo obrigatório" });
            }
            if (patientInput) {
                patientInput.classList.add('is-error');
                patientInput.setAttribute('aria-invalid', 'true');
                patientInput.focus();
            }
            return;
        }

        if (!this.recognition) {
            if (window.App?.showNotification) App.showNotification("Navegador não suportado para prescrição por voz.", "warning", { ephemeral: true });
            return;
        }

        if (this.isListening) {
            this.stop();
        } else {
            try {
                this.recognition.start();
            } catch (e) {
                this.isListening = false;
                if (window.App?.showNotification) App.showNotification("Microfone ocupado. Tente novamente.", "warning", { ephemeral: true });
            }
        }
    },

    stop() {
        this.isListening = false;
        if (window.App?.DOM?.btnVoicePrescribe) App.DOM.btnVoicePrescribe.classList.remove('mic-listening');
        if (this.recognition) {
            try { this.recognition.stop(); } catch (_) {}
        }
    },

    normalize(str) {
        return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    },

    levenshtein(a, b) {
        if (a.length === 0) return b.length;
        if (b.length === 0) return a.length;
        const matrix = [];
        for (let i = 0; i <= b.length; i++) matrix[i] = [i];
        for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
        for (let i = 1; i <= b.length; i++) {
            for (let j = 1; j <= a.length; j++) {
                if (b.charAt(i - 1) === a.charAt(j - 1)) matrix[i][j] = matrix[i - 1][j - 1];
                else matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1));
            }
        }
        return matrix[b.length][a.length];
    },

    isLasaRisk(spokenBase, candidateBase) {
        const s = this.normalize(spokenBase);
        const c = this.normalize(candidateBase);
        if (!s || !c || s === c) return false;
        return this.LASA_PAIRS.some(([a, b]) =>
            (s.includes(a) && c.includes(b)) || (s.includes(b) && c.includes(a))
        );
    },

    /**
     * Busca estrita no catálogo com proteção LASA e validação obrigatória de concentração
     * quando existem múltiplas apresentações do mesmo fármaco.
     * Retorna { med, ambiguous, matchedConc } ou null.
     */
    findBestMedMatch(spokenText) {
        if (!spokenText) return null;
        const normSpoken = this.normalize(spokenText);

        // Extrai concentração falada (ex.: "2,5 MG/ML", "50 MG", "1 G", "100 MCG", "4%")
        const spokenConcMatch = normSpoken.match(/\b(\d+(?:[.,]\d+)?)\s*(MG\/(?:\d+(?:[.,]\d+)?)?ML|G\/(?:\d+(?:[.,]\d+)?)?ML|MCG\/ML|UI\/ML|MG|MCG|UG|G|UI|%)\b/i);
        const spokenConcNorm = spokenConcMatch
            ? `${spokenConcMatch[1].replace('.', ',')} ${spokenConcMatch[2].toUpperCase()}`.replace(/\s+/g, ' ')
            : '';

        const drugOnlyText = normSpoken
            .replace(/\b(\d+(?:[.,]\d+)?\s*(?:MG|ML|G|UI|MCG|UG|%)(?:\/\d*(?:[.,]\d+)?ML)?|\d+(?:[.,]\d+)?|COMPRIMIDOS?|CPS?|COMP|GOTAS?|GTS?|AMPOLAS?|AMP|ML|MG|DE|PELA|PELO|A|E|NO|NA|TOMAR|VIA|ORAL|MANHA|TARDE|NOITE|CEDO|DIA|DORMIR|DEITAR|HORAS?|CADA|EM|VEZ(?:ES)?|AO|POR)\b/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const allMedsFlat = typeof window.App?.getAllMedsFlat === 'function' ? App.getAllMedsFlat() : [];
        if (allMedsFlat.length === 0 || !drugOnlyText) return null;

        const candidates = [];
        for (const med of allMedsFlat) {
            const medNorm = this.normalize(med);
            const baseName = medNorm.replace(/\s*\d+(?:[.,]\d+)?\s*(?:MG|ML|G|UI|MCG|%).*$/i, '').trim();
            if (!baseName) continue;

            // Proteção LASA: nunca aproximar pares de alto risco quando o texto falado bate com o outro fármaco
            if (this.isLasaRisk(drugOnlyText, baseName)) continue;

            let baseScore = 0;
            const exactRx = new RegExp(`(?:^|\\s)${baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`);
            if (drugOnlyText === baseName || exactRx.test(drugOnlyText)) {
                baseScore = 95 + Math.min(4, baseName.length / 10);
            } else {
                // Fuzzy estrito: distância máxima de 1 caractere em palavras >= 5 letras (nunca aproxima pares distintos)
                const spokenWords = drugOnlyText.split(' ').filter((w) => w.length >= 4);
                const baseWords = baseName.split(' ').filter((w) => w.length >= 4);
                if (baseWords.length > 0 && spokenWords.length > 0) {
                    let exactOrClose = 0;
                    for (const bw of baseWords) {
                        const hit = spokenWords.some((sw) => {
                            if (sw === bw) return true;
                            if (bw.length >= 6 && sw.length >= 6 && this.levenshtein(sw, bw) === 1) return true;
                            return false;
                        });
                        if (hit) exactOrClose++;
                    }
                    if (exactOrClose === baseWords.length) {
                        baseScore = 82;
                    }
                }
            }
            if (baseScore <= 0) continue;

            const medConcMatch = medNorm.match(/\b(\d+(?:[.,]\d+)?)\s*(MG\/(?:\d+(?:[.,]\d+)?)?ML|G\/(?:\d+(?:[.,]\d+)?)?ML|MCG\/ML|UI\/ML|MG|MCG|UG|G|UI|%)\b/i);
            const medConcNorm = medConcMatch
                ? `${medConcMatch[1].replace('.', ',')} ${medConcMatch[2].toUpperCase()}`.replace(/\s+/g, ' ')
                : '';

            const concExact = Boolean(spokenConcNorm && medConcNorm && medConcNorm === spokenConcNorm);
            candidates.push({ med, baseName, baseScore, concExact, medConcNorm });
        }

        if (candidates.length === 0) return null;

        // Prioriza maior pontuação de nome base e, entre apresentações do mesmo fármaco, exige match de concentração quando há múltiplas
        candidates.sort((a, b) => (b.concExact - a.concExact) || (b.baseScore - a.baseScore));
        const top = candidates[0];

        if (spokenConcNorm) {
            if (top.concExact) return { med: top.med, ambiguous: false, matchedConc: spokenConcNorm };
            // Médico ditou concentração que não existe no catálogo para esse fármaco -> não inventar outra concentração!
            return { med: null, ambiguous: true, reason: `Concentração "${spokenConcNorm}" não encontrada para ${top.baseName}.` };
        }

        // Sem concentração falada: só aceita automaticamente se houver apresentação única no catálogo
        const sameBase = candidates.filter((c) => c.baseName === top.baseName);
        if (sameBase.length > 1) {
            return {
                med: null,
                ambiguous: true,
                reason: `Dite também a concentração de ${top.baseName} (há ${sameBase.length} apresentações).`
            };
        }

        return { med: top.med, ambiguous: false, matchedConc: top.medConcNorm };
    },

    async process(transcript) {
        try {
            let text = String(transcript || '').toLowerCase() + " ";
            text = text.replace(/^(prescrever|prescreva|receita de|adicionar|colocar|passar|eu quero)\s+/i, '');

            let predictedType = "PILL";
            if (/\b(gota|gotas|ml|mililitro)\b/i.test(text)) predictedType = "LIQUID";
            if (/\b(ampola|ampolas|inje[çc][ãa]o|injet[áa]vel)\b/i.test(text)) predictedType = "INJECT";

            let normalizedText = text
                .replace(/miligramas?\s*(?:por|\/)\s*mililitros?/gi, 'MG/ML')
                .replace(/miligramas?/gi, 'MG')
                .replace(/microgramas?/gi, 'MCG')
                .replace(/mililitros?/gi, 'ML')
                .replace(/gramas?/gi, 'G')
                .replace(/\bmeio\b|\bmeia\b|\bmetade\b/gi, '0.5')
                .replace(/\buma?\b/gi, '1').replace(/\bduas?\b/gi, '2')
                .replace(/\bdois\b/gi, '2').replace(/\btr[êe]s\b/gi, '3')
                .replace(/\bquatro\b/gi, '4').replace(/\bcinco\b/gi, '5')
                .replace(/\bseis\b/gi, '6').replace(/\bsete\b/gi, '7')
                .replace(/\boito\b/gi, '8').replace(/\bnove\b/gi, '9')
                .replace(/\bdez\b/gi, '10').replace(/\bonze\b/gi, '11')
                .replace(/\bdoze\b/gi, '12').replace(/\bquinze\b/gi, '15')
                .replace(/\bvinte\b/gi, '20').replace(/\btrinta\b/gi, '30')
                .replace(/\bquarenta\b/gi, '40').replace(/\bcinquenta\b/gi, '50')
                .replace(/\bcem\b/gi, '100')
                .replace(/\s+v[íi]rgula\s+/gi, ',')
                .toUpperCase().trim();

            normalizedText = normalizedText
                .replace(/(\d+(?:[.,]\d+)?)\s*(MG\/ML|MG|MCG|ML|G)\b/gi, '$1 $2');

            if (typeof window.App?.expandMedName === 'function') {
                normalizedText = App.expandMedName(normalizedText);
            }

            const matchRes = this.findBestMedMatch(normalizedText);
            if (!matchRes || !matchRes.med) {
                const msg = matchRes?.reason || "Medicação não reconhecida com segurança. Dite o nome e a concentração.";
                if (window.App?.showNotification) App.showNotification(`⚠️ Voz: ${msg}`, "warning");
                return;
            }

            const bestMed = matchRes.med;
            const finalType = typeof App.getMedType === 'function' ? App.getMedType(bestMed) : predictedType;

            // Remove APENAS o prefixo (nome do fármaco + concentração) da frase, preservando números de dose idênticos à concentração!
            const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            let remainingText = this.normalize(normalizedText);
            const concSpanRe = /\b\d+(?:[.,]\d+)?\s*(?:MG\/(?:\d+(?:[.,]\d+)?)?ML|G\/(?:\d+(?:[.,]\d+)?)?ML|MCG\/ML|UI\/ML|MG|MCG|UG|G|UI|%)\b/i;
            const concIdxMatch = remainingText.match(concSpanRe);
            if (concIdxMatch) {
                remainingText = remainingText.slice(concIdxMatch.index + concIdxMatch[0].length).trim();
            } else {
                const baseTokens = this.normalize(bestMed)
                    .replace(/\s*\d+(?:[.,]\d+)?\s*(?:MG|ML|G|UI|MCG|%).*$/i, '')
                    .split(/\s+/)
                    .filter((tok) => tok.length >= 3);
                for (const tok of baseTokens) {
                    remainingText = remainingText.replace(new RegExp(`\\b${escapeRegExp(tok)}\\b`, 'i'), '').trim();
                }
            }

            // Extrai unidade explícita se ditada
            let explicitUnit = null;
            if (/\b(GOTAS?|GTS?)\b/i.test(remainingText)) explicitUnit = 'gota';
            else if (/\bML\b/i.test(remainingText)) explicitUnit = 'ml';
            else if (/\b(AMPOLAS?|AMP)\b/i.test(remainingText)) explicitUnit = 'ampola';
            else if (/\b(COMPRIMIDOS?|COMP|CPS?)\b/i.test(remainingText)) explicitUnit = 'comprimido';

            let m = 0, t = 0, n = 0;
            let freqHours = null;
            let intervalDays = null;

            const is6 = /\b(?:6\s*\/?\s*6|6\s+EM\s+6|A\s+CADA\s+6)\s*H(?:ORAS?)?\b/i.test(remainingText);
            const is8 = /\b(?:8\s*\/?\s*8|8\s+EM\s+8|A\s+CADA\s+8)\s*H(?:ORAS?)?\b/i.test(remainingText);
            const is12 = /\b(?:12\s*\/?\s*12|12\s+EM\s+12|A\s+CADA\s+12)\s*H(?:ORAS?)?\b/i.test(remainingText);
            const is24 = /\b(?:24\s*\/?\s*24|24\s+EM\s+24|A\s+CADA\s+24)\s*H(?:ORAS?)?\b/i.test(remainingText);

            // Extrai a quantidade de dose ANTES do marcador de intervalo (jamais confundir o "8" de "8/8h" com 8 comprimidos!)
            const doseBeforeInterval = remainingText.match(/^[^\d]*(\d+(?:[.,]\d+)?)\s*(?:COMPRIMIDOS?|COMP|CPS?|GOTAS?|GTS?|AMPOLAS?|AMP|ML)?\s*(?:(?:A\s+CADA|DE)\s+)?(?:\d+\s*\/\s*\d+|\d+\s+EM\s+\d+|\d+\s*H)/i);
            const firstStandaloneNum = remainingText.replace(/\b(?:6|8|12|24)\s*(?:\/\s*(?:6|8|12|24)|EM\s*(?:6|8|12|24)|H(?:ORAS?)?)\b/gi, '').match(/\b(\d+(?:[.,]\d+)?)\b/);
            const globalQty = doseBeforeInterval
                ? parseFloat(doseBeforeInterval[1].replace(',', '.'))
                : (firstStandaloneNum ? parseFloat(firstStandaloneNum[1].replace(',', '.')) : 1);

            if (finalType === "INJECT") {
                const daysMatch = remainingText.match(/\b(?:A\s+CADA|CADA|DE)\s+(\d+)\s*DIAS?\b/i) || remainingText.match(/\b(15|20|21|28|30)\s*DIAS?\b/i);
                intervalDays = daysMatch ? parseInt(daysMatch[1], 10) : 30;
                m = globalQty > 0 ? globalQty : 1;
                t = intervalDays;
            } else if (is6) {
                m = globalQty; freqHours = 6;
            } else if (is8) {
                m = globalQty; t = globalQty; n = globalQty;
            } else if (is12) {
                m = globalQty; n = globalQty;
            } else if (is24) {
                m = globalQty; freqHours = 24;
            } else {
                const findQtyForShift = (shiftPatternStr) => {
                    const regexBefore = new RegExp(`\\b(\\d+(?:[.,]\\d+)?)\\b\\s*(?:COMPRIMIDOS?|COMP|CPS?|GOTAS?|GTS?|AMPOLAS?|ML|DE|PELA|PELO|A|E|NO|NA|\\s)*(?:${shiftPatternStr})`, 'i');
                    const matchBefore = remainingText.match(regexBefore);
                    if (matchBefore) return parseFloat(matchBefore[1].replace(',', '.'));

                    const regexAfter = new RegExp(`(?:${shiftPatternStr})\\s*(?:COMPRIMIDOS?|COMP|CPS?|GOTAS?|GTS?|AMPOLAS?|ML|DE|PELA|PELO|A|E|NO|NA|TOMAR|\\s)*\\b(\\d+(?:[.,]\\d+)?)\\b`, 'i');
                    const matchAfter = remainingText.match(regexAfter);
                    if (matchAfter) return parseFloat(matchAfter[1].replace(',', '.'));

                    if (new RegExp(`\\b(?:${shiftPatternStr})\\b`, 'i').test(remainingText)) return globalQty;
                    return 0;
                };

                m = findQtyForShift("MANHA|CEDO|JEJUM");
                t = findQtyForShift("TARDE|ALMOCO");
                n = findQtyForShift("NOITE|DORMIR|DEITAR");

                if (m === 0 && t === 0 && n === 0) {
                    m = globalQty > 0 ? globalQty : 1;
                }
            }

            const effectiveType = explicitUnit === 'gota' ? 'GTS' : (explicitUnit === 'ml' ? 'ML' : finalType);
            const rawData = {
                qty: 0,
                m,
                t,
                n,
                freq: freqHours || undefined,
                intervalDays: intervalDays || undefined,
                unit: explicitUnit || undefined,
                type: effectiveType
            };

            // Segurança Clínica Obrigatória: passa pelo motor canônico App.checkOverdose antes de inserir na receita!
            if (typeof window.App?.checkOverdose === 'function') {
                const isSafe = await App.checkOverdose(bestMed, rawData.m, rawData.t, rawData.n, effectiveType, rawData);
                if (!isSafe) return;
            }

            if (typeof window.App?.calcPoso === 'function') {
                const poso = App.calcPoso(rawData.m, rawData.t, rawData.n, bestMed, effectiveType, {
                    freq: freqHours || undefined,
                    intervalDays: intervalDays || undefined,
                    unit: explicitUnit || undefined
                });
                App.addItem(bestMed, poso, "Uso contínuo", rawData);
                App.render();
                if (App.showNotification) App.showNotification(`🎙️ Adicionado via voz: ${bestMed}`, "success");
            }
        } catch (err) {
            console.error("Erro ao processar voz:", err);
            if (window.App?.showNotification) App.showNotification("Não foi possível interpretar o comando de voz.", "error");
        }
    }
};
