/* Prescript Visual · Guia complementar revisado, isolado por receita. */
(function () {
  'use strict';
  const plan = window.PrescriptPlan;
  const library = window.PrescriptLibrary;
  const byId = id => document.getElementById(id);
  let enabled = false, viewingGuide = false, attached = null, draft = null, dialog = null;
  let observing = false, pending = false, tab = 0, page = 0, voice = null;
  const getApp = () => window.App;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function svgPeriodIcon(period) {
    if (period === 'morning') {
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.22"></circle>
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
      </svg>`;
    }
    if (period === 'afternoon') {
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3v2M5.6 5.6l1.4 1.4M18.4 5.6l-1.4 1.4M3 13h2"></path>
        <path d="M8.5 13a4 4 0 0 1 7.6-1.6"></path>
        <path d="M7 19h10a3.5 3.5 0 0 0 .4-6.98A4.5 4.5 0 0 0 8.5 11.5 3.5 3.5 0 0 0 7 19z" fill="currentColor" fill-opacity="0.16"></path>
      </svg>`;
    }
    return `<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
    </svg>`;
  }

  function svgWholePill(color) {
    return `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="${color}" fill-opacity="0.18" stroke="${color}" stroke-width="2"></circle>
      <line x1="6.5" y1="12" x2="17.5" y2="12" stroke="${color}" stroke-width="1.8" stroke-linecap="round"></line>
    </svg>`;
  }

  function svgHalfPill(color) {
    return `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="none" stroke="${color}" stroke-opacity="0.32" stroke-width="1.4" stroke-dasharray="2.5 2.5"></circle>
      <path d="M12 2.8 A9.2 9.2 0 0 0 12 21.2 Z" fill="${color}" fill-opacity="0.72" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"></path>
    </svg>`;
  }

  function svgQuarterPill(color) {
    return `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="none" stroke="${color}" stroke-opacity="0.32" stroke-width="1.4" stroke-dasharray="2.5 2.5"></circle>
      <path d="M12 12 L12 2.8 A9.2 9.2 0 0 1 21.2 12 Z" fill="${color}" fill-opacity="0.72" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"></path>
    </svg>`;
  }

  function svgThreeQuarterPill(color) {
    return `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="none" stroke="${color}" stroke-opacity="0.32" stroke-width="1.4" stroke-dasharray="2.5 2.5"></circle>
      <path d="M12 12 L21.2 12 A9.2 9.2 0 1 1 12 2.8 Z" fill="${color}" fill-opacity="0.72" stroke="${color}" stroke-width="1.8" stroke-linejoin="round"></path>
    </svg>`;
  }

  function svgCapsule(color) {
    return `<svg width="22" height="18" viewBox="0 0 26 20" aria-hidden="true">
      <rect x="2" y="4" width="22" height="12" rx="6" fill="#ffffff" stroke="${color}" stroke-width="1.9"></rect>
      <path d="M13 4 H18 A6 6 0 0 1 18 16 H13 Z" fill="${color}" fill-opacity="0.72"></path>
      <line x1="13" y1="4" x2="13" y2="16" stroke="${color}" stroke-width="1.6"></line>
    </svg>`;
  }

  function svgDrop(color) {
    return `<svg width="18" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.6C12 2.6 5.5 10.2 5.5 14.8a6.5 6.5 0 0 0 13 0C18.5 10.2 12 2.6 12 2.6z" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-width="2" stroke-linejoin="round"></path>
    </svg>`;
  }
  function isHistoryPreviewActive() {
    const pane = document.querySelector('.preview-pane');
    if (pane && (pane.classList.contains('is-history-preview') || pane.classList.contains('is-history-empty'))) {
      return true;
    }
    const proSb = document.getElementById('prescription-pro-sidebar');
    if (proSb && proSb.classList.contains('is-prontuario-active')) return true;
    const prontPane = document.getElementById('panel-view-prontuario');
    if (prontPane && !prontPane.hidden) return true;
    const pront = document.getElementById('prontuario-panel');
    if (pront && !pront.classList.contains('hidden')) return true;
    if (
      document.body.classList.contains('agenda-mode-active') ||
      document.body.classList.contains('rt-mode-active') ||
      document.body.classList.contains('manual-mode-active')
    ) return true;
    return false;
  }
  function syncToolbarVisibility() {
    const tb = document.getElementById('vsg-preview-toolbar') || ensurePreviewToolbar();
    if (!tb) return;
    const container = document.getElementById('preview-container');
    if (!container || !enabled || isHistoryPreviewActive()) {
      tb.classList.remove('is-visible');
      return;
    }
    const anyGuide = container.querySelector(':scope > .vsg-a4-page');
    if (!anyGuide) {
      // App.render() acabou de reconstruir o DOM; preserva viewingGuide até a reinjeção imediata
      tb.classList.remove('is-visible');
      return;
    }
    const activeGuide = container.querySelector(':scope > .vsg-a4-page:not(.hidden):not(.page-inactive-pro)');
    viewingGuide = !!activeGuide;
    syncToggleButton();
    tb.classList.toggle('is-visible', viewingGuide);
  }
  function updatePaginationUi(container, preferredIndex) {
    const app = getApp();
    const pages = Array.from(container.children);
    const total = Math.max(1, pages.length);
    const targetIdx = (typeof preferredIndex === 'number')
      ? preferredIndex
      : (app ? (app.currentPage || 0) : 0);
    const current = Math.max(0, Math.min(targetIdx, total - 1));
    if (app) app.currentPage = current;

    pages.forEach((p, idx) => {
      if (idx === current) {
        p.classList.remove('page-inactive-pro', 'hidden');
        p.style.display = '';
      } else {
        p.classList.add('page-inactive-pro', 'hidden');
      }
    });

    const navControls = document.getElementById('nav-controls');
    if (navControls) navControls.classList.remove('hidden');
    const pageInd = document.getElementById('page-indicator');
    if (pageInd) pageInd.innerText = `Página ${current + 1} de ${total}`;
    const prevBtn = document.getElementById('prev-page');
    if (prevBtn) prevBtn.disabled = current === 0;
    const nextBtn = document.getElementById('next-page');
    if (nextBtn) nextBtn.disabled = current >= total - 1;

    if (typeof window.updatePageNavPills === 'function') {
      window.updatePageNavPills();
    }
    syncToolbarVisibility();
  }

  const esc = escapeHtml;
  const paths = {
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    heart:'M20 5c-2-2-6-2-8 1-2-3-6-3-8-1-5 5 1 11 8 16 7-5 13-11 8-16ZM4 12h4l2-3 3 6 2-3h5',
    clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
    people:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 21v-1a8 6 0 0 1 16 0v1M17 5a3 3 0 0 1 0 6m2 4q3 1 3 5',
    needle:'M16 3l5 5m-3-2-3 3M11 6l7 7M12 7l-9 9 5 5 9-9M5 19l-3 3M9 11l2 2m-5 1 2 2',
    moon:'M20 15a9 9 0 0 1-11-12A9.5 9.5 0 1 0 20 15M18 3v6m-3-3h6',
    play:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M10 8l6 4-6 4Z',
    drop:'M12 2Q5 10 5 15a7 7 0 1 0 14 0Q19 10 12 2Zm-3 13q0 2 2 3',
    ml:'M4 4h16l-2 17H6ZM5 9h6m-6 4h4m-3 4h5',
    pill:'M4 12l8-8a5.66 5.66 0 0 1 8 8l-8 8a5.66 5.66 0 0 1-8-8Zm4-4 8 8',
    home:'M2 11l10-9 10 9m-18-1v11h16V10m-11 4h6m-3-3v6',
    eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    spray:'M6 3h8v4H6ZM5 7h10v8h6v6H5ZM5 11h10',
    patch:'M3 3h18v18H3ZM8 8h8v8H8Z',sachet:'M5 2h14v20H5ZM5 6h14M5 18h14',
    check:'m4 12 5 5 11-11',close:'M5 5l14 14M5 19 19 5',next:'m9 5 7 7-7 7',prev:'m15 5-7 7 7 7',
    copy:'M8 8h13v13H8ZM16 5V3H3v13h2',edit:'m4 15 12-12 5 5L9 20l-6 1Zm10-10 5 5',
    print:'M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6Z',
    audio:'M3 9h4l5-5v16l-5-5H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
    link:'M14 4h6v6m0-6L9 15m1-10H4v15h15v-6'
  };
  function icon(name) {
    return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]||paths.book}"/></svg>`;
  }
  function qr(url) {
    const data=window.PrescriptQR?.[url];
    if(!data) return '';
    const [n,str]=data, bytes=atob(str);
    let path='';
    for(let i=0;i<n*n;i++) if(bytes.charCodeAt(i>>3)&(1<<(i%8))) path+=`M${i%n} ${Math.floor(i/n)}h1v1h-1Z`;
    return `<svg class="pv-qr" viewBox="-4 -4 ${n+8} ${n+8}" shape-rendering="crispEdges" role="img" aria-label="QR para material público"><rect x="-4" y="-4" width="${n+8}" height="${n+8}" fill="white"/><path d="${path}" fill="black"/></svg>`;
  }
  // O editor original pode armazenar HTML de formatação. Apenas texto chega ao guia.
  function plain(s) {
    const t=document.createElement('template');
    t.innerHTML=String(s??'').replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi,' ');
    return t.content.textContent.replace(/\s+/g,' ').trim();
  }
  function guideItem(x) {
    const {m,t,n,type,isCustomPoso,customPoso,q4,freq,sos,condition,ouGroupId,ouGroupStart,ouGroupMiddle,ouGroupEnd}=x.data||{};
    return {
      med:plain(x.med),text:plain(x.poso??x.data?.customPoso),usage:plain(x.usage),
      inject:type==='INJECT',sos:type==='SOS'||!!sos||!!condition,
      ouGroupId:ouGroupId||null, ouGroupStart:!!ouGroupStart, ouGroupMiddle:!!ouGroupMiddle, ouGroupEnd:!!ouGroupEnd,
      data:{m,t,n,type,isCustomPoso:!!(isCustomPoso||customPoso),q4:!!q4,freq:!!freq,sos:!!(sos||condition)}
    };
  }
  function mergeOuGuideItems(rawItems) {
    const merged = [];
    for (let i = 0; i < rawItems.length; ) {
      const it = rawItems[i];
      if (it.ouGroupId || it.ouGroupStart) {
        const group = [it];
        let j = i + 1;
        while (j < rawItems.length && (
          (it.ouGroupId && rawItems[j].ouGroupId === it.ouGroupId) ||
          (!it.ouGroupId && rawItems[j].ouGroupMiddle)
        )) {
          group.push(rawItems[j]);
          const isEnd = rawItems[j].ouGroupEnd;
          j++;
          if (!it.ouGroupId && isEnd) break;
        }
        if (group.length > 1) {
          const uniqueTexts = [...new Set(group.map(g => g.text).filter(Boolean))];
          merged.push({
            med: group.map(g => g.med).join(' OU '),
            text: uniqueTexts.length === 1 ? uniqueTexts[0] : group.map(g => `${g.med}: ${g.text}`).join(' OU '),
            usage: group[0].usage,
            inject: group.some(g => g.inject),
            sos: group.some(g => g.sos),
            data: { type: 'OU_GROUP', isCustomPoso: true, sos: group.some(g => g.sos) }
          });
          i = j;
          continue;
        }
      }
      merged.push(it);
      i++;
    }
    return merged;
  }
  function snapshot() {
    const app=getApp(), patient=byId('patient-name')?.value.trim()||'';
    const rawItems=(app?.items||[]).filter(x=>x && x.usage!=='CONDUTA' && x.data?.type!=='CONDUTA').map(guideItem);
    const items=mergeOuGuideItems(rawItems);
    const unit=plain(app?.UnitsDB?.getActiveUnit?.()?.name)||plain(app?.config?.title);
    const doctor=plain(app?.config?.docname);
    const obs=plain(app?.DOM?.obsInput?.value || byId('obs-input')?.value);
    // A troca de unidade altera o cabeçalho, sem invalidar a receita.
    const key=JSON.stringify([patient,doctor,obs,items,app?.currentProfile?.name,app?.currentProfile?.id]);
    return {patient,unit,doctor,obs,items,key};
  }
  function fresh(s) {
    const rows=s.items.map((it,i)=>plan.parseItemSchedule(it,i));
    return {...s,rows,config:rows.map(r=>({at:r.slots.map(()=>({time:'',moment:0})),start:'',date:'',ok:false})),
      mode:'illustrated', timeline:false, topics:[], includeQR:true, support:false, diary:false, review:false,
      care:Object.fromEntries(fields.map(([key])=>[key,''])), created:new Date().toLocaleDateString('pt-BR')};
  }
  function issueFor(d,r) {
    return plan.issue(r,d.config[r.index]);
  }
  function readiness(d) {
    if (!d.patient || !d.rows.length) return 'Informe o paciente e adicione um medicamento na receita.';
    for(const r of d.rows) {
      const issue=issueFor(d,r);
      if (issue) return `Item ${r.index+1} · ${issue}`;
      if (r.special && !d.config[r.index].ok) return `Confira a orientação do item ${r.index+1} na aba Rotina.`;
    }
    return '';
  }
  const brDate = s=>s.split('-').reverse().join('/');
  const momentText = s=>[s.moment,s.time].filter(Boolean).join(' · ')+(s.next?' (dia seguinte)':'');
  function visual(d) {
    const color='#0b4d75';
    const render = {pill:svgWholePill, capsule:svgCapsule,drop:svgDrop};
    if(!render[d.kind]) return icon(d.kind);
    if (d.n>4) return '';
    let icons = render[d.kind](color).repeat(Math.floor(d.n));
    const part = [null,svgQuarterPill,svgHalfPill,svgThreeQuarterPill][(d.n%1)*4];
    return icons+(part?part(color):'');
  }
  function doseChip(s,mode) {
    const p=s.period??(plan.minutes(s.time)<360?2:plan.minutes(s.time)<720?0:plan.minutes(s.time)<1080?1:2);
    return `<div class="pv-dose pv-p${p}"><div>${svgPeriodIcon(['morning','afternoon','night'][p])}${esc(momentText(s))}</div>
      <strong>${mode==='simple'?'':visual(s)}<span>${esc(s.label)}</span></strong></div>`;
  }
  const fields = [
    ['service','Equipe ou CAPS e telefone','Ex. Unidade de referência e telefone'],
    ['contact','Pessoa de confiança','Nome e telefone, com autorização'],
    ['next','Próximo retorno','', 'date'],
    ['test','Exame já agendado','Ex. nome do exame, data, hora e local'],
    ['signs','Sinais que percebo','O que muda no meu sono, humor ou comportamento?'],
    ['helps','O que me ajuda','O que combinamos para esses momentos?'],
    ['monitor','O que acompanhar','Exames ou efeitos a conversar no retorno']
  ];
  function extra(d) {
    const details=[];
    if (d.obs) details.push(['book','Orientações da receita',d.obs]);
    if (d.support) {
      fields.forEach(([k,title,,type])=>{
        if (d.care[k].trim()) details.push([k==='contact'?'people':k==='next'?'clock':'heart',title,type?brDate(d.care[k]):d.care[k]]);
      });
      details.push(['home','Se eu precisar de ajuda','Procure sua equipe ou o CAPS. Em perigo imediato, ligue para o SAMU 192 ou procure uma UPA ou pronto-socorro.']);
    }
    return details;
  }
  function rowBlock(d,r) {
    const cfg=d.config[r.index], vals=plan.resolve(r,cfg);
    return `<div class="pv-med ${r.special?'pv-special':''}">
      <div class="pv-heading"><span class="pv-num">${String(r.index+1).padStart(2,'0')}</span><b>${esc(r.med||'Sem nome')}</b>
        <span class="pv-type">${r.injection?icon('needle'):''}${esc(r.tag)}</span></div>
      <div class="pv-raw">${esc(r.text||'Posologia pendente')}${r.usage?' · '+esc(r.usage):''}</div>
      ${r.interval?`<div class="pv-note">${vals.length?'Ciclo de 24 horas a partir das '+cfg.start:'Defina o início do ciclo'} · Intervalo de ${r.interval} h</div>`:''}
      ${r.injection && cfg.date?`<div class="pv-note">Aplicação agendada para ${brDate(cfg.date)}</div>`:''}
      ${vals.length?`<div class="pv-doses">${vals.map(s=>doseChip(s,d.mode)).join('')}</div>`:''}
      </div>`;
  }
  function selected(d){return library.filter(t=>d.topics.includes(t.id));}
  // Horas conhecidas em ordem real. Períodos sem hora não ganham horários fictícios.
  function ordered(d) {
    const entries=d.rows.flatMap(r=>plan.resolve(r,d.config[r.index]).map(s=>[r,s]));
    const order = s => s.time ? (s.next?1440:0)+plan.minutes(s.time)
      : 2880+s.period*10+plan.moments[s.period].indexOf(s.moment);
    return entries.sort((a,b)=>order(a[1])-order(b[1]));
  }
  function timelineBlocks(d) {
    const list=[];
    for(const [r,s] of ordered(d)) {
      const when=momentText(s);
      const heading=`<div class="pv-k pv-when">${icon('clock')}${esc(when)}</div>`;
      list.push(heading+`<div class="pv-med pv-event">
        <div class="pv-heading"><span class="pv-num">${String(r.index+1).padStart(2,'0')}</span><b>${esc(r.med)}</b>
          <strong>${d.mode==='simple'?'':visual(s)}${esc(s.label)}</strong></div>
        <div class="pv-raw">${esc(r.text)}${r.usage?' · '+esc(r.usage):''}</div></div>`);
    }
    return list;
  }
  function blocks(d) {
    const list=d.timeline?timelineBlocks(d):[];
    for(const special of [false,true]) {
      const group=d.rows.filter(r=>r.special===special && (special||!d.timeline||!plan.resolve(r,d.config[r.index]).length));
      group.forEach((r,i)=>list.push((i?'':`<div class="pv-k">${special?'Orientações específicas':'Minha rotina'}</div>`)+rowBlock(d,r)));
    }
    if(!d.rows.length) list.push('<div class="pv-note">Adicione medicamentos à receita para preparar a rotina.</div>');
    extra(d).forEach(([key,title,body],i)=>list.push((!i?'<div class="pv-k">Meu plano de cuidado</div>':'')+
      `<div class="pv-card">${icon(key)}<div><b>${esc(title)}</b><div>${esc(body)}</div></div></div>`));
    selected(d).forEach((t,i)=>list.push((!i?'<div class="pv-k">Para saber mais</div>':'')+
      `<div class="pv-card">${icon(t.icon)}<div><b>${esc(t.title)}</b><div>${esc(t.text)}</div><small>${esc(t.source)} · ${new URL(t.url).hostname}</small></div>${d.includeQR?qr(t.url):''}</div>`));
    return list;
  }
  function tracking(d) {
    const home=d.mode==='home';
    const entries=ordered(d);
    const list=[];
    entries.forEach(([r,s],i)=>{
      const dates=Array.from({length:7},(_,i)=>`<span>${i+1}</span>`).join('');
      list.push((i?'':`<div class="pv-k">Registro de 7 dias · início ___ / ___ / ____</div>
        <div class="pv-note">Siga a duração da receita. Marque apenas após cada tomada, pela data real. ${home?'Registre as iniciais de quem acompanhou.':'Use um ✓.'}</div>`)+
        `<div class="pv-track"><div><b>${esc(r.med)}</b><div>${esc(momentText(s))} · ${esc(s.label)}</div><small>${esc(r.text)}</small></div><div><div>${dates}</div><div>${'<span></span>'.repeat(7)}</div></div></div>`);
    });
    if(home || d.mode==='family' || d.rows.some(r=>r.special)){
      list.push(`<div class="pv-k">Registro de cuidados e intercorrências</div><div class="pv-note">Anote o que aconteceu, inclusive aplicações ou uso se necessário, e como a pessoa ficou.</div>
        <div class="pv-grid-log"><b>Data / hora</b><b>Medicamento, dose e motivo</b><b>Resposta</b><b>Rubrica</b>${'<span></span>'.repeat(12)}</div>`);
    }
    if(d.diary)list.push(`<div class="pv-k">Meu diário de sono e humor</div><div class="pv-note">Anote como foi seu dia. Leve ao próximo encontro com a equipe.</div>
      <div class="pv-grid-log pv-journal"><b>Data</b><b>Como dormi</b><b>Como me senti</b><b>Efeitos ou dúvidas</b>${'<span></span>'.repeat(28)}</div>`);
    return list;
  }

  // Mede blocos inteiros no tamanho de impressão, inclusive com letra ampliada.
  function paginate(d) {
    const stage=document.createElement('div'), result=[];
    stage.className='pv-measure';
    stage.setAttribute('aria-hidden','true');
    document.body.append(stage);
    let paper, main, overflow=false;
    function sheet(log) {
      paper=document.createElement('div');
      paper.className='pv-paper pv-'+d.mode;
      paper.innerHTML=`<div class="pv-top"><div>${icon('book')} Prescript <b>Visual</b></div><span>${d.unit?esc(d.unit)+' · ':''}${esc(d.created)}</span></div>
        <div class="pv-title">${log?(d.mode==='home'?'Acompanhamento da residência':'Acompanhamento semanal'):'Meu guia de medicamentos'}</div>
        <div class="pv-name">${esc(d.patient||'Paciente não informado')}</div>
        <div class="pv-main"></div>
        <div class="pv-bottom"><span>${d.doctor?esc(d.doctor)+' · ':''}Guia complementar. Siga a receita e tire dúvidas com a equipe.</span><b>00 / 00</b></div>`;
      stage.append(paper);result.push(paper);
      main=paper.querySelector('.pv-main');
    }
    try {
      for (const log of [false,true]) {
        if(log && !d.diary && !['home','family'].includes(d.mode)) continue;
        const items=log?tracking(d):blocks(d);
        if(!items.length)continue;
        sheet(log);
        items.forEach(html=>{
          const block=document.createElement('div');
          block.className='pv-block';
          block.innerHTML=html;
          main.append(block);
          if (main.scrollHeight > main.clientHeight && main.children.length>1) {
            block.remove();sheet(log);main.append(block);
          }
          if(main.scrollHeight > main.clientHeight+1 || main.scrollWidth>main.clientWidth+1 || paper.scrollHeight>paper.clientHeight+1 || paper.scrollWidth>paper.clientWidth+1) overflow=true;
        });
      }
      result.forEach((el,i)=>{
        el.querySelector('.pv-bottom b').textContent=`${i+1} / ${result.length}`;
        const body=el.querySelector('.pv-main');
        if(!body.querySelector('.pv-med,.pv-track,.pv-grid-log')) {
          el.querySelector('.pv-title').textContent=body.querySelector('.pv-qr')?'Orientações e apoio':'Meu plano de cuidado';
        }
        if(body.querySelector('.pv-journal') && body.children.length===1) {
          el.querySelector('.pv-title').textContent='Acompanhamento semanal';
          body.querySelector('.pv-journal').style.gridAutoRows='minmax(44px,auto)';
          const rowSize=Math.floor((body.getBoundingClientRect().bottom-body.querySelector('.pv-journal').getBoundingClientRect().top-90)/7);
          if(rowSize>44)body.querySelector('.pv-journal').style.gridTemplateRows='auto repeat(7,'+rowSize+'px)';
        }
        if(body.scrollHeight>body.clientHeight+1)overflow=true;
        el.remove();
      });
      return {result,overflow};
    } finally {stage.remove();}
  }

  function quickSymbol(symbol) {
    if(symbol==='clock')return icon('clock');
    const sun='<circle cx="20" cy="20" r="9.5" fill="#ffcf54" stroke="#8a5000"/><path stroke="#8a5000" d="M20 2v5m0 26v5M2 20h5m26 0h5M7 7l4 4m18 18 4 4M7 33l4-4m18-18 4-4"/>';
    const moon='<path d="M27 30A15 15 0 0 1 13 5a16 16 0 1 0 21 22q-3 2-7 3Z" stroke="#233d76" fill="#92b3fd"/><path d="m27 3 1.9 5.7L35 11l-6.1 1.9L27 19l-2-6.1-6-1.9 6-2.3Z" fill="#233d76" stroke="none"/>';
    const cloud='<path d="M16 35a6 6 0 1 1 0-12 9 9 0 0 1 17 2 5 5 0 0 1 0 10Z" fill="#c8e8fa" stroke="#155375"/>';
    return `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none">${symbol==='morning'?sun:symbol==='night'?moon:`<g transform="scale(.82)">${sun}</g>${cloud}`}</svg>`;
  }

  const columnTitles=['Manhã','Tarde','Noite'];
  const columnKeys=['morning','afternoon','night'];
  function doseMark({slot,label,detail}) {
    const split=label.lastIndexOf(' ');
    const glyph=slot.kind==='drop'?svgDrop('#0b4d75'):slot.n<=3 || slot.kind==='ml'?visual(slot):'';
    return `<div class="pq-mark">
      <div class="pq-count">${glyph?`<span class="pq-glyph">${glyph}</span>`:''}${esc(label.slice(0,split))}</div>
      <span class="pq-unit">${esc(label.slice(split+1))}</span>
      ${detail?`<span class="pq-detail">${esc(detail)}</span>`:''}
    </div>`;
  }
  function quickBlock(row,start) {
    const {med,doses,notes,literal,periods,pendingInterval}=plan.periodGrid(row,start);
    const displayName=esc(med.replace(/(\d)\s+(?=(?:mg|mcg|g|µg|ml|ui|%)(?:\b|$))/gi,'$1\u00a0'));
    const name=`<div role="rowheader" class="pq-med">${displayName}</div>`;
    if(literal||pendingInterval){
      const interval=pendingInterval?`<strong class="pq-clock">${quickSymbol('clock')}${esc(doses[0].label)} · ${esc(doses[0].when)}</strong>`:'';
      const tag=row.prn?'Se necessário':row.injection?'Aplicação':'';
      return `<div class="pq-row" role="row">${name}<div role="cell" aria-colspan="3" class="pq-exception">${interval}
        ${tag?`<strong class="pq-flag">${tag}</strong>`:''}${notes.map(note=>`<div>${esc(note)}</div>`).join('')}</div></div>`;
    }
    const cells=periods.map((entries,i)=>`<div role="cell" class="pq-cell pq-${columnKeys[i]}${entries.length?' pq-on':''}">
      ${entries.length?entries.map(doseMark).join(''):'<span class="pq-dash" aria-label="Sem dose">—</span>'}</div>`).join('');
    return `<div class="pq-row" role="row"><div role="rowheader" class="pq-med">${displayName}
      ${notes.map(note=>`<div class="pq-note">${esc(note)}</div>`).join('')}</div>${cells}</div>`;
  }

  // Mede na escala real da impressão. Só duplica depois de fechar cada meia folha.
  function doubleSheets(d) {
    const stage=document.createElement('div');
    stage.className='pv-measure';
    stage.setAttribute('aria-hidden','true');
    document.body.append(stage);
    const result=[];
    let body,overflow=false;
    function nextPage() {
      const paper=document.createElement('div');
      paper.className='pv-paper pq-sheet';
      paper.innerHTML=`<section class="pq-half">
        <div class="pq-head"><div>
          ${d.unit?`<div class="pq-institution">${esc(d.unit)}</div>`:''}
          <strong>Meus remédios</strong><div>${esc(d.patient)}</div></div>
        <div class="pq-date"><b>Prescript</b>${esc(d.created)}</div></div>
        <div class="pq-table" role="table" aria-label="Doses por período">
          <div class="pq-cols" role="row"><span role="columnheader">Remédio</span>${columnTitles.map((title,i)=>`<span role="columnheader" class="pq-${columnKeys[i]}">${quickSymbol(columnKeys[i])}${title}</span>`).join('')}</div>
          <div class="pq-body" role="rowgroup"></div>
        </div>
        <div class="pq-bottom"><span>O traço (—) indica que não há dose nesse período.</span><b></b></div>
      </section>`;
      body=paper.querySelector('.pq-body');
      stage.append(paper);result.push(paper);
    }
    const blocks=d.rows.map(r=>quickBlock(r,d.config[r.index].start));
    if(d.obs)blocks.push(`<div class="pq-row pq-literal" role="row"><div role="cell" aria-colspan="4"><b>Lembrete</b> · ${esc(d.obs)}</div></div>`);
    const fits=el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1;
    try {
      nextPage();
      for(const html of blocks) {
        body.insertAdjacentHTML('beforeend',html);
        if(!fits(body) && body.childElementCount>1) {
          const moving=body.lastElementChild;
          moving.remove();nextPage();body.append(moving);
        }
        if(!fits(body))overflow=true;
      }
      result.forEach((paper,i)=>{
        const half=paper.firstElementChild, list=half.querySelector('.pq-body');
        half.querySelector('.pq-bottom b').textContent=result.length>1?`Parte ${i+1} de ${result.length}`:'';
        if(list.childElementCount<=4){
          half.classList.add('pq-large');
          if(!fits(list)||!fits(half))half.classList.remove('pq-large');
        }
        if(!fits(list)||!fits(half))overflow=true;
        paper.insertAdjacentHTML('beforeend',`<div aria-hidden="true" class="pq-cut"><svg width="22" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="5" cy="6" r="3"/><circle cx="5" cy="18" r="3"/><path d="m7 8 15 10M7 16 22 6"/></svg></div>`);
        paper.append(half.cloneNode(true));
        paper.remove();
      });
      return {result,overflow};
    } finally {stage.remove();}
  }
  function quickGuide() {
    if(dialog)return;
    if(isHistoryPreviewActive()||document.body.classList.contains('lme-mode-active'))return notify('Abra a receita para gerar o guia.');
    const s=snapshot();
    if(attached && attached.key!==s.key)detach();
    if(attached) {
      const c=byId('preview-container'), idx=[...c.children].findIndex(p=>p.matches('.vsg-a4-page'));
      if(idx>=0&&!viewingGuide){updatePaginationUi(c,idx);return;}
      if(!attached.quick)return open();
      detach();return;
    }
    if(!s.items.length)return notify('Adicione um medicamento para gerar o guia.','warning');
    if(!s.patient)return notify('Preencha o nome do paciente para gerar o guia.','warning');
    const d=fresh(s);
    const incomplete=d.rows.find(r=>!r.med||!r.text.replace(/^uso\s*:\s*/i,'').trim());
    if(incomplete)return notify(`Complete a posologia do item ${incomplete.index+1} na receita.`,'warning');
    d.quick=true;
    attached=d;enabled=true;viewingGuide=true;
    renderIntoPreview(true);
  }
  function quickSummary(d) {
    const lines=['Meus remédios · '+d.created];
    d.rows.map(r=>plan.periodGrid(r,d.config[r.index].start)).forEach(({med,doses,notes})=>{
      lines.push('',med,...doses.map(d=>d.when+' — '+d.label),...notes);
    });
    if(d.obs)lines.push('',d.obs);
    return lines.join('\n');
  }

  function summary(d) {
    if(d.quick)return quickSummary(d);
    const lines=['Guia de medicamentos · '+d.created,'Confira a receita e tire dúvidas com a equipe.'];
    for(const r of d.rows) {
      const cfg=d.config[r.index];
      lines.push('',`${r.index+1}. ${r.med} · ${r.tag}`,r.text);
      if(r.usage) lines.push(r.usage);
      if(r.interval)lines.push('Ciclo de 24 horas');
      for (const v of plan.resolve(r,cfg)) lines.push(`• ${momentText(v)} — ${v.label}`);
      if(r.injection&&cfg.date) lines.push('Aplicação agendada para '+brDate(cfg.date));
    }
    for (const [,title,text] of extra(d)) lines.push('',title,text);
    for (const t of selected(d)) lines.push('',t.title,t.text,...(d.includeQR?[t.url]:[]));
    return lines.join('\n');
  }
  function textField(label,bind,value,type='text',placeholder='') {
    return `<label class="pv-field"><span>${esc(label)}</span><input type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" data-bind="${bind}" maxlength="190" autocomplete="off"></label>`;
  }
  function selectField(label,bind,value,options) {
    return `<label class="pv-field"><span>${label}</span><select data-bind="${bind}">${Object.entries(options).map(([k,s])=>`<option value="${k}"${String(value)===k?' selected':''}>${esc(s)}</option>`).join('')}</select></label>`;
  }
  function check(label,bind,value) {
    return `<label class="pv-check"><input type="checkbox" data-bind="${bind}" ${value?'checked':''}><span>${label}</span></label>`;
  }
  const cmd=(action,label,glyph,cls='')=>`<button type="button" class="${cls}" data-do="${action}" aria-label="${esc(label)}" title="${esc(label)}">${icon(glyph)}${cls.includes('pv-square')?'':`<span>${esc(label)}</span>`}</button>`;
  function routine() {
    return `<div class="pv-pair">${selectField('Apresentação do guia','mode',draft.mode,plan.formats)}
      <div class="pv-tip" id="pv-style-tip"></div></div>
      ${check('Organizar por horário em vez de medicamento','timeline',draft.timeline)}
      ${draft.rows.map((r,i)=>{
        const cfg=draft.config[i],bind='config.'+i;
        return `<section class="pv-editor-item" data-item="${i}">
          <div class="pv-heading"><span class="pv-num">${String(i+1).padStart(2,'0')}</span><b>${esc(r.med||'Sem nome')}</b><span class="pv-type${r.special?' pv-amber':''}">${r.tag}</span></div>
          <p>${esc(r.text||'Posologia pendente')}${r.usage?' · '+esc(r.usage):''}</p>
          ${r.special?`
            ${r.injection&&!r.prn?textField('Próxima aplicação já agendada (opcional)',bind+'.date',cfg.date,'date'):''}
            <div class="pv-tip">${r.prn?'Revise o motivo, a dose, o intervalo e o limite de uso. Não entra na rotina fixa.':r.injection?'A data deve ser confirmada pela equipe.':'Texto original sem horários inferidos. Se houver dúvida, corrija a receita antes de prosseguir.'}</div>
            ${check('Conferi a orientação na receita.',bind+'.ok',cfg.ok)}`:
            r.interval?`<div class="pv-pair">${textField('Início do ciclo de '+r.interval+' em '+r.interval+' h',bind+'.start',cfg.start,'time')}
              <div class="pv-times" id="pv-times-${i}"></div></div>`:
            r.slots.map((s,j)=>s.time?`<div class="pv-times">${momentText(s)} · ${s.label}</div>`:
             `<div class="pv-pair">${s.fixed?`<div>${plan.moments[s.period][s.fixed]} · ${s.label}</div>`:selectField(s.label,bind+'.at.'+j+'.moment',cfg.at[j].moment,plan.moments[s.period])}
              ${textField('Hora opcional',bind+'.at.'+j+'.time',cfg.at[j].time,'time')}</div>`).join('')}
          <div id="pv-issue-${i}" class="pv-issue"></div></section>`;
      }).join('') || '<p>Adicione um medicamento no formulário da receita. Você já pode consultar a biblioteca.</p>'}
      ${draft.obs?`<p>Orientações gerais · ${esc(draft.obs)}</p>`:''}`;
  }
  function support() {
    const d=draft;
    return `<h3>Saúde mental e rede de apoio</h3><p>Combine o plano com a pessoa atendida. Inclua apenas informações autorizadas para entrega ao paciente ou cuidador.</p>
      <section class="pv-editor-item">${check('Incluir meu plano de cuidado e ajuda em crise','support',d.support)}
      <div id="pv-care-fields" ${d.support?'':'hidden'}>${fields.map(([k,title,hint,type])=>textField(title,'care.'+k,d.care[k],type,hint)).join('')}
      <p>O guia também indica o CAPS, o SAMU 192 e os serviços de urgência.</p></div></section>
      <section class="pv-editor-item">${check('Adicionar diário de sono e humor para 7 dias','diary',d.diary)}
      <p>Espaço para registrar sono, humor, efeitos percebidos e dúvidas para o retorno.</p></section>
      <section class="pv-editor-item">${selectField('Perfil de leitura e acompanhamento','mode',d.mode,plan.formats)}<p>Cuidador e Residência terapêutica incluem uma folha de acompanhamento das tomadas e um espaço para intercorrências.</p></section>`;
  }
  function catalog() {
    return `<h3>Orientações para levar</h3><p>Selecione os materiais com o paciente. Os links abrem fontes públicas externas, sem enviar a receita.</p>
      ${check('Imprimir QR Codes dos materiais selecionados','includeQR',draft.includeQR)}
      ${library.map((t,i)=>`${!i||t.mental!==library[i-1].mental?`<h4>${t.mental?'Saúde mental':'Cuidados gerais'}</h4>`:''}
      <section class="pv-editor-item pv-lib"><label><input type="checkbox" data-topic="${t.id}" ${draft.topics.includes(t.id)?'checked':''}>${icon(t.icon)}<b>${esc(t.title)}</b></label>
      <p>${esc(t.text)}</p><a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${esc(t.source)}${icon('link')}</a></section>`).join('')}`;
  }
  function reviewPane() {
    return `<h3>Revisar e entregar</h3>
      <p>Confira todas as páginas com o paciente. Peça que mostre como vai seguir as orientações em casa.</p>
      <section class="pv-editor-item">${check('Conferi paciente, doses, horários, duração, contatos e materiais.','review',draft.review)}
      <div class="pv-tools">${cmd('listen','Ouvir guia','audio')}${cmd('copy','Copiar resumo','copy')}${cmd('print','Imprimir ou salvar PDF','print','pv-primary')}</div>
      <p>O resumo omite o nome do paciente, mas pode incluir informações sensíveis. Compartilhe apenas com autorização. A leitura usa uma voz local em português quando disponível.</p></section>
      <section class="pv-editor-item"><b>Impressão conjunta</b><p>Ao anexar, o guia acompanha a receita atual. Alterações na prescrição ou no paciente exigem uma nova revisão.</p></section>`;
  }
  const tabs = [['clock','Rotina'],['heart','Apoio'],['book','Biblioteca'],['check','Revisão']];
  function present(i) {
    tab=i;
    if(i===3)page=0;
    dialog.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.tab===i)));
    const left=byId('pv-form');
    left.innerHTML=[routine,support,catalog,reviewPane][i]();
    left.scrollTop=0;
    byId('pv-mobile').checked=false;
    refresh();
  }

  let preview = [], tooLong=false;
  const notify=(message,type='info')=>getApp()?.showNotification?.(message,type);
  function resize() {
    const space=byId('pv-space');
    if(!space?.clientWidth || !space.firstElementChild)return;
    const el=space.firstElementChild;
    el.style.transform=`scale(${Math.max(.1,Math.min((space.clientWidth-8)/el.offsetWidth,(space.clientHeight-8)/el.offsetHeight))})`;
  }
  function showPage() {
    page=Math.min(preview.length-1,Math.max(0,page));
    byId('pv-space').replaceChildren(preview[page]);
    byId('pv-index').textContent=`Folha ${page+1} de ${preview.length}`;
    dialog.querySelector('[data-do=prev]').disabled=!page;
    dialog.querySelector('[data-do=next]').disabled=page===preview.length-1;
    resize();
  }
  const alertText=s=>{byId('pv-msg').textContent=s;};
  function refresh() {
    if (!dialog) return;
    const tip=byId('pv-style-tip');
    if(tip) tip.textContent=({
      illustrated:'Dose e figura ao lado da orientação original.',simple:'Menos figuras e mais espaço entre instruções.',
      icons:'Símbolos maiores e uma tomada por linha.',large:'Texto ampliado para facilitar a leitura.',
      family:'Controle de 7 dias para a pessoa que ajuda.',home:'Registro de tomadas e rubricas por 7 dias.'
    })[draft.mode];
    const care=byId('pv-care-fields');
    if(care) care.hidden=!draft.support;
    if(tab===0) draft.rows.forEach(r=>{
      byId('pv-issue-'+r.index).textContent=issueFor(draft,r);
      if(r.interval) byId('pv-times-'+r.index).textContent=plan.resolve(r,draft.config[r.index]).map(momentText).join(' · ');
    });
    const {result,overflow}=paginate(draft);
    preview=result;tooLong=overflow;
    showPage();
    const issue=readiness(draft) || (overflow?'Há texto demais em uma seção. Revise antes de imprimir.':'');
    alertText(issue || (tab===3 && !draft.review?'Confirme a revisão do guia.':''));
    dialog.querySelectorAll('[data-do=print],[data-do=copy],[data-do=listen]').forEach(b=>{b.disabled=!!issue||!draft.review;});
    const primary=byId('pv-submit');
    primary.disabled=tab===3 && (!!issue||!draft.review);
    primary.innerHTML=`<span>${tab===3?(attached?'Atualizar guia':'Anexar guia'):'Continuar'}</span>${icon(tab===3?'check':'next')}`;
  }
  function stopVoice() {
    if(voice) { window.speechSynthesis?.cancel();voice=null; }
    const btn=dialog?.querySelector('[data-do=listen] span');
    if(btn)btn.textContent='Ouvir guia';
  }
  function speak(d) {
    if(voice) return stopVoice();
    const synth=window.speechSynthesis;
    const voices=synth?.getVoices().filter(v=>v.localService && /^pt\b/i.test(v.lang));
    if(!voices?.length) return alertText('Não há voz local em português disponível neste navegador.');
    const speech=new SpeechSynthesisUtterance(summary(d).replace(/https:\S+/g,''));
    speech.voice=voices.find(v=>/pt[-_]BR/i.test(v.lang))||voices[0];
    speech.lang=speech.voice.lang;
    speech.onend=speech.onerror=()=>{if(voice===speech)stopVoice();};
    voice=speech;
    dialog.querySelector('[data-do=listen] span').textContent='Parar leitura';
    synth.speak(speech);
  }
  function onEdit(e) {
    const input=e.target;
    if (input.id==='pv-mobile') {resize();return;}
    if (!input.dataset.bind && !input.dataset.topic) return;
    stopVoice();
    const val=input.type==='checkbox'?input.checked:input.value;
    if(input.dataset.topic) {
      const id=input.dataset.topic;
      draft.topics=draft.topics.filter(x=>x!==id);
      if(val) draft.topics.push(id);
    } else {
      const keys=input.dataset.bind.split('.');
      const prop=keys.pop();
      keys.reduce((o,key)=>o[key],draft)[prop]=val;
    }
    if(input.dataset.bind!=='review') {
      draft.review=false;
      page=0;
    }
    refresh();
    const item=input.closest('[data-item]');
    const block=item?preview.findIndex(p=>[...p.querySelectorAll('.pv-num')].some(n=>+n.textContent===+item.dataset.item+1)): -1;
    if(block>=0) page=block;
    if(input.dataset.topic && val)page=preview.findIndex(p=>p.textContent.includes(library.find(t=>t.id===input.dataset.topic).title));
    if(input.dataset.bind==='diary'&&val) page=preview.length-1;
    if(input.dataset.bind?.startsWith('care.')||input.dataset.bind==='support')page=preview.findIndex(p=>p.textContent.includes('Meu plano de cuidado'));
    showPage();
  }
  function close() {
    if(!dialog)return;
    stopVoice();
    const prev=dialog;
    dialog=null;draft=null;preview=[];
    prev.close();prev.remove();
    window.removeEventListener('resize',resize);
  }
  function current(d, s=snapshot()) {
    if (!d||d.key!==s.key) {
      close();detach();
      notify('A receita mudou. Prepare o guia novamente.','warning');
      return false;
    }
    if(d===draft && d.unit!==s.unit) {
      draft.unit=s.unit;
      draft.review=false;
      refresh();
    }
    return true;
  }
  function handleClick(e) {
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.tab!=null) {stopVoice();present(+b.dataset.tab);return;}
    const action=b.dataset.do;
    if(action==='close')return close();
    if(action==='zoom'){
      const zoom=dialog.querySelector('.pv-right').classList.toggle('pv-zoom');
      b.setAttribute('aria-pressed',String(zoom));
      b.title=zoom?'Ajustar à página':'Ampliar página';
      b.setAttribute('aria-label',b.title);
      return;
    }
    if(action==='prev'||action==='next'){page+=(action==='prev'?-1:1);showPage();return;}
    if(action==='remove') {close();detach();notify('Guia removido da receita.');return;}
    if(action==='submit' && tab<3) return present(tab+1);
    if(!current(draft)||!draft.review||readiness(draft)||tooLong)return;
    if(action==='listen')return speak(draft);
    if(action==='copy')return copyWhatsAppSummary(draft);
    attached=draft;enabled=true;viewingGuide=true;
    close();renderIntoPreview(true);
    if(action==='print') printGuideOnly();
    else if(enabled)byId('vsg-preview-toolbar')?.querySelector('[data-do=edit]')?.focus({preventScroll:true});
  }
  function open() {
    if(dialog)return;
    if(isHistoryPreviewActive()||document.body.classList.contains('lme-mode-active'))return notify('Abra a receita para preparar o guia.');
    // Não força a escrita dos dados da prévia na receita ao abrir o painel.
    const s=snapshot();
    if(attached?.key!==s.key && attached)detach();
    draft=attached?structuredClone(attached):fresh(s);
    draft.unit=s.unit;
    draft.review=false;
    draft.quick=false;
    page=0;
    dialog=document.createElement('dialog');
    dialog.id='pv-studio';
    dialog.setAttribute('aria-labelledby','pv-title');
    dialog.innerHTML=`<div class="pv-head"><span class="pv-brand">${icon('book')}</span><div><h2 id="pv-title">Prescript Visual</h2>
      <div>${esc(draft.patient||'Guia de medicamentos')} · ${draft.rows.length} ${draft.rows.length===1?'item':'itens'}</div></div>
      ${cmd('close','Fechar','close','pv-square')}</div>
      <div class="pv-body"><div class="pv-left"><nav aria-label="Seções do guia">${tabs.map(([g,t],i)=>`<button type="button" data-tab="${i}">${icon(g)}${t}</button>`).join('')}</nav>
        <div id="pv-form"></div></div>
        <div class="pv-right"><div id="pv-space" tabindex="0" aria-label="Prévia do guia"></div><div class="pv-pager">${cmd('prev','Página anterior','prev','pv-square')}<span id="pv-index"></span>${cmd('next','Próxima página','next','pv-square')}${cmd('zoom','Ampliar página','eye','pv-square')}</div></div>
      </div>
      <div id="pv-msg" role="status"></div>
      <div class="pv-foot">${attached?cmd('remove','Remover','close','pv-remove'):''}
        <label class="pv-mobile">${icon('eye')} Ver guia<input id="pv-mobile" type="checkbox"></label>
        <button type="button" id="pv-submit" class="pv-primary" data-do="submit"></button></div>`;
    document.body.append(dialog);
    byId('pv-space').onclick=()=>dialog.querySelector('[data-do=zoom]').click();
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('click',handleClick);
    dialog.addEventListener('input',onEdit);
    dialog.addEventListener('keydown',e=>{e.stopPropagation();});
    window.addEventListener('resize',resize);
    dialog.showModal();
    window.speechSynthesis?.getVoices();
    present(0);
    requestAnimationFrame(resize);
  }

  function syncToggleButton() {
    const nav=byId('nav-item-guide');
    if(nav){
      nav.dataset.attached=String(enabled);
      nav.title=enabled?'Guia de medicamentos anexado':'Guia de medicamentos';
      nav.setAttribute('aria-label',nav.title);
    }
    const btn=byId('btn-visual-guide-toggle');
    if(!btn)return;
    btn.classList.toggle('is-active',enabled);
    btn.setAttribute('aria-pressed',String(enabled));
    btn.title=enabled?(attached.quick&&viewingGuide?'Remover guia':viewingGuide?'Personalizar guia':'Ver guia anexado'):'Gerar duas cópias do guia na mesma folha';
  }
  const needsTime=r=>r.interval && !r.recorded && !plan.quickEntry(r).literal;
  function getMenuState() {
    const outside=isHistoryPreviewActive() || document.body.matches('.lme-mode-active,.ward-mode-active');
    const s=snapshot();
    if(attached && attached.key!==s.key)detach();
    const ready=!outside && Boolean(s.patient) && s.items.length>0;
    const info=outside?'Volte à prescrição para preparar o guia.':
      !ready?'Preencha o nome do paciente e inclua os medicamentos na prescrição para gerar o guia.':
      attached?(attached.quick?'Guia em duas vias anexado à receita.':'Guia personalizado anexado à receita.'):
      'O guia em duas vias organiza as doses por manhã, tarde e noite. A prévia mostra uma via e a impressão gera duas por folha A4.';
    return {
      outside,
      ready,
      attached: !!attached,
      quick: !!attached?.quick,
      needsTime: !!(attached?.quick && attached.rows.some(needsTime)),
      patient: s.patient || '',
      itemCount: s.items.length,
      unit: s.unit || '',
      info
    };
  }
  function runMenuAction(action) {
    const outside=isHistoryPreviewActive() || document.body.matches('.lme-mode-active,.ward-mode-active');
    const s=snapshot();
    if(action==='prescribe'){
      byId('nav-item-prescription')?.click();
      if(!outside)byId(s.patient?'med-search':'patient-name')?.focus();
      return true;
    }
    if(!current(s))return false;
    if(action==='add'&&!attached){byId('nav-item-prescription')?.click();quickGuide();return true;}
    if(action==='view'&&attached){byId('nav-item-prescription')?.click();viewingGuide=true;renderIntoPreview(true);return true;}
    if(action==='edit'){open();return true;}
    if(action==='times'){openTimes();return true;}
    if(action==='remove'){detach();return true;}
    if(action==='whatsapp'){copyWhatsAppSummary();return true;}
    if(action==='print'){printGuideOnly();return true;}
    return false;
  }
  function openMenu() {
    if(dialog)return;
    const outside=isHistoryPreviewActive() || document.body.matches('.lme-mode-active,.ward-mode-active');
    const s=snapshot();
    if(attached && attached.key!==s.key)detach();
    const ready=!outside && s.patient && s.items.length;
    const info=outside?'Volte à prescrição para preparar o guia.':
      !ready?'Preencha o nome do paciente e inclua os medicamentos na prescrição para gerar o guia.':
      attached?(attached.quick?'Guia em duas vias anexado à receita.':'Guia personalizado anexado à receita.'):
      'O guia em duas vias organiza as doses por manhã, tarde e noite. A prévia mostra uma via e a impressão gera duas por folha A4.';
    dialog=document.createElement('dialog');
    dialog.id='pv-studio';
    dialog.className='pq-times ps-guide-menu';
    dialog.setAttribute('aria-labelledby','pv-title');
    dialog.innerHTML=`<div class="pv-head"><span class="pv-brand">${icon('book')}</span><div>
      <h2 id="pv-title">Guia de medicamentos</h2>
      <div>${ready?esc(s.patient)+' · '+s.items.length+(s.items.length===1?' medicamento':' medicamentos'):esc(s.unit)}</div></div>
      ${cmd('close','Fechar','close','pv-square')}</div>
      <div id="pv-form"><p>${info}</p>
      ${!ready?cmd('prescribe','Ir para prescrição','edit','pv-primary'):
        (attached?cmd('view','Ver guia anexado','eye','pv-primary'):cmd('add','Adicionar guia em duas vias','book','pv-primary'))}
      ${attached?.quick && attached.rows.some(needsTime)?cmd('times','Definir horários','clock'):''}
      ${outside?'':cmd('edit','Configurar guia personalizado','edit')}
      ${attached&&!outside?cmd('remove','Remover guia da receita','close'):''}</div>`;
    document.body.append(dialog);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('click',e=>{
      const action=e.target.closest('button')?.dataset.do;
      if(!action)return;
      close();
      if(action==='close')return;
      if(action==='prescribe'){
        byId('nav-item-prescription')?.click();
        if(!outside)byId(s.patient?'med-search':'patient-name')?.focus();
        return;
      }
      if(!current(s))return;
      if(action==='add'&&!attached)quickGuide();
      if(action==='view'&&attached){viewingGuide=true;renderIntoPreview(true);}
      if(action==='edit')open();
      if(action==='times')openTimes();
      if(action==='remove')detach();
    });
    dialog.showModal();
  }
  function openTimes() {
    if(dialog||!attached?.quick||!current(attached))return;
    const rows=attached.rows.filter(needsTime);
    if(!rows.length)return;
    const guide=attached;
    dialog=document.createElement('dialog');
    dialog.id='pv-studio';
    dialog.className='pq-times';
    dialog.setAttribute('aria-labelledby','pv-title');
    dialog.innerHTML=`<div class="pv-head"><span class="pv-brand">${icon('clock')}</span>
      <h2 id="pv-title">Horários do guia</h2>${cmd('close','Fechar','close','pv-square')}</div>
      <div id="pv-form"><p>Informe a primeira dose para distribuir as tomadas na tabela. Deixe em branco para manter apenas o intervalo da receita.</p>
      ${rows.map(r=>`<section class="pv-editor-item" data-index="${r.index}">
        <b>${esc(r.med)}</b><p>${esc(r.text)}</p>
        ${textField('Hora da primeira dose','start',guide.config[r.index].start,'time')}
        <div class="pv-times" aria-live="polite"></div></section>`).join('')}</div>
      <div class="pv-foot">${cmd('cancel','Cancelar','close')}${cmd('apply','Aplicar ao guia','check','pv-primary')}</div>`;
    document.body.append(dialog);
    const fields=[...dialog.querySelectorAll('input')];
    const starts=()=>fields.map(f=>f.value);
    const update=()=>fields.forEach((f,i)=>{
      const times=plan.resolve(rows[i],{start:f.value});
      f.closest('section').querySelector('.pv-times').textContent=times.map(t=>t.time+(t.next?' (+1 dia)':'')).join(' · ');
    });
    dialog.addEventListener('input',update);
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('click',e=>{
      const action=e.target.closest('button')?.dataset.do;
      if(action==='close'||action==='cancel')return close();
      if(action!=='apply'||guide!==attached||!current(guide))return;
      if(fields.some(f=>!f.reportValidity()))return;
      starts().forEach((start,i)=>{guide.config[rows[i].index].start=start;});
      close();
      renderIntoPreview(true);
    });
    update();
    dialog.showModal();
  }
  function ensurePreviewToolbar() {
    const pane=document.querySelector('.preview-pane');
    if(!pane)return null;
    let tb=byId('vsg-preview-toolbar');
    if(tb)return tb;
    tb=document.createElement('div');
    tb.id='vsg-preview-toolbar';
    tb.setAttribute('role','region');
    tb.setAttribute('aria-label','Guia anexado à receita atual');
    tb.innerHTML=cmd('times','Horários','clock','vsg-tb-btn')+cmd('edit','Personalizar','edit','vsg-tb-btn')+cmd('copy','Copiar resumo','copy','vsg-tb-btn')+cmd('print','Imprimir guia','print','vsg-tb-btn is-primary');
    tb.querySelector('[data-do=copy]').id='vsg-btn-copy-wa';
    tb.querySelector('[data-do=print]').id='vsg-btn-print-only';
    tb.addEventListener('click',e=>{
      const action=e.target.closest('button')?.dataset.do;
      if(action==='times')openTimes();
      if(action==='edit')open();
      if(action==='copy')copyWhatsAppSummary();
      if(action==='print')printGuideOnly();
    });
    pane.append(tb);
    return tb;
  }
  function detach() {
    if(dialog?.classList.contains('pq-times'))close();
    enabled=false;viewingGuide=false;attached=null;
    syncToggleButton();
    const c=byId('preview-container');
    if(c?.querySelector(':scope > .vsg-a4-page')){
      c.querySelectorAll(':scope > .vsg-a4-page').forEach(el=>el.remove());
      if(!isHistoryPreviewActive() && c.children.length) updatePaginationUi(c);
    }
    syncToolbarVisibility();
  }
  function renderIntoPreview(force=false) {
    const c=byId('preview-container');
    if(!c||!enabled||!attached)return;
    if(isHistoryPreviewActive() || document.body.classList.contains('lme-mode-active'))return detach();
    const s=snapshot();
    if(!current(attached,s))return;
    const old=[...c.querySelectorAll(':scope > .vsg-a4-page')];
    if(old.length&&!force&&attached.unit===s.unit)return;
    attached.unit=s.unit;
    const times=ensurePreviewToolbar()?.querySelector('[data-do=times]');
    if(times)times.hidden=!attached.quick||!attached.rows.some(needsTime);
    const {result,overflow}=attached.quick?doubleSheets(attached):paginate(attached);
    if(overflow){detach();notify('Revise a extensão do guia antes de imprimir.','warning');return;}
    const previous=old.findIndex(p=>!p.matches('.hidden,.page-inactive-pro'));
    old.forEach(el=>el.remove());
    const first=c.children.length;
    result.forEach(p=>{
      const el=document.createElement('div');
      el.className='a4-page vsg-a4-page hidden page-inactive-pro';
      el.dataset.vsgPage='true';
      el.contentEditable='false';
      el.append(p);
      c.append(el);
    });
    syncToggleButton();
    updatePaginationUi(c,viewingGuide?first+Math.max(0,previous):undefined);
  }
  function exportStyles() {
    const sheet=[...document.styleSheets].find(s=>s.href?.includes('visual-schedule-guide.css'));
    // O HTML exportado é autônomo e não consulta o endereço do paciente ou do servidor.
    // T01.20: percorre também CSSMediaRule (@media print) para não perder o layout de impressão.
    const matchesGuide = (sel) => typeof sel === 'string' && /(\.pv-paper|\.pq-sheet|\.pq-half|\.vsg-a4-page)/.test(sel);
    const collectRules = (ruleList) => {
      const out = [];
      for (const rule of [...(ruleList || [])]) {
        if (rule.type === CSSRule.MEDIA_RULE && rule.cssRules) {
          const inner = collectRules(rule.cssRules);
          if (inner.length) out.push(`@media ${rule.conditionText || rule.media?.mediaText || 'all'} {\n${inner.join('\n')}\n}`);
        } else if (matchesGuide(rule.selectorText)) {
          out.push(rule.cssText);
        }
      }
      return out;
    };
    let styles='';
    try {
      if (sheet && sheet.cssRules) styles = collectRules(sheet.cssRules).join('\n');
    } catch { /* Uma folha local pode estar inacessível em file://. */ }
    return styles+'\n.a4-page.vsg-a4-page{display:block!important;zoom:1!important;padding:0!important;transform:none!important}';
  }
  async function copyWhatsAppSummary(d=attached) {
    if(!d||!current(d)||(!d.quick&&!d.review))return;
    const text=summary(d);
    let ok=false;
    try {await navigator.clipboard.writeText(text);ok=true;}
    catch {
      const ta=document.createElement('textarea');
      ta.value=text;
      ta.style.cssText='position:fixed;opacity:0';
      (dialog||document.body).append(ta);ta.select();
      try{ok=document.execCommand('copy');}finally{ta.remove();}
    }
    const msg=ok?'Resumo copiado. Confira o destinatário antes de compartilhar.':'Não foi possível copiar o resumo.';
    if(dialog)alertText(msg);else notify(msg,ok?'success':'warning');
  }
  function printGuideOnly() {
    if(!enabled)return;
    renderIntoPreview();
    const c=byId('preview-container');
    if(!enabled||!c?.querySelector('.vsg-a4-page'))return;
    const tagged=[...c.children].filter(p=>!p.matches('.vsg-a4-page,.skip-print-page'));
    tagged.forEach(p=>p.classList.add('skip-print-page'));
    document.body.classList.add('pv-only');
    const cleanup=()=>{
      tagged.forEach(p=>p.classList.remove('skip-print-page'));
      document.body.classList.remove('pv-only');
      window.removeEventListener('afterprint',cleanup);
    };
    window.addEventListener('afterprint',cleanup);
    try{window.print();} finally {setTimeout(cleanup,1500);}
  }
  function checkBeforeOutput(){
    if(!attached)return true;
    renderIntoPreview();
    return !!attached;
  }
  function unitChanged(){
    if(draft)current(draft);
    scheduleRender();
  }
  function scheduleRender(){
    if(pending||!enabled)return;
    pending=true;
    queueMicrotask(()=>{
      pending=false;
      if(enabled) {renderIntoPreview();syncToolbarVisibility();}
    });
  }
  function boot(){
    const container=byId('preview-container');
    if(!container||observing)return;
    observing=true;
    syncToggleButton();ensurePreviewToolbar();
    new MutationObserver(scheduleRender).observe(container,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
    document.addEventListener('input',e=>{
      if(!enabled || dialog?.contains(e.target)) return;
      if(container.contains(e.target)) {
        if(!e.target.closest('.vsg-a4-page'))detach();
      } else scheduleRender();
    },true);
    window.addEventListener('prescript:unit-change',unitChanged);
    window.addEventListener('storage',e=>{
      if(!e.key||e.key==='cerebrum_active_unit_id'||e.key==='cerebrum_global_units_db')unitChanged();
    });
    window.addEventListener('beforeprint',checkBeforeOutput);
    window.addEventListener('pagehide',()=>{close();detach();});
    // Impede que atalhos do receituário atuem por trás do diálogo.
    window.addEventListener('keydown',e=>{
      if(!dialog)return;
      e.stopImmediatePropagation();
      if(e.key==='Escape'){e.preventDefault();close();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='p') {e.preventDefault();if(draft)present(3);}
    },true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
  window.PrescriptVisualGuide={
    reset:()=>{close();detach();},checkBeforeOutput,exportStyles,
    open,openMenu,getMenuState,runMenuAction,quickGuide,toggle:quickGuide,setEnabled:state=>state?(enabled||quickGuide()):detach(),isEnabled:()=>enabled,
    renderIntoPreview:()=>renderIntoPreview(true),copyWhatsAppSummary:()=>copyWhatsAppSummary(),
    printGuideOnly,parseItemSchedule:(i,n)=>plan.parseItemSchedule(guideItem(i),n)
  };
})();
