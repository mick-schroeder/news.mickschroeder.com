# News Shuffle

Astro + shadcn site with a nightly data pipeline. See README.md for layout and commands. Same stack and deployment as movies.mickschroeder.com; keep the two consistent.

- pnpm only. Run `pnpm check` before calling work done.
- Check changes in the browser against `pnpm dev`, which picks up edits as you save. `pnpm preview` serves the last `pnpm build`; use it only to check the built site.
- Keep it simple: stock Astro and shadcn features over custom code; React islands only for interactivity.
- Use established UI patterns: shadcn components and blocks, lucide icons, the way they're typically used. If no standard pattern fits, ask first. The look is the one every Mick Schroeder site shares: black page, big Helvetica headings, green only for small accents.
- Add shadcn components with `pnpm dlx shadcn@latest add`; don't edit `src/components/ui/` by hand.
- Use the `astro-docs` and `shadcn` MCP servers to check current APIs instead of guessing.
- UI text lives in `src/i18n/ui.ts`, never in components.
- `src/components/site/` holds pieces shared with the other sites (copied as-is from movies.mickschroeder.com); keep them site-agnostic and in step with movies.
- `sources.json`, `tags.json` and `tiers.json` are a public contract (`pipeline/lib/types.ts`, read by `src/content.config.ts`); change them only with the site.
- `pipeline/data/` is the pipeline's working data, committed nightly by the publish workflow. Don't commit changes a local `pnpm build:data` made to it unless that's the point.
- `pipeline/` and `test/` run under Node type stripping: erasable TypeScript only, imports end in `.ts`.
