/** Vinted's sites by country code: each one's domain, and the currency its prices and price filters are in. */
export const MARKETS = {
  at: { domain: 'at', currency: 'EUR' },
  be: { domain: 'be', currency: 'EUR' },
  cz: { domain: 'cz', currency: 'CZK' },
  de: { domain: 'de', currency: 'EUR' },
  dk: { domain: 'dk', currency: 'DKK' },
  ee: { domain: 'ee', currency: 'EUR' },
  es: { domain: 'es', currency: 'EUR' },
  fi: { domain: 'fi', currency: 'EUR' },
  fr: { domain: 'fr', currency: 'EUR' },
  gr: { domain: 'gr', currency: 'EUR' },
  hr: { domain: 'hr', currency: 'EUR' },
  hu: { domain: 'hu', currency: 'HUF' },
  ie: { domain: 'ie', currency: 'EUR' },
  it: { domain: 'it', currency: 'EUR' },
  lt: { domain: 'lt', currency: 'EUR' },
  lu: { domain: 'lu', currency: 'EUR' },
  lv: { domain: 'lv', currency: 'EUR' },
  nl: { domain: 'nl', currency: 'EUR' },
  pl: { domain: 'pl', currency: 'PLN' },
  pt: { domain: 'pt', currency: 'EUR' },
  ro: { domain: 'ro', currency: 'RON' },
  se: { domain: 'se', currency: 'SEK' },
  si: { domain: 'si', currency: 'EUR' },
  sk: { domain: 'sk', currency: 'EUR' },
  uk: { domain: 'co.uk', currency: 'GBP' },
} as const

export type Country = keyof typeof MARKETS

export const COUNTRIES = (Object.keys(MARKETS) as Country[]).sort()

export function isCountry(value: unknown): value is Country {
  return typeof value === 'string' && Object.hasOwn(MARKETS, value)
}

/** A listing's page: its id, then an optional slug. */
export const ITEM_PATH = /^\/items\/([1-9]\d{0,15})(?:-[^/]*)?$/

export type ListingAddress = { country: Country; path: string }

/** Where each market's site answers: a template with {domain} standing for the market's own, or one test origin. */
export class Hosts {
  private readonly site: string

  constructor(site: string) {
    this.site = site
  }

  siteOf(country: Country): string {
    return this.site.replaceAll('{domain}', MARKETS[country].domain)
  }

  originOf(country: Country): URL {
    return new URL(this.siteOf(country))
  }

  /**
   * The country and page path of a listing as someone copied it: with or without its scheme or www, its slug kept and
   * its tracking dropped. Its host must be a market's site exactly, so a lookalike domain is no listing.
   */
  listingAt(link: string): ListingAddress | null {
    const trimmed = link.trim()
    let parsed: URL
    try {
      parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`)
    } catch {
      return null
    }
    if (parsed.username !== '' || parsed.password !== '' || !ITEM_PATH.test(parsed.pathname)) {
      return null
    }
    const country = COUNTRIES.find((c) => {
      const site = this.originOf(c).host
      return parsed.host === site || `www.${parsed.host}` === site
    })
    return country === undefined ? null : { country, path: parsed.pathname }
  }
}

/** Vinted's own sites. */
export const PRODUCTION = new Hosts('https://www.vinted.{domain}')
