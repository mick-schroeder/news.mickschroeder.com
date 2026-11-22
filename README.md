# [🔀 News Shuffle](https://news.mickschroeder.com)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Content: CC BY-NC 4.0](https://img.shields.io/badge/Content-CC%20BY--NC%204.0-blue.svg)](CONTENT_LICENSE.md)

Shuffle to a random news source. Pick topics, regions and tiers, then open the
queued source or ask for a new pick. Save the shuffle bookmark to shuffle with
your filters from anywhere.

Built with [Astro](https://astro.build/), [React](https://react.dev/),
[Tailwind CSS](https://tailwindcss.com/) and [shadcn/ui](https://ui.shadcn.com).
The site is fully static.

## Develop

Requires Node (see `.nvmrc`) and pnpm.

```sh
pnpm install
pnpm fetch-favicons   # optional: cache source icons in public/favicons/
pnpm dev
```

| Script                | Does                                                  |
| --------------------- | ----------------------------------------------------- |
| `pnpm dev`            | Dev server on http://localhost:4321                   |
| `pnpm check`          | Formatting, lint, type check and tests (CI runs this) |
| `pnpm format`         | Format everything with Prettier                       |
| `pnpm build`          | Static build into `dist/`                             |
| `pnpm preview`        | Serve the build                                       |
| `pnpm fetch-favicons` | Download missing or stale favicons                    |

Copy `.env.example` to `.env` to set analytics and ads. They're off by default
and only load in production builds on the live domain.

## Data

Sources and tags come from
[popular-news-sites](https://github.com/mick-schroeder/popular-news-sites)
at build time (`data.news.mickschroeder.com`). The data is validated in
`src/lib/data.ts`; if it can't be fetched or doesn't validate, the build fails.

| Term   | Meaning                                     | Example               |
| ------ | ------------------------------------------- | --------------------- |
| Source | A news website the shuffle can open         | nytimes.com           |
| Tag    | A label on a source, of one kind below      |                       |
| Topic  | Tag kind: what a source covers              | news, politics        |
| Region | Tag kind: where a source is based; optional | british, american     |
| Feed   | Tag kind: a feed that listed the source     | Newzit, Drudge Report |
| Tier   | A source's rank, S (best) to F              | B                     |

Topic, region and feed are the facets: each is a tag `kind`, a filter key and a
UI label (`kind.{id}` in `src/i18n/ui.ts`), with no mapping between them.

To build against a local run of the data repo, serve its `out/` folder and set
`DATA_URL=http://localhost:4400`.

## Project layout

```
src/
  pages/               Pages and MDX prose (about, privacy, terms)
  layouts/             Page shell: head, masthead, footer
  components/          Astro and React components
    ui/                shadcn/ui components
  i18n/
    ui.ts              Languages and all UI text
    utils.ts           getTranslations(), plurals and slots
  hooks/               React hooks
  lib/                 Data loading, shuffling, JSON-LD
  consts.ts            Owner and external links
design/                Sources for the social share images
tests/                 Unit tests (node --test)
```

## Conventions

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

News Shuffle™ is a trademark of Mick Schroeder, LLC. Logos, trademarks and
certain media assets may be excluded and remain All Rights Reserved unless
explicitly licensed.
