import { getSettings, listMessages, listDevices, waitForCode, errorText, ApiError, API_KEYS_URL } from "../lib/api.js";
import { pickFrame, fillInFrame } from "../lib/inject.js";
import { t, localize, timeAgo } from "../lib/i18n.js";

const $ = (id) => document.getElementById(id);
let current = null; // message whose code is shown in the big card
let messages = [];
let latestId = 0;

localize();
$("getKey").href = API_KEYS_URL;
$("settings").addEventListener("click", () => chrome.runtime.openOptionsPage());

function show(view) {
  $("loading").hidden = true;
  $("setup").hidden = view !== "setup";
  $("main").hidden = view !== "main";
}

// ------------------------------------------------------------ setup (no API key yet)
$("setupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const key = $("setupKey").value.trim();
  if (!key) return;
  const btn = e.submitter || $("setupForm").querySelector("button");
  btn.disabled = true;
  btn.textContent = t("saving");
  $("setupError").hidden = true;
  try {
    const s = await getSettings();
    await listDevices({ settings: { ...s, apiKey: key } });
    await chrome.storage.local.set({ apiKey: key });
    start();
  } catch (err) {
    $("setupError").textContent = errorText(err);
    $("setupError").hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = t("save");
  }
});

// ------------------------------------------------------------ main view
function render() {
  const withCode = messages.find((m) => m.code);
  current = withCode || null;
  const code = $("code");
  if (current) {
    code.textContent = current.code;
    code.classList.remove("empty");
    $("codeMeta").textContent = `${current.sender || ""} · ${timeAgo(current.received_at || current.arrived_at)}`;
  } else {
    code.textContent = t("noCodeYet");
    code.classList.add("empty");
    $("codeMeta").textContent = "";
  }
  $("copy").disabled = $("fill").disabled = !current;

  const list = $("list");
  list.textContent = "";
  if (!messages.length) {
    list.appendChild(Object.assign(document.createElement("li"), { className: "empty", textContent: t("noMessages") }));
  }
  for (const m of messages) {
    const li = document.createElement("li");
    li.className = "msg";
    li.append(
      Object.assign(document.createElement("span"), { className: "from", textContent: m.sender || "?" }),
      Object.assign(document.createElement("span"), { className: "when", textContent: timeAgo(m.received_at || m.arrived_at) }),
      Object.assign(document.createElement("span"), { className: "body", textContent: m.body || "", title: m.body || "" })
    );
    if (m.code) {
      const chip = Object.assign(document.createElement("button"), { className: "chip", textContent: m.code, title: t("copy") });
      chip.addEventListener("click", () => copy(m.code, chip));
      li.appendChild(chip);
    }
    list.appendChild(li);
  }
}

function banner(text) {
  $("banner").textContent = text || "";
  $("banner").hidden = !text;
}

async function load() {
  const r = await listMessages(5);
  messages = r.messages || [];
  latestId = Math.max(latestId, r.latest_message_id || 0);
  banner(r.quota_exceeded ? r.quota_notice : "");
  render();
}

async function copy(code, btn) {
  await navigator.clipboard.writeText(code);
  const old = btn.textContent;
  btn.textContent = t("copied");
  setTimeout(() => (btn.textContent = old), 1200);
}

$("copy").addEventListener("click", () => current && copy(current.code, $("copy")));

$("fill").addEventListener("click", async () => {
  if (!current) return;
  const note = $("fillMsg");
  note.hidden = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const frame = await pickFrame(tab.id);
    const res = await fillInFrame(tab.id, frame, current.code);
    if (!res.filled) throw Object.assign(new Error(t("errNoField")), { userText: true });
    chrome.runtime.sendMessage({ type: "markUsed", messageId: current.message_id });
    note.className = "note ok";
    note.textContent = t("filled");
    note.hidden = false;
    setTimeout(() => window.close(), 700);
  } catch (e) {
    note.className = "note error";
    note.textContent = e.userText ? e.message : t("errNoPage");
    note.hidden = false;
  }
});

/** While the popup is open, long-poll so a new SMS shows up immediately. */
async function liveLoop() {
  for (;;) {
    try {
      const r = await waitForCode(latestId, 25, { onlyWithCode: false });
      if (r.latest_message_id) latestId = Math.max(latestId, r.latest_message_id);
      if (r.found) await load();
    } catch (e) {
      $("live").classList.add("off");
      if (e instanceof ApiError && e.kind !== "network") return banner(errorText(e));
      await new Promise((r) => setTimeout(r, e.retryAfter ? e.retryAfter * 1000 : 5000));
      $("live").classList.remove("off");
    }
  }
}

async function start() {
  const s = await getSettings();
  if (!s.apiKey) return show("setup");
  show("main");
  try {
    await load();
    liveLoop();
  } catch (e) {
    render();
    banner(errorText(e));
    $("live").classList.add("off");
  }
  setInterval(render, 30_000); // keep "x minutes ago" fresh
}

start();
