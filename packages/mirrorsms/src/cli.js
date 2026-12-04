import { parseArgs } from 'node:util';
import { API_KEYS_URL, DEFAULT_BASE_URL, MirrorSMS, MirrorSMSError, VERSION } from './index.js';

export const HELP = `mirrorsms ${VERSION} - read SMS and verification codes forwarded by MirrorSMS

Usage:
  mirrorsms code    [--sender X] [--within 10] [--wait] [--timeout 120] [--json]
  mirrorsms list    [--limit 20] [--sender X] [--contains TEXT] [--within MIN] [--json]
  mirrorsms wait    [--timeout 50] [--sender X] [--contains TEXT] [--only-code] [--json]
  mirrorsms devices [--json]
  mirrorsms mcp     run a local stdio MCP server that forwards the MirrorSMS tools

Commands:
  code      Print the newest verification code (just the code, handy in scripts).
            --within   only codes received in the last N minutes (1-1440, default 10)
            --sender   only messages whose sender contains X
            --wait     if there is none, wait for a new one to arrive
            --timeout  seconds to wait with --wait (default 120)
  list      Print recent messages, newest first.
            --limit 1-100 (default 20), --within minutes, --sender, --contains
  wait      Wait for the next new message (long poll) and print it.
            --timeout 1-50 seconds (default 50), --only-code to ignore messages without a code
  devices   List the phones linked to your account.
  mcp       Start an MCP server on stdin/stdout for clients that only support
            local (stdio) servers, e.g. Claude Desktop:
              { "command": "npx", "args": ["-y", "mirrorsms", "mcp"],
                "env": { "MIRRORSMS_API_KEY": "sfk_..." } }

Options:
  --api-key KEY   API key (default: $MIRRORSMS_API_KEY)
  --base-url URL  API base URL (default: $MIRRORSMS_BASE_URL or ${DEFAULT_BASE_URL})
  --json          print the raw JSON response
  -h, --help      show this help
  -v, --version   show the version

Create a read-only API key at ${API_KEYS_URL}
Exit codes: 0 found, 1 nothing found / timed out, 2 error.
Docs: https://mirrorsms.com/docs/api
`;

const OPTIONS = {
  'api-key': { type: 'string' },
  'base-url': { type: 'string' },
  sender: { type: 'string' },
  contains: { type: 'string' },
  within: { type: 'string' },
  limit: { type: 'string' },
  timeout: { type: 'string' },
  wait: { type: 'boolean' },
  'only-code': { type: 'boolean' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

class UsageError extends Error {}

function int(value, name, min, max) {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new UsageError(`--${name} must be an integer from ${min} to ${max}`);
  return n;
}

function formatMessage(m) {
  const when = new Date(m.received_at || m.arrived_at);
  const t = Number.isNaN(when.getTime()) ? '' : when.toLocaleString();
  const head = [t, m.sender, m.device && `(${m.device}${m.sim ? `, ${m.sim}` : ''})`, m.code && `code ${m.code}`].filter(Boolean).join('  ');
  return `#${m.message_id}  ${head}\n    ${String(m.body).replace(/\n/g, '\n    ')}`;
}

function notice(r, err) {
  if (r?.quota_notice) err(`Note: ${r.quota_notice}`);
}

/**
 * Runs the CLI. Returns the exit code. `io` is injectable for tests.
 */
export async function main(argv, io = {}) {
  const out = io.out ?? (s => process.stdout.write(s + '\n'));
  const err = io.err ?? (s => process.stderr.write(s + '\n'));
  const env = io.env ?? process.env;

  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (e) {
    err(`mirrorsms: ${e.message}\nRun "mirrorsms --help" for usage.`);
    return 2;
  }
  const { values: o, positionals } = parsed;
  const cmd = positionals[0];
  if (o.version) { out(VERSION); return 0; }
  if (o.help || !cmd || cmd === 'help') { out(HELP); return cmd || o.help ? 0 : 2; }
  if (positionals.length > 1) { err(`mirrorsms: unexpected argument "${positionals[1]}"`); return 2; }

  const apiKey = o['api-key'] ?? env.MIRRORSMS_API_KEY ?? '';
  const baseUrl = o['base-url'] ?? env.MIRRORSMS_BASE_URL ?? DEFAULT_BASE_URL;

  if (cmd === 'mcp') {
    const { runMcp } = await import('./mcp.js');
    await runMcp({ apiKey, baseUrl });
    return null; // keep running
  }

  if (!['code', 'list', 'wait', 'devices'].includes(cmd)) {
    err(`mirrorsms: unknown command "${cmd}"\nRun "mirrorsms --help" for usage.`);
    return 2;
  }
  if (!apiKey) {
    err(`mirrorsms: no API key. Create a read-only key at ${API_KEYS_URL}, then\n  export MIRRORSMS_API_KEY=sfk_...\nor pass --api-key.`);
    return 2;
  }

  const api = new MirrorSMS({ apiKey, baseUrl, fetch: io.fetch, userAgent: `mirrorsms-cli/${VERSION}` });
  const json = v => out(JSON.stringify(v, null, 2));

  try {
    if (cmd === 'code') {
      const within = int(o.within, 'within', 1, 1440);
      const timeout = int(o.timeout, 'timeout', 1, 86_400) ?? 120;
      const r = await api.latestCode({ withinMinutes: within, sender: o.sender });
      if (r.found && r.message) {
        o.json ? json(r) : out(r.message.code);
        return 0;
      }
      if (!o.wait) {
        if (o.json) json(r);
        else { notice(r, err); err(`No verification code in the last ${within ?? 10} minutes${o.sender ? ` from "${o.sender}"` : ''}. Use --wait to wait for one.`); }
        return 1;
      }
      if (!o.json) err(`Waiting up to ${timeout}s for a new code${o.sender ? ` from "${o.sender}"` : ''}...`);
      const m = await api.waitForCode({ sender: o.sender, timeout, afterId: r.latest_message_id ?? undefined });
      if (!m) {
        o.json ? json({ found: false, message: null }) : err(`No code arrived within ${timeout}s.`);
        return 1;
      }
      o.json ? json({ found: true, message: m }) : out(m.code);
      return 0;
    }

    if (cmd === 'list') {
      const r = await api.list({
        limit: int(o.limit, 'limit', 1, 100),
        withinMinutes: int(o.within, 'within', 1, 129_600),
        sender: o.sender,
        contains: o.contains,
      });
      if (o.json) { json(r); return 0; }
      notice(r, err);
      if (!r.messages.length) { err('No messages.'); return 1; }
      out(r.messages.map(formatMessage).join('\n\n'));
      return 0;
    }

    if (cmd === 'wait') {
      const timeout = int(o.timeout, 'timeout', 1, 50) ?? 50;
      if (!o.json) err(`Waiting up to ${timeout}s for a new ${o['only-code'] ? 'code' : 'message'}...`);
      const r = await api.wait({ timeout, sender: o.sender, contains: o.contains, onlyWithCode: o['only-code'] });
      if (o.json) { json(r); return r.found ? 0 : 1; }
      if (r.found && r.locked) { notice(r, err); return 1; }
      if (!r.found) { err(`Nothing arrived within ${timeout}s.`); return 1; }
      out(o['only-code'] ? r.message.code : formatMessage(r.message));
      return 0;
    }

    if (cmd === 'devices') {
      const r = await api.devices();
      if (o.json) { json(r); return 0; }
      if (!r.devices.length) { err('No phones linked yet. Install the MirrorSMS app: https://mirrorsms.com'); return 1; }
      out(r.devices.map(d => `#${d.id}  ${d.name}  (${d.platform})  ${d.message_count} messages  last seen ${d.last_seen_at ?? 'never'}`).join('\n'));
      return 0;
    }
  } catch (e) {
    if (e instanceof UsageError) { err(`mirrorsms: ${e.message}`); return 2; }
    if (e instanceof MirrorSMSError) {
      if (e.code === 'quota_exceeded') { err(e.message); return 1; }
      let msg = `mirrorsms: ${e.message}`;
      if (e.status === 429 && e.retryAfter) msg += ` (retry after ${e.retryAfter}s)`;
      err(msg);
      return 2;
    }
    throw e;
  }
  return 2;
}
