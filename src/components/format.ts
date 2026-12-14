import type { PageResult } from '../types';

export const formatBytes = (value?: number) => {
  if (!value || value < 0) return '—';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
};

export const formatDuration = (durationMs: number) => {
  if (durationMs < 1000) return `${durationMs} ms`;
  return `${(durationMs / 1000).toFixed(1)} s`;
};

export const pageLabel = (page: PageResult) =>
  page.metadata.title?.trim() || new URL(page.metadata.url).hostname;
