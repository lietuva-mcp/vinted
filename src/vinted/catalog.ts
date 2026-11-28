import { UnreadableError } from '#errors/unreadable-error'
import { unescaped } from '#site/html'
import { type Country, ITEM_PATH, MARKETS } from '#vinted/markets'

/** One catalogue tile, in the site's own words. */
export type Listing = {
  id: string
  /**
   * The tile's description: title, brand, condition and size, then the asking price and the price with buyer
   * protection. Its labels are the site's language, so it is passed on as written rather than taken apart.
   */
  summary: string
  price: string
  url: string
}

/** The catalogue's own sort names; relevance is its default. */
export const ORDERS = [
  'relevance',
  'newest_first',
  'price_low_to_high',
  'price_high_to_low',
] as const
export type Order = (typeof ORDERS)[number]

/** A vinted_search call, its arguments believed. */
export type Search = {
  country: Country
  query: string
  order: Order
  minPrice: number | null
  maxPrice: number | null
  limit: number
}

const TILE_LINK = /<a [^>]*data-testid="product-item-id-(\d+)--overlay-link"[^>]*>/g
const HREF = /\shref="([^"]*)"/
const TITLE = /\stitle="([^"]*)"/
const LABELLED_BY = /\saria-labelledby="([^"]*)"/
const TILE_PRICE = /data-testid="product-item-id-(\d+)--price-text">([^<]*)</g

/** The catalogue's own "no results": only it proves a search found nothing. */
const EMPTY_STATE = 'data-testid="search-empty-state"'

/** The site's catalogue page for search. A price bound is in the site's currency, which is named with it. */
export function catalogueUrl(origin: URL, search: Search): URL {
  const url = new URL('/catalog', origin)
  url.searchParams.set('search_text', search.query)
  url.searchParams.set('order', search.order)
  if (search.minPrice !== null) url.searchParams.set('price_from', String(search.minPrice))
  if (search.maxPrice !== null) url.searchParams.set('price_to', String(search.maxPrice))
  if (search.minPrice !== null || search.maxPrice !== null) {
    url.searchParams.set('currency', MARKETS[search.country].currency)
  }
  return url
}

/** The first limit tiles of a catalogue page, each once, in the page's order. */
export function readCatalogue(page: string, site: URL, limit: number): Listing[] {
  if (page.includes(EMPTY_STATE)) return []
  const prices = pricesById(page)
  const listings: Listing[] = []
  const seen = new Set<string>()
  for (const [tag, id] of page.matchAll(TILE_LINK)) {
    if (id === undefined || seen.has(id)) continue
    seen.add(id)
    const url = itemLink(attribute(HREF, tag), id, site)
    const summary = attribute(TITLE, tag) || labelled(page, attribute(LABELLED_BY, tag))
    const price = prices.get(id) ?? ''
    if (url === null || summary === '' || price === '') throw new UnreadableError()
    listings.push({ id, summary, price, url })
    if (listings.length === limit) break
  }
  if (listings.length === 0) throw new UnreadableError()
  return listings
}

/** Each tile's price by its id, the first one given for it. */
function pricesById(page: string): Map<string, string> {
  const prices = new Map<string, string>()
  for (const [, id, price] of page.matchAll(TILE_PRICE)) {
    if (id !== undefined && !prices.has(id)) prices.set(id, unescaped(price ?? '').trim())
  }
  return prices
}

function attribute(pattern: RegExp, tag: string): string {
  return unescaped(pattern.exec(tag)?.[1] ?? '').trim()
}

/**
 * The text of the elements ids names, as a link's aria-labelledby does: since November 2026 a tile's summary is in a
 * hidden span the link names this way, no longer in its title.
 */
function labelled(page: string, ids: string): string {
  return ids
    .split(/\s+/)
    .filter((id) => id !== '')
    .map((id) => {
      const at = page.indexOf(` id="${id}"`)
      const open = at < 0 ? -1 : page.indexOf('>', at)
      const close = open < 0 ? -1 : page.indexOf('<', open)
      return close < 0 ? '' : unescaped(page.slice(open + 1, close)).trim()
    })
    .join(' ')
    .trim()
}

/**
 * The tile's item page on the site, without the catalogue's tracking, or null for a link anywhere else: a page that
 * links off the site would otherwise have its link answered as a Vinted listing.
 */
function itemLink(href: string, id: string, site: URL): string | null {
  let link: URL
  try {
    link = new URL(href, site)
  } catch {
    return null
  }
  if (link.origin !== site.origin || ITEM_PATH.exec(link.pathname)?.[1] !== id) return null
  return `${site.origin}${link.pathname}`
}
