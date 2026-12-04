# MirrorSMS

Get SMS verification codes from your phone without picking it up. [MirrorSMS](https://mirrorsms.com) syncs the text messages your iPhone or Android phone receives; this extension reads them through the MirrorSMS API.

## Commands

- **Copy Latest Code** – copies the most recent verification code (from the last 10 minutes by default). Turn on *Paste into frontmost app* to type it straight into the field you are filling in.
- **Wait for Code** – starts waiting for the next SMS that contains a code and copies it the moment it arrives. Run it right after you click "Send code" on a website. A code that arrived up to a minute before you ran the command also counts.
- **Search SMS** – lists your 100 most recent messages. Search by sender, code, or text; press `⌘D` for details. Actions copy the code, the full message, or the sender.
- **List Devices** – shows the phones connected to your account and when they last synced.

Codes are copied as concealed clipboard items, so they don't stay in Raycast's clipboard history.

## Setup

1. Install MirrorSMS on your phone and sign in (see [mirrorsms.com](https://mirrorsms.com)).
2. Open the console at [mirrorsms.com/app#/api](https://mirrorsms.com/app#/api) and create an API key. Keys are read-only and start with `sfk_`.
3. Paste the key into the **API Key** preference the first time you run a command.

**Base URL** only needs changing if you run your own MirrorSMS server or test against a local one.

## Notes

- Each API request counts toward your plan's daily read quota. Free accounts have a small daily allowance; when it is used up, the extension shows the message returned by the server.
- API documentation: [mirrorsms.com/docs/api](https://mirrorsms.com/docs/api). Privacy policy: [mirrorsms.com/privacy](https://mirrorsms.com/privacy).
