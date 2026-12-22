# Changelog

All notable changes to this project are listed here.

## Unreleased

### Fixed
- The model runs on the CPU again in browsers without WebGPU. Before, it failed after the full download.

## 0.2.1 - 2026-12-17

### Security
- Dependency updates for published advisories: cross-spawn 7.1.2, and wrangler 4.174.0 for the `ws` advisory.
- Model hosts are matched by hostname, and trailing slashes are trimmed without a regular expression.

### Changed
- Relicensed under the MIT License.
- The API moves to Python 3.15 and torch 2.15; CI actions and dependencies updated to their latest versions.
- `robots.txt` allows AI training crawlers.
- Workers real-time issues are turned on.

### Fixed
- Code quality findings from SonarQube resolved in CI, the Dockerfiles and the legal page.
