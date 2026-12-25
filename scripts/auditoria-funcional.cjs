// Auditoria funcional Prescript e51ed69. Executar na raiz com node scripts/auditoria-funcional.cjs
// Nenhum dado clínico, rede, gravação em banco ou impressão. Falhas geram código 1.
// Os testes recortam as funções do código legado. Não simulam a inicialização nem o CSS do navegador.
'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
process.env.TZ = 'America/Bahia';
const src = file => fs.readFileSync(path.join(__dirname, '../src/scripts', file + '.js'), 'utf8').replace(/\r\n/g, '\n');
// Recorte resiliente por marcadores de código (evita quebra quando linhas mudam após correções).
// Um erro de carregamento deve interromper a bateria, nunca contar como aprovação.
const sliceBetween = (file, startMarker, endMarker, includeEnd = false) => {
  const text = src(file);
  const startIdx = text.indexOf(startMarker);
  if (startIdx < 0) throw new Error(`Marcador inicial ausente em ${file}: ${startMarker}`);
  const endIdx = text.indexOf(endMarker, startIdx + startMarker.length);
  if (endIdx < 0) throw new Error(`Marcador final ausente em ${file}: ${endMarker}`);
  return text.slice(startIdx, includeEnd ? endIdx + endMarker.length : endIdx);
};
const plan = require('../src/scripts/visual-plan');
const memory = new Map();
const noop = () => {};
const ctx = vm.createContext({
  Date, Intl, Event, crypto, console, navigator: { onLine: false },
  window: {addEventListener:noop}, document:{ addEventListener:noop, getElementById:()=>null },
  localStorage: { getItem:k=>memory.get(k)??null, setItem:(k,v)=>memory.set(k,v), removeItem:k=>memory.delete(k) },
  setTimeout:noop, clearTimeout:noop, setInterval:noop, clearInterval:noop,
  rxMeasureScale:()=>1, RX_MIN_SCALE:0.6
});
const run = s => vm.runInContext(s,ctx);
run(src('agenda-core'));
run(src('notificacao-b-card'));
const W=ctx.window, A=W.PrescriptAgenda.core;
const app=ctx.App=W.App=run('({'+sliceBetween('script','getMedType(medName) {','expandMedName(name) {')+sliceBetween('script','calcPoso(m, t, n,','// =========================================================================\n    // 🧠 TELA DE ALERTA DE SUPERDOSAGEM')+'})');
run('(function(){\n'+sliceBetween('script','// 1. MOTOR CANÔNICO UNIFICADO DE SALVAMENTO','App.handleSave._isCanonicalSave = true;',true)+'\n})();');
run(sliceBetween('script','App.validateLoteLine = function(line) {','// 4. PINTOR EM TEMPO REAL'));
const renderPage=run(sliceBetween('script','const rxBuildPrescriptionPages = function','// 💎 ESTÉTICA CLEAN DO LME (6 MESES)')+'\nmasterPrescription');
const monthly=run(sliceBetween('lme-studio','function calcDefaultMonthlyQty(item) {','function formatDoseNum(')+'\ncalcDefaultMonthlyQty');
run(sliceBetween('internamento-pro','function formatDoseNum(val) {','function getWardGroupRank('));
const cases=[], groups={};
function check(group,ok,why,observed=''){
  groups[group]??={total:0,failed:0};
  groups[group].total++;
  if(!ok){ groups[group].failed++;cases.push({group,why,observed}); }
}
function render(items,limit,index=0){
  let html='';
  memory.set('cerebrum_meds_limit',String(limit));
  Object.assign(app,{items,config:{title:'QA Unidade'},DOM:{patientInput:{value:'QA'},outputContainer:{insertAdjacentHTML:(p,h)=>html+=h}},currentPage:index});
  renderPage.call(app,index,Math.ceil(items.length/limit),true);
  return html;
}
// Chamada ao salvamento com o texto bruto, como no fluxo observado em produção.
// Não se assume que o gancho tardio de normalização esteja sempre ativo.
async function batch(value){
  const alerts=[];
  Object.assign(app,{DOM:{patientInput:{value:'QA'},packType:{value:'Uso contínuo'},modeFast:{checked:true},fastInput:{value,dispatchEvent:noop}},editingIndex:-1,items:[],
    addItem(med,poso,usage,data){this.items.push({med,poso,usage,data})}, resetInputs:noop,render:noop,showNotification(m,t){alerts.push([t,m])}});
  await app.handleSave();
  return {items:app.items,alerts};
}
async function audit(){
  // Compara os três turnos numéricos com o resultado que o guia recupera do texto.
  for(const [type,vals] of [['PILL',[0,.25,.5,.75,1,1.5,2]],['LIQUID',[0,1,2,5]],['ML',[0,1,2,5]]]){
    for(const m of vals)for(const t of vals)for(const n of vals){
      if(!(m+t+n))continue;
      const poso=app.calcPoso(m,t,n,'QA',type);
      const row=plan.parseItemSchedule({med:'QA',text:poso,data:{m,t,n,type}});
      const out=plan.periodGrid(row).periods.map(arr=>arr.reduce((a,b)=>a+b.slot.n,0));
      check('Guia '+type, String(out)===String([m,t,n]),[m,t,n],{poso,out});
    }
  }
  for(let hour=0;hour<24;hour++){
    const row=plan.parseItemSchedule({text:'01 comprimido às '+hour+'h'});
    const time=String(hour).padStart(2,'0')+':00';
    check('Horários',plan.periodGrid(row).periods.flat()[0]?.slot.time===time,time);
    for(const gap of [4,6,8,12,24]){
      const r=plan.parseItemSchedule({text:'01 comprimido a cada '+gap+' horas'});
      const times=plan.resolve(r,{start:time});
      check('Intervalos',times.length===24/gap && times.every((s,i)=>plan.minutes(s.time)===(hour+i*gap)%24*60),[time,gap]);
    }
  }
  for(let limit=1;limit<=8;limit++)for(let count=1;count<=24;count++){
    const items=Array.from({length:count},(_,i)=>({med:'SINTETICO'+i+'X',poso:'QA',usage:'QA'}));
    let pass=true;
    for(let i=0;i<Math.ceil(count/limit);i++){
      const html=render(items,limit,i);
      const chunk=items.slice(i*limit,(i+1)*limit);
      const got=html.match(/SINTETICO\d+X/g)||[];
      pass &&= String(got)===String(Array(4).fill(chunk.map(x=>x.med)).flat());
      if(chunk.length<=5)pass &&=html.includes('padding:30px 38px');
    }
    check('Folhas',pass,[limit,count]);
  }
  for(const via of ['IM','SC','IV','EV','INTRAMUSCULAR','SUBCUTÂNEA','INTRAVENOSA','']){
    const input='TESTEQA 1 AMPOLA '+via+' A CADA 30 DIAS';
    const r=(await batch(input)).items[0];
    check('Injetáveis',!r||/ampola a cada 30 dias/i.test(r.poso),input,r?.poso);
  }
  for(const unit of ['ML','FRASCO']){
    const input='QA 5MG 1 '+unit+' A CADA 15 DIAS', r=(await batch(input)).items[0];
    check('Unidades',!r||r.poso.toUpperCase().includes(' '+unit+' '),input,r?.poso);
  }
  for(const x of ['0.25','0,25','0.5','0,5','0.75','0,75','1,5','1.5','1/2','1/4','3/4']){
    const input='QA 5MG '+x+'-0-0', r=(await batch(input)).items[0];
    const expected=x.includes('/')?Number(x[0])/Number(x[2]):Number(x.replace(',','.'));
    check('Decimais e frações',!r||(r.data.m===expected&&r.data.t===0&&r.data.n===0),input,r?.poso);
  }
  for(const input of ['QA 5MG 1 CP 8/12H','QA 5MG 0-0-0','QA 5MG 1 CP 0/0H']){
    const r=await batch(input);
    check('Entradas inconsistentes',!r.items.length,input,r.items[0]?.poso);
  }
  for(const input of ['QA 5MG 01-00-01 SOS','QA 5MG 01-00-01 SE NECESSÁRIO','QA 5MG 01-00-01 S/N']){
    const r=(await batch(input)).items[0];
    check('Condições',!r||/SOS|SE NECESSÁRIO|S\/N/i.test(r.poso),input,r?.poso);
  }
  const alt=await batch('FICTALFA 5MG OU FICTBETA 5MG 01-00-01');
  check('Alternativas',!alt.items.length||/\bOU\b/i.test(render(alt.items,5)),'OU na folha');
  const invalid=await batch('INCOMPLETO');
  check('Feedback',!invalid.alerts.some(a=>a[0]==='success'&&!invalid.items.length),'Sucesso sem item',invalid.alerts);
  const p1=(await batch('QA 5MG 1 CP 8/8H')).items[0], p2=(await batch('QA 5MG 1-1-1')).items[0];
  check('Equivalência',p1.poso===p2.poso,'Mesmo texto', [p1.poso,p2.poso]);
  for(const fn of [W.calcularQuantidadeReceitaAzul,W.calcularQuantidadeReceitaAmarela,monthly]){
    check('Equivalência',fn(p1)===fn(p2),fn.name,[fn(p1),fn(p2)]);
  }
  const four=(await batch('QA 5MG 1-1-1-1')).items[0];
  check('LME',monthly(four)===120,'Soma de quatro campos x 30',monthly(four));
  check('Internamento',ctx.getAutoHoursForItem(four).length===4||ctx.getAutoHoursForItem(four).length===0,'Quatro horários ou revisão',ctx.getAutoHoursForItem(four));
  for(const type of ['SOS','CONDUTA'])check('Internamento',ctx.getAutoHoursForItem({data:{type,m:1}}).length===0,'Sem agendamento '+type);
  check('Internamento',String(ctx.getAutoHoursForItem(p2))==='08,14,20','Três turnos');
  const event={titulo:'QA',inicio:'2026-12-01T10:00',fim:'2026-12-01T11:00',notas:'NOTA QA',lembretes:[{minutosAntes:15}]};
  const e=A.addEvent(event), ok=(v,k,o)=>check('Agenda',v,k,o);
  ok(A.getEvent(e.id)?.titulo==='QA','Inclusão');
  ok(A.conflitos('2026-12-01T10:30','2026-12-01T11:30').length===1,'Conflito');
  ok(!A.conflitos('2026-12-01T11:00','2026-12-01T12:00').length,'Eventos contíguos');
  A.updateEvent(e.id,{titulo:'QA atualizado',favorito:true});
  ok(A.favoritos().some(x=>x.titulo==='QA atualizado'),'Alteração e favorito');
  const dup=A.duplicateEvent(e.id);ok(dup.id!==e.id,'Duplicação');
  A.deleteEvent(dup.id);ok(!A.getEvent(dup.id),'Exclusão');
  A.undo();ok(!!A.getEvent(dup.id),'Desfazer');A.redo();ok(!A.getEvent(dup.id),'Refazer');
  A.saveDraft(event);ok(A.loadDraft()?.titulo==='QA','Rascunho');A.clearDraft();ok(!A.loadDraft(),'Limpar rascunho');
  A.saveDraft({...event,savedAt:1});ok(!A.loadDraft(),'Expiração de rascunho');
  const natural=A.parseNatural('amanhã às 14h',new Date(2026,11,31));
  ok(natural.data==='2027-01-01'&&natural.hora==='14:00','Virada do ano');
  const expand=(ev,start='2026-12-01',end='2026-12-14')=>A.expand(ev,A.parseYmd(start),A.parseYmd(end));
  const series=A.addEvent({...event,recorrencia:{freq:'diaria',quantidade:8,excecoes:['2026-12-03']}});
  ok(expand(series).length===7,'Diária com exceção');
  const weekly=A.novoEvento({...event,recorrencia:{freq:'semanal',diasSemana:[2,4]}});
  ok(expand(weekly).length===4,'Semanal com dois dias');
  const monthlyEvent=A.novoEvento({...event,recorrencia:{freq:'mensal'}});
  ok(expand(monthlyEvent,'2026-12-01','2027-03-01').length===3,'Mensal');
  const imported=A.importICS(A.exportICS([series],false))[0];
  check('Agenda ICS',imported.notas.includes('NOTA QA'),'Notas no ciclo exportar/importar',imported.notas);
  check('Agenda ICS',imported.lembretes.length===1,'Lembrete no ciclo',imported.lembretes);
  check('Agenda ICS',expand(imported).length===7,'Exceções no ciclo',expand(imported).length);
  const utc=A.importICS('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261215T130000Z\r\nDTEND:20261215T140000Z\r\nEND:VEVENT\r\nEND:VCALENDAR')[0];
  check('Agenda ICS',utc.inicio==='2026-12-15T10:00','UTC para America/Bahia',utc.inicio);
  const changing=A.addEvent({...event,recorrencia:{freq:'diaria',intervalo:1}});
  A.moveEventToDate(expand(changing)[0],'2026-12-10','este');
  const full=expand(A.getEvent(changing.id)).filter(o=>A.ymd(o.start)==='2026-12-10');
  const one=expand(A.getEvent(changing.id),'2026-12-10','2026-12-11');
  check('Agenda recorrente',one.length===full.length&&full.length===2,'Mesma data em visões diferentes',[full.length,one.length]);
  // Módulos periféricos com o mesmo formato de objetos usado pelo aplicativo.
  ctx.global=W;
  const rt=run(sliceBetween('residencia-terapeutica','function fmtDosePill(v) {','function highlightMatch(')+'\nbuildPosologyText');
  for(const med of ['QA GOTAS','QA INJETÁVEL','QA SOLUÇÃO']){
    const result=rt(med,{seNecessario:true},'');
    check('Residências',!/comprimido/i.test(result),med+' SOS sem quantidade',result);
  }
  const free=rt('QA',{textoLivre:'TEXTO QA'},'OBSERVACAO QA');
  check('Residências',free.includes('OBSERVACAO QA'),'Observação separada no texto resultante',free);
  check('Residências',/noite/.test(rt('QA',{noite:1},'')),'Rotina noturna');
  const custom=run('(()=>{ const ICO={};'+sliceBetween('custom-meds-studio','const FORMS = [','const PACK_OPTIONS = [')+sliceBetween('custom-meds-studio','function norm(str) {','/** Capitalização')+sliceBetween('custom-meds-studio','function getFormMeta(','/** Resumo por extenso')+'\nreturn {buildPrescriptionPoso,FORMS}})()');
  for(const form of custom.FORMS){
    for(const mode of ['mtn','interval','sos','custom']){
      const out=custom.buildPrescriptionPoso({formKey:form.key,usageMode:mode,m:1,dose:1,intervalValue:12,customText:'FICTICIO',obs:'NOTA QA'});
      const target={mtn:'pela manhã',interval:'12/12',sos:'se necessário',custom:'FICTICIO'}[mode];
      check('Minhas medicações',out.includes(target)&&out.includes('NOTA QA')&&(mode==='custom'||out.includes(form.unitSing)),[form.key,mode],out);
    }
  }
  const catalog=run(sliceBetween('lote-pro','function normalizeCatalogMedName(','// ──────────────────────────────────────────────────────────────────────────\n    // 2. PARSER FLEXÍVEL')+'\ngetAllCatalogMeds');
  app.config={customMeds:[{name:'TESTE QA',type:'PILL'}]};
  try{check('Catálogo Lote',catalog().includes('TESTE QA'),'Medicação pessoal no catálogo')}
  catch(err){check('Catálogo Lote',false,'Medicação pessoal no catálogo',err.message)}
  app.config={};
  const parse=run(sliceBetween('prontuario-panel','function normalizeText(','function getInitials(')+sliceBetween('prontuario-panel','function makeValidLocalDate(','function formatShortDate(')+'\nparseRecordDate');
  check('Prontuário',ctx.normalizeText('  USUÁRIO QA ')==='usuario qa','Normalização');
  check('Prontuário',A.ymd(parse('29/02/2024'))==='2024-02-29','Ano bissexto');
  check('Prontuário',!parse('sem data'),'Não reconhecida');
  const badDate=parse('31/02/2026');
  check('Prontuário',!badDate,'Data impossível',badDate?A.ymd(badDate):null);
  check('Prontuário',A.ymd(parse('25/12/2026','2026-12-25'))==='2026-12-25','ISO sem hora em UTC-3',A.ymd(parse('25/12/2026','2026-12-25')));
  // Hardware e interface de impressão substituídos por contadores.
  const printHub=run('({'+sliceBetween('script','executePrintAction() {','executeHtmlExport() {')+'})');
  for(const selection of [[],[0],[1],[0,1]]){
    let calls=0,confirm=0,atPrint=[];
    const pages=[false,true].map(guide=>{const classes=new Set(guide?['vsg-a4-page']:[]);return {classList:classes,removeAttribute:noop,setAttribute:noop}});
    for(const p of pages){p.classList.contains=p.classList.has;p.classList.remove=p.classList.delete}
    ctx.document.getElementById=()=>({querySelectorAll:()=>pages});
    ctx.setTimeout=fn=>fn();
    W.print=()=>{calls++;atPrint=pages.flatMap((p,i)=>p.classList.has('skip-print-page')?[]:[i])};
    printHub.executePrintAction.call({printHubSelectedPages:new Set(selection),closePrintHub:noop,showAfterPrintModal:()=>confirm++});
    check('Impressão simulada',calls===Number(!!selection.length)&&String(selection)===String(atPrint)&&confirm===Number(selection.includes(0))&&pages.every(p=>!p.classList.has('skip-print-page')),selection,[calls,confirm,atPrint]);
  }
  ctx.setTimeout=noop;
  ctx.document.getElementById=()=>null;
  const writes=[];
  W.PrescriptRealtimeSync={isCloudActive:()=>true,isNetworkOnline:()=>true,assertOnlineForWrite:()=>({ok:true}),saveAgendaEvent:ev=>writes.push(ev.id),archiveAgendaEvent:id=>writes.push(id)};
  const cloud=A.addEvent(event);
  check('Sincronização simulada',writes.includes(cloud.id),'Criação despachada');
  const snap=JSON.parse(JSON.stringify(A.state.events));
  writes.length=0;
  A.undo();
  check('Sincronização simulada',!A.getEvent(cloud.id),'Desfazer local');
  check('Sincronização simulada',writes.includes(cloud.id),'Desfazer despachado à camada incremental',writes.length);
  A.applyRemoteEvents(snap);
  check('Sincronização simulada',!A.getEvent(cloud.id),'Desfazer mantido após reaplicar último snapshot',!!A.getEvent(cloud.id));
  W.PrescriptRealtimeSync.assertOnlineForWrite=()=>({ok:false});
  check('Sincronização simulada',!A.addEvent(event),'Bloqueio da criação offline');
  // Substituto em memória para a ponte do Firestore. O cliente de sincronização é o arquivo integral.
  ctx.navigator.onLine=true;
  ctx.document.readyState='loading';
  ctx.document.querySelector=()=>null;
  ctx.CustomEvent=CustomEvent;
  W.dispatchEvent=noop;
  const db=new Map(),writeCalls=[],watch=new Map();
  let rejectPatient=false;
  const bridge=W.__prescriptFirestoreBridge={
    waitReady:async()=>true,isReady:()=>true,serverTimestamp:()=>Date.now(),
    subscribeCollection:(path,filters,cb)=>{watch.set(String(path),cb);return ()=>watch.delete(String(path))},subscribeDoc:()=>noop,
    patchDoc:async(k,patch,seed)=>{
      if(rejectPatient&&String(k).includes('pacientes'))throw Error('Simulação de gravação não concluída');
      k=String(k);writeCalls.push(k);db.set(k,db.has(k)?{...db.get(k),...patch}:seed||patch);
    },
    createDoc:async(k,d)=>{writeCalls.push(k);db.set(String(k),d)}
  };
  run(src('db-paths'));run(src('realtime-sync'));
  const cloudAPI=W.PrescriptRealtimeSync, fake={uid:'profQA',unitId:'unitQA'};
  await cloudAPI.start(fake);
  const cc=(pass,name,data)=>check('Ponte simulada',pass,name,data);
  cc(cloudAPI.isCloudActive(),'Inicialização');
  cc(cloudAPI.getActiveListenerKeys().length===8,'Oito assinaturas',cloudAPI.getActiveListenerKeys().length);
  const demoSnap=docs=>({metadata:{fromCache:false},docs});
  const paths=W.PrescriptDbPaths;
  const sameName='QA HOMONIMO';
  watch.get(String(paths.pacientes(fake.unitId)))(demoSnap([1,2].map(i=>({id:'pac_'+i,data:{nome:sameName,prontuario:'QA'+i}}))));
  watch.get(String(paths.prescricoes(fake.unitId)))(demoSnap([1,2].map(i=>({id:'rx_'+i,data:{pacienteNome:sameName,pacienteId:'pac_'+i,itens:[{med:'QA'+i}]}}))));
  cc(cloudAPI.getPatients().length===2,'Dois cadastros distintos no cache');
  cc(Object.keys(app.db).length===2,'Separação de históricos por ID',Object.values(app.db).map(group=>group.map(r=>r.pacienteId)));
  const pat=await cloudAPI.upsertPatient({nome:'Teste Fictício QA',prontuario:'QA 1'});
  cc(pat.ok,'Cadastro');
  const other=await cloudAPI.upsertPatient({nome:'Teste Fictício QA',prontuario:'QA 2'});
  cc(other.value?.id!==pat.value?.id||!other.ok,'Distinguir prontuários homônimos',db.size);
  for(const [fn,arg] of [
    ['archivePatient',pat.value.id],['savePrescription',{pacienteNome:'Simulação QA',id:'rxqa',itens:[{med:'QA'}]}],
    ['cancelPrescription','rxqa'],['saveLme',{pacienteNome:'Simulação QA',id:'lmeqa'}],
    ['saveAgendaEvent',{id:'agqa',...event}],['archiveAgendaEvent','agqa'],['saveResidencia',{id:'rtqa'}],
    ['saveUnitCustomMed',{id:'umedqa',nome:'QA'}],['saveMyMedication',{id:'myqa',name:'QA'}],['archiveMyMedication','myqa'],
    ['clearCloudDraft',undefined]
  ]){
    const before=writeCalls.length;
    const result=await cloudAPI[fn](arg);
    cc(result?.ok!==false&&writeCalls.length>before,fn,result?.error?.message);
  }
  // Exames e histórico. O destino é exclusivamente o Map da simulação.
  ctx.document.body={classList:{contains:()=>false}};
  const persistence=run('({'+sliceBetween('script','async savePrintedRecord(name, record, refresh) {','handleAutocomplete(query) {')+'})');
  Object.assign(persistence,{db:{},selectedExams:new Set(['EXAME QA']),examJustification:'JUSTIFICATIVA QA',items:[],DOM:{patientInput:{value:'PESSOA QA'}},renderHistory:noop});
  const saved=await persistence.addToDB();
  const payload=[...db.values()].find(d=>d.id===saved.id);
  cc(saved.ok&&!!payload,'Registro de exames');
  cc(JSON.stringify(payload)?.includes('EXAME QA'),'Preservar lista de exames na nuvem');
  cc(JSON.stringify(payload)?.includes('JUSTIFICATIVA QA'),'Preservar justificativa na nuvem');
  const patchResult=await cloudAPI.saveLme({id:'lme-qa-test',patientName:'NOME QA',peso:'QA-PESO',altura:'QA-ALTURA',observacoes:'QA-OBS',items:[{med:'QA'}]});
  const lmePayload=[...db.values()].find(d=>d.id===patchResult.value.id);
  cc(lmePayload.itens.length===1,'LME inclui itens');
  cc(lmePayload.observacoes==='QA-OBS','LME preserva campo de observações na gravação');
  const firstUnit=cloudAPI.getActiveContext().unitId;
  cc(firstUnit===fake.unitId,'Unidade inicial correta');
  rejectPatient=true;
  for(const fn of ['savePrescription','saveLme']){
    const result=await cloudAPI[fn]({id:'unlinkedQA',pacienteNome:'SEM CADASTRO QA',itens:[{med:'QA'}]});
    cc(!result.ok,'Interromper '+fn+' quando o cadastro falhar',result.ok);
  }
  rejectPatient=false;
  const before=writeCalls.length;
  ctx.navigator.onLine=false;
  const offline=await cloudAPI.upsertPatient({nome:'QA offline'});
  cc(offline.blockedOffline&&before===writeCalls.length,'Cadastro offline bloqueado');
  ctx.navigator.onLine=true;
  await cloudAPI.start({...fake,unitId:'unitQB'});
  cc(cloudAPI.getActiveContext()?.unitId==='unitQB'&&cloudAPI.getActiveListenerKeys().length===8,'Troca de unidade');
  cloudAPI.unsubscribeAll();
  cc(!cloudAPI.isCloudActive()&&cloudAPI.getActiveListenerKeys().length===0,'Encerramento');
  // Prontuário, LME e índice do manual. Identificadores de teste truncados.
  run(sliceBetween('prontuario-panel','function formatShortDate(date) {','function formatDayMonth('));
  const filter=run('({'+sliceBetween('prontuario-panel','applyFiltersAndSort() {','renderPatientsList(')+'})');
  const records=['Fictício Alfa','Fictício Beta'].map((name,i)=>({
    displayName:name,normalizedName:ctx.normalizeText(name),cns:i?'QA-555':'QA-111',pinned:!i,
    lastRecipeAt:new Date(2026,10,10+i),lastTimestamp:Date.now()-(i?31:1)*86400000,
    recipes:[{items:[{med:'Amostra'+(i?'B':'A')}]}]
  }));
  for(const [query,chip,size] of [['','',2],['FICTICIO ALFA','',1],['amostrab','',1],['111','',1],['ausente','',0],['','fixados',1],['','7d',1],['','30d',1],['11/11/2026','',1],['NOME ERRADO 111','',0]]){
    const found=filter.applyFiltersAndSort.call({patientsCache:records,searchQuery:query,sortBy:'nome',filterChip:chip});
    check('Busca prontuário',found.length===size,[query,chip],found.map(p=>p.displayName));
  }
  run(sliceBetween('lme-studio','function validateCNS(raw) {','function toMedTitleCase(')+sliceBetween('lme-studio','function parseDoseNum(val) {','function stepDoseValue('));
  for(const [raw,expected] of [['','empty'],['123','incomplete'],['0'.repeat(15),'invalid']]){
    check('Formulário LME',ctx.validateCNS(raw).state===expected,expected);
  }
  for(const [val,expected] of [['1/2',.5],['1½',1.5],['0,25',.25],['1 e 3/4',1.75],['¼',.25],['1/4',.25],['0',0]]){
    check('Formulário LME',ctx.parseDoseNum(val)===expected,val,ctx.parseDoseNum(val));
  }
  const addLme=run('({'+sliceBetween('lme-studio','selectMedFromDropdown(med) {','handleMedKeydown(')+'})');
  let state={composerDose:{m:0,t:0,n:0},closeMedDropdown:noop,setComposerDose(d){this.composerDose=d}};
  ctx.document.getElementById=()=>({});
  addLme.selectMedFromDropdown.call(state,'QA 5 MG');
  check('Formulário LME',!state.composerDose.n,'Seleção inicial não preenche dose unilateralmente',state.composerDose);
  ctx.document.getElementById=()=>null;
  run(src('manual-medicamentos-data'));
  let out;
  const worker={self:{postMessage:m=>{out=m}},performance};
  vm.runInNewContext(src('manual-search-worker'),worker);
  const ask=data=>{worker.self.onmessage({data});return out};
  const dataset=W.PrescriptManualData.DEV_EXAMPLE_DATASET;
  check('Manual',ask({type:'INDEX',dataset}).type==='INDEX_READY','Indexação');
  for(const sub of dataset.substancias){
    const query=ctx.normalizeText(sub.nomeDCB);
    const result=ask({type:'SEARCH',query,reqId:5});
    check('Manual',result.reqId===5&&result.result.substancias[0]?.nomeDCB===sub.nomeDCB,query);
  }
  check('Manual',!ask({type:'SEARCH',query:'zzzzqainexistente'}).result.substancias.length,'Sem resultado');
  check('Manual',!!dataset.meta.publicationBlocked,'Exemplo sinalizado');
  if(process.argv.includes('--json')){
    console.log(JSON.stringify({groups,cases},null,2));
    if(cases.length)process.exitCode=1;
    return;
  }
  console.table(groups);
  console.log('Verificações:',Object.values(groups).reduce((n,g)=>n+g.total,0),'Divergências:',cases.length);
  console.log(JSON.stringify(cases,null,1));
  if(cases.length)process.exitCode=1;
}
audit().catch(e=>{console.error(e);process.exitCode=2});
