export const t = (key, ...subs) => chrome.i18n.getMessage(key, subs) || key;

/** Fill elements marked with data-i18n / data-i18n-title / data-i18n-placeholder / data-i18n-aria-label. */
export function localize(root = document) {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const attr of ["title", "placeholder", "aria-label"]) {
    const key = `i18n${attr.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase())}`;
    for (const el of root.querySelectorAll(`[data-i18n-${attr}]`)) el.setAttribute(attr, t(el.dataset[key]));
  }
}

/** "3 minutes ago" in the browser UI language. */
export function timeAgo(iso) {
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(sec)) return "";
  if (sec < 45) return t("justNow");
  const rtf = new Intl.RelativeTimeFormat(chrome.i18n.getUILanguage(), { numeric: "auto" });
  const steps = [[60, "second"], [3600, "minute"], [86400, "hour"], [604800, "day"], [Infinity, "week"]];
  let prev = 1;
  for (const [limit, unit] of steps) {
    if (sec < limit) return rtf.format(-Math.round(sec / prev), unit);
    prev = limit;
  }
  return "";
}
