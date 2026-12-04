#!/usr/bin/env bash
# Package the extension for the stores.
#   dist/mirrorsms-chrome.zip   Chrome Web Store + Microsoft Edge Add-ons
#   dist/mirrorsms-firefox.zip  Firefox AMO (manifest rewritten for Gecko)
# Needs: node, zip. No build step: the source files are shipped as-is.
set -euo pipefail
cd "$(dirname "$0")"

FILES=(manifest.json background.js _locales icons lib content popup options)
rm -rf dist && mkdir -p dist/chrome dist/firefox

for d in chrome firefox; do cp -R "${FILES[@]}" "dist/$d/"; done

# Firefox: event-page background (no service_worker), gecko id, data-collection declaration.
node - dist/firefox/manifest.json <<'JS'
const fs = require("fs");
const file = process.argv[2];
const m = JSON.parse(fs.readFileSync(file, "utf8"));
m.background = { scripts: ["background.js"], type: "module" };
delete m.minimum_chrome_version;
m.browser_specific_settings = {
  gecko: {
    id: "extension@mirrorsms.com",
    strict_min_version: "128.0",
    data_collection_permissions: { required: ["authenticationInfo"] },
  },
};
fs.writeFileSync(file, JSON.stringify(m, null, 2) + "\n");
JS

VERSION=$(node -p 'require("./manifest.json").version')
(cd dist/chrome && zip -qr -X ../mirrorsms-chrome.zip . -x '.*')
(cd dist/firefox && zip -qr -X ../mirrorsms-firefox.zip . -x '.*')
rm -rf dist/chrome dist/firefox
echo "Built v$VERSION:"
ls -l dist/*.zip
