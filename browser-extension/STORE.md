# MirrorSMS browser extension: store listing

Use this text for Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO).
Packages come from `./build.sh`:

| Store | Upload |
| --- | --- |
| Chrome Web Store | `dist/mirrorsms-chrome.zip` |
| Microsoft Edge Add-ons | `dist/mirrorsms-chrome.zip` (same package) |
| Firefox AMO | `dist/mirrorsms-firefox.zip` |

Images are in `store/`:

| File | Size | Use |
| --- | --- | --- |
| `1-popup.png` … `5-settings.png` | 1280×800 | Screenshots (all three stores) |
| `promo-small-440x280.png` | 440×280 | Chrome "Small promo tile", Edge "Small promotional tile" |
| `logo-300x300.png` | 300×300 | Edge store logo |
| `../icons/icon-128.png` | 128×128 | Chrome store icon |

---

## Name

- English: **MirrorSMS – Verification Code Autofill** (38 characters, fits every store limit)
- 中文：**MirrorSMS – 验证码自动填充**

## Short description / summary (≤ 132 characters)

- English (125): `Fill SMS verification codes from your phone into any website. Your texts are mirrored to MirrorSMS; one click fills the code.`
- 中文：`把手机收到的短信验证码一键填入任意网站。短信同步到 MirrorSMS，点一下即可填入验证码。`

## Category

- Chrome: Productivity → Tools (or "Workflow & Planning")
- Edge: Productivity
- Firefox: Privacy & Security, or Other

## Detailed description (English)

```
Stop reaching for your phone every time a website texts you a code.

MirrorSMS mirrors the text messages your phone receives (Android app, or iPhone via Shortcuts) to your MirrorSMS account. This extension shows the newest verification code in your browser and fills it into the page for you.

WHAT IT DOES
• Toolbar popup: the latest code in big type, who sent it and how long ago. Copy it or fill it into the page with one click. The five most recent messages are listed below, and the list updates live while the popup is open.
• Fill button next to code fields: when the "show button on all websites" option is on, a small MirrorSMS button appears beside one-time-code fields (autocomplete="one-time-code", fields named OTP / code / verification, and 4–8 single-digit boxes). Click it to fill the code. If the SMS hasn't arrived yet, it waits up to 50 seconds for the new one.
• Keyboard shortcut (Alt+Shift+M) and right-click menu "Fill MirrorSMS verification code" work on any page without extra permissions.
• Optional auto mode: when a code field appears, wait for the next SMS and fill it automatically. Off by default.
• Works with React, Vue and other frameworks: the extension types the code and fires input and change events.

PRIVACY
• Uses a read-only API key that you create in the MirrorSMS console. The key is stored only in this browser.
• The extension talks only to mirrorsms.com (or a server URL you set yourself). It sends your API key and receives your own messages. Nothing else.
• It does not read, collect or send page content, browsing history or form data. It only writes the code into the field you chose.
• By default it touches a page only when you click the toolbar button, press the shortcut or use the right-click menu (Chrome's activeTab). Access to all websites is optional and only used to place the button next to code fields.

SETUP
1. Install MirrorSMS on your phone and sign in at https://mirrorsms.com.
2. Create an API key at https://mirrorsms.com/app#/api.
3. Paste it into the extension popup. Done.

Privacy policy: https://mirrorsms.com/privacy
Source code: https://github.com/MirrorSMS/mirrorsms-mcp/tree/main/browser-extension
```

## 详细描述（中文，Edge/Chrome 中文商店页用）

```
网站发来验证码时，不用再去翻手机。

MirrorSMS 把手机收到的短信（Android App，或 iPhone 通过快捷指令）同步到你的 MirrorSMS 账号。这个扩展在浏览器里显示最新的验证码，并帮你填进网页。

功能
• 工具栏弹窗：大字显示最新验证码、发件人和收到时间，一键复制或一键填入当前页面；下面列出最近 5 条短信，弹窗打开时实时更新。
• 输入框旁的填充按钮：开启“在所有网站显示按钮”后，验证码输入框（autocomplete="one-time-code"、名为 OTP/code/验证码 的输入框，以及 4–8 个单字符分格框）旁会出现一个 MirrorSMS 小按钮，点一下即可填入；短信还没到时，最多等待 50 秒。
• 快捷键 Alt+Shift+M 和右键菜单“填入 MirrorSMS 验证码”，无需额外权限即可在任意网页使用。
• 可选自动模式：检测到验证码输入框时，自动等待下一条短信并填入。默认关闭。
• 兼容 React、Vue 等框架：填入后会触发 input 和 change 事件。

隐私
• 使用你在 MirrorSMS 控制台创建的只读 API Key，只保存在本浏览器。
• 扩展只与 mirrorsms.com（或你自己设置的服务器）通信：发送 API Key，取回你自己的短信，别无其它。
• 不读取、不收集、不上传网页内容、浏览记录或表单数据，只把验证码写进你选择的输入框。
• 默认只有你点击工具栏按钮、按快捷键或用右键菜单时才会接触当前页面（activeTab）。“访问所有网站”是可选权限，只用于在验证码输入框旁放按钮。

隐私政策：https://mirrorsms.com/privacy
```

## Single purpose (Chrome "Single purpose description")

```
Fill SMS verification codes that the user's own phone received (synced through their MirrorSMS account) into web pages, and show the latest codes in the toolbar popup.
```

## Permission justifications

| Permission | Justification (paste into the store form) |
| --- | --- |
| `storage` | Stores the user's MirrorSMS API key, server URL and the on/off state of the auto-fill option locally in the browser. Also remembers which SMS was already filled so the same code isn't filled twice. |
| `activeTab` | When the user clicks the toolbar button, presses the keyboard shortcut or chooses the right-click menu item, the extension gets temporary access to the current tab to type the verification code into the code field. No access to other tabs. |
| `scripting` | Injects the small fill script into the active tab (with activeTab) to locate the verification code field and type the code. When the user opts in to the all-sites button, it registers the same script as a content script. |
| `contextMenus` | Adds one right-click menu item, "Fill MirrorSMS verification code", on editable fields. |
| Host `https://mirrorsms.com/*` | The extension's only backend: fetches the user's latest SMS / verification code from the MirrorSMS REST API using the user's read-only API key. |
| Optional host `https://*/*`, `http://*/*` | Requested only if the user turns on "Show a MirrorSMS button next to verification code fields on every website" in settings (to detect code fields on page load), or sets a custom server URL (self-hosted / test server; only that origin is requested). Off by default. The script only looks at input fields and never sends page content anywhere. |
| Remote code | No. All JavaScript is in the package; no eval, no remotely loaded scripts. |

## Data usage disclosure

Chrome "Privacy practices" tab, tick:

- **Authentication information**: yes. The user's MirrorSMS API key is sent to mirrorsms.com in the `Authorization` header to read the user's own messages.
- **Personal communications**: yes. The user's own SMS messages are retrieved from their MirrorSMS account and shown in the popup / filled into the page. They are not stored by the extension beyond what is on screen, and not sent anywhere else.
- Everything else (personally identifiable info, health, financial, location, web history, user activity, website content): **not collected**.

Certify all three statements:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

Short version for Edge / AMO reviewer notes:

```
The extension only sends the user's own read-only MirrorSMS API key to mirrorsms.com (or a server URL the user configures) to fetch the user's own SMS messages. It does not collect browsing data, page content, history or analytics. No remote code.
```

Firefox: the manifest declares `data_collection_permissions.required: ["authenticationInfo"]` (API key sent to the developer's server).

## Privacy policy URL

https://mirrorsms.com/privacy

(Make sure the policy page mentions the browser extension: API key stored locally, sent only to MirrorSMS, no browsing data collected.)

## Support / homepage

- Homepage: https://mirrorsms.com
- Support URL: https://github.com/MirrorSMS/mirrorsms-mcp/issues
- Contact email: privacy@mirrorsms.com

## Notes for reviewers (test account)

Reviewers need an API key with messages in it. Create a dedicated reviewer account on mirrorsms.com, add a few test messages, create a read-only key and paste it in the "Test instructions" field:

```
1. Click the toolbar icon, paste this API key: sfk_<REVIEWER_KEY> and click Save.
2. The popup shows the latest verification code. Open any login page with a code field, click the field, then click "Fill in page" in the popup (or press Alt+Shift+M, or right-click → Fill MirrorSMS verification code).
3. Optional: Settings → "Show a MirrorSMS button next to verification code fields on every website".
```

Do not commit the reviewer key.

## Firefox source code

No build step and no minification: the uploaded zip is the source. On AMO answer "No" to "Do you use any of the following: code generators, minifiers, bundlers…".
