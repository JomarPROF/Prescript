/* Prescript Visual · Modelo de leitura. Nenhuma dose é derivada do nome, da
   concentração, de quantidades dispensadas ou de campos antigos do editor. */
(function (root) {
  'use strict';
  const moments = [
    ['Manhã', 'Ao acordar', 'Café da manhã', 'Meio da manhã'],
    ['Tarde', 'Almoço', 'Durante a tarde'],
    ['Noite', 'Jantar', 'Antes de dormir']
  ];
  const formats = {
    illustrated: 'Ilustrado', simple: 'Simplificado', large: 'Letras grandes',
    icons: 'Leitura visual', family: 'Cuidador', home: 'Residência terapêutica'
  };
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  const units = {comprimido:'pill',comp:'pill',cp:'pill',capsula:'capsule',gota:'drop',ml:'ml',jato:'spray',sache:'sachet',adesivo:'patch'};
  const frac = {'meio':.5,'meia':.5,'1/2':.5,'1/4':.25,'3/4':.75,'½':.5,'¼':.25,'¾':.75};
  function dose(value, unit) {
    unit = unit.replace(/\.$/,'').replace(/s$/,'');
    const kind = units[unit];
    const [whole,part] = value.split(' e ');
    if (!kind || (part && (!/^\d+$/.test(whole) || !frac[part]))) return;
    const n = (frac[whole] || Number(whole.replace(',','.'))) + (part ? frac[part] : 0);
    if (!(n > 0 && n < 10000) || (kind !== 'ml' && !Number.isInteger(kind==='pill' ? n*4 : n))) return;
    const label = kind==='ml'?'mL':({pill:'comprimido',capsule:'cápsula',drop:'gota',spray:'jato',sachet:'sachê',patch:'adesivo'})[kind]+(n>1?'s':'');
    const f = ['','¼','½','¾'][n*4%4];
    const quantity = kind==='pill' && f ? (n>1?Math.floor(n)+' e ':'') + f : String(n).replace('.',',');
    return {kind, n, label:quantity+' '+label};
  }
  const measure = /^(?:(?:tomar|administrar|usar|aplicar|ingerir) )?(?:por via (?:oral|sublingual|inalatoria) )?((?:\d+ e )?(?:1\/2|1\/4|3\/4|meio|meia|½|¼|¾|\d{1,4}(?:[.,]\d{1,4})?))\s*(comprimidos?|comp\.?|cp|capsulas?|gotas?|ml|jatos?|saches?|adesivos?) +/;
  const period = /^(pela manha|de manha|na manha|ao acordar|no cafe da manha|no meio da manha|pela tarde|a tarde|de tarde|no almoco|a noite|de noite|no jantar|antes de dormir|ao deitar|as? (?:[01]?\d|2[0-3])(?:h(?:[0-5]\d)?|:[0-5]\d)|as? 24h)(?=$|, | e )/;
  const periodIndex = t => /manha|acordar/.test(t)?0:/tarde|almoco/.test(t)?1:2;
  const fixed = { 'ao acordar':1,'no cafe da manha':2,'no meio da manha':3,'no almoco':1,'no jantar':1,'antes de dormir':2,'ao deitar':2 };
  function minutes(s) {
    return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s) ? +s.slice(0,2)*60 + +s.slice(3) : null;
  }
  const clock = m => String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  // calcPoso compacta 1-0-1 e 1-1-1. Só recuperar os períodos quando
  // todos os campos conferem com a dose e a frequência do texto atual.
  function recordedPeriods(data,hours,d) {
    if(!data || data.isCustomPoso || data.customPoso || data.q4 || data.freq ||
      /^(CUSTOM|CUSTOM_POSO|INJECT|SOS|CONDUTA)$/i.test(data.type))return;
    const periods=hours===12?[0,2]:hours===8?[0,1,2]:null;
    if(!periods)return;
    const valid=[data.m,data.t,data.n].every((raw,i)=>{
      const value=String(raw??'').trim().replace(',','.');
      return (value==='' || /^\d+(?:\.\d+)?$/.test(value)) &&
        Number(value)===(periods.includes(i)?d.n:0);
    });
    if(valid)return periods;
  }
  function parseItemSchedule(item, index=0) {
    const med = item.med || '', text = item.text ?? item.poso ?? '', usage = item.usage || '';
    const base = {med, text, usage, index, slots:[], tag:'Conferir orientação',special:true};
    const s = normalize(text).replace(/^uso\s*:\s*/,'').replace(/\.$/,'').trim();
    const flags = normalize([med,usage,text].join(' '));
    const prn = item.sos || /\b(s\.?o\.?s|prn|se necessar\w*|se precisar|em caso de|se houver|quando sentir|se dor|se agita\w*|se apm|a criterio)\b/.test(flags);
    const injection = /\b(intramuscular|im|ev|iv|sc|subcutanea|intravenosa|injetavel|ampolas?|depot|decanoato|inj|seringa|aplicacao)\b/.test(flags) || item.inject;
    if (prn || injection) return {...base,tag:prn?'Se necessário':'Aplicação',prn,injection};
    if (/\b(semanal|semanas?|desmame|alternad\w*|suspender|se preciso|aumentar|reduzir|substituir|ou|exceto|conduta|uma vez|mensal|conforme|unica)\b/.test(flags)) return base;
    // Só aceita gramática integral. Texto livre, titulação e exceções ficam literais.
    let rest = s.replace(/,? por (?:durante )?[1-9]\d* dias?$/,'');
    const duration = s.slice(rest.length).replace(/^,? /,'').replace('por durante ','por ');
    const slots = [];
    while (rest) {
      const m = rest.match(measure);
      if (!m) return base;
      const d = dose(m[1],m[2]);
      if (!d || (slots.length && slots[0].kind !== d.kind)) return base;
      rest = rest.slice(m[0].length);
      const hours = rest.match(/^(?:a cada )?(\d{1,2})(?:\s*\/\s*\1)?\s*(?:h|horas?)$/) || rest.match(/^de (\d{1,2}) em \1 (?:h|horas?)$/);
      if (hours && !slots.length && [4,6,8,12,24].includes(+hours[1]) && /^(a cada |de |\d+\s*\/)/.test(rest)) {
        const interval=+hours[1];
        return {...base,tag:'Intervalo fixo',special:false,duration,interval,slots:[d],
          recorded:recordedPeriods(item.data,interval,d)};
      }
      const when = rest.match(period)?.[0];
      if (!when) return base;
      const t = when.match(/^as? (\d+)(?:h|:)(\d*)$/);
      if (t) slots.push({...d,time:clock(+t[1]*60+Number(t[2])),midnight:+t[1]===24});
      else slots.push({...d,period:periodIndex(when),fixed:fixed[when] || 0});
      rest = rest.slice(when.length);
      if (rest && !/^(, | e )/.test(rest)) return base;
      if (rest && !(rest=rest.slice(rest.startsWith(',')?2:3))) return base;
    }
    if (!slots.length || new Set(slots.map(x=>x.time||x.period)).size!==slots.length ||
      slots.some(x=>x.time) && slots.some(x=>!x.time)) return base;
    return {...base,slots,duration,tag:slots[0].time?'Hora prescrita':'Rotina',special:false};
  }
  function resolve(row, cfg) {
    if (row.special) return [];
    if (row.interval) {
      const start=minutes(cfg.start);
      if (start===null) return [];
      return Array.from({length:24/row.interval},(_,i)=>{
        const total=start+i*row.interval*60;
        return {...row.slots[0],time:clock(total),next:total>=1440};
      });
    }
    return row.slots.map((d,i)=>{
      if (d.time) return {...d,next:d.midnight};
      const target = cfg.at[i];
      return {...d,time:target.time,moment:moments[d.period][d.fixed || target.moment]};
    });
  }
  function issue(row,cfg) {
    if (!row.med || !row.text || !normalize(row.text).replace(/^uso\s*:\s*/,'').trim()) return 'Complete o nome e a posologia na receita.';
    if (row.interval && minutes(cfg.start)===null) return 'Informe a hora de início do ciclo de 24 horas.';
    for (const d of resolve(row,cfg)) {
      if (!d.time || d.period==null) continue;
      const value=minutes(d.time);
      if (value===null || value<[0,720,1080][d.period] || value>=[720,1080,1440][d.period]) return 'Confira a hora e o período da receita.';
    }
    return '';
  }
  // A versão de bolso não define horários nem substitui instruções especiais.
  function quickEntry(row) {
    const usage = row.usage.trim();
    const original = row.text.replace(/^uso\s*:\s*/i,'').trim();
    const literal = row.special || /\b(?:sublingual|inalat[oó]ria|aplicar|administrar|adesivos?|jatos?)\b/i.test(original)
      || /\b(?:SL|IV|IM|SC|tópico|inalatório|colírio)\b/i.test(row.med);
    const notes=[];
    if(literal) notes.push(original);
    else if(row.duration) notes.push(row.duration);
    // Quantidade da embalagem não é quantidade por tomada.
    const pack = normalize(usage).replace(/\(s\)/g,'s');
    const packaging = /^\d+\s*(?:caixas?|cxs?\.?|frascos?(?:-ampolas?| conta-gotas)?|ampolas?|comprimidos?|capsulas?|bisnagas?|tubos?|saches?|envelopes?|cartelas?|sprays?|canetas?|seringas? preenchidas?|adesivos?|potes?|pacotes?|unidades?|embalagem|embalagens)$/.test(pack);
    if(usage && !packaging && !/^(?:uso )?continuo\.?$/.test(pack)) notes.push(usage);
    const doses=literal?[]:row.slots.map(slot=>{
      const label=slot.label.replace(/^([1-9]) /,'0$1 ');
      if(row.interval)return {slot,label,when:'A cada '+row.interval+' horas',symbol:'clock'};
      if(slot.time)return {slot,label,when:slot.midnight?'24h':slot.time,symbol:'clock'};
      const when=slot.fixed?moments[slot.period][slot.fixed]:['De manhã','À tarde','À noite'][slot.period];
      return {slot,label,when,symbol:['morning','afternoon','night'][slot.period]};
    });
    return {med:row.med,doses,notes,literal};
  }
  // O intervalo sozinho não identifica os turnos. A grade usa apenas os
  // períodos registrados ou um horário de início informado pelo usuário.
  function periodGrid(row,start='') {
    let entry=quickEntry(row);
    let pendingInterval=!!row.interval && !entry.literal;
    if(pendingInterval) {
      const timed=minutes(start)!==null;
      const slots=timed ? resolve(row,{start}) :
        row.recorded?.map(period=>({...row.slots[0],period}));
      if(slots) {
        entry=quickEntry({...row,interval:null,slots});
        entry.notes.unshift(row.interval+' h entre doses');
        if(timed && slots.some(s=>s.next))entry.notes.push('Início às '+start);
        pendingInterval=false;
      }
    }
    const periods=[[],[],[]];
    if(!entry.literal && !pendingInterval) {
      for(const dose of entry.doses) {
        const {slot,when}=dose;
        const minute=minutes(slot.time);
        const column=slot.period ?? (minute<360 || minute>=1080 ? 2 : minute<720 ? 0 : 1);
        const detail=slot.time && minute<360 && minute!==0 ? when+' (madrugada)'
          : slot.time || slot.fixed ? when : '';
        periods[column].push({...dose,detail});
      }
    }
    return {...entry,periods,pendingInterval};
  }
  const api={moments,formats,parseItemSchedule,resolve,issue,minutes,quickEntry,periodGrid};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else root.PrescriptPlan=api;
})(globalThis);
