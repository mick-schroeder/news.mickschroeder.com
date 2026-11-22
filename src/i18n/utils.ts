import { defaultLang, languages, ui, type Lang, type UiKey } from "./ui"

export { defaultLang, languages, type Lang, type UiKey } from "./ui"

type Vars = Record<string, string | number>

type PluralBase<K> = K extends `${infer Base}.other` ? Base : never
/** Keys with plural forms, like "count.sources". */
export type PluralKey = PluralBase<UiKey>

const placeholder = /\{(\w+)\}/g

/** A supported language for a locale like Astro.currentLocale. */
export const toLang = (locale?: string): Lang =>
  locale && locale in languages ? (locale as Lang) : defaultLang

/**
 * Astro's i18n recipe (its useTranslations): t(key, vars) in one language.
 * Named get* so react-hooks lint doesn't treat it as a hook.
 */
export function getTranslations(locale?: string) {
  const lang = toLang(locale)
  const strings = { ...ui[defaultLang], ...ui[lang] } as Record<UiKey, string>
  const site = strings["site.title"]
  const rules = new Intl.PluralRules(lang)

  const t = (key: UiKey, vars: Vars = {}) =>
    strings[key].replace(placeholder, (match, name: string) =>
      name === "site" ? site : name in vars ? String(vars[name]) : match
    )

  /** The plural form of base for n, with {count} filled. */
  const count = (base: PluralKey, n: number, vars: Vars = {}) => {
    const key = `${base}.${rules.select(n)}`
    return t(key in strings ? (key as UiKey) : `${base}.other`, {
      count: n,
      ...vars,
    })
  }

  return Object.assign(t, { count, lang })
}

/** Splits text at its {slots}; odd items are slot names, for markup inside a string. */
export const slots = (text: string) => text.split(/\{(\w+)\}/)
