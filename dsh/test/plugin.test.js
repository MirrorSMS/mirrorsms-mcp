import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as plugin from '../src/index.js'
import { COPY } from '../src/locales.js'

function fakeContext({ withAccounts = true, oauth = true } = {}) {
  const calls = { servers: [], sections: [], accounts: [], effects: [] }
  const mcpManager = { register: (name, config) => calls.servers.push({ name, config }) }
  if (oauth) mcpManager.startAuthorization = () => {}
  const ctx = {
    mcpManager,
    systemPrompt: {
      getSectionOrder: (key) => (key === 'MCP_SERVERS' ? 700 : 0),
      section: (s) => calls.sections.push(s),
    },
    inject(deps, fn) {
      assert.deepEqual(deps, ['mcpAccounts'])
      if (!withAccounts) return
      fn({
        mcpAccounts: { register: (r) => { calls.accounts.push(r); return () => {} } },
        effect: (run, label) => { calls.effects.push(label); run() },
      })
    },
  }
  return { ctx, calls }
}

test('registers the hosted server with OAuth and on-demand loading', () => {
  const { ctx, calls } = fakeContext()
  plugin.apply(ctx, undefined)
  assert.deepEqual(calls.servers, [{
    name: 'mirrorsms',
    config: {
      transport: 'streamable-http',
      url: 'https://mirrorsms.com/mcp',
      oauth: { credentialKey: 'mcp-client/mirrorsms' },
      toolLoading: 'on-demand',
    },
  }])
  assert.equal(calls.sections[0].name, 'mirrorsms')
  assert.equal(calls.sections[0].order, 700)
  assert.match(calls.sections[0].text, /mcp__mirrorsms__/)
  assert.equal(calls.accounts[0].server, 'mirrorsms')
  assert.equal(calls.accounts[0].packageName, 'dsh-plugin-mirrorsms')
})

test('loads without the account registry (headless)', () => {
  const { ctx, calls } = fakeContext({ withAccounts: false })
  plugin.apply(ctx, {})
  assert.equal(calls.servers.length, 1)
  assert.equal(calls.accounts.length, 0)
})

test('falls back to an API key credential when the manager has no OAuth', () => {
  const { ctx, calls } = fakeContext({ oauth: false })
  plugin.apply(ctx, {})
  assert.deepEqual(calls.servers[0].config, {
    transport: 'streamable-http',
    url: 'https://mirrorsms.com/mcp',
    headers: { Authorization: 'Bearer ${credential:MIRRORSMS_API_KEY}' },
  })
  assert.match(calls.sections[0].text, /MIRRORSMS_API_KEY/)
  assert.equal(calls.accounts.length, 0)
})

test('auth: api-key forces the API key even where OAuth exists', () => {
  const { ctx, calls } = fakeContext()
  plugin.apply(ctx, { auth: 'api-key' })
  assert.equal(calls.servers[0].config.oauth, undefined)
  assert.equal(calls.servers[0].config.toolLoading, 'on-demand')
  assert.match(calls.servers[0].config.headers.Authorization, /credential:MIRRORSMS_API_KEY/)
  assert.equal(calls.accounts.length, 0)
})

test('auth: oauth on a manager without OAuth fails loudly', () => {
  const { ctx } = fakeContext({ oauth: false })
  assert.throws(() => plugin.apply(ctx, { auth: 'oauth' }), /no MCP OAuth/)
})

test('config overrides and validation', () => {
  assert.deepEqual(plugin.resolveConfig({ toolLoading: 'eager', url: 'http://127.0.0.1:8787/mcp' }),
    { url: 'http://127.0.0.1:8787/mcp', auth: 'auto', toolLoading: 'eager' })
  assert.throws(() => plugin.resolveConfig({ url: 'http://example.com/mcp' }))
  assert.throws(() => plugin.resolveConfig({ toolLoading: 'lazy' }))
  assert.throws(() => plugin.resolveConfig({ auth: 'password' }))
})

test('account copy has English for every string', () => {
  const walk = (node, path) => {
    if ('en' in node) {
      assert.equal(typeof node.en, 'string', path)
      assert.ok(node.en.length > 0, path)
      return 1
    }
    return Object.entries(node).reduce((n, [k, v]) => n + walk(v, `${path}.${k}`), 0)
  }
  assert.equal(walk(COPY, 'COPY'), 15)
})

test('manifest declares an installable bundle', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.name, plugin.PACKAGE_NAME)
  for (const f of ['src', 'locale', 'dsh-skills', 'cordis.patch.yml']) assert.ok(pkg.files.includes(f), f)
})
