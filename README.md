<div align="center">

# Internet Deal Finder

**Better internet. Better deal.**

Find nearby internet providers, compare the real cost of their plans, and choose the best fit — without sales calls, sponsored rankings, or a required account.

[![CI](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/ci.yml/badge.svg)](https://github.com/chrispivonka/internet-deal-finder/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![Node.js](https://img.shields.io/badge/Node.js-26.x-339933)
![Status](https://img.shields.io/badge/status-prototype-orange)

[Quick start](#quick-start) · [Features](#features) · [How ranking works](#how-ranking-works) · [Roadmap](#roadmap)

</div>

> **Early prototype:** Coverage results are geographic estimates, not verified serviceability at a specific property. Prices must currently be entered manually. Example plans are fictional.

## Features

| Feature | What it does |
| --- | --- |
| Address autocomplete | Suggests US street addresses as you type, with keyboard navigation and an optional apartment/unit field. |
| Provider discovery | Finds nearby providers from an external FCC-derived coverage API. |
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

1. Select a household profile and a comparison period.
2. Calculate total known cost: introductory charges + regular charges + equipment + one-time fees − guaranteed credits.
3. Rank plans that meet both download and upload targets first, by total cost. If none meet both targets, prioritize speed fit and then cost.

Unknown future prices are not treated as zero. Taxes, unannounced increases, unentered fees, caps, contracts and measured latency are not yet scored. Manual quotes are only as accurate as the information entered.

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

Run `npm test` to execute the offline tests. CI runs on pushes and pull requests, testing Node 26 LTS, checking JavaScript syntax, and smoke-testing local static and API routes. Dependabot checks GitHub Actions updates weekly. CI itself does not deploy. A separate Pages workflow publishes the static preview after tests pass.

The repository includes a Vercel configuration for serving the static frontend and API routes. The `engines.node` setting targets Node.js 26.x for Vercel; confirm the runtime in project settings after importing. Import the repository into Vercel for a preview; verify upstream usage terms and add rate limiting before public production traffic. Live provider and geocoder calls are not verified by the offline tests.

## GitHub Pages preview

GitHub Pages serves static files only. The preview supports themes, fictional examples and manual quote comparisons without collecting addresses. The address autocomplete and provider coverage functions require a separate server or serverless host; they are hidden in the static build.

To enable the preview, open [Settings → Pages](https://github.com/chrispivonka/internet-deal-finder/settings/pages), choose **GitHub Actions** as the source, then run the **Pages preview** workflow. The expected default URL is https://chrispivonka.github.io/internet-deal-finder/ (not live until deployment succeeds). Build locally with `npm run build:pages`.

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
- [ ] Retrieve provider-specific live prices and broadband labels
- [ ] Analyze promotional conditions, data caps, throttling and contract terms
- [ ] Compare an existing subscription against verified alternative offers
- [ ] Add production rate limiting, accessibility audit and browser automation

## License

Application source code is released under the [MIT License](LICENSE). External services, provider content and datasets retain their own licenses and terms; MIT does not grant redistribution rights to third-party data. The repository name is a working title, not a final consumer brand.
