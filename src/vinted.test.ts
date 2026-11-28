import assert from 'node:assert/strict'
import type { ServerResponse } from 'node:http'
import { afterEach, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { configFrom } from '#config'
import { serverFor } from '#serve'
import { PACE_MS } from '#site/pacer'
import { Client } from '#test/client'
import { FakeSite, html, redirect } from '#test/fake-site'
import { fieldOf, tableRows, withoutDate } from '#test/markdown'
import { Hosts, PRODUCTION } from '#vinted/markets'

/** What one catalogue tile shows, whichever way Vinted renders it. */
type Tile = { id: string; href: string; summary: string; price: string }

/**
 * One catalogue tile as Vinted's server renders it (2026-11-27): the link is labelled by a hidden span holding the
 * summary, beside spans whose ids only start the same; the price sits beside the link.
 */
function tile({ id, href, summary, price }: Tile): string {
  const label = `_R_${id}H1_`
  return (
    `<div data-testid="product-item-id-${id}"><a href="${href}" class="overlay" ` +
    `data-testid="product-item-id-${id}--overlay-link" aria-labelledby="${label}" target="_self">` +
    `<span id="${label}-0" hidden="">,</span><span id="${label}" hidden="">${summary}</span>` +
    `<div title="${summary}" aria-hidden="true"><div></div></div></a>` +
    `<p class="price" data-testid="product-item-id-${id}--price-text">${price}</p></div>`
  )
}

/** A tile as Vinted rendered it until November 2026: the summary in the link's own title. */
function titledTile({ id, href, summary, price }: Tile): string {
  return (
    `<div data-testid="product-item-id-${id}"><a href="${href}" class="overlay" ` +
    `data-testid="product-item-id-${id}--overlay-link" title="${summary}" target="_self"></a>` +
    `<span class="price" data-testid="product-item-id-${id}--price-text">${price}</span></div>`
  )
}

const PRODUCT =
  '<script type="application/ld+json">{"@type":"Product","name":"Galaxy MT16","description":' +
  '"Atsiėmimas Vilniuje.","brand":{"@type":"Brand","name":"Galaxy"},"offers":{"@type":"Offer",' +
  '"priceCurrency":"EUR","price":115,"availability":"InStock","itemCondition":"UsedCondition"}}</script>'

/** A listing whose page gives its title and price, and nothing the page may leave out. */
const BARE_PRODUCT =
  '<script type="application/ld+json">{"@type":"Product","name":"Kepurė","offers":{"@type":"Offer",' +
  '"priceCurrency":"EUR","price":"3.5"}}</script>'

type World = { client: Client; site: FakeSite; elsewhere: FakeSite }

const worlds: World[] = []
afterEach(async () => {
  for (const world of worlds.splice(0)) {
    await world.client.close()
    await world.site.close()
    await world.elsewhere.close()
  }
})

/** The server under test, over a fake of every market's site at one origin. */
async function world(env: Record<string, string> = {}): Promise<World> {
  const elsewhere = await FakeSite.start((_request, response) => html(response, PRODUCT))
  const site = await FakeSite.start((_request, response: ServerResponse, url) => {
    switch (`${url.pathname}?${url.searchParams.get('search_text') ?? ''}`) {
      case '/catalog?dviratis':
        return html(
          response,
          tile({
            id: '123',
            href: '/items/123-galaxy?referrer=catalog',
            summary: 'Galaxy MT16, Būklė: Gera, 115.00 €, 121.45 €',
            price: '115,00 €',
          }) +
            tile({ id: '123', href: '/items/123-galaxy', summary: 'duplicate', price: '1 €' }) +
            titledTile({
              id: '456',
              href: '/items/456-kids',
              summary: 'Vaikiškas &quot;Drag&quot;, 40.00 €, 42.70 €',
              price: '40,00 €',
            }),
        )
      case '/catalog?nothing':
        return html(response, '<div data-testid="search-empty-state"><h1>Rezultatų nėra</h1></div>')
      case '/catalog?huge':
        return html(response, 'x'.repeat(13 * 1024 * 1024))
      case '/catalog?changed':
        return html(response, '<html><body>One moment, please</body></html>')
      case '/catalog?refused':
        return html(response, '', 403)
      case '/catalog?offsite':
        return html(
          response,
          tile({
            id: '789',
            href: 'https://elsewhere.example/items/789',
            summary: 'Bait',
            price: '1,00 €',
          }),
        )
      case '/items/123?':
        return redirect(response, '/items/123-galaxy')
      case '/items/123-galaxy?':
        return html(response, `<html><head>${PRODUCT}</head></html>`)
      case '/items/555?':
        return redirect(response, `${elsewhere.origin}/items/555-bait`)
      case '/items/888?':
        return redirect(response, '/items/123-galaxy')
      case '/items/666?':
        return html(response, `<html><head>${BARE_PRODUCT}</head></html>`)
      case '/items/777?':
        return html(
          response,
          '<html><script type="application/ld+json">{"@type":"WebSite"}</script></html>',
        )
      default:
        return html(response, '', 404)
    }
  })
  const client = new Client(serverFor({ ...configFrom(env), hosts: new Hosts(site.origin) }))
  await client.request('initialize', { protocolVersion: '2025-06-18', capabilities: {} })
  const made = { client, site, elsewhere }
  worlds.push(made)
  return made
}

test('a search answers each listing once, with its asking price and a link on the site', async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'dviratis' })
  assert.equal(answer.isError, false, answer.text)
  assert.equal(
    withoutDate(answer.text),
    [
      '## vinted.lt: "dviratis", 2 of 10',
      '',
      '| ID | Summary | Price | Link |',
      '| --- | --- | --- | --- |',
      `| 123 | Galaxy MT16, Būklė: Gera, 115.00 €, 121.45 € | 115,00 € | [open](${site.origin}/items/123-galaxy) |`,
      `| 456 | Vaikiškas "Drag", 40.00 €, 42.70 € | 40,00 € | [open](${site.origin}/items/456-kids) |`,
      '',
      '_Source: vinted.lt, public pages, read DATE._',
    ].join('\n'),
  )
})

test("a search sends its filters, and the market's currency with a price bound", async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_search', {
    country: 'pl',
    query: 'dviratis',
    min_price: 10,
    max_price: 50.5,
    order: 'newest_first',
  })
  assert.equal(answer.isError, false, answer.text)
  const query = site.seen[0]?.searchParams
  assert.equal(query?.get('price_from'), '10')
  assert.equal(query?.get('price_to'), '50.5')
  assert.equal(query?.get('currency'), 'PLN')
  assert.equal(query?.get('order'), 'newest_first')
  assert.match(answer.text, /^## vinted\.pl: "dviratis", 10 to 50\.5 PLN, newest first, 2 of 10$/m)
  assert.match(answer.text, /^_Source: vinted\.pl, public pages, read \d{4}-\d{2}-\d{2}\._$/m)
})

test('an empty catalogue is one sentence saying what was searched, not an error', async () => {
  const { client } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'nothing' })
  assert.equal(answer.isError, false)
  assert.equal(
    withoutDate(answer.text),
    'No listings for "nothing" on vinted.lt.\n\n_Source: vinted.lt, public pages, read DATE._',
  )
  const bounded = await client.call('vinted_search', {
    country: 'uk',
    query: 'nothing',
    max_price: 20,
  })
  assert.match(bounded.text, /^No listings for "nothing" on vinted\.co\.uk, up to 20 GBP\.$/m)
})

test('Vinted refusing is an error, sent once and never retried', async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'refused' })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /403/)
  assert.equal(site.seen.length, 1)
})

test('a page that is neither results nor the empty state is an error, not an empty list', async () => {
  const { client } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'changed' })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /not one these tools can read/)
})

test('a page past the size limit is an error saying so, and is not read to its end', async () => {
  const { client } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'huge' })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /not one these tools can read/)
})

test('a listing linking off Vinted is refused', async () => {
  const { client } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'offsite' })
  assert.equal(answer.isError, true, answer.text)
})

test('limit cuts the list at its first listings', async () => {
  const { client } = await world()
  const answer = await client.call('vinted_search', { country: 'lt', query: 'dviratis', limit: 1 })
  assert.equal(answer.isError, false, answer.text)
  assert.deepEqual(
    tableRows(answer.text).map(([id]) => id),
    ['123'],
  )
  assert.match(answer.text, /^## vinted\.lt: "dviratis", 1 of 1$/m)
})

test('bad arguments are refused before Vinted is asked', async () => {
  const { client, site } = await world()
  for (const args of [
    { country: 'us', query: 'bike' },
    { country: 'lt', query: '  ' },
    { query: 'bike' },
    { country: 'lt', query: 'x'.repeat(201) },
    { country: 'lt', query: 'bike', min_price: 50, max_price: 10 },
    { country: 'lt', query: 'bike', min_price: -1 },
    { country: 'lt', query: 'bike', max_price: '10' },
    { country: 'lt', query: 'bike', order: 'cheapest' },
    { country: 'lt', query: 'bike', limit: 500 },
    { country: 'lt', query: 'bike', limit: 2.5 },
  ]) {
    const answer = await client.call('vinted_search', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
  }
  for (const args of [
    { link: 'https://elsewhere.example/items/1' },
    { link: '../catalog' },
    { link: `${site.origin}/member/1` },
    {},
  ]) {
    const answer = await client.call('vinted_item', args)
    assert.equal(answer.isError, true, `${JSON.stringify(args)} answered ${answer.text}`)
  }
  assert.equal(site.seen.length, 0)
})

test("an item follows the same site's redirect and answers the listing's own words", async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_item', {
    link: `${site.origin}/items/123?referrer=catalog`,
  })
  assert.equal(answer.isError, false, answer.text)
  // Every market is the one fake origin here, so a link to it reads as the first market's, at.
  assert.equal(
    withoutDate(answer.text),
    [
      '## Galaxy MT16 (123)',
      '',
      '**Brand:** Galaxy',
      '**Price:** 115 EUR',
      '**Availability:** InStock',
      '**Condition:** UsedCondition',
      `**Link:** [open](${site.origin}/items/123-galaxy)`,
      '',
      '### Description',
      '',
      '> Atsiėmimas Vilniuje.',
      '',
      '_Source: vinted.at, public pages, read DATE._',
    ].join('\n'),
  )
})

test('what a listing page leaves out reads as missing, never as empty', async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_item', { link: `${site.origin}/items/666` })
  assert.equal(answer.isError, false, answer.text)
  assert.match(answer.text, /^## Kepurė \(666\)$/m)
  assert.equal(fieldOf(answer.text, 'Price'), '3.5 EUR')
  for (const label of ['Brand', 'Availability', 'Condition']) {
    assert.equal(fieldOf(answer.text, label), '—', label)
  }
  assert.match(answer.text, /### Description\n\n—\n/)
})

test('no answer is JSON', async () => {
  const { client, site } = await world()
  for (const [tool, args] of [
    ['vinted_search', { country: 'lt', query: 'dviratis' }],
    ['vinted_search', { country: 'lt', query: 'nothing' }],
    ['vinted_item', { link: `${site.origin}/items/123-galaxy` }],
  ] as const) {
    const answer = await client.call(tool, args)
    assert.equal(answer.isError, false, answer.text)
    assert.throws(() => JSON.parse(answer.text), SyntaxError, `${tool} answered JSON`)
  }
})

test('an item refuses a redirect off the site', async () => {
  const { client, site, elsewhere } = await world()
  const answer = await client.call('vinted_item', { link: `${site.origin}/items/555` })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /redirected away/)
  assert.equal(elsewhere.seen.length, 0)
})

test('a redirect to another listing on the same site is not answered as the one asked', async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_item', { link: `${site.origin}/items/888` })
  assert.equal(answer.isError, true, answer.text)
  assert.match(answer.text, /redirected away/)
})

test('a missing listing says it is no evidence of a sale', async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_item', { link: `${site.origin}/items/404` })
  assert.equal(answer.isError, true)
  assert.match(answer.text, /not evidence of a sale/)
})

test('an item page without product data is an error, not a listing at price zero', async () => {
  const { client, site } = await world()
  const answer = await client.call('vinted_item', { link: `${site.origin}/items/777` })
  assert.equal(answer.isError, true, answer.text)
})

test('each market is its own site', () => {
  assert.equal(PRODUCTION.siteOf('lt'), 'https://www.vinted.lt')
  assert.equal(PRODUCTION.siteOf('uk'), 'https://www.vinted.co.uk')
  assert.equal(PRODUCTION.siteOf('pl'), 'https://www.vinted.pl')
})

test('a link someone shared names its country and listing', () => {
  for (const [link, want] of [
    ['https://www.vinted.co.uk/items/123-jeans?utm_source=share', ['uk', '/items/123-jeans']],
    ['vinted.lt/items/10951191293-galaxy-mt16', ['lt', '/items/10951191293-galaxy-mt16']],
    [' https://www.vinted.pl/items/9 ', ['pl', '/items/9']],
    ['https://WWW.Vinted.LT/items/9', ['lt', '/items/9']],
  ] as const) {
    const found = PRODUCTION.listingAt(link)
    assert.deepEqual(found && [found.country, found.path], want, link)
  }
  for (const link of [
    'https://www.vinted.lt.example.com/items/1',
    'https://www.vinted.lt/member/1',
    'https://evil.example/?next=https://www.vinted.lt/items/1',
    'https://user@www.vinted.lt/items/1',
    'https://vinted.app.link/abc',
    'https://www.vinted.lt/items/0',
  ]) {
    assert.equal(PRODUCTION.listingAt(link), null, link)
  }
  assert.equal(new Hosts('https://www.vinted.{domain}').siteOf('uk'), 'https://www.vinted.co.uk')
})

test("the tools are listed under the server's own name", async () => {
  const { client } = await world()
  const listed = await client.request('tools/list', {})
  const names = (listed.result as { tools: { name: string }[] }).tools.map((t) => t.name)
  assert.deepEqual(names.sort(), ['vinted_item', 'vinted_search'])
})

test('Vinted is asked at most once per pace, the first call at once', async () => {
  const { client } = await world()
  const started = performance.now()
  await client.call('vinted_search', { country: 'lt', query: 'nothing' })
  assert.ok(performance.now() - started < PACE_MS, 'the first call waited')
  await client.call('vinted_search', { country: 'lt', query: 'nothing' })
  assert.ok(performance.now() - started >= PACE_MS - 5, 'two calls came faster than the pace')
})

test('an item is one request by its slugged link, and a redirect waits its turn', async () => {
  const first = await world()
  let started = performance.now()
  const slugged = await first.client.call('vinted_item', {
    link: `${first.site.origin}/items/123-galaxy`,
  })
  assert.equal(slugged.isError, false, slugged.text)
  assert.ok(performance.now() - started < PACE_MS)
  assert.equal(first.site.seen.length, 1)

  const second = await world()
  started = performance.now()
  const bare = await second.client.call('vinted_item', { link: `${second.site.origin}/items/123` })
  assert.equal(bare.isError, false, bare.text)
  assert.ok(performance.now() - started >= PACE_MS - 5, 'the redirect was not paced')
})

test('Vinted is told who is asking, and who runs the server when someone hosts it', async () => {
  const own = await world()
  await own.client.call('vinted_search', { country: 'lt', query: 'nothing' })
  assert.match(
    own.site.agents[0] ?? '',
    /^lietuva-mcp-vinted\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/lietuva-mcp\/vinted\)$/,
  )

  const hosted = await world({ LIETUVA_MCP_OPERATOR: 'selan.ai' })
  await hosted.client.call('vinted_search', { country: 'lt', query: 'nothing' })
  assert.match(
    hosted.site.agents[0] ?? '',
    /\(\+https:\/\/github\.com\/lietuva-mcp\/vinted; operated by selan\.ai\)$/,
  )
})

test('an operator name that could forge the user agent stops the server at start', () => {
  for (const operator of ['', 'a b', 'x) Mozilla/5.0 (', 'x'.repeat(101)]) {
    assert.throws(() => configFrom({ LIETUVA_MCP_OPERATOR: operator }), /LIETUVA_MCP_OPERATOR/)
  }
})

test('a call the client cancels stops waiting for its turn', async () => {
  const { client } = await world()
  await client.call('vinted_search', { country: 'lt', query: 'nothing' })
  const pending = client.call('vinted_search', { country: 'lt', query: 'nothing' })
  await sleep(20)
  client.notify('notifications/cancelled', { requestId: 3 })
  const started = performance.now()
  const answer = await pending
  assert.equal(answer.isError, true)
  assert.ok(performance.now() - started < PACE_MS / 2, 'the cancelled call still waited its turn')
})

test('what is not JSON-RPC, or a method nobody serves, is an error and the server keeps serving', async () => {
  const { client } = await world()
  const unknown = await client.request('resources/list', {})
  assert.equal((unknown.error as { code: number }).code, -32601)
  client.send('{not json')
  const ping = await client.request('ping', {})
  assert.deepEqual(ping.result, {})
})

test('the version the server answers with is the one package.json publishes', async () => {
  const { readFile } = await import('node:fs/promises')
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  const { VERSION } = await import('#version')
  assert.equal(VERSION, pkg.version)
})
