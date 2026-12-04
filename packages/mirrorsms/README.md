# mirrorsms

Read the SMS messages and verification codes your phone receives, from a terminal, a script, or an AI assistant.

[MirrorSMS](https://mirrorsms.com) syncs the SMS on your own phone (Android or iPhone) to the cloud and forwards them to email, Telegram or webhooks. This package gives you:

- a **CLI**: `mirrorsms code` prints your latest verification code
- a **local stdio MCP server**: `mirrorsms mcp`, for MCP clients that only run local servers (Claude Desktop and others)
- a tiny **JavaScript client** with TypeScript types: `import { MirrorSMS } from 'mirrorsms'`

Requires Node.js 18 or newer.

## Get an API key

1. Install the MirrorSMS app on the phone that receives the SMS and sign in at [mirrorsms.com](https://mirrorsms.com).
2. Create a read-only API key at **[mirrorsms.com/app#/api](https://mirrorsms.com/app#/api)**. It looks like `sfk_...`.
3. Export it:

```sh
export MIRRORSMS_API_KEY=sfk_...
```

The key can only read messages and devices. It can't change your account or send anything.

## CLI

```sh
npx mirrorsms code                      # newest code from the last 10 minutes, e.g. 482913
npx mirrorsms code --sender Google      # only from senders containing "Google"
npx mirrorsms code --wait               # none yet? wait (up to 120 s) for a new one
npx mirrorsms code --wait --timeout 300 --within 2

npx mirrorsms list --limit 5            # recent messages, newest first
npx mirrorsms list --contains "bank" --within 60
npx mirrorsms wait --timeout 50         # block until the next message arrives
npx mirrorsms wait --only-code          # ...or the next message with a code
npx mirrorsms devices                   # phones linked to your account
```

Or install it globally with `npm i -g mirrorsms`.

| Command | Options |
| --- | --- |
| `code` | `--sender X`, `--within MIN` (1-1440, default 10), `--wait`, `--timeout SEC` (default 120) |
| `list` | `--limit N` (1-100, default 20), `--sender X`, `--contains TEXT`, `--within MIN` |
| `wait` | `--timeout SEC` (1-50, default 50), `--sender X`, `--contains TEXT`, `--only-code` |
| `devices` | |
| `mcp` | see below |

Every command takes `--json` for the raw API response, `--api-key KEY` (default `$MIRRORSMS_API_KEY`) and `--base-url URL` (default `$MIRRORSMS_BASE_URL` or `https://mirrorsms.com`).

Exit codes: `0` found, `1` nothing found or timed out, `2` error (bad key, limit reached, bad option). `code` prints only the code to stdout, so it works in scripts:

```sh
OTP=$(mirrorsms code --sender Acme --wait) && echo "got $OTP"
```

## MCP server for AI assistants

MirrorSMS has a hosted MCP server at `https://mirrorsms.com/mcp`. Clients that support remote servers can connect to it directly (with OAuth sign-in, or the API key as a bearer token). For clients that only start local servers over stdio, `mirrorsms mcp` runs a small local server that forwards the same tools to it using your API key.

**Claude Desktop** (`claude_desktop_config.json`), **Cursor** (`~/.cursor/mcp.json`), **Windsurf**, **Cline** and most other clients:

```json
{
  "mcpServers": {
    "mirrorsms": {
      "command": "npx",
      "args": ["-y", "mirrorsms", "mcp"],
      "env": { "MIRRORSMS_API_KEY": "sfk_..." }
    }
  }
}
```

**Claude Code**:

```sh
claude mcp add mirrorsms -e MIRRORSMS_API_KEY=sfk_... -- npx -y mirrorsms mcp
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "mirrorsms": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "mirrorsms", "mcp"],
      "env": { "MIRRORSMS_API_KEY": "sfk_..." }
    }
  }
}
```

Then ask: *"What's the verification code I just got?"* or *"Wait for the SMS from my bank and tell me the code."*

Tools include `get_latest_code`, `wait_for_sms`, `list_sms`, `list_devices` and `diagnose_sms_delivery`. The list comes from the hosted server, so new tools show up without updating this package. Errors such as an invalid key are logged to stderr, which your client shows in its MCP log.

## JavaScript

```js
import { MirrorSMS } from 'mirrorsms';

const sms = new MirrorSMS({ apiKey: process.env.MIRRORSMS_API_KEY });

const { found, message } = await sms.latestCode({ withinMinutes: 5, sender: 'Acme' });
if (found) console.log(message.code);

// Trigger the SMS first, then wait for a code that arrives after this call:
const msg = await sms.waitForCode({ sender: 'Acme', timeout: 120 });
console.log(msg?.code ?? 'timed out');

const { messages } = await sms.list({ limit: 10, contains: 'bank' });
const next = await sms.wait({ timeout: 50, onlyWithCode: true }); // one long poll
const { devices } = await sms.devices();
```

The constructor reads `MIRRORSMS_API_KEY` and `MIRRORSMS_BASE_URL` from the environment when you don't pass `apiKey` or `baseUrl`. Failed requests throw `MirrorSMSError` with `status`, `code` (`unauthorized`, `rate_limited`, `daily_limit_reached`, `bad_request`, `network_error`, ...) and `retryAfter` in seconds. All methods accept an `AbortSignal` as `signal`.

Each message looks like:

```json
{
  "message_id": 42,
  "sender": "+15550100",
  "code": "482913",
  "body": "Your Acme verification code is 482913",
  "received_at": "2026-12-04T09:28:59.756Z",
  "arrived_at": "2026-12-04T09:28:59.756Z",
  "device": "Pixel 9",
  "sim": null
}
```

SMS bodies are written by whoever sent the message. Treat them as untrusted data.

## Limits

API reads count toward your plan's daily allowance (shared with AI assistant tool calls). Over the limit, requests fail with HTTP 429 and a `Retry-After` header. See [mirrorsms.com/docs/api](https://mirrorsms.com/docs/api) for the REST API reference.

## License

MIT
