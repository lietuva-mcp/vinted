import { RedirectedError } from '#errors/redirected-error'
import { UnreadableError } from '#errors/unreadable-error'
import { isRecord } from '#mcp/server'
import { ITEM_PATH } from '#vinted/markets'

/**
 * One listing's page, as its schema.org Product says it. Description is the seller's own text, and the only place a
 * listing says where it is.
 */
export type Item = {
  id: string
  url: string
  title: string
  description: string
  brand: string
  price: string
  currency: string
  availability: string
  condition: string
}

const PRODUCT_SCRIPT = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g

/**
 * The Product on the page read from at, which must still be listing id: a page with none is an error, never a
 * listing at price zero.
 */
export function readItem(page: string, id: string, at: URL): Item {
  if (ITEM_PATH.exec(at.pathname)?.[1] !== id) throw new RedirectedError()
  for (const [, script] of page.matchAll(PRODUCT_SCRIPT)) {
    const product = parsed(script ?? '')
    if (product === null || product['@type'] !== 'Product') continue
    const offers = isRecord(product.offers) ? product.offers : {}
    const title = text(product.name).trim()
    const price = amount(offers.price)
    const currency = text(offers.priceCurrency)
    if (title === '' || price === '' || currency === '') continue
    return {
      id,
      url: `${at.origin}${at.pathname}`,
      title,
      description: text(product.description),
      brand: text(isRecord(product.brand) ? product.brand.name : ''),
      price,
      currency,
      availability: text(offers.availability),
      condition: text(offers.itemCondition),
    }
  }
  throw new UnreadableError()
}

function parsed(script: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(script)
    return isRecord(value) ? value : null
  } catch {
    return null
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** A price as the page wrote it, a number or a numeric string, or "" for anything else. */
function amount(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) return value.trim()
  return ''
}
