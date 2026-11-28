import { ArgumentError } from '#errors/argument-error'
import { ORDERS, type Order, type Search } from '#vinted/catalog'
import { COUNTRIES, isCountry } from '#vinted/markets'

export const DEFAULT_LISTINGS = 10
export const MAX_LISTINGS = 20
export const MAX_QUERY = 200
export const MAX_PRICE = 1_000_000_000

/**
 * A vinted_search call's arguments, checked against what the tool lists: a client does not hold a call to the schema,
 * and a country nobody lists would otherwise ask a site nobody named.
 */
export function searchFrom(args: Record<string, unknown>): Search {
  const { country, order } = args
  if (!isCountry(country)) {
    throw new ArgumentError(`country must be one of ${COUNTRIES.join(', ')}`)
  }
  const query = typeof args.query === 'string' ? args.query.trim() : ''
  if (query === '' || [...query].length > MAX_QUERY) {
    throw new ArgumentError(`query must be 1 to ${MAX_QUERY} characters`)
  }
  const minPrice = price('min_price', args.min_price)
  const maxPrice = price('max_price', args.max_price)
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    throw new ArgumentError('min_price must not exceed max_price')
  }
  if (order !== undefined && !isOrder(order)) {
    throw new ArgumentError(`order must be one of ${ORDERS.join(', ')}`)
  }
  const limit = args.limit ?? DEFAULT_LISTINGS
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > MAX_LISTINGS) {
    throw new ArgumentError(`limit must be a whole number from 1 to ${MAX_LISTINGS}`)
  }
  return { country, query, order: order ?? 'relevance', minPrice, maxPrice, limit }
}

/** A price bound to the cent, or null where it is left out. */
function price(name: string, value: unknown): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_PRICE) {
    throw new ArgumentError(`${name} must be a number from 0 to ${MAX_PRICE}`)
  }
  return Math.round(value * 100) / 100
}

function isOrder(value: unknown): value is Order {
  return ORDERS.some((o) => o === value)
}
