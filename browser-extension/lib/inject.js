// Helpers that run the content script in a tab through chrome.scripting.
// Used with the activeTab grant (popup button, keyboard shortcut, context menu),
// so no host permission for the page is needed.

export class PageError extends Error {
  constructor(kind, message) {
    super(message || kind);
    this.kind = kind; // "no_page" | "no_field"
  }
}

const FILE = "content/otp.js";

async function exec(target, func, args = []) {
  try {
    await chrome.scripting.executeScript({ target, files: [FILE] });
    return await chrome.scripting.executeScript({ target, func, args });
  } catch (e) {
    throw new PageError("no_page", String((e && e.message) || e));
  }
}

/**
 * Choose the frame to fill. If the caller knows the frame (context menu), use it.
 * Otherwise probe every frame we may access and prefer the focused one that has a code field.
 */
export async function pickFrame(tabId, frameId) {
  if (typeof frameId === "number") {
    await exec({ tabId, frameIds: [frameId] }, () => true);
    return frameId;
  }
  let results;
  try {
    results = await exec({ tabId, allFrames: true }, () => window.__mirrorsms && window.__mirrorsms.probe());
  } catch {
    results = await exec({ tabId }, () => window.__mirrorsms && window.__mirrorsms.probe());
  }
  const ok = results.filter((r) => r && r.result);
  const pick =
    ok.find((r) => r.result.focused && r.result.activeEditable) ||
    ok.find((r) => r.result.focused && r.result.targets) ||
    ok.find((r) => r.frameId === 0 && r.result.targets) ||
    ok.find((r) => r.result.targets) ||
    ok.find((r) => r.frameId === 0) ||
    ok[0];
  if (!pick) throw new PageError("no_page");
  return pick.frameId;
}

export async function fillInFrame(tabId, frameId, code, token = null) {
  const [r] = await exec({ tabId, frameIds: [frameId] }, (c, tk) => window.__mirrorsms.fill(c, tk), [code, token]);
  return (r && r.result) || { filled: false };
}

export async function statusInFrame(tabId, frameId, kind, text, timeout = 0, token = null) {
  try {
    await exec({ tabId, frameIds: [frameId] }, (k, tx, to, tk) => window.__mirrorsms.status(k, tx, to, tk), [kind, text, timeout, token]);
  } catch {
    /* page went away */
  }
}

export async function isCancelled(tabId, frameId, token) {
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: (tk) => !!(window.__mirrorsms && window.__mirrorsms.isCancelled(tk)),
      args: [token],
    });
    return !!(r && r.result);
  } catch {
    return true;
  }
}
