import { getSettings, listDevices, errorText, normalizeBaseUrl, DEFAULT_BASE_URL, API_KEYS_URL, PRIVACY_URL } from "../lib/api.js";
import { t, localize } from "../lib/i18n.js";

const $ = (id) => document.getElementById(id);
const ALL_SITES = ["https://*/*", "http://*/*"];

localize();
document.title = t("optTitle");
$("getKey").href = API_KEYS_URL;
$("privacy").href = PRIVACY_URL;
$("version").textContent = `v${chrome.runtime.getManifest().version}`;

function result(text, ok) {
  $("result").textContent = text;
  $("result").className = ok ? "ok" : "error";
}

async function init() {
  const s = await getSettings();
  $("apiKey").value = s.apiKey;
  $("baseUrl").value = s.baseUrl === DEFAULT_BASE_URL ? "" : s.baseUrl;
  $("autoWait").checked = s.autoWait;
  $("inline").checked = await chrome.permissions.contains({ origins: ALL_SITES });
  syncAutoWait();
  try {
    const cmds = await chrome.commands.getAll();
    const c = cmds.find((x) => x.name === "fill-code");
    if (c && c.shortcut) $("shortcut").textContent = c.shortcut;
  } catch {
    /* not available */
  }
}

function syncAutoWait() {
  const on = $("inline").checked;
  $("autoWait").disabled = !on;
  $("autoWait").closest("label").classList.toggle("disabled", !on);
}

$("toggleKey").addEventListener("click", () => {
  const hidden = $("apiKey").type === "password";
  $("apiKey").type = hidden ? "text" : "password";
  $("toggleKey").textContent = t(hidden ? "optHide" : "optShow");
});

/**
 * Validate and store the server URL. A server other than mirrorsms.com needs its host permission,
 * requested here (must run inside the click handler for the permission prompt to show).
 */
async function saveBaseUrl() {
  const raw = $("baseUrl").value.trim();
  const url = raw ? normalizeBaseUrl(raw) : DEFAULT_BASE_URL;
  if (!url) throw new Error(t("optBaseUrlInvalid"));
  if (url !== DEFAULT_BASE_URL) {
    const granted = await chrome.permissions.request({ origins: [`${url}/*`] });
    if (!granted) throw new Error(t("optBaseUrlDenied"));
  }
  await chrome.storage.local.set({ baseUrl: url });
  return url;
}

async function save({ test }) {
  result("", true);
  try {
    // Ask for the permission first, while we still have the user gesture.
    const baseUrl = await saveBaseUrl();
    const apiKey = $("apiKey").value.trim();
    await chrome.storage.local.set({ apiKey });
    if (!test) return result(t("optSaved"), true);
    const s = await getSettings();
    const r = await listDevices({ settings: { ...s, apiKey, baseUrl } });
    result(t("optTestOk", String((r.devices || []).length)), true);
  } catch (e) {
    result(e.kind ? errorText(e) : e.message, false);
  }
}

$("save").addEventListener("click", () => save({ test: true }));
$("test").addEventListener("click", () => save({ test: true }));
$("apiKey").addEventListener("keydown", (e) => e.key === "Enter" && save({ test: true }));
$("resetUrl").addEventListener("click", async () => {
  $("baseUrl").value = "";
  await chrome.storage.local.set({ baseUrl: DEFAULT_BASE_URL });
  result(t("optSaved"), true);
});

$("inline").addEventListener("change", async () => {
  if ($("inline").checked) {
    const granted = await chrome.permissions.request({ origins: ALL_SITES });
    $("inline").checked = granted;
  } else {
    await chrome.permissions.remove({ origins: ALL_SITES });
    await chrome.storage.local.set({ autoWait: false });
    $("autoWait").checked = false;
  }
  syncAutoWait(); // the background worker registers/unregisters the content script on permission change
});

$("autoWait").addEventListener("change", () => chrome.storage.local.set({ autoWait: $("autoWait").checked }));

init();
