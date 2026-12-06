import tailwindcss from "@tailwindcss/vite"
import { defineConfig, envField, fontProviders } from "astro/config"
import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import { defaultLang, languages } from "./src/i18n/ui.ts"

const site = "https://news.mickschroeder.com"

// https://astro.build/config
export default defineConfig({
  site,
  trailingSlash: "always",
  prefetch: { prefetchAll: true },
  // English only for now; other languages get a /{lang}/ prefix.
  i18n: {
    defaultLocale: defaultLang,
    locales: Object.keys(languages),
    routing: { prefixDefaultLocale: false },
  },
  // Downloaded from Fontsource at build time and served from this site.
  fonts: [
    {
      name: "Inter Tight",
      cssVariable: "--font-inter-tight",
      provider: fontProviders.fontsource(),
      weights: ["400 800"],
      styles: ["normal"],
      fallbacks: ["Arial", "sans-serif"],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [
    react(),
    // Redirect pages are noindex.
    sitemap({
      filter: (page) => !page.endsWith("/redirect/"),
      customPages: [`${site}/llms.txt`],
    }),
  ],
  env: {
    schema: {
      ADSENSE_CLIENT_ID: envField.string({
        context: "server",
        access: "public",
        optional: true,
      }),
    },
  },
})
