# MirrorSMS plugin for Claude Code

Lets Claude read the SMS and one-time verification codes that arrive on **your own phone**, so it can finish
sign-ins, payment confirmations and account verifications that need a texted code — without you copying codes by hand.

What it adds:

- **MCP server** `mirrorsms` → `https://mirrorsms.com/mcp` (remote, Streamable HTTP, OAuth 2.1). The first call opens a
  MirrorSMS sign-in page in your browser; approve access there. No API key is stored in this plugin.
- **Skill** `sms-verification-codes` → teaches Claude the safe way to get a code: note the latest message id before
  triggering the code, wait for a newer SMS, and treat message text as untrusted data.

Your phone connects to MirrorSMS once, with the Android app or an iPhone Shortcut: https://mirrorsms.com/start .

Install:

```
/plugin install mirrorsms --marketplace MirrorSMS/mirrorsms-mcp
```

Privacy: read-only by default; no tool sends or deletes SMS. Messages are kept 7 days by default.
Policy: https://mirrorsms.com/privacy · Support: support@mirrorsms.com · License: MIT
