/**
 * Prescript — Módulo de Suporte Inteligente (Chat IA Draggable & Liquid Glass Oficial)
 * 
 * Implementação das especificações oficiais:
 * - Posição inicial no canto inferior direito (respeitando zonas protegidas)
 * - Arraste completo com Pointer Events e requestAnimationFrame
 * - Resistência elástica nas bordas (8px rubber-band) e ímã nas bordas (48px)
 * - Persistência de posição em localStorage com proporções relativas à viewport
 * - Acessibilidade completa: role="dialog" (não modal), Alt+setas no teclado, aria-live
 * - Modo Bottom Sheet responsivo para telas móveis (< 600px)
 * - Minimização para bolha flutuante de 56px
 * - Menu Popover "..." (Nova conversa, Copiar conversa, Redefinir posição)
 * - Boas-vindas em cartão estruturado com tópicos e Chips de sugestão
 * - Renderização de Markdown seguro na bolha da IA com avatar de 24px
 * - Detecção de status de rede Online / Offline com pulso único ao abrir
 */

(function () {
    'use strict';

    // CONSTANTES OBRIGATÓRIAS NO TOPO (EXATAMENTE CONFORME ESPECIFICAÇÃO)
    const LARGURA_CHAT = 380;
    const ALTURA_CHAT = 560;
    const MARGEM_TELA = 12;
    const LIMIAR_ARRASTE = 4;
    const ATRACAO_BORDAS = true;
    const DISTANCIA_ATRACAO = 48;
    const PASSO_TECLADO = 16;
    const BREAKPOINT_SHEET = 600;
    const CHAVE_STORAGE = "suporte-chat-pos";

    // ESTADO INTERNO
    let chatWindow = null;
    let chatHeader = null;
    let chatMinimizedBubble = null;
    let chatAriaLive = null;
    let userInput = null;
    let chatMenuDropdown = null;
    let chatStatusDot = null;
    let chatStatusLabel = null;

    let currentX = 0;
    let currentY = 0;
    let isDragging = false;
    let isMinimized = false;
    let isOpen = false;

    let dragStartPointer = { x: 0, y: 0 };
    let dragStartChat = { x: 0, y: 0 };
    let dragBounds = null;
    let activePointerId = null;
    let activeDragTarget = null;
    let snapTimer = null;
    let rafMoveId = null;
    let pendingX = 0;
    let pendingY = 0;

    let sheetDragStartY = 0;
    let sheetCurrentTranslateY = 0;
    let isSheetDragging = false;

    let lastTriggerElement = null;

    // Detecta preferências de acessibilidade
    function prefersReducedMotion() {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function prefersReducedTransparency() {
        return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
    }

    // Função de resistência elástica (rubber-band)
    function rubberBand(distance, maxResistance = 8) {
        return (distance * maxResistance) / (distance + maxResistance * 2);
    }

    // Calcula dimensões ativas do chat
    function getChatDimensions() {
        if (!chatWindow) return { width: LARGURA_CHAT, height: ALTURA_CHAT };
        if (window.innerWidth < BREAKPOINT_SHEET) {
            return { width: window.innerWidth, height: Math.round(window.innerHeight * 0.85) };
        }
        const w = Math.min(LARGURA_CHAT, Math.max(280, window.innerWidth - 32));
        const h = Math.min(ALTURA_CHAT, Math.max(380, window.innerHeight - 48));
        return { width: w, height: h };
    }

    // Calcula limites da tela para o chat
    function getViewportBounds() {
        const { width, height } = getChatDimensions();
        const minX = MARGEM_TELA;
        const maxX = Math.max(minX, window.innerWidth - width - MARGEM_TELA);
        const minY = MARGEM_TELA;
        const maxY = Math.max(minY, window.innerHeight - height - MARGEM_TELA);
        return { minX, maxX, minY, maxY, width, height };
    }

    // Calcula posição inicial padrão (canto inferior direito respeitando zonas protegidas)
    function calculateDefaultPosition() {
        const { minX, maxX, minY, maxY, width, height } = getViewportBounds();

        // Âncora padrão: canto inferior direito com margem de 24px
        let defX = window.innerWidth - width - 24;
        let defY = window.innerHeight - height - 24;

        // VERIFICAÇÃO DE ZONAS PROTEGIDAS
        // 1. Barra lateral Prescript (0 até largura da barra + 24px)
        const sidebar = document.querySelector('.prescript-nav-sidebar');
        if (sidebar && sidebar.offsetParent !== null) {
            const sbRect = sidebar.getBoundingClientRect();
            const protectedRight = sbRect.right + 24;
            if (defX < protectedRight) {
                defX = protectedRight;
            }
        }

        // 2. Painel de prescrição médica (#prescription-pro-sidebar)
        const prescSidebar = document.querySelector('#prescription-pro-sidebar, .sidebar.pro-sidebar');
        if (prescSidebar && prescSidebar.offsetParent !== null) {
            const pRect = prescSidebar.getBoundingClientRect();
            const overlapX = (defX < pRect.right + 20) && (defX + width > pRect.left);
            const overlapY = (defY < pRect.bottom) && (defY + height > pRect.top);
            if (overlapX && overlapY) {
                if (pRect.right + 24 + width <= window.innerWidth - MARGEM_TELA) {
                    defX = pRect.right + 24;
                }
            }
        }

        // 3. Botão "Imprimir e registrar"
        const printBtn = document.querySelector('#btn-print, .btn-print-liquid');
        if (printBtn && printBtn.offsetParent !== null) {
            const bRect = printBtn.getBoundingClientRect();
            const overlapX = (defX < bRect.right + 16) && (defX + width > bRect.left - 16);
            const overlapY = (defY < bRect.bottom + 16) && (defY + height > bRect.top - 16);
            if (overlapX && overlapY) {
                if (bRect.right + 24 + width <= window.innerWidth - MARGEM_TELA) {
                    defX = bRect.right + 24;
                }
            }
        }

        // Clamping estrito nos limites da viewport
        defX = Math.max(minX, Math.min(maxX, defX));
        defY = Math.max(minY, Math.min(maxY, defY));

        return { x: defX, y: defY };
    }

    // Salva posição no localStorage com ratios relativos à tela
    function savePosition(x, y) {
        if (window.innerWidth < BREAKPOINT_SHEET) return;
        const { minX, maxX, minY, maxY } = getViewportBounds();
        const spanX = Math.max(1, maxX - minX);
        const spanY = Math.max(1, maxY - minY);

        const ratioX = Math.max(0, Math.min(1, (x - minX) / spanX));
        const ratioY = Math.max(0, Math.min(1, (y - minY) / spanY));

        const data = {
            ancora: ratioX > 0.5 ? (ratioY > 0.5 ? "inferior-direita" : "superior-direita") : (ratioY > 0.5 ? "inferior-esquerda" : "superior-esquerda"),
            ratioX: parseFloat(ratioX.toFixed(4)),
            ratioY: parseFloat(ratioY.toFixed(4)),
            x: Math.round(x),
            y: Math.round(y),
            viewportW: window.innerWidth,
            viewportH: window.innerHeight,
            timestamp: Date.now()
        };

        try {
            localStorage.setItem(CHAVE_STORAGE, JSON.stringify(data));
        } catch (e) {
            console.warn('[SuporteChat] Erro ao gravar localStorage:', e);
        }
    }

    // Restaura posição do localStorage garantindo que esteja 100% dentro da tela
    function loadPosition() {
        const defaultPos = calculateDefaultPosition();
        if (window.innerWidth < BREAKPOINT_SHEET) return defaultPos;

        try {
            const raw = localStorage.getItem(CHAVE_STORAGE);
            if (!raw) return defaultPos;
            const data = JSON.parse(raw);
            if (!data || typeof data.ratioX !== 'number' || typeof data.ratioY !== 'number') {
                return defaultPos;
            }

            const { minX, maxX, minY, maxY } = getViewportBounds();
            const spanX = maxX - minX;
            const spanY = maxY - minY;

            let restoredX = minX + (data.ratioX * spanX);
            let restoredY = minY + (data.ratioY * spanY);

            // Garante que está 100% visível na tela
            restoredX = Math.max(minX, Math.min(maxX, restoredX));
            restoredY = Math.max(minY, Math.min(maxY, restoredY));

            return { x: restoredX, y: restoredY };
        } catch (e) {
            return defaultPos;
        }
    }

    // Aplica a posição atual no elemento DOM com GPU translate3d (sem transition brigando durante arraste)
    function applyTransform(x, y, withAnimation = false, scale = 1) {
        if (!chatWindow) return;

        if (window.innerWidth < BREAKPOINT_SHEET) {
            // Modo Sheet: posicionado exclusivamente por CSS
            chatWindow.classList.remove('is-snapping');
            chatWindow.style.transform = '';
            chatWindow.style.left = '';
            chatWindow.style.top = '';
            chatWindow.style.right = '';
            chatWindow.style.bottom = '';
            return;
        }

        if (snapTimer) {
            clearTimeout(snapTimer);
            snapTimer = null;
        }

        if (withAnimation && !prefersReducedMotion()) {
            chatWindow.classList.add('is-snapping');
            snapTimer = setTimeout(() => {
                snapTimer = null;
                if (chatWindow && !isDragging) chatWindow.classList.remove('is-snapping');
            }, 280);
        } else {
            chatWindow.classList.remove('is-snapping');
        }

        chatWindow.style.transform = scale === 1
            ? `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
            : `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale})`;
    }

    // Anuncia posição no leitor de tela (aria-live)
    function announcePosition(x, y) {
        if (!chatAriaLive) return;
        const midX = window.innerWidth / 2;
        const midY = window.innerHeight / 2;
        const horiz = x < midX - 80 ? "esquerdo" : (x > midX + 80 ? "direito" : "centro");
        const vert = y < midY - 80 ? "superior" : (y > midY + 80 ? "inferior" : "centro");

        let desc = "";
        if (horiz === "centro" && vert === "centro") {
            desc = "o centro da tela";
        } else {
            desc = `o canto ${vert} ${horiz}`;
        }
        chatAriaLive.textContent = `Janela do suporte movida para ${desc}.`;
    }

    // Configuração dos eventos de arraste com Pointer Events (cabeçalho + alça superior)
    function setupDragEvents() {
        if (!chatHeader) return;

        const dragHandle = chatWindow.querySelector('.chat-drag-handle');
        const dragZones = [chatHeader, dragHandle].filter(Boolean);

        const onDragStart = (e) => {
            // Apenas botão principal do mouse (toque/caneta passam direto)
            if (e.pointerType === 'mouse' && e.button !== 0) return;

            // Ignora cliques que começam em botões, campos de texto, links ou menu
            if (e.target.closest('button, input, textarea, a, select, [role="button"]:not(.chat-header), .chat-menu-dropdown')) {
                return;
            }

            closeMenuDropdown();

            // No modo mobile sheet, trata gesto vertical
            if (window.innerWidth < BREAKPOINT_SHEET) {
                startSheetDrag(e);
                return;
            }

            // Evita seleção acidental de texto ("Suporte inteligente") ao arrastar
            e.preventDefault();

            // Se interromper um snap animado no meio, lê a posição real instantânea
            if (chatWindow.classList.contains('is-snapping')) {
                const liveRect = chatWindow.getBoundingClientRect();
                currentX = liveRect.left;
                currentY = liveRect.top;
                chatWindow.classList.remove('is-snapping');
                if (snapTimer) { clearTimeout(snapTimer); snapTimer = null; }
                applyTransform(currentX, currentY, false, 1);
            }

            activePointerId = e.pointerId;
            activeDragTarget = e.currentTarget;
            dragBounds = getViewportBounds();
            dragStartPointer = { x: e.clientX, y: e.clientY };
            dragStartChat = { x: currentX, y: currentY };
            pendingX = currentX;
            pendingY = currentY;
            isDragging = false;

            window.addEventListener('pointermove', onPointerMove, { passive: false });
            window.addEventListener('pointerup', onPointerUp, { passive: false });
            window.addEventListener('pointercancel', onPointerUp, { passive: false });
        };

        const onDragDblClick = (e) => {
            if (e.target.closest('button, input, textarea, a, .chat-menu-dropdown')) return;
            resetToDefault(true);
        };

        dragZones.forEach((zone) => {
            zone.style.touchAction = 'none';
            zone.addEventListener('pointerdown', onDragStart);
            zone.addEventListener('dblclick', onDragDblClick);
        });

        // Controle por Teclado na Janela (Alt + Setas, Esc)
        chatHeader.addEventListener('keydown', onHeaderKeyDown);
        chatWindow.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeChat(e);
            }
        });
    }

    function onPointerMove(e) {
        if (e.pointerId !== activePointerId) return;

        const deltaX = e.clientX - dragStartPointer.x;
        const deltaY = e.clientY - dragStartPointer.y;

        if (!isDragging) {
            if (Math.hypot(deltaX, deltaY) >= LIMIAR_ARRASTE) {
                isDragging = true;
                try {
                    (activeDragTarget || chatHeader).setPointerCapture(activePointerId);
                } catch (err) { }
                chatWindow.classList.remove('is-snapping');
                chatWindow.classList.add('is-dragging');
                document.body.classList.add('chat-window-dragging');
            } else {
                return;
            }
        }

        e.preventDefault();

        const { minX, maxX, minY, maxY } = dragBounds || getViewportBounds();
        let targetX = dragStartChat.x + deltaX;
        let targetY = dragStartChat.y + deltaY;

        // Resistência elástica de 8px (rubber band) além dos limites da tela
        if (targetX < minX) {
            targetX = minX - rubberBand(minX - targetX, 8);
        } else if (targetX > maxX) {
            targetX = maxX + rubberBand(targetX - maxX, 8);
        }

        if (targetY < minY) {
            targetY = minY - rubberBand(minY - targetY, 8);
        } else if (targetY > maxY) {
            targetY = maxY + rubberBand(targetY - maxY, 8);
        }

        pendingX = targetX;
        pendingY = targetY;

        if (!rafMoveId) {
            rafMoveId = requestAnimationFrame(() => {
                rafMoveId = null;
                if (!isDragging) return;
                currentX = pendingX;
                currentY = pendingY;
                applyTransform(currentX, currentY, false, 1);
            });
        }
    }

    function onPointerUp(e) {
        if (e.pointerId !== activePointerId) return;

        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);

        if (rafMoveId) {
            cancelAnimationFrame(rafMoveId);
            rafMoveId = null;
        }

        if (!isDragging) {
            activePointerId = null;
            activeDragTarget = null;
            dragBounds = null;
            return;
        }

        isDragging = false;
        try {
            (activeDragTarget || chatHeader).releasePointerCapture(activePointerId);
        } catch (err) { }
        chatWindow.classList.remove('is-dragging');
        document.body.classList.remove('chat-window-dragging');
        activePointerId = null;
        activeDragTarget = null;

        const { minX, maxX, minY, maxY } = dragBounds || getViewportBounds();
        dragBounds = null;
        let finalX = pendingX;
        let finalY = pendingY;

        // ÍMÃ NAS BORDAS (Snapping a menos de 48px)
        if (ATRACAO_BORDAS) {
            if (Math.abs(finalX - minX) < DISTANCIA_ATRACAO) finalX = minX;
            else if (Math.abs(maxX - finalX) < DISTANCIA_ATRACAO) finalX = maxX;

            if (Math.abs(finalY - minY) < DISTANCIA_ATRACAO) finalY = minY;
            else if (Math.abs(maxY - finalY) < DISTANCIA_ATRACAO) finalY = maxY;
        }

        // Limites estritos
        finalX = Math.max(minX, Math.min(maxX, finalX));
        finalY = Math.max(minY, Math.min(maxY, finalY));

        const needsSnap = Math.hypot(finalX - currentX, finalY - currentY) > 0.5;
        currentX = finalX;
        currentY = finalY;

        applyTransform(currentX, currentY, needsSnap, 1);
        savePosition(currentX, currentY);
        announcePosition(currentX, currentY);
    }

    // Acessibilidade por Teclado (Alt + Setas, Esc)
    function onHeaderKeyDown(e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            closeChat(e);
            return;
        }

        if (e.altKey && (e.key.startsWith('Arrow'))) {
            e.preventDefault();
            const step = e.shiftKey ? 48 : PASSO_TECLADO;
            const { minX, maxX, minY, maxY } = getViewportBounds();

            if (e.key === 'ArrowLeft') currentX -= step;
            if (e.key === 'ArrowRight') currentX += step;
            if (e.key === 'ArrowUp') currentY -= step;
            if (e.key === 'ArrowDown') currentY += step;

            // Clamping
            currentX = Math.max(minX, Math.min(maxX, currentX));
            currentY = Math.max(minY, Math.min(maxY, currentY));

            applyTransform(currentX, currentY, true, 1);
            savePosition(currentX, currentY);
            announcePosition(currentX, currentY);
        }
    }

    // Redefine para a posição padrão
    function resetToDefault(withAnimation = true) {
        const def = calculateDefaultPosition();
        currentX = def.x;
        currentY = def.y;
        applyTransform(currentX, currentY, withAnimation, 1);
        savePosition(currentX, currentY);
        announcePosition(currentX, currentY);
        if (chatAriaLive) {
            chatAriaLive.textContent = "Posição da janela de suporte redefinida para o canto padrão.";
        }
    }

    // BOTTOM SHEET GESTURES (< 600px)
    function startSheetDrag(e) {
        if (isSheetDragging) return;
        isSheetDragging = true;
        const sheetPointerId = e.pointerId;
        sheetDragStartY = e.clientY;
        sheetCurrentTranslateY = 0;

        function onSheetMove(ev) {
            if (!isSheetDragging || ev.pointerId !== sheetPointerId) return;
            const deltaY = ev.clientY - sheetDragStartY;
            if (deltaY > 0) {
                // Apenas arrasta para baixo
                sheetCurrentTranslateY = deltaY;
                chatWindow.style.transform = `translate3d(0, ${sheetCurrentTranslateY}px, 0)`;
            }
        }

        function onSheetUp(ev) {
            if (!isSheetDragging || (ev && ev.pointerId !== sheetPointerId)) return;
            isSheetDragging = false;
            window.removeEventListener('pointermove', onSheetMove);
            window.removeEventListener('pointerup', onSheetUp);
            window.removeEventListener('pointercancel', onSheetUp);

            if (sheetCurrentTranslateY > 60) {
                // Fecha por gesto de arrastar para baixo
                closeChat();
                chatWindow.style.transform = '';
            } else {
                // Mola de volta ao topo
                chatWindow.style.transition = 'transform 0.25s ease-out';
                chatWindow.style.transform = 'translate3d(0, 0, 0)';
                setTimeout(() => {
                    if (chatWindow) chatWindow.style.transition = '';
                }, 260);
            }
        }

        window.addEventListener('pointermove', onSheetMove, { passive: false });
        window.addEventListener('pointerup', onSheetUp, { passive: false });
        window.addEventListener('pointercancel', onSheetUp, { passive: false });
    }

    // MINIMIZAR PARA BOLHA FLUTUANTE (56px)
    function minimizeChat(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        if (!chatWindow) return;

        closeMenuDropdown();
        isMinimized = true;
        chatWindow.classList.remove('ativo');
        chatWindow.classList.add('chat-is-minimized');

        const isUserLoggedIn = document.body.classList.contains('logged-in') || document.documentElement.getAttribute('data-screen') === 'app';
        if (chatMinimizedBubble) {
            if (isUserLoggedIn) {
                chatMinimizedBubble.setAttribute('data-visible', 'true');
                chatMinimizedBubble.classList.add('ativo');
                chatMinimizedBubble.style.display = 'flex';
                chatMinimizedBubble.setAttribute('aria-hidden', 'false');
                chatMinimizedBubble.focus();
            } else {
                chatMinimizedBubble.removeAttribute('data-visible');
                chatMinimizedBubble.classList.remove('ativo');
                chatMinimizedBubble.style.display = 'none';
                chatMinimizedBubble.setAttribute('aria-hidden', 'true');
            }
        }

        if (chatAriaLive) {
            chatAriaLive.textContent = "Janela de suporte minimizada para bolha flutuante.";
        }
    }

    // RESTAURAR DA BOLHA FLUTUANTE
    function restoreChat(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        isMinimized = false;

        if (chatMinimizedBubble) {
            chatMinimizedBubble.removeAttribute('data-visible');
            chatMinimizedBubble.classList.remove('ativo');
            chatMinimizedBubble.style.display = 'none';
            chatMinimizedBubble.setAttribute('aria-hidden', 'true');
        }

        openChat(lastTriggerElement || chatMinimizedBubble);
    }

    // ABRIR CHAT COM ANIMAÇÃO A PARTIR DO BOTÃO GATILHO
    function openChat(triggerEl = null, options = {}) {
        if (!chatWindow) return;

        if (owner && owner !== window.__prescriptFirestoreBridge?.getCurrentUid()) resetConversation();
        lastTriggerElement = triggerEl || document.querySelector('#nav-item-help') || document.querySelector('.pro-btn-ai');
        isOpen = true;
        isMinimized = false;

        if (chatMinimizedBubble) {
            chatMinimizedBubble.removeAttribute('data-visible');
            chatMinimizedBubble.classList.remove('ativo');
            chatMinimizedBubble.style.display = 'none';
            chatMinimizedBubble.setAttribute('aria-hidden', 'true');
        }

        // Pulso único no ponto ciano ao abrir
        if (chatStatusDot && !prefersReducedMotion()) {
            chatStatusDot.classList.remove('has-pulse');
            void chatStatusDot.offsetWidth; // trigger reflow
            chatStatusDot.classList.add('has-pulse');
            setTimeout(() => {
                if (chatStatusDot) chatStatusDot.classList.remove('has-pulse');
            }, 1300);
        }

        if (window.innerWidth < BREAKPOINT_SHEET) {
            // Mobile Sheet
            chatWindow.style.transform = '';
            chatWindow.style.left = '';
            chatWindow.style.top = '';
            chatWindow.style.right = '';
            chatWindow.style.bottom = '';
            chatWindow.classList.add('ativo');
            chatWindow.classList.remove('chat-is-minimized');
            chatWindow.setAttribute('aria-hidden', 'false');
            if (userInput) setTimeout(() => userInput.focus(), 160);
            if (chatAriaLive) chatAriaLive.textContent = "Janela do Suporte Inteligente aberta.";
            return;
        }

        // Carrega ou calcula posição
        const pos = loadPosition();
        currentX = pos.x;
        currentY = pos.y;

        chatWindow.classList.add('ativo');
        chatWindow.classList.remove('chat-is-minimized');
        chatWindow.setAttribute('aria-hidden', 'false');

        // Se options.animate === false, pula a animação (útil em testes automatizados)
        if (options.animate === false || prefersReducedMotion()) {
            applyTransform(currentX, currentY, false, 1);
        } else if (lastTriggerElement && typeof lastTriggerElement.getBoundingClientRect === 'function') {
            const { width, height } = getChatDimensions();
            const tRect = lastTriggerElement.getBoundingClientRect();
            const startOriginX = (tRect.left + tRect.width / 2) - (currentX + width / 2);
            const startOriginY = (tRect.top + tRect.height / 2) - (currentY + height / 2);

            try {
                const anim = chatWindow.animate([
                    {
                        transform: `translate3d(${currentX + startOriginX * 0.75}px, ${currentY + startOriginY * 0.75}px, 0) scale(0.6)`,
                        opacity: 0,
                        filter: 'blur(6px)'
                    },
                    {
                        transform: `translate3d(${currentX}px, ${currentY}px, 0) scale(1)`,
                        opacity: 1,
                        filter: 'blur(0px)'
                    }
                ], {
                    duration: 320,
                    easing: 'cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                    fill: 'both'
                });
                anim.onfinish = () => {
                    applyTransform(currentX, currentY, false, 1);
                    anim.cancel();
                };
            } catch (err) {
                applyTransform(currentX, currentY, false, 1);
            }
        } else {
            applyTransform(currentX, currentY, false, 1);
        }

        // Foco no campo de texto
        if (userInput) {
            setTimeout(() => {
                userInput.focus();
            }, 160);
        }

        if (chatAriaLive) {
            chatAriaLive.textContent = "Janela do Suporte Inteligente aberta.";
        }
    }

    // FECHAR CHAT COM ANIMAÇÃO REVERSA
    function closeChat(e, options = {}) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        if (!chatWindow || !isOpen) return;

        closeMenuDropdown();
        isOpen = false;

        const finishClose = () => {
            chatWindow.classList.remove('ativo');
            chatWindow.setAttribute('aria-hidden', 'true');
            if (window.innerWidth < BREAKPOINT_SHEET) {
                chatWindow.style.transform = '';
            }
        };

        if (options.animate === false || prefersReducedMotion()) {
            finishClose();
        } else if (lastTriggerElement && window.innerWidth >= BREAKPOINT_SHEET && typeof lastTriggerElement.getBoundingClientRect === 'function') {
            const { width, height } = getChatDimensions();
            const tRect = lastTriggerElement.getBoundingClientRect();
            const targetOriginX = (tRect.left + tRect.width / 2) - (currentX + width / 2);
            const targetOriginY = (tRect.top + tRect.height / 2) - (currentY + height / 2);

            try {
                const closeAnim = chatWindow.animate([
                    {
                        transform: `translate3d(${currentX}px, ${currentY}px, 0) scale(1)`,
                        opacity: 1,
                        filter: 'blur(0px)'
                    },
                    {
                        transform: `translate3d(${currentX + targetOriginX * 0.75}px, ${currentY + targetOriginY * 0.75}px, 0) scale(0.6)`,
                        opacity: 0,
                        filter: 'blur(6px)'
                    }
                ], {
                    duration: 260,
                    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
                    fill: 'both'
                });
                closeAnim.onfinish = () => {
                    finishClose();
                    closeAnim.cancel();
                };
            } catch (err) {
                finishClose();
            }
        } else {
            finishClose();
        }

        // Retorna foco para o botão acionador
        if (lastTriggerElement && typeof lastTriggerElement.focus === 'function') {
            try {
                lastTriggerElement.focus();
            } catch (err) { }
        }

        if (chatAriaLive) {
            chatAriaLive.textContent = "Janela do Suporte Inteligente fechada.";
        }
    }

    // TOGGLE CHAT (Integração com chamadas existentes)
    function toggleChat(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        if (isOpen && chatWindow.classList.contains('ativo')) {
            closeChat(e);
        } else {
            const trigger = e?.currentTarget || (e?.target ? e.target.closest('button, a') : null);
            openChat(trigger);
        }
    }

    // REDIMENSIONAMENTO / ZOOM / ROTAÇÃO (Clamping dinâmico)
    let resizeTimer = null;
    function handleResize() {
        if (window.innerWidth < BREAKPOINT_SHEET) {
            if (chatWindow) {
                chatWindow.style.transform = '';
                chatWindow.style.left = '';
                chatWindow.style.top = '';
                chatWindow.style.right = '';
                chatWindow.style.bottom = '';
            }
            return;
        }

        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (!chatWindow || !isOpen) return;
            const { minX, maxX, minY, maxY } = getViewportBounds();
            // Re-clamp suave dentro da nova viewport
            currentX = Math.max(minX, Math.min(maxX, currentX));
            currentY = Math.max(minY, Math.min(maxY, currentY));
            applyTransform(currentX, currentY, true, 1);
        }, 60);
    }

    // Mouse Sheen / Brilho Especular (--mx, --my) no Chat (pausado durante arraste e em Modo PC Fraco)
    function setupMouseSheen() {
        if (!chatWindow) return;
        let sheenRaf = null;
        let lastClientX = 0;
        let lastClientY = 0;
        chatWindow.addEventListener('mousemove', (e) => {
            if (isDragging) return;
            if (document.documentElement.getAttribute('data-graphics') === 'low') return;
            lastClientX = e.clientX;
            lastClientY = e.clientY;
            if (sheenRaf) return;
            sheenRaf = requestAnimationFrame(() => {
                sheenRaf = null;
                if (isDragging || !chatWindow) return;
                const r = chatWindow.getBoundingClientRect();
                chatWindow.style.setProperty('--mx', `${(lastClientX - r.left).toFixed(1)}px`);
                chatWindow.style.setProperty('--my', `${(lastClientY - r.top).toFixed(1)}px`);
            });
        }, { passive: true });
    }

    // MENU DROPDOWN "..."
    function toggleMenuDropdown(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        if (!chatMenuDropdown) return;
        const isOpen = chatMenuDropdown.classList.toggle('is-open');
        chatMenuDropdown.setAttribute('aria-hidden', !isOpen);
        const btn = document.getElementById('btnChatMenu');
        if (btn) btn.setAttribute('aria-expanded', isOpen);
    }

    function closeMenuDropdown() {
        if (chatMenuDropdown && chatMenuDropdown.classList.contains('is-open')) {
            chatMenuDropdown.classList.remove('is-open');
            chatMenuDropdown.setAttribute('aria-hidden', 'true');
            const btn = document.getElementById('btnChatMenu');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        }
    }

    // MENU ACTIONS:
    // 1. Nova conversa
    function novaConversaChat(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        closeMenuDropdown();
        const chatBody = document.getElementById('chatBody');
        if (!chatBody) return;

        resetConversation();
        userInput?.focus();
        if (chatAriaLive) chatAriaLive.textContent = "Nova conversa iniciada.";
    }

    // 2. Copiar conversa
    async function copiarConversaChat(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        closeMenuDropdown();
        const chatBody = document.getElementById('chatBody');
        if (!chatBody) return;

        let transcript = '=== CONVERSA SUPORTE INTELIGENTE PRESCRIPT ===\n\n';
        const rows = chatBody.querySelectorAll('.chat-msg-row:not(.chat-feedback)');

        rows.forEach(row => {
            const isUser = row.classList.contains('user-row') || row.classList.contains('user-msg');
            const msgEl = row.querySelector('.mensagem') || row;
            const text = msgEl.innerText.trim();
            if (text && !text.includes('Como posso ajudar?')) {
                transcript += `${isUser ? 'Usuário' : 'Assistente'}: ${text}\n\n`;
            }
        });

        try {
            await navigator.clipboard.writeText(transcript.trim());
            if (chatAriaLive) chatAriaLive.textContent = "Conversa copiada para a área de transferência.";
            if (window.App && typeof window.App.showToast === 'function') {
                window.App.showToast("Copiado!", "Conversa copiada para a área de transferência.");
            }
        } catch (err) {
            console.warn('[SuporteChat] Erro ao copiar conversa:', err);
        }
    }

    // 3. Redefinir posição
    function redefinirPosicaoChat(e) {
        if (e) {
            e.stopPropagation();
            e.preventDefault();
        }
        closeMenuDropdown();
        resetToDefault(true);
    }

    // ENVIO DE CHIP DE SUGESTÃO
    function enviarSugestao(texto) {
        if (!texto || pending) return;
        if (userInput) {
            userInput.value = texto;
            if (typeof window.enviarMensagem === 'function') {
                window.enviarMensagem();
            }
        }
    }

    // Somente texto escapado e elementos de formatação definidos aqui.
    function formatMarkdown(text) {
        const inline = line => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, '<strong>$1$2</strong>')
            .replace(/\x60([^\x60]+)\x60/g, '<code class="chat-inline-code">$1</code>');
        const blocks = [];
        let list = '';
        for (const raw of String(text || '').split(/\r?\n/)) {
            const line = raw.trim();
            const item = line.match(/^(?:(\d{1,3})[.)]|[-*•])\s+(.+)$/);
            const type = item ? (item[1] ? 'ol' : 'ul') : '';
            if (type !== list) {
                if (list) blocks.push('</' + list + '>');
                list = type;
                if (list) blocks.push('<' + list + ' class="chat-list"' +
                    (item[1] ? ' start="' + Number(item[1]) + '"' : '') + '>');
            }
            if (item) blocks.push('<li>' + inline(item[2]) + '</li>');
            else if (line) blocks.push('<p>' + inline(line.replace(/^#{1,6}\s+/, '')) + '</p>');
        }
        if (list) blocks.push('</' + list + '>');
        return blocks.join('');
    }

    // ATUALIZAÇÃO DA FUNÇÃO ADICIONARBALAONATELA (Avatar 24px + Bolhas Redesenhadas)
    function customAdicionarBalaoNaTela(texto, classeEstilo, idOpcional = null) {
        const chatBody = document.getElementById('chatBody');
        if (!chatBody) return;

        const row = document.createElement('div');
        const isUser = classeEstilo === 'user-msg';
        row.className = `chat-msg-row ${isUser ? 'user-row' : 'ai-row'}`;
        if (idOpcional) row.id = idOpcional;

        if (isUser) {
            const div = document.createElement('div');
            div.className = 'mensagem user-msg';
            div.textContent = texto; // Sanitização estrita para mensagens do usuário
            row.appendChild(div);
        } else {
            // Avatar de 24px com marca oficial Prescript
            const avatar = document.createElement('div');
            avatar.className = 'chat-msg-avatar';
            avatar.setAttribute('aria-hidden', 'true');
            avatar.innerHTML = `<img src="assets/splash/prescript-logo-mark.png" alt="" width="18" height="18">`;
            row.appendChild(avatar);

            const div = document.createElement('div');
            div.className = 'mensagem bot-msg';

            if (idOpcional && idOpcional.startsWith('digitando-')) {
                div.textContent = 'Digitando...';
                row.classList.add('chat-feedback');
            } else {
                div.innerHTML = formatMarkdown(texto);
            }
            row.appendChild(div);
        }

        chatBody.appendChild(row);

        // Feedback de rolagem
        chatBody.classList.add('is-scrolling');
        setTimeout(() => {
            chatBody.scrollTop = chatBody.scrollHeight;
            chatBody.classList.remove('is-scrolling');
        }, 60);
        return row;
    }

    // Contexto efêmero, limitado aos últimos dois pares completos da mesma sessão.
    let history = [];
    let owner = null;
    let pending = null;

    function setBusy(busy) {
        chatWindow.querySelectorAll('#btnEnviarChat, .chat-chip').forEach(button => {
            button.disabled = busy;
        });
    }

    function resetConversation() {
        pending?.abort();
        pending = null;
        owner = null;
        history = [];
        setBusy(false);
        document.querySelectorAll('#chatBody .chat-msg-row').forEach(row => row.remove());
        if (userInput) userInput.value = '';
    }

    function feedback(text) {
        customAdicionarBalaoNaTela(text, 'bot-msg').classList.add('chat-feedback');
    }

    const errors = {
        400: 'Inicie uma nova conversa e reformule a pergunta.',
        401: 'Entre novamente com sua conta Google para usar o suporte.',
        403: 'Abra o Prescript pelo endereço oficial e entre com sua conta Google.',
        413: 'A pergunta é muito longa. Resuma o texto em até 2.000 caracteres.',
        422: 'Remova os dados de identificação e envie apenas a dúvida sobre o sistema.',
        429: 'Muitas solicitações. Aguarde um minuto antes de tentar novamente.',
        502: 'A IA não conseguiu responder agora. Tente novamente em instantes.',
        503: 'O suporte está temporariamente indisponível. Tente novamente em instantes.',
        504: 'A resposta demorou demais. Tente enviar a pergunta novamente.'
    };

    async function enviarMensagem() {
        const message = userInput?.value.trim();
        if (!message || pending) return;
        const bridge = window.__prescriptFirestoreBridge;
        const uid = bridge?.getCurrentUid();
        if (owner && owner !== uid) {
            resetConversation();
            return feedback('A sessão mudou. Digite sua pergunta novamente.');
        }
        if (!navigator.onLine) return feedback('Sem conexão. Reconecte-se e tente novamente.');
        if (!uid) return feedback(errors[401]);
        if (message.length > 2000) return feedback(errors[413]);
        if (/\b(?:\d{3}\.?\d{3}\.?\d{3}-?\d{2}|\d{15})\b|\S+@\S+\.\S+|\b(?:paciente|cpf|cns|prontuário)\s*:\s*\S/iu.test(message)) {
            return feedback(errors[422]);
        }
        owner = uid;
        const request = new AbortController();
        pending = request;
        setBusy(true);
        userInput.value = '';
        customAdicionarBalaoNaTela(message, 'user-msg');
        const typing = customAdicionarBalaoNaTela('', 'bot-msg', 'digitando-chat');
        // A obtenção do token no SDK também pode ficar pendente sem rede.
        const timeout = setTimeout(() => {
            if (pending !== request) return;
            request.abort();
            pending = null;
            typing.remove();
            setBusy(false);
            if (uid !== bridge.getCurrentUid()) return resetConversation();
            if (!userInput.value) userInput.value = message;
            feedback(errors[504]);
        }, 32000);
        const body = JSON.stringify({ message, history });
        const send = async refresh => {
            const token = await bridge.getIdToken(refresh);
            request.signal.throwIfAborted();
            if (!token || uid !== bridge.getCurrentUid()) return { status: 401 };
            return fetch('/api/ai-gemini', {
                method: 'POST', cache: 'no-store', credentials: 'same-origin',
                redirect: 'error', signal: request.signal,
                headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
                body
            });
        };
        let answered = false;
        try {
            let response = await send(false);
            if (response.status === 401 && pending === request) response = await send(true);
            const result = response.ok ? await response.json() : null;
            if (pending !== request) return;
            if (uid !== bridge.getCurrentUid()) return resetConversation();
            if (typeof result?.text !== 'string' || !result.text.trim()) {
                return feedback(errors[response.status] || errors[502]);
            }
            const reply = result.text.trim();
            const pair = [{ role: 'user', text: message }, { role: 'model', text: reply }];
            history = reply.length <= 2000 ? [...history.slice(-2), ...pair] : [];
            while (history.length && new Blob([JSON.stringify(history)]).size > 9000) history.splice(0, 2);
            customAdicionarBalaoNaTela(reply, 'bot-msg');
            answered = true;
        } catch (err) {
            if (pending !== request) return;
            if (err.code?.startsWith('auth/') && err.code !== 'auth/network-request-failed') feedback(errors[401]);
            else feedback('Falha de conexão com o suporte. Confira a rede e tente novamente.');
        } finally {
            clearTimeout(timeout);
            typing.remove();
            if (pending === request) {
                pending = null;
                setBusy(false);
                if (!answered && !userInput.value && uid === bridge.getCurrentUid()) userInput.value = message;
            }
        }
    }

    // MONITORAMENTO DE STATUS DE CONEXÃO
    function updateNetworkStatus() {
        const isOnline = navigator.onLine;
        if (chatStatusDot) {
            if (isOnline) {
                chatStatusDot.classList.remove('offline');
            } else {
                chatStatusDot.classList.add('offline');
            }
        }
        if (chatStatusLabel) {
            chatStatusLabel.textContent = isOnline ? 'Assistente online' : 'Sem conexão';
        }
    }

    // INICIALIZAÇÃO DO MÓDULO
    function init() {
        chatWindow = document.getElementById('chatWindow');
        if (!chatWindow) return;

        chatHeader = chatWindow.querySelector('.chat-header');
        userInput = document.getElementById('userInput');
        chatMenuDropdown = document.getElementById('chatMenuDropdown');
        chatStatusDot = document.getElementById('chatStatusDot');
        chatStatusLabel = document.getElementById('chatStatusLabel');

        // Cria container aria-live se não existir
        chatAriaLive = document.getElementById('chatAriaLive');
        if (!chatAriaLive) {
            chatAriaLive = document.createElement('div');
            chatAriaLive.id = 'chatAriaLive';
            chatAriaLive.className = 'sr-only';
            chatAriaLive.setAttribute('aria-live', 'polite');
            chatAriaLive.setAttribute('aria-atomic', 'true');
            document.body.appendChild(chatAriaLive);
        }

        // Cria bolha flutuante para estado minimizado se não existir
        chatMinimizedBubble = document.getElementById('chatMinimizedBubble');
        if (!chatMinimizedBubble) {
            chatMinimizedBubble = document.createElement('button');
            chatMinimizedBubble.id = 'chatMinimizedBubble';
            chatMinimizedBubble.className = 'chat-minimized-bubble';
            chatMinimizedBubble.setAttribute('aria-label', 'Restaurar Suporte Inteligente');
            chatMinimizedBubble.setAttribute('title', 'Restaurar Suporte Inteligente');
            chatMinimizedBubble.style.display = 'none';
            chatMinimizedBubble.innerHTML = `
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <span class="bubble-dot"></span>
            `;
            document.body.appendChild(chatMinimizedBubble);
            chatMinimizedBubble.addEventListener('click', restoreChat);
        }

        // Atributos de acessibilidade na janela
        chatWindow.setAttribute('role', 'dialog');
        chatWindow.setAttribute('aria-labelledby', 'chatTitulo');
        chatWindow.setAttribute('aria-describedby', 'chatStatusDesc');
        chatWindow.setAttribute('aria-hidden', 'true');

        // Cabeçalho focável para movimentação via teclado
        if (chatHeader) {
            chatHeader.setAttribute('tabindex', '0');
            chatHeader.setAttribute('role', 'button');
            chatHeader.setAttribute('aria-label', 'Mover janela de suporte; use Alt + setas ou duplo clique para redefinir');
        }

        // Adiciona atalhos de envio (Enter envia, Shift+Enter quebra linha)
        if (userInput) {
            userInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.isComposing && !e.shiftKey && !e.repeat) {
                    e.preventDefault();
                    if (typeof window.enviarMensagem === 'function') {
                        window.enviarMensagem();
                    }
                }
            });
        }

        // Fecha menu dropdown ao clicar fora
        document.addEventListener('click', (e) => {
            if (chatMenuDropdown && !chatMenuDropdown.contains(e.target) && !e.target.closest('#btnChatMenu')) {
                closeMenuDropdown();
            }
        });

        // Monitora status online/offline
        window.addEventListener('online', updateNetworkStatus);
        window.addEventListener('offline', updateNetworkStatus);
        updateNetworkStatus();

        const closeBtn = chatWindow.querySelector('.btn-fechar-chat, [data-action="close-chat"]');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                closeChat(e);
            });
        }

        setupDragEvents();
        setupMouseSheen();

        window.addEventListener('resize', handleResize, { passive: true });

        // Inicializa posição calculada para que fique pronto
        const pos = loadPosition();
        currentX = pos.x;
        currentY = pos.y;
        applyTransform(currentX, currentY, false, 1);

        window.enviarMensagem = enviarMensagem;
        new MutationObserver(() => {
            if (!document.body.classList.contains('logged-in')) {
                // T01.23: fecha e limpa completamente o chat/bolha no logout mesmo sem mensagens enviadas
                if (isOpen || chatWindow?.classList.contains('ativo')) {
                    closeChat(null, { animate: false });
                }
                if (isMinimized || chatMinimizedBubble?.classList.contains('ativo')) {
                    isMinimized = false;
                    if (chatMinimizedBubble) {
                        chatMinimizedBubble.removeAttribute('data-visible');
                        chatMinimizedBubble.classList.remove('ativo');
                        chatMinimizedBubble.style.display = 'none';
                        chatMinimizedBubble.setAttribute('aria-hidden', 'true');
                    }
                }
                if (owner || pending || userInput?.value || document.querySelector('#chatBody .chat-msg-row')) {
                    resetConversation();
                }
            }
        }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

        // Funções globais de integração
        window.toggleChat = toggleChat;
        window.closeChat = closeChat;
        window.openChat = openChat;
        window.minimizeChat = minimizeChat;
        window.restoreChat = restoreChat;
        window.resetChatPosition = resetToDefault;
        window.toggleChatMenu = toggleMenuDropdown;
        window.novaConversaChat = novaConversaChat;
        window.copiarConversaChat = copiarConversaChat;
        window.redefinirPosicaoChat = redefinirPosicaoChat;
        window.enviarSugestao = enviarSugestao;

        if (window.App) {
            window.App.openSmartSupport = function (e) {
                if (e) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                toggleChat(e);
            };
        }
    }

    // Exposição da API do módulo
    window.SuporteChat = {
        init,
        open: openChat,
        close: closeChat,
        toggle: toggleChat,
        minimize: minimizeChat,
        restore: restoreChat,
        reset: resetToDefault,
        formatMarkdown,
        getPos: () => ({ x: currentX, y: currentY }),
        setPos: (x, y) => {
            currentX = x;
            currentY = y;
            applyTransform(x, y, true, 1);
            savePosition(x, y);
            announcePosition(x, y);
        },
        constants: {
            LARGURA_CHAT,
            ALTURA_CHAT,
            MARGEM_TELA,
            LIMIAR_ARRASTE,
            ATRACAO_BORDAS,
            DISTANCIA_ATRACAO,
            PASSO_TECLADO,
            BREAKPOINT_SHEET,
            CHAVE_STORAGE
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
