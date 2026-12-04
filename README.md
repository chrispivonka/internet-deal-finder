<div align="center">

# Internet Deal Finder

**Better internet. Better deal.**

Find nearby internet providers, compare the real cost of their plans, and choose the best fit — without sales calls, sponsored rankings, or a required account.

[![CI](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/ci.yml?query=branch%3Amain)
[![GitHub Pages](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/pages.yml/badge.svg?branch=main)](https://chrispivonka.github.io/internet-deal-finder/)
[![Vercel demo](https://img.shields.io/badge/Vercel-Live%20demo-000?logo=vercel)](https://internet-deal-finder.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Node.js](https://img.shields.io/badge/Node.js-26.x-339933)
![Status](https://img.shields.io/badge/status-prototype-orange)

[Quick start](#quick-start) · [Features](#features) · [How ranking works](#how-ranking-works) · [Roadmap](#roadmap)

</div>

> **Early prototype:** Coverage results are geographic estimates. Published prices appear automatically when available and need verification with the provider. Example plans are fictional.

## Features

| Feature | What it does |
| --- | --- |
| Address autocomplete | Suggests US street addresses as you type, with keyboard navigation and an optional apartment/unit field. |
| Provider discovery | Finds nearby providers from an FCC-derived coverage API. If the street address cannot be located, the app can show a labeled ZIP-code estimate. |
| Published plan prices | Matches nearby providers and technologies to a dated catalog of public offers. Shows known charges over the selected period and links to the provider where available. |
| True cost comparison | Includes known introductory prices, regular rates, equipment, setup fees and guaranteed credits. |
| Personalized ranking | Compares 12-, 24- or 36-month costs against household speed targets. |
| Light and dark themes | Follows system preferences by default and remembers manual selections locally. |
| Mobile-first UI | A single address field leads into progressively revealed comparison tools. |

## Quick start

Requires Node.js 26 LTS. If you use nvm, run `nvm install && nvm use` in the repository. No dependencies, database, or API keys are needed for this prototype.

```bash
git clone https://github.com/chrispivonka/internet-deal-finder.git
cd internet-deal-finder
npm test
npm start
```

Open **http://localhost:3000**. Select **Explore an example comparison** to try the ranking engine without sending an address to an external service.

## How ranking works

Published-price estimates sort by known charges over the selected period. An offer with a missing price or unknown post-promotion rate stays in the comparison without a projected total. The catalog is a dated snapshot of provider publications and excludes address eligibility, taxes and charges the provider has yet to confirm.

For quotes you enter:

1. Select a household profile and a comparison period.
2. Calculate total known cost: introductory charges + regular charges + equipment + one-time fees − guaranteed credits.
3. Rank plans that meet both download and upload targets first, by total cost. If none meet both targets, prioritize speed fit and then cost.

The quote calculator requires the regular rate. Taxes, unannounced increases, unentered fees, caps, contracts and measured latency are outside its calculations. A manual quote is only as accurate as the information entered.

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

```text
api/                Server-side coverage and autocomplete adapters
public/             Responsive UI, themes and ranking engine
test/               Offline unit tests with mocked upstream responses
server.mjs          Local HTTP server
vercel.json         Vercel deployment configuration
.github/            Continuous integration and action updates
```

## Development and CI

Run `npm test` to execute the offline tests. CI runs on pull requests and pushes to `main`. It tests Node 24 and 26, checks the workflows, smoke-tests the server, and verifies the release archives. GitHub requires the aggregate `CI passed` check. Dependabot groups weekly GitHub Actions updates and checks npm monthly. Run `gh actions-lock` after changing action dependencies. A separate Pages workflow builds and deploys the static preview.

The [live Vercel demo](https://internet-deal-finder.vercel.app/) serves the frontend, address suggestions, and coverage lookup. The Vercel Git integration deploys the `main` branch on Node.js 26. The offline test suite mocks upstream services.

## GitHub Pages preview

GitHub Pages serves static files only. The preview supports themes, fictional examples and manual quote comparisons without collecting addresses. The address autocomplete and provider coverage functions require a separate server or serverless host; they are hidden in the static build.

Open the [live GitHub Pages preview](https://chrispivonka.github.io/internet-deal-finder/) or build it locally with `npm run build:pages`.

## Releases

Bump the version with `npm version <version> --no-git-tag-version` in a PR. After it merges, update local `main` and push an annotated tag for that version:

```bash
git switch main
git pull --ff-only
tag="v$(node -p 'require("./package.json").version')"
git tag -a "$tag" -m "Release $tag"
git push origin "refs/tags/$tag"
```

The Release workflow tests the tagged commit, verifies that the tag matches the package version and comes from `main`, and publishes a GitHub Release with generated notes. Prerelease tags such as `v0.5.0-rc.1` produce prereleases. A manual run builds archives for inspection without publishing.

Each release contains the runnable Node app tarball, a static Pages tarball, and `SHA256SUMS`. The npm manifest stays private. Download the Node archive and extract it to run `node package/server.mjs` with Node 26. Use `shasum -a 256 -c SHA256SUMS` to verify the downloads and `gh attestation verify <archive> -R chrispivonka/internet-deal-finder` to verify build provenance.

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
- [ ] Refresh published prices from live provider feeds and include address-specific broadband labels
- [ ] Analyze promotional conditions, data caps, throttling and contract terms
- [ ] Compare an existing subscription against verified alternative offers
- [ ] Add production rate limiting, accessibility audit and browser automation

## License

Application source code is released under the [MIT License](LICENSE). External services, provider content and datasets retain their own licenses and terms; MIT does not grant redistribution rights to third-party data. The repository name is a working title, not a final consumer brand.
