const assert = require('node:assert/strict');
const test = require('node:test');

const { torReadiness } = require('../src/torReadiness');

const reachable = (extra = {}) => ({
  configured: true,
  reachable: true,
  host: '127.0.0.1',
  port: 9050,
  socksPorts: ['9050'],
  controlPorts: ['9051'],
  searchedPaths: [],
  checkedAt: '2026-12-14T00:00:00Z',
  ...extra,
});

test('no status or a closed SOCKS port is not ready', () => {
  for (const status of [null, reachable({ reachable: false })]) {
    const readiness = torReadiness(status);
    assert.equal(readiness.state, 'not-ready');
    assert.equal(readiness.label, 'NOT READY');
    assert.equal(readiness.canCrawl, false);
  }
});

test('a closed SOCKS port is not ready even if a stale bootstrap says 100%', () => {
  const readiness = torReadiness(
    reachable({ reachable: false, bootstrap: { progress: 100, tag: 'done', summary: 'Done' } }),
  );
  assert.equal(readiness.state, 'not-ready');
  assert.equal(readiness.canCrawl, false);
});

test('Tor still bootstrapping blocks Tor crawls and shows its progress', () => {
  const readiness = torReadiness(
    reachable({
      bootstrap: { progress: 14, tag: 'handshake', summary: 'Handshaking with a relay' },
    }),
  );
  assert.equal(readiness.state, 'connecting');
  assert.equal(readiness.label, 'CONNECTING 14%');
  assert.equal(readiness.canCrawl, false);
  assert.equal(readiness.network, 'Connecting (14%)');
  assert.match(readiness.detail, /Handshaking with a relay/);
});

test('Tor fully bootstrapped is ready', () => {
  const readiness = torReadiness(
    reachable({ bootstrap: { progress: 100, tag: 'done', summary: 'Done' } }),
  );
  assert.equal(readiness.state, 'ready');
  assert.equal(readiness.label, 'READY');
  assert.equal(readiness.canCrawl, true);
  assert.equal(readiness.detail, '');
});

test('an open port with unknown progress is a warning, never a green READY', () => {
  const withReason = torReadiness(
    reachable({ bootstrapError: "Tor's control port did not respond." }),
  );
  assert.equal(withReason.state, 'unverified');
  assert.equal(withReason.label, 'PORT OPEN');
  assert.notEqual(withReason.label, 'READY');
  assert.equal(withReason.canCrawl, true);
  assert.match(withReason.detail, /control port did not respond/);
  assert.match(withReason.detail, /CookieAuthentication 1/);

  // An older GoTor build sends neither field.
  const olderGoTor = torReadiness(reachable());
  assert.equal(olderGoTor.state, 'unverified');
  assert.match(olderGoTor.detail, /doesn't report Tor's connection progress/);
});

test('out-of-range or malformed progress is handled safely', () => {
  assert.equal(torReadiness(reachable({ bootstrap: { progress: 150 } })).state, 'ready');
  assert.equal(torReadiness(reachable({ bootstrap: { progress: -5 } })).label, 'CONNECTING 0%');
  assert.equal(torReadiness(reachable({ bootstrap: { progress: 'x' } })).state, 'unverified');
  assert.equal(torReadiness(reachable({ bootstrap: {} })).state, 'unverified');
});
