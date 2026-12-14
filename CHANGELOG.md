# Changelog

All notable changes to TorBot App are documented here.

## 1.0.2-rc.1 - 2026-12-14

Release candidate, published as a GitHub prerelease, to verify the Tor readiness
fix and the bundled GoTor in the packaged installers.

Fixes the Tor panel showing READY before Tor has connected to the Tor network.

### Changed

- The Tor panel shows READY only after Tor has connected to the Tor network,
  using connection progress GoTor reads from Tor's control port. While Tor is
  connecting it shows CONNECTING with the percentage, blocks Tor crawls, and
  re-checks on its own. With no usable control port it shows a PORT OPEN
  warning instead of READY.
- Bundled GoTor now includes Tor bootstrap progress in its Tor status
  (DedSecInside/gotor#89).

## 1.0.1 - 2026-12-14

Adds build provenance attestations for release installers and a native Intel
macOS build. Contents are identical to 1.0.1-rc.1, the prerelease used to verify
the attestations on all four installers.

### Added

- Build provenance attestations for every release installer, verifiable with
  `gh attestation verify <installer> --repo KingAkeem/TorBotApp`.
- A native Intel macOS (`x64`) DMG alongside the Apple Silicon build, with
  packaged launch checks on Intel in CI.
- ESLint and Prettier, both enforced in CI, plus a `.git-blame-ignore-revs`
  entry for the one-time reformat.

### Security and reliability

- Release workflow permissions follow least privilege. Only the package jobs
  can write attestations, and only the publish job can write releases.
- Crawl request, Tor status, and result-link validation live in a tested
  module. The system-browser handoff has tests proving that cancelling never
  opens the browser.
- GoTor is force-stopped if it ignores shutdown. GoTor builds and crawl jobs
  have time limits, and job polling backs off.
- Updated Electron to 45.7.0 and electron-builder to 26.18.1. Dependency
  overrides keep `npm audit` clean.

### Changed

- Split the renderer into focused components with shared, typed IPC
  definitions.
- Tags with a prerelease suffix publish as GitHub prereleases.
- Release installers are built with the platform targets configured in
  `package.json`.

## 1.0.0 - 2026-11-29

### Added

- Managed integration with GoTor's versioned job-control API.
- Tor configuration panel showing proxy reachability, detected `torrc`, SOCKS
  and control ports, data directory, executable path, and port mismatches.
- Crawl cancellation with partial-result retention.
- Report views for summaries, fetched pages, contact intelligence, and link
  relationships.
- Backend discovery through `GOTOR_BIN`, packaged resources, the sibling
  repository, `go run`, or `GOTOR_API_URL`.
- Context-isolated preload bridge and strict renderer content security policy.
- Backend adapter tests, TypeScript checking, and reproducible npm builds.
- GitHub Actions verification and cross-platform, tag-driven release
  automation with bundled GoTor binaries and SHA-256 checksums.

### Security and reliability

- Bundle GoTor 4.0.0 and authenticate each managed service with a fresh bearer token.
- Require HTTPS for remote external backends. Opening a result in the system browser requires confirmation.
- Reserve the active crawl before startup so overlapping submissions cannot replace the job being polled or cancelled.
- Update Electron and installer tooling. Packaged launch checks cover Linux, macOS and Windows.

### Changed

- Replaced the original Material UI form with a responsive investigation
  workspace.
- Kept root-profile values readable beside long, wrapped fetch-failure details
  in wide report layouts.
- Upgraded React, TypeScript, Webpack, and Electron.
- Moved all network, filesystem, and process access out of the renderer.
- Replaced Yarn metadata with an npm lockfile and documented the current setup.
- Raised the development toolchain minimum to Node.js 22.12 for current
  Electron packaging support.

### Removed

- The obsolete `tor-request` dependency.
- The renderer-side crawler, request helpers, and duplicated link parser.
- Legacy result components that fetched each page independently.
