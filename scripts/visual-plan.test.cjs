// Executar com node --test scripts/visual-plan.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const plan=require('../src/scripts/visual-plan');
const row=(text,options={})=>plan.parseItemSchedule({med:'Exemplo 20 mg',text,...options});
test('cada linha tem manhã, tarde e noite, inclusive quando não há dose',()=>{
  const table=text=>plan.periodGrid(row(text)).periods.map(cell=>cell.map(d=>d.label));
  assert.deepEqual(table('01 comprimido à noite'),[[],[],['01 comprimido']]);
  assert.deepEqual(table('1 comprimido pela manhã e 2 comprimidos à noite.'),[['01 comprimido'],[],['02 comprimidos']]);
  assert.deepEqual(table('1 comprimido pela manhã, 1/2 comprimido à tarde e 2 comprimidos à noite.'),[['01 comprimido'],['½ comprimido'],['02 comprimidos']]);
  assert.deepEqual(table('3 gotas à tarde'),[[],['03 gotas'],[]]);
  for(const text of ['1 comprimido a cada 8 horas','1 comprimido se necessário','1 ampola a cada 30 dias']){
    assert.deepEqual(table(text),[[],[],[]]);
  }
});
test('a grade recupera turnos compactados pelo editor sem mudar a receita',()=>{
  for(const [n,text,label] of [[1,'01 comprimido','01 comprimido'],[.5,'1/2 comprimido','½ comprimido'],[2,'02 comprimidos','02 comprimidos'],[5,'05 gotas','05 gotas']]){
    for(const t of [0,n]){
      const interval=t?8:12;
      const r=row('Uso: Tomar por via oral '+text+' a cada '+interval+'/'+interval+' horas, por durante 7 dias.',{data:{m:String(n),t:String(t),n}});
      const grid=plan.periodGrid(r);
      assert.deepEqual(grid.periods.map(c=>c.map(d=>d.label)),[[label],t?[label]:[],[label]]);
      assert.equal(grid.pendingInterval,false);
      assert.deepEqual(grid.notes,[interval+' h entre doses','por 7 dias']);
      assert.equal(r.interval,interval);
      assert.equal(r.slots.length,1);
      assert.ok(plan.issue(r,{start:''}));
    }
  }
});
test('intervalo isolado, edição livre ou dados incompatíveis não criam turnos',()=>{
  const data={m:1,t:0,n:1,type:'PILL'};
  for(const patch of [{n:0},{m:2},{t:1},{isCustomPoso:true},{type:'CUSTOM_POSO'},{q4:[1,0,0,1]},{freq:12}]){
    const grid=plan.periodGrid(row('01 comprimido a cada 12 horas',{data:{...data,...patch}}));
    assert.equal(grid.pendingInterval,true);
    assert.deepEqual(grid.periods,[[],[],[]]);
  }
  const r=row('01 comprimido a cada 12 horas');
  assert.equal(plan.periodGrid(r).pendingInterval,true);
  assert.deepEqual(plan.periodGrid(r,'08:15').periods.map(c=>c.map(d=>d.detail)),[['08:15'],[],['20:15']]);
  assert.deepEqual(plan.periodGrid(r,'14:30').periods.map(c=>c.map(d=>d.detail)),[[],['14:30'],['02:30 (madrugada)']]);
  assert.ok(plan.periodGrid(row('01 comprimido a cada 12 horas se necessário',{data}),'08:00').literal);
});
test('a grade mantém cada hora explícita e os momentos específicos',()=>{
  const grid=text=>plan.periodGrid(row(text)).periods.map(cell=>cell.map(d=>d.detail));
  assert.deepEqual(grid('1 cápsula às 07:30 e 1 cápsula às 11h'),[['07:30','11:00'],[],[]]);
  assert.deepEqual(grid('5 gotas antes de dormir'),[[],[],['Antes de dormir']]);
  assert.deepEqual(grid('01 comprimido às 02h'),[[],[],['02:00 (madrugada)']]);
});
test('guia duplo separa a dose da embalagem, com o símbolo do período correto',()=>{
  for(const usage of ['30 Comprimido(s)','1 Caixa(s)','CONTÍNUO','Uso contínuo']){
    const r=plan.quickEntry(row('Uso: Tomar por via oral 01 comprimido à noite.',{usage}));
    assert.deepEqual(r.notes,[]);
    assert.deepEqual(r.doses.map(d=>[d.when,d.label,d.symbol]),[['À noite','01 comprimido','night']]);
  }
  const r=plan.quickEntry(row('1/2 comprimido pela manhã e 2 comprimidos à tarde, por durante 7 dias.'));
  assert.deepEqual(r.doses.map(d=>[d.symbol,d.label]),[['morning','½ comprimido'],['afternoon','02 comprimidos']]);
  assert.deepEqual(r.notes,['por 7 dias']);
});
test('guia duplo preserva hora, intervalo e orientações fora da rotina',()=>{
  assert.equal(plan.quickEntry(row('01 cápsula às 21:30')).doses[0].when,'21:30');
  assert.equal(plan.quickEntry(row('05 gotas a cada 8/8 horas')).doses[0].when,'A cada 8 horas');
  for(const text of ['01 comprimido se necessário','01 comprimido à noite — por 2 dias e depois reduzir','Tomar por via sublingual 01 comprimido à noite']){
    const q=plan.quickEntry(row(text));
    assert.deepEqual(q.doses,[]);
    assert.deepEqual(q.notes,[text]);
  }
});
test('intervalos fixos dependem de uma âncora e fecham 24h sem arredondar',()=>{
  for(const h of [4,6,8,12,24]) {
    for(const format of ['a cada '+h+' horas',h+'/'+h+'h','de '+h+' em '+h+' horas','a cada '+h+'/'+h+' horas']){
      const r=row('Uso: Tomar por via oral 05 gotas '+format+'.');
      assert.equal(r.interval,h);
      assert.ok(plan.issue(r,{start:''}));
      assert.deepEqual(plan.resolve(r,{start:''}),[]);
      const cycle=plan.resolve(r,{start:'22:53'});
      assert.equal(cycle.length,24/h);
      cycle.forEach((s,i)=>{
        assert.equal(plan.minutes(s.time)+(s.next?1440:0),1373+i*60*h);
        assert.equal(s.label,'5 gotas');
      });
    }
  }
});
test('preserva fração, gotas, volume e hora da receita, sem confundir concentração',()=>{
  const r=row('Uso: Tomar por via oral 01 comprimido pela manhã, 1/4 comprimido pela tarde e 1 e 1/2 comprimidos à noite.');
  assert.deepEqual(r.slots.map(d=>d.label),['1 comprimido','¼ comprimido','1 e ½ comprimidos']);
  assert.equal(row('Usar 0,25 ml à noite.').slots[0].label,'0,25 mL');
  assert.equal(row('Usar 3 gotas de manhã.',{med:'Exemplo 2 mg/ml'}).slots[0].label,'3 gotas');
  const c=row('01 cápsula às 07:35 e 02 cápsulas às 24h.');
  assert.deepEqual(plan.resolve(c,{}).map(x=>x.time),['07:35','00:00']);
  assert.ok(plan.resolve(c,{})[1].next);
  assert.equal(row('Usar 2 jatos ao acordar').slots[0].kind,'spray');
});
test('esquemas especiais e ambíguos ficam literais e nunca ganham uma dose sugerida',()=>{
  for(const text of ['Tomar à noite','Uso: 1/3 comprimido à noite','1 e 2 comprimidos pela manhã',
    '2 gotas de 8/12h','01 comprimido pela manhã e à noite','2,5 gotas à noite',
    '01 comprimido à noite, se necessário','01 comprimido pela manhã — se agitação',
    '01 comprimido à noite, por 5 dias e depois reduzir','Tomar 1 comprimido 3 vezes ao dia',
    '01 ampola a cada 28 dias','01 comprimido à noite em dias alternados',
    '2 comprimidos de noite e 3 comprimidos à noite','0 comprimidos de manhã','0,5 cápsula pela manhã',
    '01 comprimido às 25h','aplicar no momento','2 comprimidos pela manhã ou à noite']){
    const r=row(text,{data:{m:1,n:3}});
    assert.equal(r.special,true,text);
    assert.equal(r.text,text);
    assert.deepEqual(plan.resolve(r,{}),[]);
  }
  assert.ok(row('1 comprimido à noite',{sos:true}).prn);
  assert.ok(row('Uso: 01 ampola a cada 28 dias').injection);
  assert.ok(row('5 gotas se necessário').prn);
});
test('rotina sem horas padrão e sem mudar os períodos prescritos',()=>{
  const r=row('1 comprimido pela manhã');
  const cfg={at:[{time:'',moment:0}]};
  assert.equal(plan.resolve(r,cfg)[0].time,'');
  cfg.at[0].time='21:45';
  assert.ok(plan.issue(r,cfg));
  cfg.at[0].time='07:12';
  assert.equal(plan.issue(r,cfg),'');
  const fixed=row('2 comprimidos antes de dormir');
  assert.equal(plan.resolve(fixed,cfg)[0].moment,'Antes de dormir');
});
test('biblioteca tem QR fixo por URL pública sem dados de pacientes',()=>{
  global.window={};
  require('../src/scripts/visual-library');
  require('../src/scripts/visual-qr');
  assert.equal(new Set(window.PrescriptLibrary.map(t=>t.id)).size,window.PrescriptLibrary.length);
  for (const {url} of window.PrescriptLibrary){
    assert.match(url,/^https:\/\/[a-z.-]+\.(gov|fiocruz)\.br\/[a-zA-Z0-9/_.-]*$/);
    const [side,bitmap]=window.PrescriptQR[url];
    assert.equal(Buffer.from(bitmap,'base64').length,Math.ceil(side*side/8));
  }
  delete global.window;
});
