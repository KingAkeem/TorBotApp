import React from 'react';
import type { PageResult } from '../types';
import { pageLabel } from './format';
import { ExternalLink } from './ExternalLink';
import { StatusBadge } from './StatusBadge';

export function TreeNode({
  page,
  childrenByParent,
  seen,
}: {
  page: PageResult;
  childrenByParent: Map<string, PageResult[]>;
  seen: Set<string>;
}) {
  if (seen.has(page.metadata.url)) return null;
  const nextSeen = new Set(seen);
  nextSeen.add(page.metadata.url);
  const children = childrenByParent.get(page.metadata.url) || [];

  return (
    <li className="tree-node">
      <div className="tree-node-row">
        <span className="tree-branch" />
        <span className="tree-depth">{page.depth}</span>
        <div className="tree-copy">
          <ExternalLink url={page.metadata.url}>{pageLabel(page)}</ExternalLink>
          <span>{page.metadata.url}</span>
        </div>
        <StatusBadge status={page.metadata.status} />
      </div>
      {children.length > 0 && (
        <ul>
          {children.map((child) => (
            <TreeNode
              key={child.metadata.url}
              page={child}
              childrenByParent={childrenByParent}
              seen={nextSeen}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
