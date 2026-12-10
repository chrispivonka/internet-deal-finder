# Internet Deal Finder

[![Pipeline](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/pipeline.yml/badge.svg?branch=main)](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/pipeline.yml)
[![Release](https://img.shields.io/github/v/release/chrispivonka/internet-deal-finder?sort=semver&include_prereleases)](https://github.com/chrispivonka/internet-deal-finder/releases/latest)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Finternet-deal-finder.vercel.app&label=internet-deal-finder.vercel.app)](https://internet-deal-finder.vercel.app/)
[![Last commit](https://img.shields.io/github/last-commit/chrispivonka/internet-deal-finder/main)](https://github.com/chrispivonka/internet-deal-finder/commits/main)
[![Open PRs](https://img.shields.io/github/issues-pr/chrispivonka/internet-deal-finder)](https://github.com/chrispivonka/internet-deal-finder/pulls)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[![Node.js](https://img.shields.io/badge/node-26.x-339933?logo=nodedotjs&logoColor=white)](.nvmrc)
[![No dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)](package.json)
[![Vercel](https://img.shields.io/badge/hosted%20on-Vercel-000000?logo=vercel)](https://vercel.com)
[![Status: prototype](https://img.shields.io/badge/status-prototype-orange)](#roadmap)
[![Dependabot](https://img.shields.io/badge/dependabot-enabled-025e8c?logo=dependabot)](.github/dependabot.yml)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-fe5196?logo=conventionalcommits&logoColor=white)](https://www.conventionalcommits.org)

**Better internet. Better deal.** Find nearby internet providers, compare the real cost of their
plans, and choose the best fit, without sales calls, sponsored rankings or an account.

> **Early prototype:** Coverage results are geographic estimates. Published prices appear automatically when available and need verification with the provider. Verizon 5G and T-Mobile 5G have experimental live source adapters; other providers use dated snapshots. Example plans are fictional.

| Site | What it is | Access |
| --- | --- | --- |
| [internet-deal-finder.vercel.app](https://internet-deal-finder.vercel.app/) | The app and its API (`/api/coverage`, `/api/suggest`, `/api/prices`) | Everyone |

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [How ranking works](#how-ranking-works)
- [Live public-price refresh (experimental)](#live-public-price-refresh-experimental)
- [Testing](#testing)
- [CI/CD and releases](#cicd-and-releases)
- [Infrastructure](#infrastructure)
- [Privacy and data sources](#privacy-and-data-sources)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## Features

| Feature | What it does |
| --- | --- |
| Address autocomplete | Suggests US street addresses as you type, with keyboard navigation and an optional apartment/unit field. |
| Provider discovery | Finds nearby providers from an FCC-derived coverage API. If the street address cannot be located, the app can show a labeled ZIP-code estimate. |
| Published plan prices | Matches nearby providers and technologies to public offers. Checks the Verizon 5G comparison table and T-Mobile broadband labels on demand, falling back to clearly dated snapshots when the source is unavailable. |
| Plan disclosures | Shows source-checked speed ranges and available data, contract and price-guarantee disclosures for supported live adapters. Unknown terms are not assumed. |
| Existing bill comparison | Optionally enter your current bill, unavoidable retained fees, cancellation costs, and advertised speeds to compare known charges and speed ranges over the selected period. The bill stays in browser memory. |
| True cost comparison | Includes known introductory prices, regular rates, equipment, setup fees and guaranteed credits. |
| Personalized ranking | Compares 12-, 24- or 36-month costs against household speed targets. |
| Light and dark themes | Follows system preferences by default and remembers manual selections locally. |
| Mobile-first UI | A single address field leads into progressively revealed comparison tools. |

## Architecture

```mermaid
flowchart LR
    A[Address input] --> B[Autocomplete API]
    B --> C[Photon / OSM]
    A --> D[Coverage API]
    D --> E[FCC-derived provider estimates]
    E --> F[Provider results]
    G[Manual plan quotes] --> H[Cost and ranking engine]
    H --> I[Comparison results]
```

- **No dependencies:** plain Node.js 26 on the server and plain JavaScript in the browser.
- **API** (`api/`): address suggestions from Photon (OpenStreetMap), coverage from an FCC-derived
  provider API, and live public prices for Verizon 5G and T-Mobile 5G. `lib/request-guard.js`
  bounds concurrency and request budgets.
- **Ranking** (`public/engine.js`) runs in the browser, so example comparisons never send an
  address anywhere.

## Repository layout

```text
api/                Server-side coverage, autocomplete and price adapters
lib/                Request guard (concurrency and budgets)
public/             Responsive UI, themes, ranking engine and price snapshots
test/               Offline unit tests with mocked upstream responses
scripts/
  ci.sh             CI checks: syntax, a server smoke test, the release package
  build-release.sh  Builds the release tarball (version from the release tag)
  smoke-release.sh  Runs the built package
server.mjs          Local HTTP server
vercel.json         Vercel settings and security headers; Vercel's own Git deploys are off
```

## Getting started

### Prerequisites

| Tool | Version | Pinned in |
| --- | --- | --- |
| [Node.js](https://nodejs.org) | 26 | `.nvmrc`, `.node-version` and `engines` |

No packages, database or API keys are needed.

### Run it locally

With nvm, run `nvm install && nvm use` in the repository first.

```bash
git clone https://github.com/chrispivonka/internet-deal-finder.git
cd internet-deal-finder
npm test
npm start
```

Open **http://localhost:3000**. Select **Explore an example comparison** to try the ranking engine without sending an address to an external service.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the local server at <http://localhost:3000> |
| `npm test` | The offline test suite (`node --test`) |
| `npm run build:release` | Build the release tarball into `release/` |

## How ranking works

Published-price estimates sort by known charges over the selected period. An offer with a missing price or unknown post-promotion rate stays in the comparison without a projected total. Unrefreshed offers use a dated snapshot. Live offers have an individual source-check timestamp, not a guarantee of address eligibility. Unknown prices and conditional starting rates have no projected total. All comparisons exclude taxes and unconfirmed charges.

For quotes you enter:

1. Select a household profile and a comparison period.
2. Calculate total known cost: introductory charges + regular charges + equipment + one-time fees − guaranteed credits.
3. Rank plans that meet both download and upload targets first, by total cost. If none meet both targets, prioritize speed fit and then cost.

The quote calculator requires the regular rate. Taxes, unannounced increases, unentered fees, caps, contracts and measured latency are outside its calculations. A manual quote is only as accurate as the information entered.

## Live public-price refresh (experimental)

When a coverage result contains Verizon or T-Mobile fixed wireless, the browser requests `GET /api/prices`. The adapters read official public plan disclosures, never a customer's address, and reject ambiguous or incomplete source records. The Verizon table uses a conditional AutoPay rate; T-Mobile uses the undiscounted broadband label, including separately listed provider and connection fees. Regional charges and taxes are excluded, and no promotional credits or price guarantees are inferred. No API key or browser automation is required. Successful results are cached for six hours per server instance; failures retry after fifteen minutes. Requests are coalesced, bounded to 4 MiB and time out after seven seconds. The static Pages build still does not access the backend.

If retrieval or parsing fails, the UI shows the dated snapshot rather than marking it as live. No provider-specific account, address lookup, rate guarantee or shopping cart is accessed by this adapter. The public disclosures were inspected, but the deployed raw HTML parsers must still be verified; upstream markup may vary or block automated requests. Review provider access and redistribution terms before enabling broad production usage. Do not bypass access controls. This per-instance cache is not a distributed rate limiter. Coverage and autocomplete also have process-local concurrency and request budgets, returning HTTP 429 with Retry-After when saturated. These guards protect upstream services without recording client identifiers. For public production traffic, configure a distributed Vercel Firewall rate-limit rule on `/api/*` (review plan limits and billing first). Baseline security headers are configured for Node and Vercel; static Pages hosting has separate header limitations.

## Testing

- **Unit tests:** `node --test` over `test/`, with every upstream service mocked: the ranking
  engine, suggestions, prices, the broadband labels and the release publisher.
- **`scripts/ci.sh`** syntax-checks every script, starts the server and requests the page and every
  asset, and builds and smoke-tests the release package.

## CI/CD and releases

CI and deploys come from the shared
[`chrispivonka/github-actions`](https://github.com/chrispivonka/github-actions) pipeline
(`.github/workflows/pipeline.yml`), which detects the languages in the repo and runs the matching
checks.

| Event | What happens |
| --- | --- |
| Pull request | PR title check, secret and vulnerability scans, workflow lint, `npm test`, then `scripts/ci.sh` |
| Merge to `main` | CI, then a release; `feat`, `fix`, `perf`, `refactor`, `revert` or breaking changes also deploy to production on Vercel |
| Manual run | Redeploy a release tag to production (rollback) |

- **There are no preview environments.** Merging to `main` is what goes live.
- **Releases** get their version from Conventional Commits, not `package.json`. Each one attaches
  the runnable Node app tarball, a `SHA256SUMS` file and build provenance. Download the archive and
  run `node package/server.mjs` with Node 26; verify it with `shasum -a 256 -c SHA256SUMS` and
  `gh attestation verify <archive> -R chrispivonka/internet-deal-finder`.
- PR titles must follow [Conventional Commits](https://www.conventionalcommits.org); the title
  decides whether a merge releases and deploys.
- Dependabot opens weekly updates for npm and GitHub Actions. Updates, majors included, merge
  themselves once the pipeline passes (`merge-when-green.yml`).

## Infrastructure

The app runs on Vercel, deployed with the Vercel CLI as a prebuilt production deployment;
`vercel.json` turns off Vercel's own Git deploys, so the pipeline is the only way in. The
[live app](https://internet-deal-finder.vercel.app/) serves the frontend, address suggestions,
coverage lookup and live prices. For public production traffic, add a Vercel Firewall rate-limit
rule on `/api/*`.

## Privacy and data sources

The app does not persist searched addresses or require an account. Partial address queries are sent to [Photon](https://github.com/komoot/photon) for autocomplete, and submitted addresses (including any unit) go to the [InternetProviders.ai coverage API](https://www.internetproviders.ai/api-docs/). Hosting and upstream provider logs may apply. Use fictional test data; never commit personal addresses or credentials.

- Address data: [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. The Photon public endpoint is for modest prototype usage; review its terms and arrange a suitable production service before launch.
- Coverage: InternetProviders.ai, FCC-derived data, attributed in the application. Review upstream API terms and attribution requirements before deployment. Area coverage is not exact-property serviceability.
- Reference: [FCC National Broadband Map](https://broadbandmap.fcc.gov/).

## Roadmap

- [x] Responsive address-first experience and system/light/dark modes
- [x] Address suggestions and manual fallback
- [x] Coverage discovery adapter and offline cost/ranking engine
- [ ] Verify live API responses in a deployed environment
- [ ] Confirm exact-property and apartment-level availability
- [x] Initial live price adapter, source timestamps, and dated fallback
- [ ] Verify live adapter against deployed raw responses; expand to other providers and address-specific broadband labels
- [x] Structured terms, typical speed ranges and latency from supported live offers
- [ ] Expand verified policy extraction to additional providers, caps, throttling, fees and promotional conditions
- [x] Existing bill, retained charges, switching fees and advertised-speed comparison
- [ ] Compare measured performance and verified address-specific alternatives
- [x] Bound price adapter response size, timeouts, caching and concurrent fetches; admission control and baseline response headers
- [ ] Add distributed production rate limiting, monitoring, accessibility audit and browser automation

## Contributing

This is a personal project, but issues and suggestions are welcome. Branch from `main`, keep pull
request titles in Conventional Commit form, and make sure `npm test` and `scripts/ci.sh` pass. Use
fictional test data; never commit personal addresses or credentials.

## License

Application source code is released under the [MIT License](LICENSE). External services, provider content and datasets retain their own licenses and terms; MIT does not grant redistribution rights to third-party data. The repository name is a working title, not a final consumer brand.
