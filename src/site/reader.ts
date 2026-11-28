import { NotFoundError } from '#errors/not-found-error'
import { RedirectedError } from '#errors/redirected-error'
import { RefusedError } from '#errors/refused-error'
import { UnreachableError } from '#errors/unreachable-error'
import { UnreadableError } from '#errors/unreadable-error'
import { messageOf } from '#mcp/server'
import { PACE_MS, Pacer } from '#site/pacer'

/** Past a listing page's size (about 4 MB), so a page cannot fill this process's memory. */
const PAGE_LIMIT = 12 * 1024 * 1024
const MAX_REDIRECTS = 3
const TIMEOUT_MS = 20_000

export type Page = { at: URL; text: string }

/**
 * Reads the site's pages as an anonymous visitor, paced: no cookie is kept, so no call carries another's, and a
 * redirect is followed only within the origin asked, in its own turn.
 */
export class Reader {
  private readonly pacer = new Pacer(PACE_MS)
  private readonly userAgent: string

  constructor(userAgent: string) {
    this.userAgent = userAgent
  }

  /** The page at target and the address it was finally read from. */
  async get(target: URL, signal: AbortSignal): Promise<Page> {
    let at = target
    for (let redirects = 0; ; redirects++) {
      await this.pacer.wait(signal)
      const response = await this.fetch(at, signal)
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel()
        const next = redirected(response.headers.get('location'), at)
        if (next === null || next.origin !== target.origin || redirects === MAX_REDIRECTS) {
          throw new RedirectedError()
        }
        at = next
        continue
      }
      if (response.status !== 200) {
        await response.body?.cancel()
        throw response.status === 404 ? new NotFoundError() : new RefusedError(response.status)
      }
      return { at, text: await limited(response) }
    }
  }

  private async fetch(at: URL, signal: AbortSignal): Promise<Response> {
    try {
      return await fetch(at, {
        headers: { 'user-agent': this.userAgent, accept: 'text/html' },
        redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      })
    } catch (error) {
      if (signal.aborted) throw error
      const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error
      throw new UnreachableError(messageOf(cause))
    }
  }
}

function redirected(location: string | null, from: URL): URL | null {
  if (location === null) return null
  try {
    return new URL(location, from)
  } catch {
    return null
  }
}

async function limited(response: Response): Promise<string> {
  const chunks: Uint8Array[] = []
  let size = 0
  if (response.body === null) return ''
  for await (const chunk of response.body) {
    size += chunk.byteLength
    // Leaving the loop cancels the stream; a cancel() of our own here throws, the stream being locked to the loop.
    if (size > PAGE_LIMIT) throw new UnreadableError()
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}
