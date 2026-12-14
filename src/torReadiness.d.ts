import type { TorStatus } from './types';

export type TorReadinessState = 'not-ready' | 'connecting' | 'unverified' | 'ready';

export type TorReadiness = {
  state: TorReadinessState;
  /** Short badge text, e.g. READY or CONNECTING 14%. */
  label: string;
  /** Whether a crawl through Tor may start. */
  canCrawl: boolean;
  /** Tor network connection, as shown in the panel. */
  network: string;
  /** Explanation shown under the panel, or empty. */
  detail: string;
};

export function torReadiness(status: TorStatus | null): TorReadiness;
export const RECHECK_INTERVAL_MS: number;
