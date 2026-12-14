// Launch the packaged Electron executable with the bundled service and an isolated profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { _electron: electron } = require('playwright-core');

async function main() {
  const release = path.resolve(__dirname, '../release');
  const executables = fs
    .readdirSync(release, { recursive: true })
    .map(String)
    .filter((name) =>
      /(?:linux[^/]*-unpacked\/torbot|win[^/]*-unpacked\/torbot\.exe|TorBot\.app\/Contents\/MacOS\/TorBot)$/i.test(
        name.split(path.sep).join('/'),
      ),
    );
  assert.equal(executables.length, 1, 'Expected exactly one packaged TorBot executable');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'torbot-smoke-'));
  const env = { ...process.env };
  for (const key of ['GOTOR_BIN', 'GOTOR_API_URL', 'GOTOR_API_TOKEN', 'TORBOT_SCREENSHOT_PATH'])
    delete env[key];
  try {
    const app = await electron.launch({
      executablePath: path.join(release, executables[0]),
      args: [`--user-data-dir=${profile}`],
      env,
    });
    try {
      const page = await app.firstWindow();
      await page.locator('.backend-pill').waitFor();
      const status = await page.evaluate(() => window.torbot.getBackendStatus());
      assert.equal(status.available, true, status.error);
      const resources = await app.evaluate(() => process.resourcesPath);
      assert.equal(
        status.source,
        path.join(resources, process.platform === 'win32' ? 'gotor.exe' : 'gotor'),
      );
      await page.locator('.backend-pill.online').waitFor();
      const diagnostic = await page.evaluate(() =>
        window.torbot.getTorStatus({ host: '127.0.0.1', port: 9050 }),
      );
      assert.equal(typeof diagnostic.reachable, 'boolean');

      // Exercise the real preload and IPC handlers without opening the OS browser
      // or overwriting the user's clipboard during a local smoke run.
      const resultURL = 'https://example.invalid/report';
      await app.evaluate(({ dialog, shell, clipboard }) => {
        globalThis.handoff = { response: 0, prompts: [], opens: [], copies: [] };
        dialog.showMessageBox = async (_window, options) => {
          globalThis.handoff.prompts.push(options);
          return { response: globalThis.handoff.response };
        };
        shell.openExternal = async (url) => {
          globalThis.handoff.opens.push(url);
        };
        clipboard.writeText = (url) => {
          globalThis.handoff.copies.push(url);
        };
      });
      await page.evaluate((url) => window.torbot.copyLink(url), resultURL);
      await page.evaluate((url) => window.torbot.openExternal(url), resultURL);
      const cancelled = await app.evaluate(() => globalThis.handoff);
      assert.deepEqual(cancelled.copies, [resultURL]);
      assert.deepEqual(cancelled.opens, []);
      assert.equal(cancelled.prompts.length, 1);
      assert.equal(cancelled.prompts[0].defaultId, cancelled.prompts[0].cancelId);
      assert.match(cancelled.prompts[0].detail, /own network settings/);
      assert.ok(cancelled.prompts[0].detail.includes(resultURL));
      await app.evaluate(() => {
        globalThis.handoff.response = 1;
      });
      await page.evaluate((url) => window.torbot.openExternal(url), resultURL);
      assert.deepEqual(await app.evaluate(() => globalThis.handoff.opens), [resultURL]);
    } finally {
      await app.close();
    }
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
