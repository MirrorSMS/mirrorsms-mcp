import http from 'node:http';

/** Starts a fake MirrorSMS REST API on a random port. `routes` maps pathname -> (url, req) => [status, body, headers?]. */
export async function fakeApi(routes, { key = 'sfk_test' } = {}) {
  const calls = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    calls.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), auth: req.headers.authorization });
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    if (req.headers.authorization !== `Bearer ${key}`) {
      return send(401, { error: 'unauthorized', message: 'Invalid API key. It may have been deleted; create a new one at /app#/api.' });
    }
    const h = routes[url.pathname];
    if (!h) return send(404, { error: 'not_found', message: 'Not found' });
    send(...h(url, req));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { baseUrl: `http://127.0.0.1:${server.address().port}`, calls, close: () => new Promise(r => server.close(r)) };
}

export const msg = (id, code, extra = {}) => ({
  message_id: id,
  sender: '+15550100',
  code,
  body: code ? `Your code is ${code}` : 'hello',
  received_at: '2026-12-04T09:28:59.756Z',
  arrived_at: '2026-12-04T09:28:59.756Z',
  device: 'Test iPhone',
  sim: null,
  ...extra,
});
