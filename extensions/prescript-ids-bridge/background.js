/* ============================================================================
   PRESCRIPT ↔ IDS SAÚDE — BACKGROUND SERVICE WORKER (MV3 · RAM-ONLY LGPD)
   Usa exclusivamente chrome.storage.session (memória volátil apagada ao fechar
   o navegador) com expiração automática de 15 minutos. Zero servidores externos.
   ============================================================================ */
'use strict';

const KEY_EXPORT = 'prescript_export_for_ids';
const KEY_INBOUND = 'ids_inbound_for_prescript';
const KEY_SHORTCUT = 'prescript_ids_shortcut_key';
const KEY_IDS_URL = 'prescript_ids_custom_url';
const KEY_AUTOFIND_RX = 'prescript_ids_autofind_rx';
const KEY_MED_CATALOG = 'prescript_ids_med_catalog';
const DEFAULT_SHORTCUT = 'S';
const MAX_AGE_MS = 15 * 60 * 1000;
const PRESCRIPT_ORIGIN = 'https://prescript-yfza.vercel.app';
const PRESCRIPT_URL = 'https://prescript-yfza.vercel.app/';
const PRESCRIPT_PATTERNS = ['https://prescript-yfza.vercel.app/*'];
const IDS_HOST = 'feira.voipy.com.br';
const IDS_PATTERNS = ['https://feira.voipy.com.br/*'];
const DEFAULT_IDS_URL = 'https://feira.voipy.com.br/Feira/Feira02/IDSSaude.dll';
let lastSwitchAt = 0;

// RAM-ONLY estrito LGPD: NUNCA faz fallback para chrome.storage.local (disco) para dados clínicos!
const ramFallbackMap = new Map();
const ramFallbackStore = {
  async get(keys) {
    const list = Array.isArray(keys) ? keys : [keys];
    const out = {};
    for (const k of list) {
      if (ramFallbackMap.has(k)) out[k] = ramFallbackMap.get(k);
    }
    return out;
  },
  async set(obj) {
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) ramFallbackMap.set(k, v);
  },
  async remove(keys) {
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) ramFallbackMap.delete(k);
  }
};

const sessionStore = chrome.storage?.session || ramFallbackStore;
try {
  if (chrome.storage?.session?.setAccessLevel) {
    chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
  }
} catch (_) {}

function parseUrlSafe(raw) {
  try {
    return new URL(String(raw || '').trim());
  } catch (_) {
    return null;
  }
}

// Allowlist estrita: bloqueia open redirect e downgrade para http://
function sanitizeIdsUrl(raw) {
  const parsed = parseUrlSafe(raw);
  if (parsed && parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === IDS_HOST) {
    return parsed.href;
  }
  return DEFAULT_IDS_URL;
}

function isAllowedIdsUrl(raw) {
  const parsed = parseUrlSafe(raw);
  return Boolean(parsed && parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === IDS_HOST);
}

function isAllowedPrescriptUrl(raw) {
  const parsed = parseUrlSafe(raw);
  return Boolean(parsed && parsed.origin === PRESCRIPT_ORIGIN);
}

// Matriz de autorização por origem do remetente (Zero Trust entre contextos)
function isFromOwnExtension(sender) {
  if (!sender || typeof sender !== 'object') return false;
  const ownId = chrome.runtime?.id;
  if (ownId && sender.id && sender.id !== ownId) return false;
  return true;
}

function getSenderOriginUrl(sender) {
  return String(sender?.url || sender?.tab?.url || '');
}

function isFromPrescript(sender) {
  return isFromOwnExtension(sender) && isAllowedPrescriptUrl(getSenderOriginUrl(sender));
}

function isFromIds(sender) {
  return isFromOwnExtension(sender) && isAllowedIdsUrl(getSenderOriginUrl(sender));
}

function isFromPopup(sender) {
  if (!isFromOwnExtension(sender)) return false;
  const url = String(sender?.url || '');
  if (url.startsWith('chrome-extension://') || url.startsWith('extension://')) return true;
  return !sender.tab && !url;
}

async function readFresh(key, tsField) {
  try {
    const obj = await sessionStore.get(key);
    const val = obj && obj[key];
    if (!val || typeof val !== 'object') return null;
    const ts = Number(val[tsField] || 0);
    if (!ts || Date.now() - ts > MAX_AGE_MS) {
      await sessionStore.remove(key);
      return null;
    }
    return val;
  } catch (_) {
    return null;
  }
}

async function notifyIdsTabs(payload) {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://feira.voipy.com.br/*' });
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'PRESCRIPT_EXPORT_UPDATED', payload }).catch(() => {});
      }
    }
  } catch (_) {}
}

function normalizeShortcutKey(raw) {
  const clean = String(raw || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
  if (!clean || clean === 'L') return DEFAULT_SHORTCUT;
  return clean;
}

async function readIdsShortcutKey() {
  try {
    const obj = await chrome.storage.local.get(KEY_SHORTCUT);
    return normalizeShortcutKey(obj && obj[KEY_SHORTCUT]);
  } catch (_) {
    return DEFAULT_SHORTCUT;
  }
}

async function broadcastShortcutToIdsTabs(key) {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://feira.voipy.com.br/*' });
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'IDS_SHORTCUT_UPDATED', key }).catch(() => {});
      }
    }
  } catch (_) {}
}

async function focusOrOpenTab(urlPatterns, fallbackUrl) {
  try {
    const tabs = await chrome.tabs.query({ url: urlPatterns });
    if (tabs && tabs.length > 0) {
      const target = tabs[0];
      await chrome.tabs.update(target.id, { active: true });
      if (target.windowId) {
        await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
      }
      return { tab: target, created: false };
    }
  } catch (_) {}
  const created = await chrome.tabs.create({ url: fallbackUrl, active: true });
  return { tab: created, created: true };
}

async function openOrFocusIdsSiblingTab(senderTab, fallbackUrl) {
  const targetUrl = sanitizeIdsUrl(fallbackUrl);

  // Descobre a aba e a janela do Prescript
  let prescriptTab = senderTab && senderTab.id ? senderTab : null;
  if (!prescriptTab) {
    const pTabs = await chrome.tabs.query({ url: PRESCRIPT_PATTERNS }).catch(() => []);
    if (pTabs && pTabs.length > 0) prescriptTab = pTabs[0];
  }

  let prescriptWin = null;
  if (prescriptTab && prescriptTab.windowId) {
    prescriptWin = await chrome.windows.get(prescriptTab.windowId).catch(() => null);
  }

  const idsTabs = await chrome.tabs.query({ url: IDS_PATTERNS }).catch(() => []);
  const existingIds = idsTabs && idsTabs.length > 0 ? idsTabs[0] : null;

  // 1. Janela normal do Chrome/Edge: coloca ou cria o IDS Saúde como aba irmã logo ao lado do Prescript no topo
  if (prescriptWin && prescriptWin.type === 'normal') {
    const nextIndex = typeof prescriptTab.index === 'number' ? prescriptTab.index + 1 : undefined;
    if (existingIds && existingIds.id) {
      if (existingIds.windowId !== prescriptWin.id) {
        await chrome.tabs.move(existingIds.id, {
          windowId: prescriptWin.id,
          index: typeof nextIndex === 'number' ? nextIndex : -1
        }).catch(() => {});
      }
      await chrome.tabs.update(existingIds.id, { active: true }).catch(() => {});
      await chrome.windows.update(prescriptWin.id, { focused: true }).catch(() => {});
      return { ok: true, mode: 'sibling-tab', sameWindow: true, created: false };
    }
    const created = await chrome.tabs.create({
      url: targetUrl,
      windowId: prescriptWin.id,
      index: nextIndex,
      active: true
    }).catch(() => null);
    if (created) {
      await chrome.windows.update(prescriptWin.id, { focused: true }).catch(() => {});
      return { ok: true, mode: 'sibling-tab', sameWindow: true, created: true };
    }
  }

  // 2. Janela PWA isolada (type !== 'normal'): Chrome não permite aba externa na barra do PWA; foca ou abre em janela normal
  if (existingIds && existingIds.id) {
    await chrome.tabs.update(existingIds.id, { active: true }).catch(() => {});
    if (existingIds.windowId) {
      await chrome.windows.update(existingIds.windowId, { focused: true }).catch(() => {});
    }
    return { ok: true, mode: 'external-tab', sameWindow: false, created: false };
  }

  const allWins = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => []);
  if (allWins && allWins.length > 0) {
    const win = allWins.find((w) => w.focused) || allWins[0];
    await chrome.tabs.create({ url: targetUrl, windowId: win.id, active: true }).catch(() => null);
    await chrome.windows.update(win.id, { focused: true }).catch(() => {});
    return { ok: true, mode: 'external-tab', sameWindow: false, created: true };
  }

  await chrome.windows.create({ url: targetUrl, type: 'normal', focused: true }).catch(() => null);
  return { ok: true, mode: 'external-tab', sameWindow: false, created: true };
}

async function openPrescriptAndIdsAsSiblingTabs(idsUrl) {
  const targetIdsUrl = sanitizeIdsUrl(idsUrl);
  const pTabs = await chrome.tabs.query({ url: PRESCRIPT_PATTERNS }).catch(() => []);
  const idsTabs = await chrome.tabs.query({ url: IDS_PATTERNS }).catch(() => []);

  // Escolhe ou cria uma janela normal do navegador para hospedar ambas as abas lado a lado no topo
  const normalWins = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => []);
  let targetWinId = null;

  if (pTabs && pTabs.length > 0) {
    const pWin = await chrome.windows.get(pTabs[0].windowId).catch(() => null);
    if (pWin && pWin.type === 'normal') targetWinId = pWin.id;
  }
  if (!targetWinId && idsTabs && idsTabs.length > 0) {
    const iWin = await chrome.windows.get(idsTabs[0].windowId).catch(() => null);
    if (iWin && iWin.type === 'normal') targetWinId = iWin.id;
  }
  if (!targetWinId && normalWins && normalWins.length > 0) {
    targetWinId = (normalWins.find((w) => w.focused) || normalWins[0]).id;
  }

  let prescriptTab = null;
  if (!targetWinId) {
    const win = await chrome.windows.create({ url: [PRESCRIPT_URL, targetIdsUrl], type: 'normal', focused: true }).catch(() => null);
    if (win && win.tabs && win.tabs[0]) {
      await chrome.tabs.update(win.tabs[0].id, { active: true }).catch(() => {});
    }
    return { ok: true, mode: 'sibling-tab', sameWindow: true };
  }

  if (pTabs && pTabs.length > 0) {
    prescriptTab = pTabs[0];
    if (prescriptTab.windowId !== targetWinId) {
      prescriptTab = await chrome.tabs.move(prescriptTab.id, { windowId: targetWinId, index: -1 }).catch(() => prescriptTab);
    }
  } else {
    prescriptTab = await chrome.tabs.create({ url: PRESCRIPT_URL, windowId: targetWinId, active: true }).catch(() => null);
  }

  const nextIndex = prescriptTab && typeof prescriptTab.index === 'number' ? prescriptTab.index + 1 : -1;
  if (idsTabs && idsTabs.length > 0) {
    const idsTab = idsTabs[0];
    if (idsTab.windowId !== targetWinId || idsTab.index !== nextIndex) {
      await chrome.tabs.move(idsTab.id, { windowId: targetWinId, index: nextIndex }).catch(() => {});
    }
  } else {
    await chrome.tabs.create({ url: targetIdsUrl, windowId: targetWinId, index: nextIndex, active: false }).catch(() => null);
  }

  if (prescriptTab && prescriptTab.id) {
    await chrome.tabs.update(prescriptTab.id, { active: true }).catch(() => {});
  }
  await chrome.windows.update(targetWinId, { focused: true }).catch(() => {});
  return { ok: true, mode: 'sibling-tab', sameWindow: true };
}

async function openOrFocusPrescriptSiblingTab(senderTab) {
  const pTabs = await chrome.tabs.query({ url: PRESCRIPT_PATTERNS }).catch(() => []);
  if (pTabs && pTabs.length > 0) {
    // Prioriza uma aba do Prescript na mesma janela do IDS Saúde (se houver)
    const sameWinTab = senderTab?.windowId
      ? pTabs.find((t) => t.windowId === senderTab.windowId)
      : null;
    const target = sameWinTab || pTabs[0];
    await chrome.tabs.update(target.id, { active: true }).catch(() => {});
    if (target.windowId) {
      await chrome.windows.update(target.windowId, { focused: true }).catch(() => {});
    }
    return { ok: true, mode: sameWinTab ? 'sibling-tab' : 'existing-tab', created: false, tab: target };
  }

  // Se o Prescript não estiver aberto ainda, abre na mesma janela normal logo ao lado do IDS Saúde
  if (senderTab && senderTab.windowId) {
    const senderWin = await chrome.windows.get(senderTab.windowId).catch(() => null);
    if (senderWin && senderWin.type === 'normal') {
      const insertIdx = typeof senderTab.index === 'number' ? Math.max(0, senderTab.index) : undefined;
      const created = await chrome.tabs.create({
        url: PRESCRIPT_URL,
        windowId: senderWin.id,
        index: insertIdx,
        active: true
      }).catch(() => null);
      await chrome.windows.update(senderWin.id, { focused: true }).catch(() => {});
      return { ok: true, mode: 'sibling-tab', created: true, tab: created };
    }
  }

  const created = await chrome.tabs.create({ url: PRESCRIPT_URL, active: true }).catch(() => null);
  return { ok: true, mode: 'new-tab', created: true, tab: created };
}

async function readSavedIdsUrl() {
  try {
    const obj = await chrome.storage.local.get(KEY_IDS_URL);
    return sanitizeIdsUrl(obj && obj[KEY_IDS_URL]);
  } catch (_) {}
  return DEFAULT_IDS_URL;
}

async function togglePrescriptIdsInstant() {
  const now = Date.now();
  if (now - lastSwitchAt < 250) return { ok: true, throttled: true };
  lastSwitchAt = now;

  const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
  const active = activeTabs && activeTabs.length > 0 ? activeTabs[0] : null;
  const activeUrl = String(active?.url || '');

  // Se estiver no IDS Saúde -> volta instantaneamente para o Prescript
  if (isAllowedIdsUrl(activeUrl)) {
    return openOrFocusPrescriptSiblingTab(active);
  }

  // Se estiver no Prescript -> vai instantaneamente para a aba irmã do IDS Saúde
  if (isAllowedPrescriptUrl(activeUrl)) {
    const savedUrl = await readSavedIdsUrl();
    return openOrFocusIdsSiblingTab(active, savedUrl);
  }

  // Caso esteja em qualquer outra aba -> traz o Prescript
  return openOrFocusPrescriptSiblingTab(active);
}

// Limpeza automática LGPD: quando não restar nenhuma aba aberta do Prescript nem do IDS Saúde, zera a RAM da ponte
if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener(() => {
    Promise.all([
      chrome.tabs.query({ url: PRESCRIPT_PATTERNS }).catch(() => []),
      chrome.tabs.query({ url: IDS_PATTERNS }).catch(() => [])
    ]).then(([pTabs, iTabs]) => {
      if ((!pTabs || pTabs.length === 0) && (!iTabs || iTabs.length === 0)) {
        sessionStore.remove([KEY_EXPORT, KEY_INBOUND]).catch(() => {});
      }
    }).catch(() => {});
  });
}

if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener((command) => {
    if (command === 'toggle-prescript-ids') {
      togglePrescriptIdsInstant().catch(() => {});
    }
  });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return;
  if (!isFromOwnExtension(sender)) {
    sendResponse({ ok: false, error: 'unauthorized_sender' });
    return;
  }

  (async () => {
    switch (msg.type) {
      case 'SET_PRESCRIPT_EXPORT': {
        if (!isFromPrescript(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const p = msg.payload || {};
        const clean = {
          patientName: String(p.patientName || '').trim().slice(0, 120),
          pepText: String(p.pepText || '').trim().slice(0, 12000),
          medsCount: Math.max(0, parseInt(p.medsCount, 10) || 0),
          hasLme: Boolean(p.hasLme),
          cidCode: String(p.cidCode || '').trim().slice(0, 12),
          issuedAt: Date.now()
        };
        if (clean.pepText) {
          await sessionStore.set({ [KEY_EXPORT]: clean });
          await notifyIdsTabs(clean);
        }
        sendResponse({ ok: true });
        break;
      }

      case 'GET_PRESCRIPT_EXPORT': {
        if (!isFromIds(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const data = await readFresh(KEY_EXPORT, 'issuedAt');
        sendResponse({ ok: true, payload: data });
        break;
      }

      case 'SEND_IDS_TO_PRESCRIPT': {
        if (!isFromIds(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const p = msg.payload || {};
        const rawCidList = Array.isArray(p.cidCodes) ? p.cidCodes : (p.cidCode ? [p.cidCode] : []);
        const cleanCidCodes = Array.from(new Set(
          rawCidList
            .map((c) => String(c || '').trim().toUpperCase().slice(0, 12))
            .filter((c) => /^[A-TV-Z]\d{2}(?:\.\d)?$/.test(c))
        )).slice(0, 8);
        const inbound = {
          requestId: 'ids_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          patientName: String(p.patientName || '').trim().slice(0, 120),
          cns: String(p.cns || '').replace(/\D/g, '').slice(0, 15),
          cidCode: cleanCidCodes[0] || String(p.cidCode || '').trim().slice(0, 12),
          cidCodes: cleanCidCodes,
          medsText: String(p.medsText || '').trim().slice(0, 8000),
          evolutionText: String(p.evolutionText || '').trim().slice(0, 12000),
          sourceScreen: String(p.sourceScreen || '').trim().slice(0, 40),
          autoFillPrescription: p.autoFillPrescription !== false,
          capturedAt: Date.now()
        };
        await sessionStore.set({ [KEY_INBOUND]: inbound });
        // Prioriza a aba irmã do Prescript na mesma janela do IDS Saúde (Bug #5)
        const navRes = await openOrFocusPrescriptSiblingTab(sender?.tab || null);
        const tab = navRes?.tab || null;
        const created = Boolean(navRes?.created);
        let deliveredToTab = false;
        if (!created && tab && tab.id) {
          deliveredToTab = await chrome.tabs.sendMessage(tab.id, { type: 'DELIVER_IDS_INBOUND', payload: inbound })
            .then(() => {
              sessionStore.remove(KEY_INBOUND).catch(() => {});
              return true;
            })
            .catch(() => false);
        }
        sendResponse({ ok: true, requestId: inbound.requestId, deliveredToTab, openedNewTab: created });
        break;
      }

      case 'CONSUME_IDS_INBOUND': {
        if (!isFromPrescript(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const data = await readFresh(KEY_INBOUND, 'capturedAt');
        if (data) await sessionStore.remove(KEY_INBOUND);
        sendResponse({ ok: true, payload: data });
        break;
      }

      case 'ACK_IDS_INBOUND': {
        if (!isFromPrescript(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const cur = await readFresh(KEY_INBOUND, 'capturedAt');
        if (cur && (!msg.requestId || cur.requestId === msg.requestId)) {
          await sessionStore.remove(KEY_INBOUND);
        }
        sendResponse({ ok: true });
        break;
      }

      case 'FOCUS_IDS_TAB': {
        if (!isFromPrescript(sender) && !isFromPopup(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const now = Date.now();
        if (now - lastSwitchAt < 250) {
          sendResponse({ ok: true, throttled: true });
          break;
        }
        lastSwitchAt = now;
        const customUrl = isAllowedIdsUrl(msg.url) ? sanitizeIdsUrl(msg.url) : await readSavedIdsUrl();
        if (isAllowedIdsUrl(msg.url)) {
          chrome.storage.local.set({ [KEY_IDS_URL]: customUrl }).catch(() => {});
        }
        const res = await openOrFocusIdsSiblingTab(sender?.tab || null, customUrl);
        sendResponse(res);
        break;
      }

      case 'OPEN_PRESCRIPT_AND_IDS_TABS': {
        if (!isFromPopup(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const targetUrl = isAllowedIdsUrl(msg.url) ? sanitizeIdsUrl(msg.url) : await readSavedIdsUrl();
        const res = await openPrescriptAndIdsAsSiblingTabs(targetUrl);
        sendResponse(res);
        break;
      }

      case 'SPLIT_IDS_WINDOWS': {
        if (!isFromPrescript(sender) && !isFromPopup(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        let prescriptWinId = sender?.tab?.windowId || null;
        const action = msg.action === 'restore' ? 'restore' : 'split';
        if (!prescriptWinId) {
          const pTabs = await chrome.tabs.query({ url: PRESCRIPT_PATTERNS }).catch(() => []);
          if (pTabs && pTabs.length > 0) {
            prescriptWinId = pTabs[0].windowId;
            await chrome.tabs.update(pTabs[0].id, { active: true }).catch(() => {});
          }
        }
        if (action === 'restore') {
          if (prescriptWinId) {
            await chrome.windows.update(prescriptWinId, { state: 'maximized', focused: true }).catch(() => {});
          }
          sendResponse({ ok: true, action: 'restore' });
          break;
        }

        const scr = msg.screen || {};
        const availLeft = Number.isFinite(scr.availLeft) ? Math.round(scr.availLeft) : 0;
        const availTop = Number.isFinite(scr.availTop) ? Math.round(scr.availTop) : 0;
        const availWidth = Math.max(900, Math.round(Number(scr.availWidth) || 1366));
        const availHeight = Math.max(600, Math.round(Number(scr.availHeight) || 768));
        const leftW = Math.max(680, Math.round(availWidth * 0.48));
        const rightW = Math.max(480, availWidth - leftW);
        const rightLeft = availLeft + leftW;
        const targetUrl = isAllowedIdsUrl(msg.url) ? sanitizeIdsUrl(msg.url) : await readSavedIdsUrl();

        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

        // 1. Abre ou encaixa o Prescript PWA na metade esquerda do monitor
        if (prescriptWinId) {
          const curWin = await chrome.windows.get(prescriptWinId).catch(() => null);
          if (curWin && curWin.state !== 'normal') {
            await chrome.windows.update(prescriptWinId, { state: 'normal' }).catch(() => {});
            await sleep(75);
          }
          await chrome.windows.update(prescriptWinId, {
            left: availLeft,
            top: availTop,
            width: leftW,
            height: availHeight
          }).catch(() => {});
        } else {
          const createdPrescript = await chrome.windows.create({
            url: PRESCRIPT_URL,
            type: 'normal',
            left: availLeft,
            top: availTop,
            width: leftW,
            height: availHeight
          }).catch(() => null);
          prescriptWinId = createdPrescript?.id || null;
        }

        // 2. Abre ou encaixa o IDS Saúde numa janela limpa estilo app na metade direita (sem perder sessão aberta!)
        const idsTabs = await chrome.tabs.query({ url: ['https://feira.voipy.com.br/*'] }).catch(() => []);
        if (idsTabs && idsTabs.length > 0) {
          const idsTab = idsTabs[0];
          if (idsTab.windowId && idsTab.windowId !== prescriptWinId) {
            await chrome.tabs.update(idsTab.id, { active: true }).catch(() => {});
            const idsWin = await chrome.windows.get(idsTab.windowId).catch(() => null);
            if (idsWin && idsWin.state !== 'normal') {
              await chrome.windows.update(idsTab.windowId, { state: 'normal' }).catch(() => {});
              await sleep(75);
            }
            await chrome.windows.update(idsTab.windowId, {
              left: rightLeft,
              top: availTop,
              width: rightW,
              height: availHeight,
              focused: true
            }).catch(() => {});
          } else {
            await chrome.windows.create({
              tabId: idsTab.id,
              type: 'popup',
              left: rightLeft,
              top: availTop,
              width: rightW,
              height: availHeight,
              focused: true
            }).catch(() => {});
          }
        } else {
          const createdIds = await chrome.windows.create({
            url: targetUrl,
            type: 'popup',
            left: rightLeft,
            top: availTop,
            width: rightW,
            height: availHeight,
            focused: true
          }).catch(() => null);
          if (!createdIds) {
            await chrome.windows.create({
              url: targetUrl,
              type: 'normal',
              left: rightLeft,
              top: availTop,
              width: rightW,
              height: availHeight,
              focused: true
            }).catch(() => {});
          }
        }

        sendResponse({ ok: true, action: 'split' });
        break;
      }

      case 'FOCUS_PRESCRIPT_TAB': {
        if (!isFromIds(sender) && !isFromPopup(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const now = Date.now();
        if (now - lastSwitchAt < 250) {
          sendResponse({ ok: true, throttled: true });
          break;
        }
        lastSwitchAt = now;
        const res = await openOrFocusPrescriptSiblingTab(sender?.tab || null);
        sendResponse({ ok: res.ok, mode: res.mode, created: res.created });
        break;
      }

      case 'CLEAR_BRIDGE_MEMORY': {
        if (!isFromPrescript(sender) && !isFromIds(sender) && !isFromPopup(sender)) {
          sendResponse({ ok: false, error: 'forbidden_origin' });
          break;
        }
        await sessionStore.remove([KEY_EXPORT, KEY_INBOUND]);
        await notifyIdsTabs(null);
        sendResponse({ ok: true });
        break;
      }

      case 'SET_IDS_SHORTCUT': {
        if (!isFromPrescript(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const key = normalizeShortcutKey(msg.key);
        await chrome.storage.local.set({ [KEY_SHORTCUT]: key }).catch(() => {});
        await broadcastShortcutToIdsTabs(key);
        sendResponse({ ok: true, key });
        break;
      }

      case 'GET_IDS_SHORTCUT': {
        if (!isFromIds(sender) && !isFromPrescript(sender) && !isFromPopup(sender)) {
          sendResponse({ ok: false, error: 'forbidden_origin' });
          break;
        }
        const key = await readIdsShortcutKey();
        sendResponse({ ok: true, key });
        break;
      }

      case 'SET_IDS_AUTOFIND_RX': {
        if (!isFromPrescript(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const enabled = msg.enabled !== false;
        await chrome.storage.local.set({ [KEY_AUTOFIND_RX]: enabled }).catch(() => {});
        try {
          const tabs = await chrome.tabs.query({ url: IDS_PATTERNS });
          for (const tab of tabs) {
            if (tab.id) chrome.tabs.sendMessage(tab.id, { type: 'IDS_AUTOFIND_RX_UPDATED', enabled }).catch(() => {});
          }
        } catch (_) {}
        sendResponse({ ok: true, enabled });
        break;
      }

      case 'SET_MED_CATALOG': {
        if (!isFromPrescript(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const rawList = Array.isArray(msg.bases) ? msg.bases : [];
        const cleanList = [];
        const seen = new Set();
        for (let i = 0; i < rawList.length && cleanList.length < 1200; i++) {
          const item = String(rawList[i] || '').trim().toUpperCase();
          if (item.length >= 3 && item.length <= 80 && !seen.has(item)) {
            seen.add(item);
            cleanList.push(item);
          }
        }
        await chrome.storage.local.set({ [KEY_MED_CATALOG]: cleanList }).catch(() => {});
        try {
          const tabs = await chrome.tabs.query({ url: IDS_PATTERNS });
          for (const tab of tabs) {
            if (tab.id) chrome.tabs.sendMessage(tab.id, { type: 'IDS_MED_CATALOG_UPDATED', bases: cleanList }).catch(() => {});
          }
        } catch (_) {}
        sendResponse({ ok: true, count: cleanList.length });
        break;
      }

      case 'GET_MED_CATALOG': {
        if (!isFromIds(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        try {
          const obj = await chrome.storage.local.get(KEY_MED_CATALOG);
          const bases = Array.isArray(obj && obj[KEY_MED_CATALOG]) ? obj[KEY_MED_CATALOG] : [];
          sendResponse({ ok: true, bases });
        } catch (_) {
          sendResponse({ ok: true, bases: [] });
        }
        break;
      }

      case 'GET_BRIDGE_STATUS': {
        if (!isFromPopup(sender)) { sendResponse({ ok: false, error: 'forbidden_origin' }); break; }
        const exp = await readFresh(KEY_EXPORT, 'issuedAt');
        const inb = await readFresh(KEY_INBOUND, 'capturedAt');
        // LGPD: não expõe patientName no popup (evita shoulder surfing em PCs compartilhados)
        sendResponse({
          ok: true,
          version: chrome.runtime.getManifest().version,
          hasExport: Boolean(exp),
          exportMeta: exp ? { medsCount: exp.medsCount, hasLme: exp.hasLme, issuedAt: exp.issuedAt } : null,
          hasInbound: Boolean(inb)
        });
        break;
      }

      default:
        sendResponse({ ok: false });
    }
  })().catch(() => sendResponse({ ok: false }));

  return true;
});
