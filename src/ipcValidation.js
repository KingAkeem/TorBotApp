const MAX_DEPTH = 10;

function parseHTTPURL(raw, message) {
  let parsed;
  try {
    parsed = new URL(String(raw));
  } catch {
    throw new Error(message);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTP and HTTPS URLs can be crawled.');
  }
  return parsed;
}

function validateEndpoint(hostInput, portInput, label) {
  const host = String(hostInput || '127.0.0.1').trim();
  const port = Number(portInput || 9050);
  if (!host || host.length > 255) {
    throw new Error(`Enter a valid ${label} host.`);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${label} port must be between 1 and 65535.`);
  }
  return { host, port };
}

function normalizeCrawlRequest(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('A crawl request is required.');
  }
  const parsedURL = parseHTTPURL(input.url, 'Enter a valid absolute URL.');

  const depth = Number(input.depth);
  if (!Number.isInteger(depth) || depth < 0 || depth > MAX_DEPTH) {
    throw new Error(`Depth must be a whole number between 0 and ${MAX_DEPTH}.`);
  }

  const { host, port } = validateEndpoint(input.socks5Host, input.socks5Port, 'SOCKS5');

  return {
    url: parsedURL.toString(),
    depth,
    useTor: input.useTor !== false,
    socks5Host: host,
    socks5Port: port,
    workers: 12,
    queueSize: 2048,
    requestsPerSecond: 5,
    burst: 5,
    perHostParallel: 2,
    perHostDelayMs: 100,
    maxResponseBytes: 5 * 1024 * 1024,
    allowNonHtml: false,
    randomizeHeaders: true,
  };
}

function normalizeTorStatusRequest(input) {
  const { host, port } = validateEndpoint(input?.host, input?.port, 'Tor SOCKS5');
  return { host, port };
}

function resultURL(rawURL) {
  const url = new URL(String(rawURL));
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Result links must be HTTP or HTTPS URLs without embedded credentials.');
  }
  return url;
}

module.exports = { normalizeCrawlRequest, normalizeTorStatusRequest, resultURL };
