const assert = require('node:assert/strict');
const http = require('node:http');
const test = require('node:test');
const { GotorBackend, requestJSON } = require('../src/gotorBackend');

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

function send(response, status, value) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(value));
}

test('requestJSON surfaces API errors', async () => {
  const fixture = await listen((_request, response) => {
    send(response, 400, { error: 'bad crawl input' });
  });
  try {
    await assert.rejects(requestJSON('GET', `${fixture.url}/failure`), /bad crawl input/);
  } finally {
    fixture.server.close();
  }
});

test('GotorBackend runs a job through an external API', async () => {
  let reads = 0;
  const polled = Promise.withResolvers();
  const token = require('node:crypto').randomUUID();
  const fixture = await listen((request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`) {
      send(response, 401, { error: 'unauthorized' });
      return;
    }
    if (request.url.endsWith('/cancel')) {
      send(response, 200, { status: 'cancelled' });
      return;
    }
    if (request.url === '/_readyz' || request.url === '/_healthz') {
      send(response, 200, { status: 'ok', engine: 'gotor' });
      return;
    }
    if (request.url === '/api/v1/tor/status?host=127.0.0.1&port=9050') {
      send(response, 200, {
        configured: true,
        reachable: true,
        host: '127.0.0.1',
        port: 9050,
        configPath: '/etc/tor/torrc',
        socksPorts: ['9050'],
        controlPorts: ['9051'],
        searchedPaths: ['/etc/tor/torrc'],
      });
      return;
    }
    if (request.method === 'POST' && request.url === '/api/v1/jobs') {
      send(response, 202, { id: 'job-1', status: 'queued' });
      return;
    }
    if (request.method === 'GET' && request.url === '/api/v1/jobs/job-1') {
      reads += 1;
      polled.resolve();
      send(
        response,
        200,
        reads > 1
          ? {
              id: 'job-1',
              status: 'completed',
              report: { pages: [], errors: [] },
            }
          : { id: 'job-1', status: 'running' },
      );
      return;
    }
    send(response, 404, { error: 'not found' });
  });

  const backend = new GotorBackend({ apiURL: fixture.url, apiToken: token });
  try {
    const status = await backend.status();
    assert.equal(status.available, true);
    const torStatus = await backend.torStatus('127.0.0.1', 9050);
    assert.equal(torStatus.reachable, true);
    assert.equal(torStatus.configPath, '/etc/tor/torrc');
    const running = backend.runCrawl({
      url: 'https://example.com',
      depth: 0,
      useTor: false,
    });
    await Promise.race([polled.promise, running]);
    assert.equal((await backend.cancelActive()).status, 'cancelled');
    const job = await running;
    assert.equal(job.status, 'completed');
    assert.ok(reads >= 2);
  } finally {
    backend.stop();
    fixture.server.close();
  }
});

test('backend refuses remote plaintext and unsupported schemes before connecting', async () => {
  for (const address of ['http://192.0.2.1', 'http://127.0.0.1.example', 'ftp://localhost']) {
    const backend = new GotorBackend({ apiURL: address, apiToken: 'fixture' });
    assert.match((await backend.status()).error, /require HTTPS/);
  }
});

test('backend refuses a legacy listener that ignores credentials', async (t) => {
  const fixture = await listen((_request, response) => send(response, 404, { error: 'missing' }));
  t.after(() => fixture.server.close());
  const backend = new GotorBackend({ apiURL: fixture.url, apiToken: 'fixture' });
  await assert.rejects(backend.runCrawl({}), /require bearer authentication/);
});

test('HTTPS verifies the server certificate and accepts a trusted local CA', async (t) => {
  const https = require('node:https');
  const fs = require('node:fs');
  const path = require('node:path');
  const os = require('node:os');
  const { execFileSync, execFile } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torbot-tls-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-addext',
      'subjectAltName=IP:127.0.0.1',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore' },
  );
  const server = https.createServer(
    { key: fs.readFileSync(key), cert: fs.readFileSync(cert) },
    (_request, response) => send(response, 200, { status: 'ready' }),
  );
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = `https://127.0.0.1:${server.address().port}/_readyz`;
  await assert.rejects(requestJSON('GET', url), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
  const child = await require('node:util').promisify(execFile)(
    process.execPath,
    [
      '-e',
      "require('./src/gotorBackend').requestJSON('GET', process.argv[1]).then(r => console.log(r.status))",
      url,
    ],
    { cwd: path.join(__dirname, '..'), env: { ...process.env, NODE_EXTRA_CA_CERTS: cert } },
  );
  assert.equal(child.stdout.trim(), 'ready');
});

test('managed launches use a fresh credential accepted by the child, including after restart', async (t) => {
  const backend = new GotorBackend();
  // Stand in for the Go executable, using its ready event and authentication contract.
  backend.resolveCommand = () => ({
    command: process.execPath,
    args: [
      '-e',
      `
      const http = require('node:http');
      const server = http.createServer((req, res) => {
        const authorized = req.headers.authorization === 'Bearer ' + process.env.GOTOR_API_TOKEN;
        const missing = req.url.startsWith('/api/v1/jobs/');
        res.writeHead(authorized ? (missing ? 404 : 200) : 401);
        res.end(JSON.stringify({status: 'ok'}));
      });
      server.listen(0, '127.0.0.1', () => console.log(JSON.stringify({
        event: 'ready', url: 'http://127.0.0.1:' + server.address().port
      })));
    `,
      '--',
    ],
    source: 'test backend',
  });
  t.after(() => backend.stop());
  assert.equal((await backend.status()).available, true);
  const previousToken = backend.token;
  backend.stop();
  assert.equal((await backend.status()).available, true);
  await assert.rejects(requestJSON('GET', backend.apiURL + '/_healthz', undefined, previousToken), {
    statusCode: 401,
  });
});

test('reserves the crawl before startup and releases it after a failed start', async () => {
  const backend = new GotorBackend();
  const startup = Promise.withResolvers();
  backend.ensureStarted = () => startup.promise;
  const first = backend.runCrawl({});
  await assert.rejects(backend.runCrawl({}), /already running/);
  startup.reject(new Error('startup failed'));
  await assert.rejects(first, /startup failed/);
  const retry = backend.runCrawl({});
  await assert.rejects(retry, /startup failed/);
});

test('a late creation response cancels its own job and preserves the new owner', async (t) => {
  const firstReceived = Promise.withResolvers();
  const secondReceived = Promise.withResolvers();
  const created = [];
  const cancelled = [];
  const fixture = await listen((req, res) => {
    if (req.url === '/api/v1/jobs') {
      created.push(res);
      (created.length === 1 ? firstReceived : secondReceived).resolve();
    } else if (req.url.endsWith('/cancel')) {
      cancelled.push(req.url);
      send(res, 200, { status: 'cancelled' });
    } else {
      send(res, 404, {});
    }
  });
  t.after(() => fixture.server.close());
  const backend = new GotorBackend({ apiURL: fixture.url, apiToken: 'fixture' });
  backend.ensureStarted = async () => {};
  const first = backend.runCrawl({});
  await firstReceived.promise;
  backend.stop();
  const second = backend.runCrawl({});
  await secondReceived.promise;
  send(created[0], 202, { id: 'old' });
  assert.equal((await first).status, 'cancelled');
  await assert.rejects(backend.runCrawl({}), /already running/);
  await backend.cancelActive();
  send(created[1], 202, { id: 'new' });
  assert.equal((await second).status, 'cancelled');
  assert.deepEqual(cancelled, ['/api/v1/jobs/old/cancel', '/api/v1/jobs/new/cancel']);
});

test('a job that never finishes is cancelled after the time limit', async () => {
  const token = 'job-timeout-token';
  let cancelled = false;
  const fixture = await listen((request, response) => {
    if (request.headers.authorization !== `Bearer ${token}`) {
      send(response, 401, { error: 'unauthorized' });
    } else if (request.url.endsWith('/cancel')) {
      cancelled = true;
      send(response, 200, { status: 'cancelled' });
    } else if (request.url === '/_readyz') {
      send(response, 200, { status: 'ok' });
    } else if (request.method === 'POST') {
      send(response, 202, { id: 'job-1', status: 'queued' });
    } else if (request.url.endsWith('/torbot-compatibility-check')) {
      send(response, 404, { error: 'missing' });
    } else {
      send(response, 200, { id: 'job-1', status: 'running' });
    }
  });
  try {
    const backend = new GotorBackend({ apiURL: fixture.url, apiToken: token, jobTimeoutMs: 50 });
    await assert.rejects(backend.runCrawl({ url: 'http://127.0.0.1/' }), /time limit/);
    assert.equal(cancelled, true);
    assert.equal(backend.activeCrawl, null);
  } finally {
    fixture.server.close();
  }
});
