import { fields, heading, link, quoted, sourceLine, table } from '#site/markdown'
import type { Listing, Search } from '#vinted/catalog'
import type { Item } from '#vinted/item'
import { type Country, MARKETS } from '#vinted/markets'

/** A search's answer: a heading naming the search, a row per listing, and the source; nothing found is a sentence. */
export function searchMarkdown(search: Search, listings: Listing[], read: Date): string {
  const site = siteName(search.country)
  const bounds = priceBounds(search)
  const source = sourceOf(search.country, read)
  if (listings.length === 0) {
    const searched = [`No listings for "${search.query}" on ${site}`, ...bounds].join(', ')
    return [`${searched}.`, source].join('\n\n')
  }
  const order = search.order === 'relevance' ? [] : [search.order.replaceAll('_', ' ')]
  const asked = [`"${search.query}"`, ...bounds, ...order, `${listings.length} of ${search.limit}`]
  const rows = listings.map((listing) => [
    listing.id,
    listing.summary,
    listing.price,
    link(listing.url),
  ])
  return [
    heading(`${site}: ${asked.join(', ')}`),
    table(['ID', 'Summary', 'Price', 'Link'], rows),
    source,
  ].join('\n\n')
}

/** A listing's answer: its values as label lines, then the seller's description, quoted, and the source. */
export function itemMarkdown(item: Item, country: Country, read: Date): string {
  return [
    heading(`${item.title} (${item.id})`),
    fields([
      ['Brand', item.brand],
      ['Price', `${item.price} ${item.currency}`],
      ['Availability', item.availability],
      ['Condition', item.condition],
      ['Link', link(item.url)],
    ]),
    '### Description',
    quoted(item.description),
    sourceOf(country, read),
  ].join('\n\n')
}

/** A market's site by the name people know it by: vinted.lt, vinted.co.uk. */
function siteName(country: Country): string {
  return `vinted.${MARKETS[country].domain}`
}

function sourceOf(country: Country, read: Date): string {
  return sourceLine(`${siteName(country)}, public pages`, read)
}

/** The search's price bounds, in the site's currency, as asked. */
function priceBounds({ country, minPrice, maxPrice }: Search): string[] {
  const { currency } = MARKETS[country]
  if (minPrice !== null && maxPrice !== null) return [`${minPrice} to ${maxPrice} ${currency}`]
  if (minPrice !== null) return [`from ${minPrice} ${currency}`]
  if (maxPrice !== null) return [`up to ${maxPrice} ${currency}`]
  return []
}
