// MirrorSMS background worker (Chrome/Edge service worker, Firefox event page).
import { getSettings, latestCode, waitForCode, errorText, ApiError } from "./lib/api.js";
import { pickFrame, fillInFrame, statusInFrame, isCancelled, PageError } from "./lib/inject.js";

const t = (k, ...a) => chrome.i18n.getMessage(k, a) || k;
const MENU_ID = "mirrorsms-fill";
const CS_ID = "mirrorsms-otp";
const ALL_SITES = ["https://*/*", "http://*/*"];
const FRESH_MINUTES = 5; // a code older than this is not filled without waiting for a new one

// ------------------------------------------------------------ setup
async function setupMenus() {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: MENU_ID, title: t("menuFill"), contexts: ["editable"] });
}

/** Register the all-sites content script only while the optional permission is granted. */
async function syncContentScript() {
  const granted = await chrome.permissions.contains({ origins: ALL_SITES });
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids: [CS_ID] });
  if (granted && registered.length === 0) {
    await chrome.scripting.registerContentScripts([
      { id: CS_ID, matches: ALL_SITES, js: ["content/otp.js"], runAt: "document_idle", allFrames: true },
    ]);
  } else if (!granted && registered.length) {
    await chrome.scripting.unregisterContentScripts({ ids: [CS_ID] });
  }
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await setupMenus();
  await syncContentScript();
  if (reason === "install") {
    const { apiKey } = await getSettings();
    if (!apiKey) chrome.runtime.openOptionsPage();
  }
});
chrome.runtime.onStartup.addListener(() => {
  setupMenus();
  syncContentScript();
});
chrome.permissions.onAdded.addListener(syncContentScript);
chrome.permissions.onRemoved.addListener(syncContentScript);

// ------------------------------------------------------------ used codes (don't refill the same SMS)
async function usedIds() {
  const area = chrome.storage.session || chrome.storage.local;
  const { usedIds = [] } = await area.get("usedIds");
  return usedIds;
}
async function markUsed(id) {
  if (!id) return;
  const area = chrome.storage.session || chrome.storage.local;
  const ids = (await usedIds()).filter((x) => x !== id);
  ids.push(id);
  await area.set({ usedIds: ids.slice(-30) });
}

/** Latest fresh, not-yet-filled code: {code, messageId, sender, latestId} or {latestId}. */
async function freshCode() {
  const r = await latestCode(FRESH_MINUTES);
  const m = r.found && r.message;
  if (m && m.code && !(await usedIds()).includes(m.message_id)) {
    return { code: m.code, messageId: m.message_id, sender: m.sender, latestId: r.latest_message_id };
  }
  return { latestId: r.latest_message_id };
}

async function waitCode(afterId) {
  const r = await waitForCode(afterId ?? 0, 50);
  if (r.locked) return { locked: true, notice: r.quota_notice, latestId: r.latest_message_id };
  const m = r.found && r.message;
  if (m && m.code) return { code: m.code, messageId: m.message_id, sender: m.sender, latestId: r.latest_message_id };
  return { latestId: r.latest_message_id };
}

const fail = (e) => ({ ok: false, kind: e instanceof ApiError ? e.kind : "other", error: errorText(e) });

// ------------------------------------------------------------ shortcut + context menu
async function fillActiveTab(tab, frameId) {
  if (!tab || tab.id == null) return;
  const tabId = tab.id;
  let frame;
  try {
    frame = await pickFrame(tabId, frameId);
  } catch (e) {
    if (e instanceof PageError) return; // chrome://, store pages, PDF viewer… nothing we can do
    throw e;
  }
  const { apiKey } = await getSettings();
  if (!apiKey) {
    await statusInFrame(tabId, frame, "err", t("errKeyMissing"), 6000);
    chrome.runtime.openOptionsPage();
    return;
  }
  try {
    let r = await freshCode();
    if (!r.code) {
      const token = crypto.randomUUID();
      await statusInFrame(tabId, frame, "busy", t("waitingForSms"), 0, token);
      r = await waitCode(r.latestId);
      if (await isCancelled(tabId, frame, token)) return;
      if (r.locked) return statusInFrame(tabId, frame, "err", t("locked"), 10000);
      if (!r.code) return statusInFrame(tabId, frame, "info", t("noCodeArrived"), 8000);
    }
    const res = await fillInFrame(tabId, frame, r.code);
    if (res.filled) await markUsed(r.messageId);
  } catch (e) {
    await statusInFrame(tabId, frame, "err", errorText(e), 8000);
  }
}

// Exposed for automated tests (Playwright evaluates it in the worker); not reachable from web pages.
globalThis.mirrorsmsFillActiveTab = fillActiveTab;

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "fill-code") return;
  if (tab) return fillActiveTab(tab);
  chrome.tabs.query({ active: true, currentWindow: true }, ([active]) => fillActiveTab(active));
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID) fillActiveTab(tab, info.frameId);
});

// ------------------------------------------------------------ messages from content script / popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const handlers = {
    async getConfig() {
      const s = await getSettings();
      return { ok: true, hasKey: !!s.apiKey, autoWait: !!s.autoWait };
    },
    async latestCode() {
      return { ok: true, ...(await freshCode()) };
    },
    async latestId() {
      const r = await latestCode(1);
      return { ok: true, latestId: r.latest_message_id };
    },
    async waitCode() {
      return { ok: true, ...(await waitCode(msg.afterId)) };
    },
    async markUsed() {
      await markUsed(msg.messageId);
      return { ok: true };
    },
    async openOptions() {
      await chrome.runtime.openOptionsPage();
      return { ok: true };
    },
  };
  const h = msg && handlers[msg.type];
  if (!h) return false;
  h().then(sendResponse, (e) => sendResponse(fail(e)));
  return true; // async response
});
