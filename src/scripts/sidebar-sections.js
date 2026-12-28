(() => {
  'use strict';
  const rail = document.getElementById('prescript-nav-sidebar');
  const toggle = document.getElementById('ps-tools-toggle');
  const tools = document.getElementById('ps-tools');
  const rows = [...tools.querySelectorAll('button')];
  const reduced = {
    get matches() {
      return window.PrescriptMotion
        ? window.PrescriptMotion.isReduced()
        : matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
  };
  const compact = () => rail.matches('.collapsed,.is-collapsed');
  const key = 'prescript_sidebar_tools_open';
  const ease = 'cubic-bezier(.22,1,.36,1)';
  let remembered = false, pinned = false, enter, leave, closing, mode;
  try { remembered = localStorage.getItem(key) === 'true'; } catch {}
  const opened = () => toggle.getAttribute('aria-expanded') === 'true';
  const sync = () => {
    syncActiveChildCue();
    window.PrescriptSidebarMotion?.refresh();
  };

  // Injeta ponto indicador (5px) para subitem ativo + micro-chevron (8px) de pista no modo retraído
  function ensureToolsCues() {
    if (!toggle.querySelector('.ps-tools-active-dot')) {
      const dot = document.createElement('span');
      dot.className = 'ps-tools-active-dot';
      dot.setAttribute('aria-hidden', 'true');
      const expandIcon = toggle.querySelector('.ps-expand');
      if (expandIcon) toggle.insertBefore(dot, expandIcon);
      else toggle.appendChild(dot);
    }
    if (!toggle.querySelector('.ps-tools-subcue')) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'ps-tools-subcue');
      svg.setAttribute('viewBox', '0 0 10 10');
      svg.setAttribute('width', '8');
      svg.setAttribute('height', '8');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M3.2 2L6.8 5L3.2 8');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.8');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
      toggle.appendChild(svg);
    }
  }
  ensureToolsCues();

  function syncActiveChildCue() {
    const hasActiveTool = rows.some((btn) => btn.classList.contains('active') || btn.classList.contains('is-active'));
    const showCue = hasActiveTool && (!opened() || compact());
    toggle.classList.toggle('has-active-child', showCue);
  }

  function stopTimers() {
    clearTimeout(enter);
    clearTimeout(leave);
    clearTimeout(closing);
  }

  // O mesmo grupo e os mesmos botões continuam no DOM. O popover nativo
  // escapa do recorte do vidro e da área rolável sem duplicar eventos.
  function position() {
    const r = toggle.getBoundingClientRect();
    tools.style.left = Math.round(rail.getBoundingClientRect().right + 10) + 'px';
    tools.style.top = Math.max(8, Math.min(innerHeight - tools.offsetHeight - 8, r.top - 8)) + 'px';
  }

  // A base do acordeão pode deslocar Sistema em janelas de pouca altura.
  // Mede apenas nas extremidades da mudança de grade.
  const below = [...rail.querySelectorAll('#ps-tools ~ :is(.ps-section,button)')];
  function moveGroup(change, animate) {
    if (!animate || below.length === 0) return change();
    const tops = below.map(el=>el.getBoundingClientRect().top);
    change();
    below.forEach(el=>el.shift?.cancel());
    const delta = tops[0] - below[0].getBoundingClientRect().top;
    if (Math.abs(delta) < .5) return;
    for (const el of below) {
      el.shift = el.animate([{translate:'0 '+delta+'px'},{translate:'0 0'}],
        {duration:210,easing:ease});
    }
  }

  function setOpen(open, animate = true) {
    stopTimers();
    const floating = compact();
    const duration = !animate || reduced.matches ? 0 : open ? 156 : 110;
    const focused = tools.contains(document.activeElement);
    if (!open) pinned = false;
    toggle.setAttribute('aria-expanded', String(open));
    tools.inert = !open;
    tools.classList.toggle('ps-open', open);
    // A grade troca de 0fr para 1fr uma vez. Apenas os filhos são animados.
    if (open) {
      moveGroup(() => { tools.hidden = false; }, !floating && duration);
      if (floating) {
        if (!tools.matches(':popover-open')) tools.showPopover();
        position();
      }
    }
    for (const [i, row] of rows.entries()) {
      row.entrance?.cancel();
      if (open && duration) {
        row.entrance = row.animate([
          {opacity:0, translate:floating ? '-4px 0' : '0 -'+(8+i*6)+'px'},
          {opacity:1, translate:'0 0'}
        ], {duration, easing:ease, delay:i*23, fill:'backwards'});
      }
    }
    tools.exit?.cancel();
    const finish = () => {
      if (opened()) return;
      if (tools.matches(':popover-open')) tools.hidePopover();
      moveGroup(() => { tools.hidden = true; }, !floating && duration);
      tools.classList.remove('ps-leaving');
      sync();
    };
    tools.classList.toggle('ps-leaving', !open && !!duration);
    if (!open && duration) {
      tools.exit = tools.animate([{opacity:1},{opacity:0,transform:floating?'translateX(-4px)':'translateY(-5px)'}],
        {duration, easing:'ease-in'});
      closing = setTimeout(finish, duration);
    } else if (!open) finish();
    if (!open && focused && !floating && document.activeElement?.matches?.(':focus-visible')) {
      toggle.focus({preventScroll:true});
    }
    sync();
  }

  function remember(open) {
    remembered = open;
    try { localStorage.setItem(key, String(open)); } catch {}
    setOpen(open);
  }

  function syncMode() {
    if (mode === compact()) return;
    mode = compact();
    const focused = tools.contains(document.activeElement);
    if (tools.matches(':popover-open')) tools.hidePopover();
    if (mode) tools.setAttribute('popover','manual');
    else tools.removeAttribute('popover');
    tools.style.removeProperty('top');
    tools.style.removeProperty('left');
    setOpen(!mode && remembered, false);
    if (focused && !opened()) toggle.focus({preventScroll:true});
  }
  syncMode();
  rail.addEventListener('prescript:rail-change', syncMode);
  new MutationObserver(syncMode).observe(rail,{attributes:true,attributeFilter:['class']});

  toggle.addEventListener('click', event => {
    const isMouseClick = event.detail > 0;
    if (!compact()) {
      remember(!opened());
      // Em clique de mouse, libera foco para nunca deixar anel competindo com o item ativo
      if (isMouseClick && document.activeElement === toggle) toggle.blur();
      return;
    }
    if (opened() && pinned) {
      setOpen(false);
      if (isMouseClick && document.activeElement === toggle) toggle.blur();
      return;
    }
    pinned = true;
    if (!opened()) setOpen(true);
    if (event.detail === 0) rows[0].focus({preventScroll:true});
    else if (document.activeElement === toggle) toggle.blur();
  });
  toggle.addEventListener('pointerenter', event => {
    if (!compact() || event.pointerType === 'touch') return;
    clearTimeout(leave);
    if (!opened()) enter = setTimeout(() => {
      if (!compact()) return;
      setOpen(true);
      const resize = rail.getAnimations().find(a=>a.transitionProperty === 'width');
      resize?.finished.then(() => {
        if (compact() && opened()) position();
      }, () => {});
    }, 120);
  });
  function scheduleClose() {
    clearTimeout(enter);
    if (!compact() || pinned || tools.matches(':focus-within')) return;
    clearTimeout(leave);
    leave = setTimeout(() => { if (opened()) setOpen(false); }, 200);
  }
  toggle.addEventListener('pointerleave', scheduleClose);
  tools.addEventListener('pointerenter', () => clearTimeout(leave));
  tools.addEventListener('pointerleave', scheduleClose);
  tools.addEventListener('click', event => {
    if (compact() && event.target.closest('button')) setOpen(false, false);
  });
  const outside = event => {
    if (compact() && opened() && !tools.contains(event.target) && !toggle.contains(event.target)) setOpen(false, false);
  };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('focusin', outside);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && opened() && (compact() || tools.contains(event.target) || event.target === toggle)) {
      event.preventDefault();
      event.stopPropagation();
      if (compact()) setOpen(false); else remember(false);
      toggle.focus({preventScroll:true});
    } else if (compact() && (event.target === toggle || tools.contains(event.target)) &&
               ['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
      event.preventDefault();
      if (!opened()) setOpen(true);
      pinned = true;
      const i = rows.indexOf(event.target);
      const last = rows.length - 1;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? last :
        event.key === 'ArrowDown' ? (i+1)%rows.length : i <= 0 ? last : i-1;
      rows[next].focus();
    }
  }, true);
  const dismiss = () => { clearTimeout(enter); if (compact() && opened()) setOpen(false,false); };
  window.addEventListener('resize', dismiss);
  window.addEventListener('blur', dismiss);
  document.getElementById('sidebar-nav-list').addEventListener('scroll', dismiss, {passive:true});
  // Observa toda a lista de navegação para manter o indicador de subitem ativo sincronizado
  const navListEl = document.getElementById('sidebar-nav-list');
  if (navListEl) {
    new MutationObserver(() => {
      syncActiveChildCue();
    }).observe(navListEl, { subtree: true, attributes: true, attributeFilter: ['class'] });
  }
  syncActiveChildCue();
  document.getElementById('nav-item-guide')?.addEventListener('click', () => {
    window.PrescriptSidebar?.closeDrawer?.();
    window.PrescriptVisualGuide?.openMenu?.();
  });
})();
