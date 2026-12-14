import React from 'react';

export function EmptyState() {
  return (
    <div className="empty-state">
      <div className="empty-grid" aria-hidden="true">
        <span className="node root-node" />
        <span className="node node-a" />
        <span className="node node-b" />
        <span className="node node-c" />
        <i className="line line-a" />
        <i className="line line-b" />
        <i className="line line-c" />
      </div>
      <div className="section-kicker">READY FOR INPUT</div>
      <h2>Turn a URL into a map</h2>
      <p>
        Results will organize every fetched page, relationship, email, phone number, response
        status, and crawl error in one workspace.
      </p>
      <div className="capability-row">
        <span>Link graph</span>
        <span>Contact intel</span>
        <span>Live status</span>
      </div>
    </div>
  );
}
