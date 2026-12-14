import React from 'react';
import type { TorReadiness } from '../torReadiness';
import type { TorStatus } from '../types';

const NETWORK_CLASS: Record<TorReadiness['state'], string> = {
  ready: 'value-good',
  connecting: 'value-warn',
  unverified: 'value-warn',
  'not-ready': 'value-bad',
};

type Props = {
  torStatus: TorStatus | null;
  readiness: TorReadiness;
  checking: boolean;
  error: string;
  socks5Host: string;
  socks5Port: number;
  backendAvailable: boolean;
  onCheck: () => void;
};

export function TorConfigCard({
  torStatus,
  readiness,
  checking: checkingTor,
  error: torError,
  socks5Host,
  socks5Port,
  backendAvailable,
  onCheck,
}: Props) {
  return (
    <section className={`tor-config-card ${readiness.state}`}>
      <div className="tor-config-heading">
        <div>
          <span className="tor-icon" aria-hidden="true">
            ◉
          </span>
          <div>
            <strong>Tor configuration</strong>
            <small>Local proxy and torrc diagnostic</small>
          </div>
        </div>
        <span className="tor-state">{checkingTor ? 'CHECKING' : readiness.label}</span>
      </div>

      <dl className="tor-config-grid">
        <div>
          <dt>SOCKS endpoint</dt>
          <dd>
            <code>
              {socks5Host}:{socks5Port}
            </code>
            <span className={torStatus?.reachable ? 'value-good' : 'value-bad'}>
              {torStatus?.reachable ? 'Reachable' : 'Unreachable'}
            </span>
          </dd>
        </div>
        <div>
          <dt>Tor network</dt>
          <dd>
            <code title={torStatus?.bootstrap?.summary}>
              {torStatus?.bootstrap?.summary || (torStatus?.reachable ? 'Progress unknown' : '—')}
            </code>
            <span className={NETWORK_CLASS[readiness.state]}>{readiness.network}</span>
          </dd>
        </div>
        <div>
          <dt>Configuration</dt>
          <dd>
            <code title={torStatus?.configPath || torStatus?.searchedPaths.join('\n')}>
              {torStatus?.configPath || 'No torrc found'}
            </code>
            <span className={torStatus?.configured ? 'value-good' : 'value-warn'}>
              {torStatus?.configured ? 'Configured' : 'Not detected'}
            </span>
          </dd>
        </div>
        <div>
          <dt>Configured ports</dt>
          <dd>
            <code>{torStatus?.socksPorts.length ? torStatus.socksPorts.join(', ') : '—'}</code>
            {torStatus?.portMatches === false && <span className="value-bad">Port mismatch</span>}
          </dd>
        </div>
        <div>
          <dt>Control port</dt>
          <dd>
            <code>{torStatus?.controlPorts.length ? torStatus.controlPorts.join(', ') : '—'}</code>
          </dd>
        </div>
        <div>
          <dt>Data directory</dt>
          <dd>
            <code title={torStatus?.dataDirectory}>{torStatus?.dataDirectory || '—'}</code>
          </dd>
        </div>
        <div>
          <dt>Tor executable</dt>
          <dd>
            <code title={torStatus?.torBinary}>{torStatus?.torBinary || 'Not on PATH'}</code>
          </dd>
        </div>
      </dl>

      {readiness.detail && !torError && <p className="tor-diagnostic-note">{readiness.detail}</p>}
      {torError && <p className="tor-diagnostic-error">{torError}</p>}
      <button
        className="check-tor-button"
        type="button"
        onClick={onCheck}
        disabled={checkingTor || !backendAvailable}
      >
        {checkingTor ? <span className="spinner" /> : <span aria-hidden="true">↻</span>}
        Check Tor again
      </button>
    </section>
  );
}
