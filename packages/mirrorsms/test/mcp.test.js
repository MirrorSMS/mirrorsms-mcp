import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createProxy } from '../src/mcp.js';

const TOOLS = [{
  name: 'get_latest_code',
  description: 'Newest verification code',
  inputSchema: { type: 'object', properties: { sender: { type: 'string' } } },
  annotations: { readOnlyHint: true },
}];

/** A fake remote MirrorSMS /mcp endpoint (stateless Streamable HTTP) that requires a bearer key. */
async function fakeRemote(key = 'sfk_test') {
  const seen = [];
  const httpServer = http.createServer(async (req, res) => {
    if (new URL(req.url, 'http://x').pathname !== '/mcp') { res.writeHead(404).end(); return; }
    if (req.headers.authorization !== `Bearer ${key}`) {
      res.writeHead(401, { 'Content-Type': 'application/json', 'WWW-Authenticate': 'Bearer error="invalid_token"' });
      res.end(JSON.stringify({ error: 'unauthorized' }));
      return;
    }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : undefined;
    const server = new Server({ name: 'remote', version: '9' }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: TOOLS }));
    server.setRequestHandler(CallToolRequestSchema, r => {
      seen.push(r.params);
      return { content: [{ type: 'text', text: JSON.stringify({ found: true, code: '482913', args: r.params.arguments }) }], structuredContent: { code: '482913' } };
    });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  });
  await new Promise(r => httpServer.listen(0, '127.0.0.1', r));
  return { baseUrl: `http://127.0.0.1:${httpServer.address().port}`, seen, close: () => new Promise(r => { httpServer.closeAllConnections?.(); httpServer.close(r); }) };
}

async function connectLocal(proxy) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await proxy.server.connect(a);
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(b);
  return client;
}

test('proxies tools/list and tools/call to the remote server', async () => {
  const remote = await fakeRemote();
  const proxy = createProxy({ apiKey: 'sfk_test', baseUrl: remote.baseUrl });
  try {
    const client = await connectLocal(proxy);
    assert.equal(client.getServerVersion().name, 'mirrorsms');
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name), ['get_latest_code']);
    assert.equal(tools[0].annotations.readOnlyHint, true);
    const r = await client.callTool({ name: 'get_latest_code', arguments: { sender: 'Acme' } });
    assert.equal(JSON.parse(r.content[0].text).code, '482913');
    assert.deepEqual(r.structuredContent, { code: '482913' });
    assert.deepEqual(remote.seen[0], { name: 'get_latest_code', arguments: { sender: 'Acme' } });
    await client.close();
  } finally {
    await proxy.close();
    await remote.close();
  }
});

test('a rejected key surfaces a friendly error', async () => {
  const remote = await fakeRemote();
  const proxy = createProxy({ apiKey: 'sfk_wrong', baseUrl: remote.baseUrl });
  try {
    const client = await connectLocal(proxy);
    await assert.rejects(client.listTools(), /mirrorsms\.com\/app#\/api/);
    await client.close();
  } finally {
    await proxy.close();
    await remote.close();
  }
});
