const assert = require('node:assert/strict');
const test = require('node:test');
const {
  normalizeCrawlRequest,
  normalizeTorStatusRequest,
  resultURL,
} = require('../src/ipcValidation');

const valid = { url: 'http://127.0.0.1:8080/', depth: 2 };

test('normalizeCrawlRequest applies defaults and fixed limits', () => {
  const request = normalizeCrawlRequest(valid);
  assert.equal(request.useTor, true);
  assert.equal(request.socks5Host, '127.0.0.1');
  assert.equal(request.socks5Port, 9050);
  assert.equal(request.workers, 12);
  assert.equal(request.allowNonHtml, false);
});

test('normalizeCrawlRequest ignores caller-supplied tuning fields', () => {
  const request = normalizeCrawlRequest({ ...valid, workers: 9999, maxResponseBytes: 1e12 });
  assert.equal(request.workers, 12);
  assert.equal(request.maxResponseBytes, 5 * 1024 * 1024);
});

test('normalizeCrawlRequest rejects bad input', () => {
  assert.throws(() => normalizeCrawlRequest(null), /crawl request is required/);
  assert.throws(() => normalizeCrawlRequest({ ...valid, url: 'nope' }), /valid absolute URL/);
  assert.throws(
    () => normalizeCrawlRequest({ ...valid, url: 'file:///etc/passwd' }),
    /HTTP and HTTPS/,
  );
  assert.throws(() => normalizeCrawlRequest({ ...valid, depth: -1 }), /Depth/);
  assert.throws(() => normalizeCrawlRequest({ ...valid, depth: 11 }), /Depth/);
  assert.throws(() => normalizeCrawlRequest({ ...valid, depth: 1.5 }), /Depth/);
  assert.throws(() => normalizeCrawlRequest({ ...valid, socks5Port: 70000 }), /port/);
  assert.throws(() => normalizeCrawlRequest({ ...valid, socks5Host: 'a'.repeat(256) }), /host/);
});

test('useTor is only disabled by an explicit false', () => {
  assert.equal(normalizeCrawlRequest({ ...valid, useTor: false }).useTor, false);
  assert.equal(normalizeCrawlRequest({ ...valid, useTor: 0 }).useTor, true);
});

test('normalizeTorStatusRequest validates the endpoint', () => {
  assert.deepEqual(normalizeTorStatusRequest(), { host: '127.0.0.1', port: 9050 });
  assert.deepEqual(normalizeTorStatusRequest({ host: ' localhost ', port: 9150 }), {
    host: 'localhost',
    port: 9150,
  });
  assert.throws(() => normalizeTorStatusRequest({ port: 0.5 }), /Tor SOCKS5 port/);
  assert.throws(() => normalizeTorStatusRequest({ host: 'x'.repeat(300) }), /Tor SOCKS5 host/);
});

test('resultURL rejects non-web schemes and embedded credentials', () => {
  assert.equal(resultURL('https://example.com/a').host, 'example.com');
  assert.throws(() => resultURL('javascript:alert(1)'), /HTTP or HTTPS/);
  assert.throws(() => resultURL('https://user:pw@example.com/'), /credentials/);
  assert.throws(() => resultURL('not a url'));
});
