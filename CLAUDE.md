# CLAUDE.md

OpenAI Privacy Filter API: a small FastAPI service plus a Next.js sandbox around
[`openai/privacy-filter`](https://huggingface.co/openai/privacy-filter). It detects privacy-related spans in
text and redacts them (`mask`, `remove`, `annotate`, `pseudonymize`). The model also runs fully in the browser
(Transformers.js, WebGPU/WASM) via the npm package `@shiftbloom-studio/privacy-filter`. See README.md.

## Stack

- Node 26 (`engines.node >=26`), npm workspaces (`apps/web`, `packages/privacy-filter`), Next.js App Router, Vitest, ESLint.
- Python 3.11+ (CI uses 3.15): FastAPI, pytest, ruff. Inference extras (`torch`, `transformers`) are optional.
- Deploy: Cloudflare Workers static assets (browser runtime, static export); Docker, Lambda, Cloud Run and
  App Runner paths are kept for self-hosters.

## Layout

- `apps/api/src/privacy_filter_api/`: `main.py` (`/health`, `/v1/filter`, `/v1/restore`), `privacy_filter.py` (model wrapper),
  `redaction.py`, `pseudonymize.py` (mirrors `packages/privacy-filter/src/pseudonymize.ts`), `schemas.py`, `lambda_handler.py`. Tests in `apps/api/tests/`.
- `apps/web/`: Next.js sandbox (`app/`, `components/`, `lib/`, `test/`), `wrangler.jsonc`.
- `packages/privacy-filter/`: standalone in-browser engine, published to npm on GitHub Release.
- `infra/docker/`: API and web Dockerfiles; `docker-compose.yml`. `scripts/`: model verification, static asset prep.
- `docs/api.md` (API contract), `docs/deployment.md`.

## Commands

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build   # web + package (what CI runs)
npm run build:static          # static export to apps/web/out
npm run verify:model          # optional: downloads ~900 MB weights
npm run deploy:cloudflare     # only when asked
python -m pip install -e "apps/api[dev]"
python -m ruff check apps/api && python -m pytest apps/api
uvicorn privacy_filter_api.main:app --app-dir apps/api/src --reload
```

Real-model API smoke test: `RUN_REAL_MODEL_TESTS=1 python -m pytest apps/api/tests/test_real_model_smoke.py`.

## Conventions

- English, Conventional Commits, squash merge PRs. Releases are cut with `chore(release): vX.Y.Z` PRs.
- Endpoint changes must update `docs/api.md`; deployment changes update `docs/deployment.md`.
- Never commit model weights, `.hf-cache`, `.env` files or credentials; config goes in `.env.example`.

## Gotchas

- Detection is model-only: no regex, keyword or heuristic PII detectors; span reconstruction may only transform model output.
- Runtime is chosen by `NEXT_PUBLIC_PRIVACY_FILTER_RUNTIME` (`browser` default, `server` proxies via `/api/filter`
  to `PRIVACY_FILTER_API_URL`). The static export (`PRIVACY_FILTER_STATIC_EXPORT=1`) omits the proxy route.
- The browser must never download the ~900 MB model before user consent; the engine fetches only when called.
- Web tests alias the package source, so no package build is needed for them; root `npm test` builds it first.
- The API image copies `privacy-filter-model/` (empty in git) into `/models/privacy-filter`.
- npm package publishing happens from CI on GitHub Release, never locally.
- The AWS workflow does nothing unless its repository variables are set.
