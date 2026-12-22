# Changelog

All notable changes to this project are listed here.

## 0.3.0 - 2026-12-22

### Added
- `pseudonymize` mode: each value becomes a numbered placeholder such as `<PERSON_1>`, and the caller gets the mapping.
  `restore` (package) and `POST /v1/restore` (API) put the real values back into an AI's answer.
- The sandbox shows the whole round trip in the browser.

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
