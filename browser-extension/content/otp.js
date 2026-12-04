// MirrorSMS content script: finds one-time-code fields, shows a small fill button next to them,
// and fills a verification code when asked. It never reads or sends page content anywhere;
// the only thing it receives from the extension is the code to type.
//
// Loaded in two ways:
//   1. On demand via chrome.scripting (activeTab) when the user clicks the toolbar popup's
//      "Fill" button, presses the shortcut or uses the right-click menu.
//   2. On every page, only if the user turned on the optional "show button on all websites"
//      setting (which grants the optional host permission).
(() => {
  if (window.__mirrorsms) {
    window.__mirrorsms.scan();
    return;
  }

  const t = (key, ...subs) => {
    try {
      return chrome.i18n.getMessage(key, subs) || key;
    } catch {
      return key;
    }
  };

  // ---------------------------------------------------------------- detection
  const STRONG =
    /(one[-_\s]?time|\botp|otp\b|otp[-_]|[-_]otp|2fa|mfa|totp|two[-_\s]?(factor|step)|verif|sms[-_\s]?code|passcode|auth(entication)?[-_\s]?code|security[-_\s]?code|login[-_\s]?code|confirm(ation)?[-_\s]?code|验证码|校验码|驗證碼|动态码|動態碼|确认码|認証|確認コード|인증)/i;
  const WEAK = /(code|pin\b|\bpin|token|digits?)/i;
  const EXCLUDE =
    /(zip|postal|post[-_\s]?code|promo|coupon|voucher|discount|gift|referr|invit|country|area[-_\s]?code|dial[-_\s]?code|captcha|cvv|cvc|csc|card|iban|swift|search|colou?r|qr|bar[-_\s]?code|图形|图片|圖形|邀请|优惠)/i;
  const PASSWORD_WORDS = /(password|passwd|密码)/i;
  const TEXT_TYPES = new Set(["", "text", "tel", "number", "password"]);
  const BAD_AUTOCOMPLETE = /^(cc-|postal-code|tel|email|username|new-password|current-password|street|address|country|name|given|family|bday)/i;

  function isFillableInput(el) {
    if (!(el instanceof HTMLInputElement)) return false;
    if (!TEXT_TYPES.has((el.getAttribute("type") || "").toLowerCase())) return false;
    if (el.disabled || el.readOnly) return false;
    return isVisible(el);
  }

  function isVisible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
  }

  function describe(el) {
    const parts = [
      el.name,
      el.id,
      el.getAttribute("placeholder"),
      el.getAttribute("aria-label"),
      el.getAttribute("data-testid"),
      el.className && typeof el.className === "string" ? el.className : "",
    ];
    if (el.labels) for (const l of el.labels) parts.push(l.textContent);
    const lb = el.getAttribute("aria-labelledby");
    if (lb)
      for (const id of lb.split(/\s+/)) {
        const n = document.getElementById(id);
        if (n) parts.push(n.textContent);
      }
    return parts.filter(Boolean).join(" ").slice(0, 400);
  }

  function looksNumeric(el) {
    const type = (el.getAttribute("type") || "").toLowerCase();
    const im = (el.getAttribute("inputmode") || "").toLowerCase();
    const ml = el.maxLength;
    return type === "tel" || type === "number" || im === "numeric" || im === "decimal" || /\\d|\[0-9\]/.test(el.pattern || "") || (ml >= 4 && ml <= 10);
  }

  function isSingleOtpField(el) {
    const ac = (el.getAttribute("autocomplete") || "").toLowerCase().trim();
    if (ac === "one-time-code") return true;
    if (BAD_AUTOCOMPLETE.test(ac)) return false;
    const text = describe(el);
    if (!text) return false;
    if (EXCLUDE.test(text)) return false;
    const type = (el.getAttribute("type") || "").toLowerCase();
    if (STRONG.test(text)) return !(PASSWORD_WORDS.test(text) && !/(otp|one[-_\s]?time|verif|验证码)/i.test(text));
    if (type === "password") return false;
    if (/(phone|mobile|手机|手機|电话)/i.test(text) && !/code|验证/i.test(text)) return false;
    return WEAK.test(text) && (looksNumeric(el) || /code/i.test(text));
  }

  function isSplitCandidate(el) {
    if (el.maxLength === 1) return true;
    const r = el.getBoundingClientRect();
    const ac = (el.getAttribute("autocomplete") || "").toLowerCase();
    return r.width <= 64 && (ac === "one-time-code" || looksNumeric(el));
  }

  /** Returns [{kind:"single", el} | {kind:"split", els:[...]}] in document order. */
  function findTargets() {
    const inputs = Array.from(document.querySelectorAll("input")).filter(isFillableInput);
    const split = inputs.filter(isSplitCandidate);
    const used = new Set();
    const targets = [];

    for (const c of split) {
      if (used.has(c)) continue;
      let node = c.parentElement;
      let group = null;
      for (let depth = 0; node && depth < 5; depth++, node = node.parentElement) {
        const inside = split.filter((s) => !used.has(s) && node.contains(s));
        if (inside.length > 8) break;
        if (inside.length >= 4) {
          group = inside;
          break;
        }
      }
      if (group) {
        const text = group.map(describe).join(" ");
        if (EXCLUDE.test(text) && !STRONG.test(text)) continue;
        group.forEach((g) => used.add(g));
        targets.push({ kind: "split", els: group });
      }
    }
    for (const el of inputs) {
      if (used.has(el)) continue;
      if (isSingleOtpField(el)) targets.push({ kind: "single", els: [el] });
    }
    targets.sort((a, b) =>
      a.els[0].compareDocumentPosition(b.els[0]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    );
    return targets;
  }

  // ---------------------------------------------------------------- filling
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;

  function setValue(el, value) {
    valueSetter.call(el, value); // bypasses React/Vue value trackers so frameworks see the change
    el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: value }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function key(el, type, ch) {
    el.dispatchEvent(new KeyboardEvent(type, { key: ch, code: /\d/.test(ch) ? `Digit${ch}` : undefined, bubbles: true, composed: true }));
  }

  function fillTarget(target, code) {
    if (target.kind === "split") {
      const chars = String(code).split("");
      const n = Math.min(chars.length, target.els.length);
      for (let i = 0; i < n; i++) {
        const el = target.els[i];
        el.focus();
        key(el, "keydown", chars[i]);
        setValue(el, chars[i]);
        key(el, "keyup", chars[i]);
      }
      target.els[n - 1].focus();
    } else {
      const el = target.els[0];
      el.focus();
      setValue(el, String(code));
    }
    return true;
  }

  function deepActiveElement() {
    let a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return a;
  }

  /** Pick the field to fill: focused field first, then the first detected code field. */
  function chooseTarget(detectedOnly = false) {
    const targets = findTargets();
    const active = deepActiveElement();
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      const hit = targets.find((tg) => tg.els.includes(active));
      if (hit) return hit;
      if (!detectedOnly && !active.disabled && !active.readOnly && (active instanceof HTMLTextAreaElement || TEXT_TYPES.has((active.getAttribute("type") || "").toLowerCase())))
        return { kind: "single", els: [active] };
    }
    return targets[0] || null;
  }

  // ---------------------------------------------------------------- UI (shadow DOM overlay)
  const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 22 64 64" width="16" height="16" aria-hidden="true"><path d="M37.2,26.56L59.6,26.56C65.79,26.56 70.8,31.57 70.8,37.76L70.8,42.24L50.64,42.24Q45.07,42.24 41.14,46.18Q37.2,50.11 37.2,55.68L37.2,64.64L32.72,68L32.72,56.99C28.76,55.26 26,51.31 26,46.72L26,37.76C26,31.57 31.01,26.56 37.2,26.56Z" fill="#8a93a3"/><path d="M50.64,46.72L73.04,46.72Q76.75,46.72 79.38,49.34Q82,51.97 82,55.68L82,64.64Q82,70.51 76.62,72.86Q75.28,73.44 75.28,74.91L75.28,81.44L65.42,74.05Q64.83,73.6 64.08,73.6L50.64,73.6Q46.93,73.6 44.3,70.98Q41.68,68.35 41.68,64.64L41.68,55.68Q41.68,51.97 44.3,49.34Q46.93,46.72 50.64,46.72Z" fill="#3ddc9f"/></svg>`;
  // Parse the constant SVG instead of assigning innerHTML.
  const iconNode = () => document.importNode(new DOMParser().parseFromString(ICON, "image/svg+xml").documentElement, true);
  const CSS = `
    :host{all:initial}
    .layer{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font:13px/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif}
    .badge{position:fixed;width:24px;height:24px;border-radius:7px;border:1px solid rgba(61,220,159,.55);background:#0a0a0b;display:flex;align-items:center;justify-content:center;cursor:pointer;pointer-events:auto;padding:0;box-shadow:0 1px 4px rgba(0,0,0,.25);transition:transform .12s}
    .badge:hover{transform:scale(1.08);border-color:#3ddc9f}
    .badge.busy{animation:pulse 1.2s ease-in-out infinite}
    @keyframes pulse{50%{box-shadow:0 0 0 4px rgba(31,181,126,.35)}}
    .bubble{position:fixed;max-width:280px;background:#0a0a0b;color:#f3f4f6;border:1px solid #26302b;border-radius:10px;padding:8px 10px;pointer-events:auto;box-shadow:0 6px 24px rgba(0,0,0,.3);display:flex;gap:8px;align-items:center}
    .bubble.ok{border-color:#1fb57e}
    .bubble.err{border-color:#b54a1f}
    .bubble button{all:unset;cursor:pointer;color:#3ddc9f;font-weight:600;white-space:nowrap}
    .bubble .x{color:#8a93a3;font-weight:400;margin-left:2px}
    .spin{width:12px;height:12px;border:2px solid #3ddc9f;border-right-color:transparent;border-radius:50%;animation:r .8s linear infinite;flex:none}
    @keyframes r{to{transform:rotate(360deg)}}
  `;

  let host, layer;
  function ensureLayer() {
    if (host && host.isConnected) return layer;
    host = document.createElement("mirrorsms-overlay");
    const root = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = CSS;
    layer = document.createElement("div");
    layer.className = "layer";
    root.append(style, layer);
    document.documentElement.appendChild(host);
    return layer;
  }

  const badges = new Map(); // first input element -> {target, btn}
  let bubble = null;
  let bubbleAnchor = null; // badge button or null (top-right toast)
  let bubbleTimer = 0;

  function placeBadge(entry) {
    const els = entry.target.els;
    const last = els[els.length - 1].getBoundingClientRect();
    const first = els[0].getBoundingClientRect();
    let left, top;
    if (entry.target.kind === "split" || first.width < 120) {
      left = last.right + 6;
      top = last.top + (last.height - 24) / 2;
    } else {
      left = first.right - 30;
      top = first.top + (first.height - 24) / 2;
    }
    entry.btn.style.left = `${Math.round(left)}px`;
    entry.btn.style.top = `${Math.round(top)}px`;
    entry.btn.style.display = first.bottom < 0 || first.top > innerHeight ? "none" : "flex";
  }

  function placeBubble() {
    if (!bubble) return;
    if (bubbleAnchor && bubbleAnchor.isConnected) {
      const r = bubbleAnchor.getBoundingClientRect();
      bubble.style.left = `${Math.max(8, Math.min(innerWidth - 290, r.left - 4))}px`;
      bubble.style.top = `${Math.round(r.bottom + 6)}px`;
      bubble.style.right = "auto";
    } else {
      bubble.style.right = "16px";
      bubble.style.top = "16px";
      bubble.style.left = "auto";
    }
  }

  function reposition() {
    for (const entry of badges.values()) placeBadge(entry);
    placeBubble();
  }

  let rafPending = false;
  function scheduleReposition() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      reposition();
    });
  }

  /** Show a status bubble. kind: "busy" | "ok" | "err" | "info". action: {label, run}. */
  function status(kind, text, { anchor = null, action = null, timeout = 0 } = {}) {
    const l = ensureLayer();
    clearTimeout(bubbleTimer);
    if (bubble) bubble.remove();
    bubble = document.createElement("div");
    bubble.className = `bubble ${kind}`;
    bubble.setAttribute("role", "status");
    if (kind === "busy") bubble.appendChild(Object.assign(document.createElement("span"), { className: "spin" }));
    else {
      const ic = document.createElement("span");
      ic.appendChild(iconNode());
      ic.style.display = "flex";
      bubble.appendChild(ic);
    }
    bubble.appendChild(Object.assign(document.createElement("span"), { textContent: text }));
    if (action) {
      const b = document.createElement("button");
      b.textContent = action.label;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        action.run();
      });
      bubble.appendChild(b);
    }
    const x = document.createElement("button");
    x.className = "x";
    x.textContent = "✕";
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", hideStatus);
    bubble.appendChild(x);
    bubbleAnchor = anchor;
    l.appendChild(bubble);
    placeBubble();
    if (timeout) bubbleTimer = setTimeout(hideStatus, timeout);
  }

  function hideStatus() {
    clearTimeout(bubbleTimer);
    if (bubble) bubble.remove();
    bubble = null;
    bubbleAnchor = null;
  }

  // ---------------------------------------------------------------- talking to the extension
  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          if (chrome.runtime.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
          else resolve(res || { ok: false, error: "no response" });
        });
      } catch (e) {
        // Extension was reloaded/removed: the old content script is orphaned.
        resolve({ ok: false, error: String(e.message || e), orphaned: true });
      }
    });
  }

  let runId = 0; // increments to cancel an in-flight wait (its result is ignored)

  function settingsAction() {
    return { label: t("openSettings"), run: () => send({ type: "openOptions" }) };
  }

  function showError(res, anchor) {
    status("err", res.error || t("errNetwork"), {
      anchor,
      action: res.kind === "no_key" || res.kind === "unauthorized" ? settingsAction() : null,
      timeout: 8000,
    });
  }

  function onFilled(target, res, anchor, mode) {
    // In auto mode the user may have moved to another code field meanwhile: fill the focused one.
    if (mode === "auto") target = chooseTarget(true) || target;
    fillTarget(target, res.code);
    send({ type: "markUsed", messageId: res.messageId });
    status("ok", t("filledCode", res.code), { anchor, timeout: 3000 });
  }

  /**
   * mode "click": use a fresh unused code if there is one, otherwise wait for a new SMS.
   * mode "auto":  only wait for a code that arrives after the field appeared.
   */
  async function run(target, mode, anchor) {
    const my = ++runId;
    const cancel = { label: t("cancel"), run: () => { runId++; hideStatus(); entryBusy(target, false); } };
    entryBusy(target, true);
    let afterId;
    if (mode === "click") {
      status("busy", t("gettingCode"), { anchor });
      const res = await send({ type: "latestCode" });
      if (my !== runId) return;
      if (!res.ok) { entryBusy(target, false); return showError(res, anchor); }
      if (res.code) { entryBusy(target, false); return onFilled(target, res, anchor); }
      afterId = res.latestId;
    } else {
      const res = await send({ type: "latestId" });
      if (my !== runId) return;
      if (!res.ok) { entryBusy(target, false); return res.kind === "no_key" ? undefined : showError(res, anchor); }
      afterId = res.latestId;
    }
    status("busy", t("waitingForSms"), { anchor, action: cancel });
    const res = await send({ type: "waitCode", afterId });
    if (my !== runId) return;
    entryBusy(target, false);
    if (!res.ok) return showError(res, anchor);
    if (res.locked) return status("err", t("locked"), { anchor, timeout: 10000 });
    if (res.code) return onFilled(target, res, anchor, mode);
    status("info", t("noCodeArrived"), {
      anchor,
      action: { label: "↻", run: () => run(target, "click", anchor) },
      timeout: 15000,
    });
  }

  function entryBusy(target, busy) {
    const e = badges.get(target.els[0]);
    if (e) e.btn.classList.toggle("busy", busy);
  }

  // ---------------------------------------------------------------- scanning
  let config = null; // {hasKey, autoWait}
  const autoStarted = new WeakSet();
  let autoRunning = false;

  async function loadConfig() {
    const res = await send({ type: "getConfig" });
    config = res && res.ok ? res : { hasKey: false, autoWait: false };
  }

  function scan() {
    const targets = findTargets();
    const keep = new Set();
    for (const target of targets) {
      const keyEl = target.els[0];
      keep.add(keyEl);
      let entry = badges.get(keyEl);
      if (!entry) {
        const btn = document.createElement("button");
        btn.className = "badge";
        btn.type = "button";
        btn.title = t("badgeTitle");
        btn.setAttribute("aria-label", t("badgeTitle"));
        btn.appendChild(iconNode());
        btn.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the field
        entry = { target, btn };
        btn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          run(entry.target, "click", btn);
        });
        ensureLayer().appendChild(btn);
        badges.set(keyEl, entry);
      }
      entry.target = target;
      placeBadge(entry);
      // Auto mode: one wait per page at a time, started when a new code field shows up.
      if (config && config.autoWait && config.hasKey && !autoRunning && !autoStarted.has(keyEl) && document.visibilityState === "visible") {
        for (const tg of targets) autoStarted.add(tg.els[0]);
        autoRunning = true;
        run(target, "auto", entry.btn).finally(() => (autoRunning = false));
      }
    }
    for (const [el, entry] of badges) {
      if (!keep.has(el)) {
        entry.btn.remove();
        badges.delete(el);
      }
    }
    return targets.length;
  }

  let scanTimer = 0;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = 0;
      scan();
    }, 400);
  }

  new MutationObserver((records) => {
    for (const r of records) if (r.target !== host && !(host && host.contains(r.target))) return scheduleScan();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden"] });
  addEventListener("scroll", scheduleReposition, { capture: true, passive: true });
  addEventListener("resize", scheduleReposition, { passive: true });
  addEventListener("focusin", scheduleScan, true);

  // ---------------------------------------------------------------- API for chrome.scripting callers
  const cancelledTokens = new Set();
  window.__mirrorsms = {
    scan,
    probe() {
      const targets = findTargets();
      const a = deepActiveElement();
      return {
        targets: targets.length,
        focused: document.hasFocus(),
        activeEditable: !!a && (a instanceof HTMLTextAreaElement || (a instanceof HTMLInputElement && TEXT_TYPES.has((a.getAttribute("type") || "").toLowerCase()))),
      };
    },
    /** Fill code into the focused / first detected code field. Returns {filled, kind}. */
    fill(code, token) {
      if (token && cancelledTokens.has(token)) return { filled: false, cancelled: true };
      const target = chooseTarget();
      if (!target) {
        status("err", t("errNoField"), { timeout: 6000 });
        return { filled: false };
      }
      fillTarget(target, code);
      const e = badges.get(target.els[0]);
      status("ok", t("filledCode", code), { anchor: e ? e.btn : null, timeout: 3000 });
      return { filled: true, kind: target.kind, boxes: target.els.length };
    },
    status(kind, text, timeout = 0, token = null) {
      const target = chooseTarget();
      const e = target && badges.get(target.els[0]);
      const cancel = { label: t("cancel"), run: () => { if (token) cancelledTokens.add(token); hideStatus(); } };
      status(kind, text, { anchor: e ? e.btn : null, timeout, action: kind === "busy" ? cancel : null });
    },
    isCancelled: (token) => cancelledTokens.has(token),
    hideStatus,
    _findTargets: findTargets,
  };

  loadConfig().then(scan);
})();
