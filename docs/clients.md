# Connecting your AI client

Server URL: `https://mirrorsms.com/mcp`

- Transport: Streamable HTTP
- Auth: OAuth 2.1 with PKCE. Your client discovers it automatically from `https://mirrorsms.com/.well-known/oauth-protected-resource/mcp`. There is no API key to paste.
- Client registration: Client ID Metadata Documents (CIMD) or Dynamic Client Registration (DCR).

The first time your client connects, a MirrorSMS page opens in the browser. Sign in with your email (you get a 6-digit code; there are no passwords) or scan the QR code with the MirrorSMS Android app, then click **允许** (Allow) on the consent page. Keep **允许它帮我配置转发** (Allow setting up forwarding) checked if you want the assistant to set up phones and channels; otherwise it can only read SMS.

Ready-made config files are in [`examples/`](../examples).

## Claude (claude.ai and Claude Desktop)

Settings → Connectors → **Add custom connector** → name `MirrorSMS`, URL `https://mirrorsms.com/mcp` → **Add**, then **Connect**.

On Team and Enterprise plans an owner may have to add the connector for the organization first.

## ChatGPT

Settings → Apps & Connectors → Advanced settings → turn on **Developer mode**. Then **Create**: name `MirrorSMS`, MCP server URL `https://mirrorsms.com/mcp`, authentication **OAuth**.

## Grok

grok.com/connectors → add a custom connector → `https://mirrorsms.com/mcp`.

## Claude Code

Install the plugin (the MCP server plus a skill that teaches Claude how to fetch sign-in codes):

```
/plugin install mirrorsms --marketplace zakiso/mirrorsms-mcp
```

Or add only the server:

```bash
claude mcp add --transport http mirrorsms https://mirrorsms.com/mcp
```

Then run `/mcp` inside Claude Code and choose MirrorSMS to sign in.

## Cursor

[Install in Cursor](https://cursor.com/en/install-mcp?name=mirrorsms&config=eyJ1cmwiOiJodHRwczovL21pcnJvcnNtcy5jb20vbWNwIn0%3D), or add this to `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "mirrorsms": {
      "url": "https://mirrorsms.com/mcp"
    }
  }
}
```

## VS Code

[Install in VS Code](https://vscode.dev/redirect/mcp/install?name=mirrorsms&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fmirrorsms.com%2Fmcp%22%7D), or add this to `.vscode/mcp.json`:

```json
{
  "servers": {
    "mirrorsms": {
      "type": "http",
      "url": "https://mirrorsms.com/mcp"
    }
  }
}
```

## Gemini CLI

Install this repository as an extension:

```bash
gemini extensions install https://github.com/zakiso/mirrorsms-mcp
```

Or add the server to `~/.gemini/settings.json`:

```json
{
  "mcpServers": {
    "mirrorsms": {
      "httpUrl": "https://mirrorsms.com/mcp"
    }
  }
}
```

If Gemini CLI doesn't open the sign-in page by itself, run `/mcp auth mirrorsms`.

## Codex CLI

```bash
codex mcp add mirrorsms --url https://mirrorsms.com/mcp
codex mcp login mirrorsms
```

Or in `~/.codex/config.toml`:

```toml
[mcp_servers.mirrorsms]
url = "https://mirrorsms.com/mcp"
```

## Windsurf

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "mirrorsms": {
      "serverUrl": "https://mirrorsms.com/mcp"
    }
  }
}
```

## Clients that only support stdio

Use [`mcp-remote`](https://www.npmjs.com/package/mcp-remote) as a bridge. It needs Node.js and opens the sign-in page in your browser on first use:

```json
{
  "mcpServers": {
    "mirrorsms": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://mirrorsms.com/mcp"]
    }
  }
}
```

## Disconnecting

Remove MirrorSMS in your client, and revoke its access in the MirrorSMS dashboard (https://mirrorsms.com/app) under **AI 助手** (AI assistants).
