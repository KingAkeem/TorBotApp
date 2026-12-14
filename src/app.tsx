import React, { FormEvent, useEffect, useState } from 'react';

import { EmptyState } from './components/EmptyState';
import { ReportView } from './components/ReportView';
import { RunningState } from './components/RunningState';
import { TorConfigCard } from './components/TorConfigCard';
import { RECHECK_INTERVAL_MS, torReadiness } from './torReadiness';
import type { BackendStatus, CrawlReport, TorStatus } from './types';

function App() {
  const [url, setURL] = useState('');
  const [depth, setDepth] = useState(1);
  const [useTor, setUseTor] = useState(true);
  const [socks5Host, setSOCKS5Host] = useState('127.0.0.1');
  const [socks5Port, setSOCKS5Port] = useState(9050);
  const [backend, setBackend] = useState<BackendStatus | null>(null);
  const [checkingBackend, setCheckingBackend] = useState(true);
  const [torStatus, setTorStatus] = useState<TorStatus | null>(null);
  const [checkingTor, setCheckingTor] = useState(false);
  const [torError, setTorError] = useState('');
  const [running, setRunning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [report, setReport] = useState<CrawlReport | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const checkTor = async (host = socks5Host, port = socks5Port) => {
    setCheckingTor(true);
    setTorError('');
    try {
      const result = await window.torbot.getTorStatus({ host, port });
      setTorStatus(result);
    } catch (statusError) {
      setTorStatus(null);
      setTorError(statusError instanceof Error ? statusError.message : String(statusError));
    } finally {
      setCheckingTor(false);
    }
  };

  const checkBackend = async () => {
    setCheckingBackend(true);
    const result = await window.torbot.getBackendStatus();
    setBackend(result);
    setCheckingBackend(false);
    if (result.available) {
      await checkTor();
    }
  };

  const readiness = torReadiness(torStatus);
  const torState = readiness.state;

  // While Tor is still connecting, re-check quietly until it's ready, so the
  // panel and the Run button update without a manual check.
  useEffect(() => {
    if (torState !== 'connecting' || running || checkingTor) {
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await window.torbot.getTorStatus({ host: socks5Host, port: socks5Port });
        if (!cancelled) {
          setTorStatus(result);
        }
      } catch (statusError) {
        if (!cancelled) {
          setTorStatus(null);
          setTorError(statusError instanceof Error ? statusError.message : String(statusError));
        }
      }
    }, RECHECK_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [torState, torStatus, running, checkingTor, socks5Host, socks5Port]);

  // Run once on mount. Re-running whenever the SOCKS5 host or port changes
  // (the inputs checkBackend closes over) would re-probe the backend per keystroke.
  useEffect(() => {
    void checkBackend();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');

    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Use an HTTP or HTTPS URL.');
      }
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Enter a valid URL.');
      return;
    }

    setRunning(true);
    setReport(null);
    try {
      const job = await window.torbot.startCrawl({
        url,
        depth,
        useTor,
        socks5Host,
        socks5Port,
      });
      if (job.status === 'completed' && job.report) {
        setReport(job.report);
        setNotice(`Crawl completed with ${job.report.pages?.length || 0} fetched pages.`);
      } else if (job.status === 'cancelled') {
        if (job.report) setReport(job.report);
        setNotice('Crawl cancelled. Partial results are shown when available.');
      } else {
        setError(job.error || `Crawl ended with status “${job.status}”.`);
      }
    } catch (crawlError) {
      setError(crawlError instanceof Error ? crawlError.message : String(crawlError));
      void checkBackend();
    } finally {
      setRunning(false);
      setCancelling(false);
    }
  };

  const cancel = async () => {
    setCancelling(true);
    try {
      await window.torbot.cancelCrawl();
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : String(cancelError));
      setCancelling(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <strong>TB</strong>
          </div>
          <div>
            <p>OSINT CRAWLER</p>
            <h1>TorBot</h1>
          </div>
        </div>
        <div className={`backend-pill ${backend?.available ? 'online' : 'offline'}`}>
          <span className="pulse-dot" />
          <div>
            <strong>
              {checkingBackend
                ? 'Connecting to GoTor'
                : backend?.available
                  ? 'GoTor ready'
                  : 'GoTor unavailable'}
            </strong>
            <small>{backend?.source || 'Local crawl service'}</small>
          </div>
        </div>
      </header>

      <main className="workspace">
        <aside className="control-panel">
          <div className="section-kicker">NEW INVESTIGATION</div>
          <h2>Map a target</h2>
          <p className="panel-intro">
            Crawl link relationships and surface contact intelligence through Tor or a direct
            connection.
          </p>

          <TorConfigCard
            torStatus={torStatus}
            readiness={readiness}
            checking={checkingTor}
            error={torError}
            socks5Host={socks5Host}
            socks5Port={socks5Port}
            backendAvailable={!!backend?.available}
            onCheck={() => checkTor()}
          />

          <form onSubmit={submit}>
            <label className="field">
              <span>Target URL</span>
              <input
                type="url"
                value={url}
                onChange={(event) => setURL(event.target.value)}
                placeholder="http://example.onion"
                autoComplete="off"
                required
                disabled={running}
              />
            </label>

            <div className="field-row">
              <label className="field">
                <span>Crawl depth</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={depth}
                  onChange={(event) => setDepth(Number(event.target.value))}
                  disabled={running}
                />
              </label>
              <div className="depth-note">
                <strong>
                  {depth === 0 ? 'Root only' : `${depth} link ${depth === 1 ? 'level' : 'levels'}`}
                </strong>
                <span>Max 10</span>
              </div>
            </div>

            <label className="toggle-card">
              <div>
                <span>Route through Tor</span>
                <small>SOCKS5 proxy protects the crawler’s origin</small>
              </div>
              <input
                type="checkbox"
                checked={useTor}
                onChange={(event) => setUseTor(event.target.checked)}
                disabled={running}
              />
              <span className="toggle-track" aria-hidden="true">
                <span />
              </span>
            </label>

            <details className="advanced-settings" open={useTor}>
              <summary>Connection settings</summary>
              <div className="field-row proxy-fields">
                <label className="field">
                  <span>SOCKS5 host</span>
                  <input
                    value={socks5Host}
                    onChange={(event) => {
                      setSOCKS5Host(event.target.value);
                      setTorStatus(null);
                    }}
                    disabled={running || !useTor}
                  />
                </label>
                <label className="field port-field">
                  <span>Port</span>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={socks5Port}
                    onChange={(event) => {
                      setSOCKS5Port(Number(event.target.value));
                      setTorStatus(null);
                    }}
                    disabled={running || !useTor}
                  />
                </label>
              </div>
            </details>

            {!running ? (
              <button
                className="primary-action"
                type="submit"
                disabled={
                  !backend?.available ||
                  checkingBackend ||
                  (useTor && (!readiness.canCrawl || checkingTor))
                }
              >
                <span>Run crawl</span>
                <span aria-hidden="true">→</span>
              </button>
            ) : (
              <button
                className="cancel-action"
                type="button"
                onClick={cancel}
                disabled={cancelling}
              >
                <span className="spinner" />
                {cancelling ? 'Stopping crawl…' : 'Cancel crawl'}
              </button>
            )}
          </form>

          {!checkingBackend && !backend?.available && (
            <div className="backend-error">
              <strong>Backend setup required</strong>
              <p>{backend?.error}</p>
              <button type="button" onClick={checkBackend}>
                Retry connection
              </button>
            </div>
          )}

          <div className="scope-note">
            <span>!</span>
            Only crawl systems you own or are authorized to assess.
          </div>
        </aside>

        <section className="results-panel">
          {(error || notice) && (
            <div className={`message-banner ${error ? 'error' : 'notice'}`}>
              <span>{error ? '!' : '✓'}</span>
              <p>{error || notice}</p>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNotice('');
                }}
              >
                ×
              </button>
            </div>
          )}

          {running && <RunningState useTor={useTor} depth={depth} />}

          {!running && !report && <EmptyState />}

          {!running && report && <ReportView report={report} />}
        </section>
      </main>
    </div>
  );
}

export default App;
