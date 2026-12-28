// Console local do Prescript. Só o modelo estático contém HTML. Comandos e dados são texto.
const paths = {
  prompt:'M4 6l6 6-6 6M12 18h8', close:'M6 6l12 12M18 6L6 18',
  enter:'M20 5v7a2 2 0 0 1-2 2H4m5-5-5 5 5 5', back:'M19 12H5m6-6-6 6 6 6',
  quick:'M13 2L3 14h8l-1 8 11-13h-8l1-7Z',
  catalog:'M5 3h4v6H3V5q0-2 2-2Zm10 0h4q2 0 2 2v4h-6ZM3 15h6v6H5q-2 0-2-2Zm12 0h6v4q0 2-2 2h-4Z',
  events:'M2 12h5l3-9 4 18 3-9h5', help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.25c-1.3 1-2 1.4-2 2.75M12 17h.01',
  stats:'M4 19V9m5 10V4m5 15v-7m5 7V7', units:'M2 21h20M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16m-9 0v-5h4v5M10 9h4m-2-2v4',
  users:'M14 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm4-3a4 4 0 0 1 0 7m1 3q5 .8 5 6',
  whoami:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM6 18q6-7 12 0',
  patients:'M8 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 3h8v4H8ZM9 14h6m-3-3v6',
  ping:'M3 5h18v12H3ZM8 21h8m-4-4v4M6 11h3l2-3 2 6 2-3h3',
  theme:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 3v18m3-16v14m3-13v12',
  date:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  backup:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12m-5-5 5 5 5-5',
  lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 0 1 10 0v3m-5 4v3',
  clear:'M3 6h18M8 6V3h8v3M5 6l1 14q0 1 2 1h8q2 0 2-1l1-14m-9 4v7m4-7v7',
  reload:'M3 11a9 9 0 1 1 2 7M3 4v7h7', version:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9h.01',
  done:'M4 12l5 5L20 6', find:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  next:'M9 6l6 6-6 6', up:'M12 20V4m-7 7 7-7 7 7', down:'M12 4v16m-7-7 7 7 7-7',
  warning:'M12 3 1.8 20h20.4ZM12 9v4m0 3v.1'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const commands = [
  ['stats','Resumo do sistema','Consulte os totais de pacientes, profissionais e agendamentos.','blue'],
  ['whoami','Minha sessão','Confira seu perfil e a unidade em uso.','purple'],
  ['units','Unidades de saúde','Veja as instituições cadastradas no Prescript.','teal'],
  ['ping','Diagnóstico local','Verifique a interface e o estado da rede.','green'],
  ['theme','Aparência','Escolha o tema do aplicativo.','amber'],
  ['date','Data e hora','Confira o horário local do dispositivo.','purple'],
  ['version','Sobre o Prescript','Confira a versão do console e o tema atual.','blue'],
  ['users','Profissionais','Liste os perfis locais e suas unidades.','purple'],
  ['patients','Pacientes','Consulte a lista de pacientes do perfil atual.','teal'],
  ['backup','Exportar backup','Baixe os registros do perfil em um arquivo JSON.','blue'],
  ['clear','Limpar atividade','Remova os registros exibidos no console.','blue'],
  ['help','Ajuda','Veja os atalhos e exemplos de comandos.','teal'],
  ['reload','Recarregar aplicativo','Alterações não salvas podem ser perdidas.','amber'],
  ['lock','Encerrar sessão','Volte à seleção de perfis.','amber'],
  ['rm_patient','Excluir paciente','Informe o nome completo do paciente.','red'],
  ['rm_unit','Excluir unidade','Revise a exclusão nas configurações da unidade.','red'],
  ['clean_agenda','Limpar agenda','Remove todos os agendamentos.','red'],
  ['reset_units','Gerenciar unidades','Abra o catálogo de unidades nas configurações.','red'],
  ['reset_db','Apagar base de pacientes','Remove todos os registros da base atual.','red']
].map(([id,title,detail,tone])=>({id,title,detail,tone,restricted:tone==='red',
  search:fold([id,title,detail,id==='lock'?'logout sair':''].join(' '))}));
const byId = new Map(commands.map(c=>[c.id,c]));
const timeFormat = new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
const privateIds = new Set(['patients','users','backup','stats','lock']);
const reviewIds = new Set(['backup','reload','lock']);
const quick = ['stats','whoami','units','ping','theme'];
const guestQuick = ['ping','units','theme','date','version'];
const tabs = [['quick','Acesso rápido'],['catalog','Comandos'],['events','Atividade']];

function element(tag,cls,value) {
  const node=document.createElement(tag);
  node.className=cls;
  if(value!==undefined) node.textContent=value;
  return node;
}
function glyph(name,tone='blue') {
  const box=element('span','pc-icon pc-'+tone);
  box.innerHTML=icon(name);
  return box;
}
function action(label,fn,cls='pc-action') {
  const b=element('button',cls,label);
  b.type='button';
  b.addEventListener('click',fn);
  return b;
}
function layout() {
  // A trama da marca é decorativa, sem animação contínua.
  const strands=Array.from({length:20},(_,i)=>
    `<path d="M0 ${40+i*2} C112 ${158-i*6} 151 ${-86+i*8} 299 ${41+i*2} S440 ${32-i*4} 510 4"/>`).join('');
  return `<header class="pc-header">
      <svg class="pc-wave" aria-hidden="true" viewBox="0 0 500 112" preserveAspectRatio="none">
        <defs><linearGradient id="pc-spectrum"><stop stop-color="#606cff" stop-opacity="0"/><stop offset=".38" stop-color="#568bff"/><stop offset=".71" stop-color="#51dbff"/><stop offset="1" stop-color="#3487ec" stop-opacity=".1"/></linearGradient></defs>
        <g fill="none" stroke="url(#pc-spectrum)" stroke-width=".85">${strands}</g>
      </svg>
      <div class="pc-mark"><img src="assets/splash/prescript-logo-mark.png" width="34" height="34" alt=""></div>
      <div class="pc-heading"><span>Prescript</span><h2 id="pc-title">Console de comandos</h2></div>
      <button type="button" class="pc-dismiss" aria-label="Fechar console" title="Fechar (Esc)">${icon('close')}</button>
    </header>
    <div id="spotlight-input-line">
      <span id="spotlight-prefix">${icon('prompt')}</span>
      <input id="spotlight-input" aria-label="Buscar ou digitar um comando" placeholder="Buscar ou digitar um comando…" autocomplete="off" autocapitalize="off" spellcheck="false" autofocus>
      <button class="pc-reset" type="button" aria-label="Limpar busca" hidden>${icon('close')}</button>
      <button class="pc-run" type="button" aria-label="Executar comando"><span>Executar</span>${icon('enter')}</button>
    </div>
    <div class="pc-bar">
      <div role="group" aria-label="Seções do console" class="pc-tabs">${tabs.map(([id,name])=>
        `<button type="button" data-pane="${id}">${icon(id)}${name}${id==='events'?'<span class="pc-count"></span>':''}</button>`).join('')}</div>
      <button type="button" class="pc-erase" aria-label="Limpar atividade" title="Limpar atividade" hidden>${icon('clear')}</button>
    </div>
    <div id="spotlight-output"></div>
    <div class="pc-live" role="status" aria-live="polite" aria-atomic="true"></div>
    <footer class="pc-footer">
      <div class="pc-keys">
        <span><kbd>${icon('up')}</kbd><kbd>${icon('down')}</kbd> Navegar</span>
        <span><kbd>Tab</kbd> Completar</span>
        <span class="pc-clear-key"><kbd>Ctrl</kbd><kbd>L</kbd> Limpar</span>
        <span><kbd>Esc</kbd> Fechar</span>
      </div>
      <button type="button" class="pc-help">${icon('help')} Ajuda</button>
    </footer>`;
}

export function createPrescriptConsole(app) {
  let dialog, input, out, run, reset, bar, hint, count, erase, tools, prompt, footer, live;
  let pane='quick', selected=0, options=[], list=null, returnFocus, epoch=0;
  let pendingTitle='';
  const events=[];
  const isLgpdBlocked=()=>Boolean(
    window.PrescriptLGPD?.isLocked ||
    window.PrescriptLGPD?.termsModalOpen ||
    document.body.classList.contains('lgpd-global-locked') ||
    document.body.classList.contains('lgpd-terms-open') ||
    document.getElementById('prescript-global-lgpd-lock')?.classList.contains('is-open') ||
    document.getElementById('prescript-terms-modal')?.classList.contains('is-open') ||
    document.getElementById('prescript-pending-approval-overlay')
  );
  const signedIn=()=>!isLgpdBlocked() && Boolean(app.currentProfile) && !app.DOM?.appInterface?.classList.contains('hidden');

  function record(text,type='sys') {
    events.unshift({text,type,time:timeFormat.format(new Date())});
    if(events.length>120) events.pop();
    if(!dialog) return;
    count.textContent=events.length;
    if(pane==='events' && dialog.open) showEvents();
  }
  function observeApp() {
    // Não gravar textos livres de botões, nomes de pacientes nem conteúdo dos campos.
    document.addEventListener('click',event=>{
      if(!event.isTrusted || dialog.open || event.target.closest('#spotlight-terminal')) return;
      const target=event.target.closest('button,.unit-pill,.role-btn,.sched-item,.custom-dropdown-item');
      if(!target) return;
      const nav=target.querySelector('.sidebar-nav-text')?.textContent.trim();
      const safeLabels={'btn-print':'Imprimir e registrar','add-btn':'Adicionar medicamento',
        'sidebar-unit-btn':'Seletor de unidade','sidebar-collapse-btn':'Barra lateral',
        'pz-zoom-in':'Aumentar zoom','pz-zoom-out':'Diminuir zoom','pz-lock-btn':'Trava da prévia'};
      const label=nav || safeLabels[target.id] || (target.innerText?.includes('Acesso Offline')?'Acesso offline':null);
      if(label) record(label,'telemetry');
    });
    const operations={
      addAppointment:'Cadastro na agenda solicitado',cancelAppointment:'Cancelamento de agendamento solicitado',
      addItem:'Inclusão de medicamento solicitada',clearItems:'Limpeza da receita solicitada',
      printAndSave:'Impressão solicitada',executeLogin:'Acesso ao perfil solicitado',
      switchProfile:'Troca de perfil solicitada',logout:'Encerramento de sessão solicitado',
      openBatchLME:'Abertura de alto custo solicitada'
    };
    const wrapOps=()=>{
      for(const [key,label] of Object.entries(operations)) {
        const original=app[key];
        if(typeof original!=='function' || original.__pcObserved) continue;
        const wrapped=function(...args) {
          if(key==='switchProfile'||key==='executeLogin'||key==='logout') {
            if(dialog?.open) close();
            events.length=0;
            if(count) count.textContent='0';
          }
          if(key!=='logout') record(label);
          return original.apply(this,args);
        };
        wrapped.__pcObserved=true;
        Object.keys(original).forEach((k)=>{ if(!(k in wrapped)) wrapped[k]=original[k]; });
        app[key]=wrapped;
      }
    };
    wrapOps();
    // T09.20: reaplica wrappers leves após patches tardios de script.js sem empilhar duplicatas
    [1500, 4200, 10200].forEach((ms)=>setTimeout(wrapOps,ms));
    window.addEventListener('prescript:audit-logged',ev=>{
      const acao=ev?.detail?.acao;
      if(acao==='bloqueio_lgpd'||acao==='logout') {
        if(dialog?.open) close();
        if(acao==='logout') {
          events.length=0;
          if(count) count.textContent='0';
        }
      }
    });
  }

  function init() {
    if(dialog) return;
    dialog=element('dialog','pc-console');
    dialog.id='spotlight-terminal';
    dialog.setAttribute('aria-labelledby','pc-title');
    dialog.innerHTML=layout();
    document.body.append(dialog);
    const find=s=>dialog.querySelector(s);
    input=find('#spotlight-input');
    prompt=find('#spotlight-input-line');
    out=find('#spotlight-output');
    run=find('.pc-run');
    const compact=matchMedia('(max-width:520px)');
    const fitPrompt=()=>{input.placeholder=compact.matches?'Buscar comando…':'Buscar ou digitar um comando…'};
    compact.addEventListener('change',fitPrompt);
    fitPrompt();
    reset=find('.pc-reset');
    live=find('.pc-live');
    count=find('.pc-count');
    erase=find('.pc-erase');
    bar=find('.pc-bar');
    tools=find('.pc-tabs');
    footer=find('.pc-footer');
    hint=find('.pc-keys');
    count.textContent='0';
    find('.pc-dismiss').onclick=close;
    find('.pc-help').onclick=()=>execute('help');
    erase.onclick=()=>execute('clear');
    reset.onclick=()=>browse('quick');
    run.onclick=submit;
    tools.querySelectorAll('button').forEach(b=>b.onclick=()=>browse(b.dataset.pane));
    input.addEventListener('input',()=>browse('catalog',true));
    dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
    dialog.addEventListener('click',e=>{
      if(e.target!==dialog) return;
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) close();
    });
    window.addEventListener('keydown',handleKeys,true);
    observeApp();
  }
  function toggle() {
    if(isLgpdBlocked()) {
      if(dialog?.open) close();
      return;
    }
    init();
    if(dialog.open) return close();
    epoch++;
    returnFocus=document.activeElement;
    dialog.showModal();
    browse('quick');
  }
  function close() {
    if(!dialog?.open) return;
    epoch++;
    cancelReview();
    dialog.close();
    input.value='';
    out.replaceChildren();
    live.textContent='';
    options=[];
    list=null;
    if(returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  }
  function handleKeys(e) {
    if(e.isComposing || e.defaultPrevented) return;
    const shortcut=(e.code==='Backquote'||e.key==="'") && e.code!=='Quote' &&
      !['~','^','Dead'].includes(e.key) && !(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey);
    if(!dialog.open) {
      if(isLgpdBlocked()) return;
      if(!shortcut||e.repeat||e.target.isContentEditable||e.target.closest?.('input,textarea,select')) return;
      e.preventDefault();e.stopPropagation();toggle();return;
    }
    if(e.key==='Escape'||(shortcut && e.target.type!=='password')) {
      e.preventDefault(); e.stopImmediatePropagation(); if(!e.repeat) close(); return;
    }
    if(e.ctrlKey&&e.key.toLowerCase()==='l'&&!prompt.hidden) {
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)execute('clear');return;
    }
    // Os atalhos do receituário não devem receber as teclas do diálogo.
    e.stopPropagation();
    if(e.target!==input) return;
    if(e.key==='Enter') {
      e.preventDefault();
      if(!e.repeat) submit();
    } else if(list && options.length && (e.key==='ArrowDown'||e.key==='ArrowUp')) {
      e.preventDefault();
      select((selected+(e.key==='ArrowUp'?-1:1)+options.length)%options.length);
    } else if(list && !e.shiftKey && e.key==='Tab' && input.value.trim() && options[selected] &&
              input.value.trim()!==options[selected].id && !input.value.trim().includes(' ')) {
      e.preventDefault();complete(options[selected]);
    }
  }
  function complete(c) {
    input.value=c.id+(['theme','rm_patient','rm_unit'].includes(c.id)?' ':'');
    browse('catalog',true);
    input.focus();
  }
  function setPane(next) {
    pane=next;
    epoch++;
    list=null;options=[];
    out.replaceChildren();
    out.scrollTop=0;
    live.textContent='';
    dialog.dataset.view=pane;
    input.removeAttribute('aria-activedescendant');
    input.removeAttribute('aria-controls');
    input.removeAttribute('aria-expanded');
    input.removeAttribute('role');
    input.removeAttribute('aria-autocomplete');
    const reviewing=pane==='review';
    prompt.hidden=bar.hidden=footer.hidden=reviewing;
    erase.hidden=next!=='events'||!events.length;
    hint.hidden=reviewing;
    tools.querySelectorAll('[data-pane]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===next)));
    if(pane!=='catalog') input.value='';
    reset.hidden=!input.value;
    run.disabled=true;
    if(!reviewing && dialog.open && document.activeElement!==input) input.focus({preventScroll:true});
  }
  function browse(next,keep=false) {
    if(!keep) input.value='';
    const query=fold(input.value.trim());
    if(keep&&!query) next='quick';
    setPane(next);
    if(next==='events') return showEvents();
    const [verb]=query.split(/\s+/);
    const exact=byId.get(verb==='logout'?'lock':verb);
    if(next==='quick') options=(signedIn()?quick:guestQuick).map(id=>byId.get(id));
    else if(exact && query.includes(' ')) options=[exact];
    else {
      const words=query.split(/\s+/);
      const rank=c=>c===exact?0:c.id.startsWith(query)?1:fold(c.title).startsWith(query)?2:
        words.every(word=>fold(c.title).split(' ').some(t=>t.startsWith(word)))?3:
        words.every(word=>c.search.split(' ').some(t=>t.startsWith(word)))?4:5;
      options=commands.filter(c=>words.every(word=>c.search.includes(word)))
        .sort((a,b)=>rank(a)-rank(b));
    }
    if(!options.length) {
      message('find','Nenhum comando encontrado','Tente outro nome ou abra a ajuda para ver exemplos.');
      live.textContent='Nenhum comando encontrado.';
      return;
    }
    list=element('div','pc-list');
    list.id='pc-matches';
    list.setAttribute('role','listbox');
    list.setAttribute('aria-label','Comandos disponíveis');
    input.setAttribute('role','combobox');
    input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-controls',list.id);
    input.setAttribute('aria-expanded','true');
    options.forEach((c,i)=>{
      const row=element('div','pc-option');
      row.id='pc-option-'+c.id;
      row.setAttribute('role','option');
      const lines=element('div','pc-lines');
      lines.append(element('strong','',c.title),element('span','',c.detail));
      const key=element('code','pc-code',c.id);
      const arrow=element('span','pc-return');
      arrow.innerHTML=icon(c.restricted?'lock':'enter');
      row.append(glyph(c.restricted?'lock':c.id,c.tone),lines,key,arrow);
      row.addEventListener('pointermove',e=>{if(e.pointerType==='mouse' && (e.movementX||e.movementY))select(i,false)});
      row.addEventListener('mousedown',e=>e.preventDefault());
      row.onclick=()=>{ select(i,false);submit(); };
      list.append(row);
    });
    out.append(list);
    run.disabled=false;
    select(Math.max(0,options.indexOf(exact)),false);
  }
  function select(index,scroll=true) {
    list.children[selected]?.setAttribute('aria-selected','false');
    selected=index;
    const row=list.children[index];
    row.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',row.id);
    if(scroll) row.scrollIntoView({block:'nearest'});
  }
  function submit() {
    if(!list || run.disabled) return;
    const option=options[selected], typed=input.value.trim();
    const [first]=typed.toLowerCase().split(/\s+/);
    if(option.restricted && option.id!==first) return complete(option);
    execute(first===option.id || first==='logout' ? typed : option.id);
  }
  function message(symbol,title,body,tone='blue') {
    const card=element('div','pc-message');
    card.append(glyph(symbol,tone),element('strong','',title),element('span','',body));
    out.append(card);
    live.textContent=title+'. '+body;
  }
  function showEvents() {
    erase.hidden=!events.length;
    out.replaceChildren();
    if(!events.length) return message('events','Nenhuma atividade','Os próximos eventos do aplicativo aparecerão aqui.');
    const rows=element('ol','pc-events');
    const categories={sys:'Sistema',telemetry:'Interface',user:'Comando',success:'Concluído',error:'Erro',warning:'Aviso'};
    for(const ev of events) {
      const row=element('li','pc-event');
      row.append(element('time','',ev.time),element('span','pc-kind pc-'+ev.type,categories[ev.type]||'Sistema'),
        element('span','pc-event-text',ev.text));
      rows.append(row);
    }
    out.append(rows);
  }

  function result(c) {
    setPane('result');
    const header=element('div','pc-result-head');
    const back=action('',()=>browse('quick'),'pc-back');
    back.setAttribute('aria-label','Voltar ao acesso rápido');
    back.innerHTML=icon('back');
    header.append(back,element('strong','',c.title),element('code','pc-code',c.id));
    out.append(header);
    live.textContent=c.title;
  }
  function pairs(entries) {
    const dl=element('dl','pc-pairs');
    for(const [key,value] of entries) {
      dl.append(element('dt','',key),element('dd','',value));
    }
    out.append(dl);
  }
  function entries(names,empty) {
    if(!names.length) return message('version','Nenhum registro',empty);
    const rows=element('ol','pc-records');
    let offset=0;
    const more=action('Mostrar mais',append);
    function append() {
      const end=Math.min(offset+40,names.length);
      while(offset<end) rows.append(element('li','',names[offset++]));
      more.hidden=offset===names.length;
    }
    append();
    out.append(rows,more);
  }
  function fail(description) {
    record('Não foi possível executar o comando.','error');
    message('warning','Comando indisponível',description,'red');
  }
  function showHelp() {
    pairs([['Pesquisar','Digite uma palavra, como “unidade”, ou um comando, como units.'],
      ['Selecionar','Use as setas ↑ e ↓. Pressione Tab para completar uma busca e Enter para executar.'],
      ['Mudar o tema','Digite theme para escolher ou use theme light e theme dark.'],
      ['Atividade','Ctrl + L limpa os eventos desta sessão.'],
      ['Administração','O cadeado identifica ações que exigem revisão e senha de administrador.'],
      ['Fechar','Pressione Esc ou a mesma tecla usada para abrir o console.']]);
  }
  function chooseTheme(arg) {
    const engine=window.PrescriptTheme;
    if(!engine) return fail('O seletor de temas não está disponível.');
    const alias={modern:'modern-executive',dark:'dark-charcoal',light:'classic-light',classic:'classic-light',blue:'executive-blue',oled:'true-black'};
    if(!arg) {
      const grid=element('div','pc-themes');
      for(const t of engine.THEMES) {
        const button=action(t.name,()=>execute('theme '+t.id));
        button.setAttribute('aria-pressed',String(t.id===document.documentElement.dataset.themeMode));
        grid.append(button);
      }
      out.append(grid);
      return;
    }
    const id=arg.toLowerCase();
    const theme=engine.THEMES.find(t=>t.id===(alias[id]||id));
    if(!theme) return fail('Digite theme para consultar os temas disponíveis.');
    engine.applyTheme(theme.id);
    message('done','Tema aplicado',theme.name,'green');
  }
  // A confirmação é local à ação. Uma resposta tardia nunca autoriza outro comando.
  function cancelReview() {
    if(pendingTitle) record('Ação cancelada · '+pendingTitle,'warning');
    pendingTitle='';
  }
  function review(c,arg) {
    setPane('review');
    pendingTitle=c.title;
    const token=epoch, profile=app.currentProfile;
    const dangerous=c.restricted;
    const target=c.id==='rm_patient'?arg+' · Esta exclusão não pode ser desfeita.':
      c.id==='rm_unit'?arg+' · Continue em Configurações.':'';
    message(dangerous?'lock':c.id,c.title+'?',target||c.detail,dangerous?'red':'amber');
    const form=element('form','pc-confirm');
    const error=element('div','pc-error');
    error.setAttribute('role','alert');
    const cancel=action('Cancelar',()=>{cancelReview();browse('quick')});
    const manageUnits=c.id==='rm_unit'||c.id==='reset_units';
    const confirmLabel=manageUnits?'Abrir catálogo':dangerous?'Confirmar ação':'Continuar';
    const confirm=element('button','pc-action '+(dangerous&&!manageUnits?'pc-danger':'pc-primary'),confirmLabel);
    confirm.type='submit';
    const pass=element('input','pc-password');
    if(dangerous) {
      pass.type='password';
      pass.autocomplete='off';
      pass.id='pc-admin-password';
      const label=element('label','','Senha de administrador');
      label.htmlFor=pass.id;
      pass.required=true;
      form.append(label,pass);
    }
    const actions=element('div','pc-actions');
    actions.append(cancel,confirm);
    form.append(error,actions);
    out.append(form);
    (dangerous?pass:cancel).focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(confirm.disabled || epoch!==token) return;
      confirm.disabled=true;
      if(dangerous) {
        confirm.textContent='Verificando…';
        let valid=false;
        try {
          const check=window.PrescriptAdminGuard?.verifyPassword(pass.value);
          pass.value='';
          pass.disabled=true;
          valid=(await check)?.ok===true;
        } catch { valid=false; }
        if(epoch!==token || !dialog.open) return;
        if(!valid) {
          pass.value='';
          pass.disabled=false;
          confirm.disabled=false;
          confirm.textContent=confirmLabel;
          record('Acesso recusado · '+c.title,'warning');
          error.textContent='Não foi possível validar a senha. Tente novamente.';
          pass.focus();
          return;
        }
      }
      if(profile!==app.currentProfile || (dangerous&&!signedIn())) return close();
      pendingTitle='';
      result(c);
      try {
        switch(c.id) {
          case 'reload': location.reload();return;
          case 'lock': close();app.switchProfile();return;
          case 'backup':
            if(!app.exportBackup) return fail('A exportação não está disponível.');
            app.exportBackup();message('done','Exportação iniciada','Confira os downloads do navegador.','green');return;
          case 'rm_patient': {
            const dbObj=app.db||{};
            const matchedKey=Object.keys(dbObj).find(k=>fold(k)===fold(arg)) || (Object.hasOwn(dbObj,arg.toUpperCase())?arg.toUpperCase():null);
            if(!matchedKey) return fail('Paciente não encontrado.');
            const isCloud=Boolean(window.PrescriptRealtimeSync?.isCloudActive?.());
            if(isCloud) {
              const firstRec=Array.isArray(dbObj[matchedKey])?dbObj[matchedKey][0]:null;
              const targetId=firstRec?.pacienteId || matchedKey;
              const res=await window.PrescriptRealtimeSync.archivePatient(targetId,'Arquivado via console administrativo');
              if(!res?.ok) return fail('Não foi possível arquivar o paciente na nuvem.');
            } else {
              delete dbObj[matchedKey];
              if(!app.isAnonymous) {
                try { localStorage.setItem('caps_pro_master_db',JSON.stringify(dbObj)); } catch {}
              }
              window.PrescriptAudit?.log?.('arquivou_paciente',{
                entidade:'paciente',
                entidadeId:matchedKey.slice(0,80),
                detalhesResumidos:'Paciente removido via console local'
              });
            }
            app.renderHistory?.();
            break;
          }
          case 'clean_agenda':
            if(window.PrescriptRealtimeSync?.isCloudActive?.()) {
              return fail('No modo nuvem, arquive os agendamentos diretamente no módulo Agenda para preservar auditoria.');
            }
            app.appointments=[];
            app.saveAppointments?.();
            app.renderSchedule?.();
            break;
          case 'reset_db':
            if(window.PrescriptRealtimeSync?.isCloudActive?.()) {
              return fail('No modo nuvem, o reset global é bloqueado por conformidade LGPD/CFM (use arquivamento individual).');
            }
            if(!app.isAnonymous) {
              try { localStorage.setItem('caps_pro_master_db','{}'); } catch {}
            }
            app.db={};
            window.PrescriptAudit?.log?.('arquivou_paciente',{
              entidade:'paciente',
              entidadeId:'reset_local_db',
              detalhesResumidos:'Base local de pacientes limpa via console administrativo'
            });
            app.renderHistory?.();
            break;
          case 'rm_unit':
          case 'reset_units': {
            // A versão atual usa UnitsDB e o fluxo de confirmação do catálogo.
            const units=app.UnitsDB?.get()||[];
            const matches=units.filter(u=>fold(u.name)===fold(arg));
            if(c.id==='rm_unit'&&matches.length!==1) return fail('Confira o nome completo em Unidades de saúde.');
            if(!app.openSettings) return fail('O catálogo de unidades não está disponível.');
            close();
            app.openSettings('tab-unidade',matches[0]?.id);
            return;
          }
        }
        record(c.title,'success');
        message('done','Ação concluída',c.title,'green');
      } catch {fail('Confira os dados do aplicativo antes de tentar novamente.')}
    };
  }
  function execute(text) {
    if(!dialog?.open || pane==='review') return;
    const [first,...args]=text.trim().split(/\s+/);
    const id=first.toLowerCase()==='logout'?'lock':first.toLowerCase();
    const c=byId.get(id),arg=args.join(' ');
    if(!c) {setPane('result');return fail('Abra a lista de comandos ou consulte a ajuda.')}
    if(id==='clear') {
      events.length=0;
      count.textContent='0';
      browse('events');
      live.textContent='Atividade limpa.';
      return;
    }
    record(c.restricted||reviewIds.has(id)?'Solicitação · '+c.title:c.title,'user');
    result(c);
    if((c.restricted||privateIds.has(id))&&!signedIn()) {
      return message('lock','Entre em um perfil','Feche o console e selecione um perfil para usar este comando.','amber');
    }
    if(c.restricted) {
      if((id==='rm_patient'||id==='rm_unit')&&!arg) {
        complete(c);
        live.textContent='Complete o comando com o nome.';
        return;
      }
      if((id==='reset_db'||id==='clean_agenda')&&arg!=='--force') {
        return message('warning','Confirmação necessária',c.detail+' Para revisar a ação, digite '+id+' --force.','amber');
      }
    }
    if(reviewIds.has(id)||c.restricted) return review(c,arg);
    try {
      switch(id) {
        case 'help':showHelp();break;
        case 'date':pairs([['Data',new Date().toLocaleDateString('pt-BR',{dateStyle:'long'})],['Hora',timeFormat.format(new Date())]]);break;
        case 'version':pairs([['Aplicativo','Prescript'],['Versão do console',new URL(import.meta.url).searchParams.get('v')?.replace('_','.')||'Local'],['Tema',window.PrescriptTheme?.THEMES.find(t=>t.id===document.documentElement.dataset.theme)?.name||'Padrão']]);break;
        case 'theme':chooseTheme(arg);break;
        case 'whoami':
          if(!signedIn()) return message('whoami','Sem perfil ativo','Selecione um perfil na tela de acesso.');
          pairs([['Profissional',app.currentProfile.name],['Função',app.currentProfile.role||'Não informada'],['Unidade',app.UnitsDB?.getActiveUnit()?.name||app.currentProfile.unit||'Não informada']]);break;
        case 'stats':pairs([['Pacientes',Object.keys(app.db||{}).length],['Perfis locais',app.profiles?.length||0],['Agendamentos',app.appointments?.length||0]]);break;
        case 'users':entries((app.profiles||[]).map(p=>[p.name,p.unit].filter(Boolean).join(' · ')),'Nenhum profissional cadastrado.');break;
        case 'patients':entries(Object.keys(app.db||{}).sort((a,b)=>a.localeCompare(b,'pt-BR')),'Nenhum paciente cadastrado.');break;
        case 'units':entries((app.UnitsDB?.get()||app.availableUnits||[]).map(u=>u.name||u),'Nenhuma unidade cadastrada.');break;
        case 'ping': {
          const token=epoch;
          const start=performance.now();
          requestAnimationFrame(()=>{
            if(!dialog.open||epoch!==token)return;
            pairs([['Rede do navegador',navigator.onLine?'Online':'Offline'],['Próximo quadro',(performance.now()-start).toFixed(1).replace('.',',')+' ms'],['Gerenciador de temas',window.PrescriptTheme?'Carregado':'Indisponível'],['Cadastro de unidades',app.UnitsDB?'Carregado':'Indisponível']]);
          });
          break;
        }
      }
    } catch { fail('Não foi possível consultar o aplicativo. Tente novamente.'); }
  }
  return {init,toggle,close,execute,print:record,get isOpen(){return !!dialog?.open},get isInitialized(){return !!dialog}};
}
