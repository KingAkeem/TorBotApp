// Maps GoTor's Tor status to what the Tor panel shows and whether a Tor crawl
// may start. An open SOCKS port alone doesn't mean Tor can carry traffic: Tor
// opens it before it has connected to the Tor network.

const CONTROL_PORT_HINT =
  'To check it, add "ControlPort 9051" and "CookieAuthentication 1" to torrc and restart Tor.';

function torReadiness(status) {
  if (!status || !status.reachable) {
    return {
      state: 'not-ready',
      label: 'NOT READY',
      canCrawl: false,
      network: 'Not connected',
      detail: '',
    };
  }

  const bootstrap = status.bootstrap;
  if (bootstrap && Number.isFinite(bootstrap.progress)) {
    const progress = Math.max(0, Math.min(100, Math.round(bootstrap.progress)));
    if (progress >= 100) {
      return { state: 'ready', label: 'READY', canCrawl: true, network: 'Connected', detail: '' };
    }
    return {
      state: 'connecting',
      label: `CONNECTING ${progress}%`,
      canCrawl: false,
      network: `Connecting (${progress}%)`,
      detail: bootstrap.summary
        ? `Tor is still connecting: ${bootstrap.summary}.`
        : 'Tor is still connecting to the Tor network.',
    };
  }

  const reason =
    status.bootstrapError || "This GoTor build doesn't report Tor's connection progress.";
  return {
    state: 'unverified',
    label: 'PORT OPEN',
    canCrawl: true,
    network: 'Unknown',
    detail: `Tor's SOCKS port is open, but GoTor can't tell whether Tor has connected to the network. ${reason} ${CONTROL_PORT_HINT}`,
  };
}

// While Tor is connecting, the panel re-checks this often until it's ready.
const RECHECK_INTERVAL_MS = 3000;

module.exports = { torReadiness, RECHECK_INTERVAL_MS };
