// `mirrorsms mcp`: a local stdio MCP server that forwards every tool of the
// remote MirrorSMS MCP server (https://mirrorsms.com/mcp), authenticated with
// a read-only API key. Lets stdio-only clients (Claude Desktop, etc.) use it.

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, CallToolResultSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { API_KEYS_URL, VERSION } from './index.js';

// wait_for_sms can block for up to ~50 s on the server; leave headroom.
const CALL_TIMEOUT_MS = 120_000;

const log = msg => process.stderr.write(`[mirrorsms mcp] ${msg}\n`);

function isAuthError(err) {
  const s = `${err?.code ?? ''} ${err?.name ?? ''} ${err?.message ?? ''}`;
  return err?.code === 401 || /\b401\b|unauthori[sz]ed|invalid_token/i.test(s);
}

function friendly(err, mcpUrl) {
  if (err instanceof McpError) return err;
  if (isAuthError(err)) {
    return new McpError(ErrorCode.InvalidRequest, `MirrorSMS rejected the API key (401). Create a read-only key at ${API_KEYS_URL} and set MIRRORSMS_API_KEY.`);
  }
  return new McpError(ErrorCode.InternalError, `Could not reach MirrorSMS at ${mcpUrl}: ${err?.message || err}`);
}

/**
 * Builds the proxy. Returns { server, connectRemote } without touching stdio,
 * so it can be tested with any transport.
 */
export function createProxy({ apiKey, baseUrl }) {
  const mcpUrl = new URL('/mcp', baseUrl.replace(/\/+$/, '') + '/');
  let remote = null;
  let connecting = null;

  async function connectRemote() {
    if (remote) return remote;
    connecting ??= (async () => {
      const client = new Client({ name: 'mirrorsms-stdio-proxy', version: VERSION });
      const transport = new StreamableHTTPClientTransport(mcpUrl, {
        requestInit: { headers: { Authorization: `Bearer ${apiKey}`, 'User-Agent': `mirrorsms-npm/${VERSION}` } },
      });
      client.onclose = () => { if (remote === client) remote = null; };
      await client.connect(transport);
      remote = client;
      return client;
    })().finally(() => { connecting = null; });
    return connecting;
  }

  const server = new Server(
    { name: 'mirrorsms', title: 'MirrorSMS', version: VERSION, websiteUrl: 'https://mirrorsms.com' },
    {
      capabilities: { tools: {} },
      instructions:
        'Reads SMS messages and verification codes forwarded from the user\'s own phone by MirrorSMS (read-only API key). '
        + 'Use get_latest_code for a code that already arrived and wait_for_sms to wait for one that is about to arrive.',
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async request => {
    try {
      const client = await connectRemote();
      return await client.listTools(request.params);
    } catch (err) {
      throw friendly(err, mcpUrl);
    }
  });

  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    let client;
    try {
      client = await connectRemote();
    } catch (err) {
      throw friendly(err, mcpUrl);
    }
    try {
      // Raw request (not client.callTool) so results are passed through untouched.
      return await client.request(
        { method: 'tools/call', params: request.params },
        CallToolResultSchema,
        { signal: extra.signal, timeout: CALL_TIMEOUT_MS, resetTimeoutOnProgress: true },
      );
    } catch (err) {
      if (err instanceof McpError) throw err;
      if (isAuthError(err)) throw friendly(err, mcpUrl);
      // Session may have expired on the server: reconnect once and retry.
      if (remote === client) remote = null;
      try { await client.close(); } catch { /* ignore */ }
      try {
        const again = await connectRemote();
        return await again.request(
          { method: 'tools/call', params: request.params },
          CallToolResultSchema,
          { signal: extra.signal, timeout: CALL_TIMEOUT_MS, resetTimeoutOnProgress: true },
        );
      } catch (err2) {
        throw friendly(err2, mcpUrl);
      }
    }
  });

  async function close() {
    try { await remote?.close(); } catch { /* ignore */ }
    try { await server.close(); } catch { /* ignore */ }
  }

  return { server, connectRemote, close, mcpUrl };
}

export async function runMcp({ apiKey, baseUrl }) {
  if (!apiKey) {
    log(`MIRRORSMS_API_KEY is not set. Create a read-only API key at ${API_KEYS_URL} and add it to the "env" of this server in your MCP client config.`);
    process.exit(1);
  }
  const proxy = createProxy({ apiKey, baseUrl });
  // Fail fast on a bad key so the client log shows why; tolerate network errors (retried per request).
  try {
    await proxy.connectRemote();
  } catch (err) {
    if (isAuthError(err)) {
      log(`MirrorSMS rejected the API key (401). Create a new read-only key at ${API_KEYS_URL}.`);
      process.exit(1);
    }
    log(`Could not reach ${proxy.mcpUrl} yet (${err?.message || err}); will retry on the first request.`);
  }
  const transport = new StdioServerTransport();
  await proxy.server.connect(transport);
  const shutdown = async () => { await proxy.close(); process.exit(0); };
  process.stdin.on('end', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  log(`ready, forwarding to ${proxy.mcpUrl}`);
}
