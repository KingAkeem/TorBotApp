export type CrawlRequest = {
  url: string;
  depth: number;
  useTor: boolean;
  socks5Host: string;
  socks5Port: number;
};

export type BackendStatus = {
  available: boolean;
  engine: string;
  status: string;
  source?: string;
  error?: string;
};

export type TorStatus = {
  configured: boolean;
  reachable: boolean;
  host: string;
  port: number;
  configPath?: string;
  socksPorts: string[];
  controlPorts: string[];
  dataDirectory?: string;
  torBinary?: string;
  portMatches?: boolean;
  /** Tor's connection progress from its control port; absent when unknown. */
  bootstrap?: TorBootstrap;
  /** Why the connection progress is unknown, when it is. */
  bootstrapError?: string;
  searchedPaths: string[];
  checkedAt: string;
};

export type TorBootstrap = {
  progress: number;
  tag?: string;
  summary?: string;
};

export type PageMetadata = {
  url: string;
  canonical?: string;
  title?: string;
  description?: string;
  h1?: string;
  status: number;
  contentType?: string;
  contentLength?: number;
  lang?: string;
  robots?: string[];
  emails?: string[];
  phoneNumbers?: string[];
  primaryImage?: string;
};

export type PageResult = {
  parentUrl?: string;
  depth: number;
  links?: string[];
  skippedReason?: string;
  metadata: PageMetadata;
};

export type CrawlError = {
  url: string;
  parentUrl?: string;
  depth: number;
  message: string;
};

export type CrawlReport = {
  schemaVersion: number;
  engine: string;
  target: string;
  maxDepth: number;
  usesTor: boolean;
  startedAt: string;
  durationMs: number;
  pages: PageResult[] | null;
  errors: CrawlError[] | null;
};

export type CrawlJob = {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  report?: CrawlReport;
  error?: string;
};

declare global {
  interface Window {
    torbot: {
      getBackendStatus: () => Promise<BackendStatus>;
      getTorStatus: (input: { host: string; port: number }) => Promise<TorStatus>;
      startCrawl: (request: CrawlRequest) => Promise<CrawlJob>;
      cancelCrawl: () => Promise<unknown>;
      copyLink: (url: string) => Promise<void>;
      openExternal: (url: string) => Promise<void>;
    };
  }
}
