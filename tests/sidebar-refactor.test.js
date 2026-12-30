const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Sidebar Refactor — Constantes de ajuste, grupos <= 7 itens e sem Ferramentas', () => {
  const js = read('src/scripts/sidebar-sections.js');
  const html = read('index.html');

  // Todas as 8 constantes obrigatórias no topo
  assert.match(js, /const AGRUPAR_FERRAMENTAS\s*=\s*false/);
  assert.match(js, /const DIAS_ALERTA_RENOVACAO\s*=\s*7/);
  assert.match(js, /const MAX_ITENS_POR_GRUPO\s*=\s*7/);
  assert.match(js, /const ALTURA_ITEM\s*=\s*44/);
  assert.match(js, /const LARGURA_EXPANDIDA\s*=\s*248/);
  assert.match(js, /const LARGURA_RECOLHIDA\s*=\s*72/);
  assert.match(js, /const MOSTRAR_ATALHOS\s*=\s*true/);
  assert.match(js, /const LOGO_COMPACTO_ATE_PX\s*=\s*48/);

  // Sem grupo recolhível Ferramentas e sem entradas duplicadas de medicamentos
  assert.doesNotMatch(html, /id="ps-tools-toggle"/);
  assert.doesNotMatch(html, /id="ps-tools"/);
  assert.doesNotMatch(html, /id="nav-item-guide"/);
  assert.doesNotMatch(html, /id="nav-item-custom-meds"/);

  // Sem selos de estado "Ativo"
  assert.doesNotMatch(html, /id="lme-nav-badge"/);
  assert.doesNotMatch(html, /id="internamento-nav-badge"/);

  // Navegação semântica <nav aria-label="Principal"> com 3 grupos
  const navMatch = html.match(/<nav[^>]*aria-label="Principal"[\s\S]*?<\/nav>/);
  assert.ok(navMatch, '<nav aria-label="Principal"> deve existir');
  const navHtml = navMatch[0];

  // Exatamente 1 item com aria-current="page" no markup inicial
  const currentMatches = navHtml.match(/aria-current="page"/g) || [];
  assert.equal(currentMatches.length, 1, 'Deve haver exatamente 1 aria-current="page" inicial');

  // Nomes padronizados em sentence case
  assert.match(navHtml, />Prescrição</);
  assert.match(navHtml, />Pacientes</);
  assert.match(navHtml, />Residências</);
  assert.match(navHtml, />Renovações</);
  assert.match(navHtml, />Agenda</);
  assert.match(navHtml, />Alto custo \(LME\)</);
  assert.match(navHtml, />Internamento</);
  assert.match(navHtml, />Medicamentos</);
  assert.match(navHtml, />Relatórios</);
  assert.match(navHtml, />Notificações</);
  assert.match(navHtml, />Configurações</);
  assert.match(navHtml, />Ajuda e suporte</);

  // Tooltip do Alto custo (LME)
  assert.match(navHtml, /id="nav-item-lme"[^>]*data-lg-tooltip="Laudo de medicamentos de alto custo"/);

  // Contagem por grupo <= 7 (Principal=7, Recursos=2, Sistema=3)
  const groupRegex = /data-group="([^"]+)"[\s\S]*?<ul[^>]*>([\s\S]*?)<\/ul>/g;
  const groupCounts = {};
  let gm;
  while ((gm = groupRegex.exec(navHtml)) !== null) {
    const btns = gm[2].match(/class="sidebar-nav-item\b/g) || [];
    groupCounts[gm[1]] = btns.length;
    assert.ok(btns.length <= 7, `Grupo ${gm[1]} excede 7 itens (${btns.length})`);
  }
  assert.deepEqual(groupCounts, { principal: 7, recursos: 2, sistema: 3 });

  // Zero ícones SVG repetidos dentro da <nav>
  const svgBodies = [...navHtml.matchAll(/<svg[^>]*class="sidebar-nav-icon"[^>]*>([\s\S]*?)<\/svg>/g)].map((m) => m[1].trim());
  assert.equal(svgBodies.length, 12, 'Deve haver 12 ícones SVG de navegação');
  assert.equal(new Set(svgBodies).size, svgBodies.length, 'Nenhum ícone SVG pode se repetir na barra lateral');

  // Todos os selos [data-badge] são estritamente numéricos
  const badgeTexts = [...navHtml.matchAll(/data-badge="[^"]+"[^>]*>([^<]*)</g)].map((m) => m[1].trim());
  assert.ok(badgeTexts.length >= 3, 'Devem existir selos numéricos para Renovações, Agenda e Notificações');
  for (const txt of badgeTexts) {
    assert.match(txt, /^\d+\+?$/, `Selo não numérico encontrado: "${txt}"`);
  }
});

test('Sidebar Refactor — Logo compacta, sem ponto azul no avatar e sem animar width', () => {
  const html = read('index.html');
  const secCss = read('src/styles/sidebar-sections.css');
  const motCss = read('src/styles/sidebar-motion-fx.css');
  const compactCss = read('src/styles/ui-scale-compact.css');
  const svgPath = path.join(ROOT, 'assets', 'img', 'prescript-mark-compact.svg');

  assert.ok(fs.existsSync(svgPath), 'Logo compacta prescript-mark-compact.svg deve existir');
  assert.match(html, /assets\/img\/prescript-mark-compact\.svg/);

  // Ponto azul decorativo no avatar removido
  assert.doesNotMatch(motCss, /sidebar-profile-avatar::after\s*\{\s*content:\s*""/s);
  assert.match(secCss, /sidebar-profile-avatar::after\s*\{\s*content:\s*none\s*!important/);

  // Recolher/expandir sem animar width
  assert.doesNotMatch(secCss, /transition:\s*width\b/);
  assert.doesNotMatch(motCss, /transition:\s*width\b/);
  assert.doesNotMatch(compactCss, /transition:\s*width\b/);

  // Hover condicionado a ponteiro fino (sem estado grudado em toque)
  assert.match(secCss, /@media \(hover: hover\) and \(pointer: fine\)/);
  // Item ativo em vidro claro (gradiente 124,200,255)
  assert.match(secCss, /rgba\(124,\s*200,\s*255,\s*0\.22\)/);
});

test('Sidebar Refactor — Renovações usa DIAS_ALERTA_RENOVACAO=7 e Medicamentos unifica 3 abas + redirects', () => {
  const rtJs = read('src/scripts/residencia-terapeutica.js');
  const mnJs = read('src/scripts/manual-medicamentos.js');
  const cmJs = read('src/scripts/custom-meds-studio.js');
  const vsgJs = read('src/scripts/visual-schedule-guide.js');
  const dtJs = read('src/scripts/design-theory-refine.js');

  // Renovações conectado à tela existente de Residências com filtro onlyRenewal
  assert.match(rtJs, /DIAS_ALERTA_RENOVACAO\s*=\s*7/);
  assert.match(rtJs, /nav-item-renewals/);
  assert.match(rtJs, /#\/renovacoes/);
  assert.match(rtJs, /PrescriptSidebarNav.*setBadge.*nav-item-renewals/);

  // Hub unificado de Medicamentos com 3 abas internas e redirects das rotas antigas
  assert.match(mnJs, /meds-hub-tabs/);
  assert.match(mnJs, /Guia/);
  assert.match(mnJs, /Minhas medicações/);
  assert.match(mnJs, /Guia de horários/);
  assert.match(mnJs, /#\/minhas-medicacoes/);
  assert.match(mnJs, /#\/guia/);
  assert.match(cmJs, /embedInHost/);
  assert.match(cmJs, /PrescriptManual\.open\(\s*\{\s*tab:\s*'minhas'/);
  assert.match(vsgJs, /getMenuState/);
  assert.match(vsgJs, /runMenuAction/);

  // Nome de perfil em Title Case
  assert.match(dtJs, /function toPortugueseTitleCase/);
});
