import React, { useMemo, useState } from 'react';
import type { CrawlReport, PageResult } from '../types';
import { ExternalLink } from './ExternalLink';
import { formatBytes, formatDuration, pageLabel } from './format';
import { StatusBadge } from './StatusBadge';
import { TreeNode } from './TreeNode';

type Tab = 'overview' | 'pages' | 'intelligence' | 'tree';

export function ReportView({ report }: { report: CrawlReport }) {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const pages = useMemo(() => report.pages || [], [report]);
  const errors = report.errors || [];
  const rootPage = pages[0];

  const emails = useMemo(
    () => Array.from(new Set(pages.flatMap((page) => page.metadata.emails || []))).sort(),
    [pages],
  );
  const phoneNumbers = useMemo(
    () => Array.from(new Set(pages.flatMap((page) => page.metadata.phoneNumbers || []))).sort(),
    [pages],
  );
  const discoveredURLs = useMemo(
    () => new Set(pages.flatMap((page) => page.links || [])).size,
    [pages],
  );
  const successfulPages = pages.filter(
    (page) => page.metadata.status >= 200 && page.metadata.status < 400,
  ).length;
  const skippedPages = pages.filter((page) => page.skippedReason).length;

  const childrenByParent = useMemo(() => {
    const result = new Map<string, PageResult[]>();
    for (const page of pages) {
      if (!page.parentUrl) continue;
      const children = result.get(page.parentUrl) || [];
      children.push(page);
      result.set(page.parentUrl, children);
    }
    return result;
  }, [pages]);
  const roots = pages.filter(
    (page) =>
      !page.parentUrl || !pages.some((candidate) => candidate.metadata.url === page.parentUrl),
  );

  return (
    <div className="report">
      <div className="report-heading">
        <div>
          <div className="section-kicker">CRAWL REPORT</div>
          <h2>{rootPage ? pageLabel(rootPage) : new URL(report.target).hostname}</h2>
          <ExternalLink url={report.target}>{report.target}</ExternalLink>
        </div>
        <div className="report-meta">
          <span>{report.usesTor ? 'TOR' : 'DIRECT'}</span>
          <strong>{formatDuration(report.durationMs)}</strong>
        </div>
      </div>

      <div className="summary-grid">
        <div className="metric-card">
          <span>Fetched pages</span>
          <strong>{pages.length}</strong>
          <small>{successfulPages} reachable</small>
        </div>
        <div className="metric-card">
          <span>Discovered URLs</span>
          <strong>{discoveredURLs}</strong>
          <small>Across depth {report.maxDepth}</small>
        </div>
        <div className="metric-card">
          <span>Contacts</span>
          <strong>{emails.length + phoneNumbers.length}</strong>
          <small>
            {emails.length} email · {phoneNumbers.length} phone
          </small>
        </div>
        <div className="metric-card">
          <span>Exceptions</span>
          <strong>{errors.length + skippedPages}</strong>
          <small>
            {errors.length} failed · {skippedPages} skipped
          </small>
        </div>
      </div>

      <nav className="tabs" aria-label="Report sections">
        {(
          [
            ['overview', 'Overview'],
            ['pages', `Pages ${pages.length}`],
            ['intelligence', `Intelligence ${emails.length + phoneNumbers.length}`],
            ['tree', 'Relationship tree'],
          ] as [Tab, string][]
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            className={activeTab === tab ? 'active' : ''}
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="tab-content">
        {activeTab === 'overview' && (
          <div className="overview-grid">
            <article className="detail-card">
              <div className="card-heading">
                <span>ROOT PROFILE</span>
                {rootPage && <StatusBadge status={rootPage.metadata.status} />}
              </div>
              {rootPage ? (
                <dl>
                  <div>
                    <dt>Title</dt>
                    <dd>{rootPage.metadata.title || '—'}</dd>
                  </div>
                  <div>
                    <dt>Content type</dt>
                    <dd>{rootPage.metadata.contentType || '—'}</dd>
                  </div>
                  <div>
                    <dt>Response size</dt>
                    <dd>{formatBytes(rootPage.metadata.contentLength)}</dd>
                  </div>
                  <div>
                    <dt>Language</dt>
                    <dd>{rootPage.metadata.lang || '—'}</dd>
                  </div>
                  <div>
                    <dt>Description</dt>
                    <dd>{rootPage.metadata.description || '—'}</dd>
                  </div>
                </dl>
              ) : (
                <p className="muted">The root page could not be fetched.</p>
              )}
            </article>
            <article className="detail-card">
              <div className="card-heading">
                <span>CRAWL HEALTH</span>
                <span className={errors.length ? 'health-warn' : 'health-ok'}>
                  {errors.length ? 'ATTENTION' : 'CLEAN'}
                </span>
              </div>
              <div className="health-list">
                <div>
                  <span>Successful responses</span>
                  <strong>{successfulPages}</strong>
                </div>
                <div>
                  <span>Skipped content</span>
                  <strong>{skippedPages}</strong>
                </div>
                <div>
                  <span>Fetch failures</span>
                  <strong>{errors.length}</strong>
                </div>
              </div>
              {errors.length > 0 && (
                <div className="error-list">
                  {errors.slice(0, 4).map((crawlError) => (
                    <div key={`${crawlError.url}-${crawlError.message}`}>
                      <strong title={crawlError.url}>{crawlError.url}</strong>
                      <span title={crawlError.message}>{crawlError.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </div>
        )}

        {activeTab === 'pages' && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Page</th>
                  <th>Depth</th>
                  <th>Size</th>
                  <th>Contacts</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page) => (
                  <tr key={page.metadata.url}>
                    <td>
                      <StatusBadge status={page.metadata.status} />
                    </td>
                    <td>
                      <ExternalLink url={page.metadata.url}>{pageLabel(page)}</ExternalLink>
                      <small>{page.metadata.url}</small>
                      {page.skippedReason && <em>{page.skippedReason}</em>}
                    </td>
                    <td>
                      <span className="depth-chip">D{page.depth}</span>
                    </td>
                    <td>{formatBytes(page.metadata.contentLength)}</td>
                    <td>
                      {(page.metadata.emails?.length || 0) +
                        (page.metadata.phoneNumbers?.length || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'intelligence' && (
          <div className="intel-grid">
            <article className="detail-card">
              <div className="card-heading">
                <span>EMAIL ADDRESSES</span>
                <strong>{emails.length}</strong>
              </div>
              <div className="intel-list">
                {emails.length ? (
                  emails.map((email) => <code key={email}>{email}</code>)
                ) : (
                  <p className="muted">No email addresses found.</p>
                )}
              </div>
            </article>
            <article className="detail-card">
              <div className="card-heading">
                <span>PHONE NUMBERS</span>
                <strong>{phoneNumbers.length}</strong>
              </div>
              <div className="intel-list">
                {phoneNumbers.length ? (
                  phoneNumbers.map((phone) => <code key={phone}>{phone}</code>)
                ) : (
                  <p className="muted">No phone numbers found.</p>
                )}
              </div>
            </article>
          </div>
        )}

        {activeTab === 'tree' && (
          <div className="tree-view">
            {roots.length > 0 ? (
              <ul className="tree-root">
                {roots.map((page) => (
                  <TreeNode
                    key={page.metadata.url}
                    page={page}
                    childrenByParent={childrenByParent}
                    seen={new Set()}
                  />
                ))}
              </ul>
            ) : (
              <p className="muted">No relationship data was returned.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
