# [🔀 News Shuffle](https://news.mickschroeder.com)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Content: CC BY-NC 4.0](https://img.shields.io/badge/Content-CC%20BY--NC%204.0-blue.svg)](CONTENT_LICENSE.md)

Shuffle to a random news source. Pick topics, regions and tiers, then open the
queued source or ask for a new pick. Save the shuffle bookmark to shuffle with
your filters from anywhere.

The source list is rebuilt every night from the sites news feeds like Newzit and
Drudge link to. An AI editor judges each new source and gives it a tier, a short
description and tags.

## Usage

```
https://news.mickschroeder.com/sources.json
```

- Updated nightly. Poll at most once a day.

## Files

| File                                                        | Contents                                    |
| ----------------------------------------------------------- | ------------------------------------------- |
| [sources.json](https://news.mickschroeder.com/sources.json) | Every source, best tier first               |
| [tags.json](https://news.mickschroeder.com/tags.json)       | The tags some source uses, in display order |
| [tiers.json](https://news.mickschroeder.com/tiers.json)     | The tiers, best first                       |

Each source has an `id`, `title`, `url`, `description`, `tier`, `tags`, `icon`
(a 64px favicon URL) and `similar` (up to 6 ids of sources sharing a topic, best
match first).

Tiers have an `id` (`S`, `A`, `B`, `C`, `D`, `E` or `F`), an `order`, a `title`
and a `description`. `E` means the AI editor didn't know the source well enough to
rank it.

Tags have an `id`, `order`, `title`, `kind`, `icon` ([Lucide](https://lucide.dev/icons/)
name) and `description`; feed tags also have the feed's `url`, topic tags a
`color` ([Tailwind](https://tailwindcss.com/docs/colors) colour name) and country
regions a `country` (ISO 3166-1 alpha-2 code).

| Term   | Meaning                                     | Example               |
| ------ | ------------------------------------------- | --------------------- |
| Source | A news website the shuffle can open         | nytimes.com           |
| Tag    | A label on a source, of one kind below      |                       |
| Topic  | Tag kind: what a source covers              | news, politics        |
| Region | Tag kind: where a source is based; optional | british, american     |
| Feed   | Tag kind: a feed that listed the source     | Newzit, Drudge Report |
| Tier   | A source's rank, S (best) to F              | B                     |

Topic, region and feed are the facets: each is a tag `kind`, a filter key and a
UI label (`kind.{id}` in `src/i18n/ui.ts`), with no mapping between them. Language
(`gaeilge`) and sponsor (hand-applied) tags exist too.

All four formats are the contract; change them only with the site.

## How it works

The repo is one Astro + shadcn site with the data pipeline as a build step:

```
pipeline/   nightly data: news feeds + AI editor -> public/sources*.json, tags.json, tiers.json
  data/     the pipeline's own data, in git (see below)
  prompts/  the AI editor's instructions
src/        the site (Astro pages, React islands, shadcn components)
public/     static files copied as-is (llms.txt, robots.txt, and the latest data once built)
test/       unit tests (node --test)
```

1. `pnpm build:data` ([`pipeline/build.ts`](pipeline/build.ts)) does the work:
   - Gather - Reads every feed in [`pipeline/lib/feeds/`](pipeline/lib/feeds/):
     [Newzit](https://www.newzit.com/), [The Brutalist Report](https://brutalist.report/),
     [Techmeme](https://www.techmeme.com/), [Memeorandum](https://www.memeorandum.com/),
     [Mediagazer](https://mediagazer.com/), the [Drudge Report](https://www.drudgereport.com/)
     and [news-homepages](https://github.com/palewire/news-homepages), and matches
     each link to a stored source.
   - Retire - A source no feed has listed for 90 days is retired (at most 20 a night).
   - Judge - The AI editor ([`pipeline/prompts/judge-sources.md`](pipeline/prompts/judge-sources.md))
     includes or rejects each new site, spots duplicates, and gives a tier,
     description and tags.
   - Write - Checks every source against the site's schema, then writes
     `sources.json`, `tags.json` and `tiers.json` to `public/`, and saves
     `pipeline/data/`. If tonight's list has lost more than 10% of last night's,
     nothing is written and the live site keeps last night's files.
2. `pnpm build` builds the site into `dist/`. Without the files in `public/`
   (local dev, CI) it uses the live ones instead.
3. The `publish` GitHub Actions workflow runs both nightly and on every push to
   `main`, deploys `dist/` to Cloudflare, and commits the changes to
   `pipeline/data/` (git history keeps every night's list). A failed feed or AI batch doesn't stop the night: the list is
   published anyway and the workflow then fails, so GitHub sends an email.
4. `pnpm refresh:data` ([`pipeline/refresh.ts`](pipeline/refresh.ts)) re-judges every
   stored source's tier, description and tags (ids, titles and URLs stay). Run it by
   hand, then review `pipeline/out/refresh-report.json` and the diff before committing.

### Pipeline data

`pipeline/data/` is kept in git and may be edited by hand:

| File                | Contents                                                                       |
| ------------------- | ------------------------------------------------------------------------------ |
| `sources.json`      | Every listed source; the nightly build adds and retires sources                |
| `retired.json`      | Sources no feed has listed for 90 days; restored if a feed lists one again     |
| `seed.json`         | Sources added by hand; never rejected or retired, and override stored fields   |
| `rejected-urls.txt` | Sites the editor rejected, with why; delete a line to have a site judged again |
| `ignore-urls.txt`   | Schemes, hosts and paths that are never sources                                |
| `tags.json`         | Every tag; only those some source uses are published                           |
| `tiers.json`        | The tiers, best first                                                          |

Ids are made from a source's address once and become page URLs
(`/sources/{id}/`), so they never change on their own.

## Deploy

The site is static files on [Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/)
(free plan), set up in [`wrangler.jsonc`](wrangler.jsonc) and deployed by the
`publish` workflow with `wrangler deploy`. One-time setup:

1. `mickschroeder.com`'s DNS is on Cloudflare. Remove `news.mickschroeder.com` from
   the old Amplify app and delete its `news` DNS records on Cloudflare, or the first
   deploy can't attach the custom domain.
2. Create an API token from the **Edit Cloudflare Workers** template.
3. In the GitHub repo under **Settings → Secrets and variables → Actions**, add:

   | Kind                | Name                    | Value                             |
   | ------------------- | ----------------------- | --------------------------------- |
   | Secret              | `CLOUDFLARE_API_TOKEN`  | the token from step 2             |
   | Secret              | `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account id        |
   | Secret              | `ANTHROPIC_API_KEY`     | your Anthropic API key            |
   | Variable (optional) | `ANTHROPIC_MODEL`       | defaults to `claude-sonnet-5-5`   |
   | Variable (optional) | `GA4_MEASUREMENT_ID`    | Google Analytics, production only |
   | Variable (optional) | `ADSENSE_CLIENT_ID`     | AdSense, production only          |

4. Run the **publish** workflow from the Actions tab. The first deploy creates the
   Worker and attaches `news.mickschroeder.com`. Check
   `https://news.mickschroeder.com/sources.json`.

Response headers (security, caching, CORS for the JSON) are in
[`public/_headers`](public/_headers). The free plan allows 20,000 files per
deployment. To try the built site locally on Cloudflare's runtime:
`pnpm build && pnpm exec wrangler dev`.

### Moving off AWS (once)

`news.mickschroeder.com` was on AWS Amplify, with its data at
`data.news.mickschroeder.com` (S3 + CloudFront). After the first deploy above:

- In `src/content.config.ts`, point the fallback at this site (`SITE_URL`) instead
  of `data.news.mickschroeder.com`.
- Delete the Amplify app, and the `data.news` CloudFront distribution, the
  `popular-news-sites` S3 bucket, its certificate and Route 53 records, and the
  IAM user whose access key the old data repo used.
- Archive the `data.news.mickschroeder.com` GitHub repo.

## Develop

Requires Node.js 24 and pnpm (`corepack enable`).

```bash
pnpm install
```

```bash
pnpm dev
```

`pnpm dev` and `pnpm build` need no keys. To build tonight's data, create a `.env`
file (see `.env.example`):

```
ANTHROPIC_API_KEY=
```

```bash
pnpm build:data
```

This changes `pipeline/data/`; discard those changes unless you mean to keep them.

Before committing:

```bash
pnpm check
```

It runs Prettier, ESLint, `astro check` and the tests. The tests that fetch the live
feeds run only with `TEST_LIVE_FEEDS=1`:

```bash
TEST_LIVE_FEEDS=1 node --test test/feeds.test.ts
```

Analytics and ads (`GA4_MEASUREMENT_ID`, `ADSENSE_CLIENT_ID`) are off by default
and only load in production builds on the live domain.

### Stack

The same as [movies.mickschroeder.com](https://github.com/mick-schroeder/movies.mickschroeder.com):

- [Astro](https://astro.build) static output, React islands only where something is interactive
- [shadcn/ui](https://ui.shadcn.com) on Base UI, Lucide icons
- TypeScript everywhere; Node runs `pipeline/` and `test/` directly (type stripping)
- Cloudflare Workers static assets, deployed by GitHub Actions nightly and on push
- `.mcp.json` adds the Astro Docs and shadcn MCP servers for AI coding agents

Add shadcn components with `pnpm dlx shadcn@latest add <name>`.

### Settings

Retirement, batch size and feed minimums are constants in `pipeline/config.ts`;
edit them there. The model can be changed without a code change by setting
`ANTHROPIC_MODEL` in `.env` or as a GitHub Actions variable (default
`claude-sonnet-5-5`).

### Conventions

- **Text** lives in `src/i18n/ui.ts`, never in components. Keys are grouped by
  area (`nav.home`, `shuffle.reset`); `{site}` fills in the site name.
- **Astro components** call `getTranslations(Astro.currentLocale)` and use
  `t("key", { vars })`. React islands call `getTranslations(defaultLang)`.
- **Plurals** are `key.one` / `key.other` (Intl.PluralRules categories), read
  with `t.count("count.sources", n)`.
- **Markup inside a sentence** goes in a `{slot}`: split the string with
  `slots()` and render odd items as the element.
- **UI** uses the shadcn components in `src/components/ui` and their variants.
  Use Tailwind utilities for layout and keep theme tokens in
  `src/styles/global.css`.

### Adding a language

1. Add it to `languages` in `src/i18n/ui.ts` and give it strings in `ui`.
   Missing keys fall back to English.
2. Add `src/pages/[lang]/` routes for it (Astro i18n prefixes every language but
   English) and pass the locale to React islands as a prop.
3. Translate the MDX prose pages under the same prefix.

## License

- Code: [MIT](LICENSE)
- Content (non-code): [CC BY-NC 4.0](CONTENT_LICENSE.md)
- Data (`sources.json`, `tags.json` and `tiers.json`, including the AI-written
  descriptions): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The data pipeline started as a fork of [popular-movies](https://github.com/sjlu/popular-movies)
by Steven Lu.

News Shuffle™ is a trademark of Mick Schroeder, LLC. Logos, trademarks and
certain media assets may be excluded and remain All Rights Reserved unless
explicitly licensed.
