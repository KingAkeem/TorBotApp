import React from 'react';

export function StatusBadge({ status }: { status: number }) {
  const tone =
    status >= 200 && status < 300
      ? 'success'
      : status >= 300 && status < 400
        ? 'warning'
        : 'danger';
  return <span className={`status-badge ${tone}`}>{status || 'ERR'}</span>;
}
