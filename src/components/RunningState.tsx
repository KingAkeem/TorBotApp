import React from 'react';

export function RunningState({ useTor, depth }: { useTor: boolean; depth: number }) {
  return (
    <div className="running-state">
      <div className="radar" aria-hidden="true">
        <span />
        <span />
        <i />
      </div>
      <div className="section-kicker">CRAWL IN PROGRESS</div>
      <h2>Following the signal</h2>
      <p>
        GoTor is fetching pages, respecting per-host limits, and extracting link and
        contact intelligence.
      </p>
      <div className="running-meta">
        <span>{useTor ? 'TOR ROUTED' : 'DIRECT'}</span>
        <span>DEPTH {depth}</span>
        <span>5 RPS LIMIT</span>
      </div>
    </div>
  );
}
