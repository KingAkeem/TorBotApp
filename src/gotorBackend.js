const { execFile, spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { randomBytes } = require('crypto');
const path = require('path');
const readline = require('readline');
const { promisify } = require('util');

const TERMINAL_STATUSES = new Set(['completed', 'failed', 'cancelled']);
const BUILD_TIMEOUT_MS = 5 * 60_000;
const KILL_GRACE_MS = 5_000;
const POLL_MIN_MS = 300;
const POLL_MAX_MS = 2_000;
const DEFAULT_JOB_TIMEOUT_MS = 2 * 60 * 60_000;

function backendURL(rawURL) {
  const target = new URL(rawURL);
  const loopback =
    target.hostname === '[::1]' ||
    target.hostname === 'localhost' ||
    /^127(?:\.\d{1,3}){3}$/.test(target.hostname);
  if (target.protocol !== 'https:' && !(target.protocol === 'http:' && loopback)) {
    throw new Error('Remote GoTor backends require HTTPS.');
  }
  if (target.username || target.password || target.hash) {
    throw new Error('Configure backend credentials with GOTOR_API_TOKEN.');
  }
  return target;
}

function requestJSON(method, rawURL, body, token) {
  return new Promise((resolve, reject) => {
    const target = backendURL(rawURL);
    const transport = target.protocol === 'https:' ? https : http;
    const payload = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (payload) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = payload.length;
    }
    // Keep loopback HTTP local even if the system resolver overrides localhost.
    if (target.protocol === 'http:' && target.hostname === 'localhost')
      target.hostname = '127.0.0.1';
    const request = transport.request(target, { method, headers, timeout: 10_000 }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let value = {};
        try {
          value = text ? JSON.parse(text) : {};
        } catch {
          reject(new Error(`GoTor returned an invalid JSON response (${response.statusCode}).`));
          return;
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const error = new Error(value?.error || `GoTor request failed (${response.statusCode}).`);
          error.statusCode = response.statusCode;
          reject(error);
          return;
        }
        resolve(value);
      });
    });
    request.on('timeout', () => request.destroy(new Error('GoTor API request timed out.')));
    request.on('error', reject);
    if (payload) {
      request.write(payload);
    }
    request.end();
  });
}

function executableName() {
  return process.platform === 'win32' ? 'gotor.exe' : 'gotor';
}

class GotorBackend {
  constructor(options = {}) {
    this.appRoot = options.appRoot || path.resolve(__dirname, '..');
    this.resourcesPath = options.resourcesPath;
    this.externalURL = options.apiURL || process.env.GOTOR_API_URL || '';
    this.apiURL = this.externalURL;
    this.token = this.externalURL ? (options.apiToken ?? process.env.GOTOR_API_TOKEN) : undefined;
    this.child = null;
    this.startPromise = null;
    this.activeCrawl = null;
    this.lastError = '';
    this.source = this.externalURL ? 'External API' : '';
    this.stopping = false;
    this.jobTimeoutMs =
      options.jobTimeoutMs ?? (Number(process.env.GOTOR_JOB_TIMEOUT_MS) || DEFAULT_JOB_TIMEOUT_MS);
  }

  async resolveCommand() {
    const name = executableName();
    const candidates = [
      process.env.GOTOR_BIN,
      this.resourcesPath && path.join(this.resourcesPath, name),
      path.resolve(this.appRoot, '..', 'gotor', 'bin', name),
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return {
          command: candidate,
          args: [],
          cwd: path.dirname(candidate),
          source: candidate,
        };
      }
    }

    const sourceDirectory = path.resolve(this.appRoot, '..', 'gotor');
    if (fs.existsSync(path.join(sourceDirectory, 'go.mod'))) {
      const pathEntries = (process.env.PATH || '').split(path.delimiter);
      const goName = process.platform === 'win32' ? 'go.exe' : 'go';
      const hasGo = pathEntries.some((entry) => fs.existsSync(path.join(entry, goName)));
      if (hasGo) {
        // Launch the actual service so rejecting an incompatible build also
        // terminates its listener. Stopping a go-run wrapper can orphan it.
        await promisify(execFile)(
          process.execPath,
          [path.join(__dirname, '../scripts/build-gotor.js')],
          {
            env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', GOTOR_DIR: sourceDirectory },
            timeout: BUILD_TIMEOUT_MS,
          },
        );
        const binary = path.join(sourceDirectory, 'bin', name);
        return { command: binary, args: [], cwd: sourceDirectory, source: binary };
      }
    }

    throw new Error(
      'GoTor is not available. Build the sibling repository with `npm run setup:gotor` or set GOTOR_BIN.',
    );
  }

  async ensureStarted() {
    if (this.startPromise) return this.startPromise;
    const pending = this.connect();
    this.startPromise = pending;
    try {
      await pending;
      if (this.externalURL && this.startPromise === pending) this.startPromise = null;
    } catch (error) {
      if (this.startPromise === pending) this.stop();
      throw error;
    }
  }

  async connect() {
    if (this.externalURL) {
      const target = backendURL(this.externalURL);
      if (target.search) throw new Error('GoTor API URL cannot contain a query.');
      this.apiURL = target.href.replace(/\/$/, '');
      if (!this.token) throw new Error('Set GOTOR_API_TOKEN for the external backend.');
    } else {
      this.stopping = false;
      const command = await this.resolveCommand();
      if (this.stopping) throw new Error('GoTor startup was stopped.');
      await this.startManaged(command);
    }
    // A missing job is a read-only probe. Older GoTor builds return 404 even
    // without credentials, while authenticated builds first return 401.
    const probe = `${this.apiURL}/api/v1/jobs/torbot-compatibility-check`;
    try {
      await requestJSON('GET', probe);
      throw new Error('GoTor must require bearer authentication (GoTor #84).');
    } catch (error) {
      if (!error.statusCode) throw error;
      if (error.statusCode !== 401) {
        throw new Error('GoTor must require bearer authentication (GoTor #84).', { cause: error });
      }
    }
    try {
      await requestJSON('GET', probe, undefined, this.token);
    } catch (error) {
      if (error.statusCode !== 404) throw error;
    }
    await this.request('GET', '/_readyz');
  }

  request(method, route, body) {
    return requestJSON(method, this.apiURL + route, body, this.token);
  }

  startManaged(command) {
    return new Promise((resolve, reject) => {
      let settled = false;
      this.source = command.source;
      this.stopping = false;
      this.token = randomBytes(32).toString('hex');
      const child = spawn(
        command.command,
        [
          ...command.args,
          '-s',
          '-server-host',
          '127.0.0.1',
          '-server-port',
          '0',
          '-log-format',
          'json',
          '-log-level',
          'info',
        ],
        {
          cwd: command.cwd,
          env: { ...process.env, GOTOR_API_TOKEN: this.token },
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        },
      );

      this.child = child;
      const timeout = setTimeout(() => {
        finish(new Error('Timed out while starting the GoTor API.'));
      }, 30_000);
      const errors = [];

      const finish = (error, url) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timeout);
        if (error) {
          this.lastError = error.message;
          reject(error);
          return;
        }
        this.apiURL = url;
        this.lastError = '';
        resolve();
      };

      readline.createInterface({ input: child.stdout }).on('line', (line) => {
        try {
          const event = JSON.parse(line);
          if (event.event === 'ready' && event.url) {
            const ready = new URL(event.url);
            if (
              ready.protocol !== 'http:' ||
              ready.hostname !== '127.0.0.1' ||
              !ready.port ||
              ready.href !== ready.origin + '/'
            ) {
              finish(new Error('Unexpected managed GoTor address.'));
              return;
            }
            finish(null, ready.origin);
          }
        } catch {
          // Only the ready event is part of the stdout protocol.
        }
      });
      readline.createInterface({ input: child.stderr }).on('line', (line) => {
        errors.push(line);
        if (errors.length > 20) {
          errors.shift();
        }
      });
      child.once('error', finish);
      child.once('exit', (code, signal) => {
        if (this.child !== child) {
          finish(new Error('GoTor startup was stopped.'));
          return;
        }
        const wasStopping = this.stopping;
        this.child = null;
        this.apiURL = this.externalURL;
        this.startPromise = null;
        if (!settled) {
          const detail = errors.at(-1) || `exit code ${code}, signal ${signal}`;
          finish(new Error(`GoTor exited before it was ready: ${detail}`));
        } else if (!wasStopping && code !== 0) {
          this.lastError = errors.at(-1) || `GoTor exited with code ${code}.`;
        }
      });
    });
  }

  async status() {
    try {
      await this.ensureStarted();
      const health = await this.request('GET', '/_healthz');
      return {
        available: true,
        engine: health.engine || 'gotor',
        status: health.status || 'ok',
        source: this.source,
      };
    } catch (error) {
      return {
        available: false,
        engine: 'gotor',
        status: 'unavailable',
        source: this.source,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async runCrawl(crawlRequest) {
    if (this.activeCrawl) {
      throw new Error('A crawl is already running.');
    }
    const owner = { id: null, cancelRequested: false };
    this.activeCrawl = owner;
    try {
      await this.ensureStarted();
      if (this.activeCrawl !== owner || owner.cancelRequested) return { status: 'cancelled' };
      // Keep this job bound to its original service across stop/restart.
      const apiURL = this.apiURL;
      const token = this.token;
      const started = await requestJSON('POST', apiURL + '/api/v1/jobs', crawlRequest, token);
      owner.id = started.id;
      const jobURL = apiURL + '/api/v1/jobs/' + encodeURIComponent(owner.id);
      if (this.activeCrawl !== owner || owner.cancelRequested) {
        return await requestJSON('POST', jobURL + '/cancel', undefined, token);
      }
      const deadline = Date.now() + this.jobTimeoutMs;
      let delay = POLL_MIN_MS;
      while (this.activeCrawl === owner) {
        const job = await requestJSON('GET', jobURL, undefined, token);
        if (TERMINAL_STATUSES.has(job.status)) {
          return job;
        }
        if (Date.now() >= deadline) {
          await requestJSON('POST', jobURL + '/cancel', undefined, token).catch(() => {});
          throw new Error('The crawl exceeded its time limit and was cancelled.');
        }
        await new Promise((resolve) => setTimeout(resolve, delay));
        delay = Math.min(delay * 1.5, POLL_MAX_MS);
      }
      return { status: 'cancelled' };
    } finally {
      if (this.activeCrawl === owner) this.activeCrawl = null;
    }
  }

  async torStatus(host = '127.0.0.1', port = 9050) {
    await this.ensureStarted();
    const query = new URLSearchParams({
      host: String(host),
      port: String(port),
    });
    return this.request('GET', `/api/v1/tor/status?${query}`);
  }

  async cancelActive() {
    const owner = this.activeCrawl;
    if (!owner) return null;
    owner.cancelRequested = true;
    if (!owner.id || !this.apiURL) {
      return null;
    }
    return this.request('POST', `/api/v1/jobs/${encodeURIComponent(owner.id)}/cancel`);
  }

  stop() {
    this.stopping = true;
    const child = this.child;
    if (child && !child.killed) {
      child.kill('SIGTERM');
      // Escalate if GoTor ignores SIGTERM so it cannot outlive the app.
      const force = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }, KILL_GRACE_MS);
      force.unref();
      child.once('exit', () => clearTimeout(force));
    }
    this.child = null;
    this.apiURL = this.externalURL;
    this.startPromise = null;
    this.activeCrawl = null;
  }
}

module.exports = { GotorBackend, requestJSON };
