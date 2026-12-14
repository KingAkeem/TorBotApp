const assert = require('node:assert/strict');
const test = require('node:test');
const { copyResultLink, openResultExternally } = require('../src/externalLinks');

function fakes(response) {
  const calls = { dialogs: [], opened: [] };
  return {
    calls,
    deps: {
      window: 'main-window',
      showMessageBox: async (window, options) => {
        calls.dialogs.push({ window, options });
        return { response };
      },
      openExternal: async (url) => {
        calls.opened.push(url);
      },
    },
  };
}

const target = 'https://example.com/page?q=1';

test('cancelling the confirmation never launches the browser', async () => {
  const { calls, deps } = fakes(0);
  assert.equal(await openResultExternally(target, deps), false);
  assert.equal(calls.dialogs.length, 1);
  assert.deepEqual(calls.opened, []);
});

test('an unexpected dialog response is treated as cancel', async () => {
  for (const response of [-1, 2, undefined]) {
    const { calls, deps } = fakes(response);
    assert.equal(await openResultExternally(target, deps), false);
    assert.deepEqual(calls.opened, []);
  }
});

test('confirming opens exactly the validated destination', async () => {
  const { calls, deps } = fakes(1);
  assert.equal(await openResultExternally(target, deps), true);
  assert.deepEqual(calls.opened, [target]);
});

test('the confirmation names the destination and the network risk, defaulting to cancel', async () => {
  const { calls, deps } = fakes(0);
  await openResultExternally(target, deps);
  const { window, options } = calls.dialogs[0];
  assert.equal(window, 'main-window');
  assert.match(options.message, /example\.com/);
  assert.match(options.detail, /own network settings/);
  assert.match(options.detail, /IP address/);
  assert.ok(options.detail.includes(target));
  assert.equal(options.buttons[options.defaultId], 'Cancel');
  assert.equal(options.buttons[options.cancelId], 'Cancel');
});

test('unsafe links are refused before any dialog or browser launch', async () => {
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'https://user:pw@example.com/']) {
    const { calls, deps } = fakes(1);
    await assert.rejects(openResultExternally(url, deps));
    assert.equal(calls.dialogs.length, 0);
    assert.deepEqual(calls.opened, []);
  }
});

test('copy link writes the normalized URL and refuses unsafe links', () => {
  const written = [];
  copyResultLink('https://example.com/a b', (text) => written.push(text));
  assert.deepEqual(written, ['https://example.com/a%20b']);
  assert.throws(() => copyResultLink('javascript:alert(1)', (text) => written.push(text)));
  assert.equal(written.length, 1);
});
