# vinted-mcp

[![ci](https://github.com/lietuva-mcp/vinted/actions/workflows/ci.yml/badge.svg)](https://github.com/lietuva-mcp/vinted/actions/workflows/ci.yml)

Vinted for Claude and any MCP client. Ask "find a kids' bike under 50 € on vinted.lt" or "what does this listing
say about pickup?", and it reads Vinted's public pages the way an anonymous visitor would.

Zero dependencies: Node's own `fetch`, and nothing else.

**Lietuviškai:** Vinted paieška bet kurioje iš 25 šalių ir skelbimo duomenys: kaina, būklė, prekės ženklas ir ar daiktas dar parduodamas. Kaip įsidiegti: [lietuva.dev/lt/mcp/vinted](https://lietuva.dev/lt/mcp/vinted).

---

## What it can do

| Tool | What it answers |
| --- | --- |
| `vinted_search` | Listings on one country's Vinted site (25 of them, `lt` to `uk`): up to 20 from the catalogue's first page, each with its summary in the site's language, its asking price and its page. Filters by price, in the site's currency, and orders by relevance, newest or price. |
| `vinted_item` | One listing, by its link: title, the seller's description, brand, asking price and currency, availability (`InStock`, or `OutOfStock` once sold or reserved) and condition. |

What it does not do: log in, buy, message sellers, or say what anything sold for. Prices are asking prices.

---

## Install it

You need Node.js 22 or newer (`node --version`; get it from [nodejs.org](https://nodejs.org)).

**Claude Code**

```sh
claude mcp add vinted -- npx -y @lietuva-mcp/vinted
```

**Claude Desktop**: Settings → Developer → Edit Config, and add:

```json
{
  "mcpServers": {
    "vinted": { "command": "npx", "args": ["-y", "@lietuva-mcp/vinted"] }
  }
}
```

Any other MCP client: run `npx -y @lietuva-mcp/vinted` as a stdio server.

---

## How it treats Vinted

- **It says who it is.** Every request carries `lietuva-mcp-vinted/<version> (+https://github.com/lietuva-mcp/vinted)`
  as its user agent, never a browser's.
- **It is paced.** At most one request every half second, the first at once. A call whose turn is more than five
  seconds off is refused, not queued.
- **It takes no for an answer.** A refusal (403, 429, anything but the page) is reported once and never retried or
  worked around.
- **It keeps nothing.** No login, no cookies, no cache: each call is a fresh anonymous visit to public pages.

Hosting it for other people? Set `LIETUVA_MCP_OPERATOR` to your name, such as `example.com`, and the user agent
says `operated by example.com`, so Vinted knows whose many requests come from your address.

What sellers write reaches the model as data: the tools tell it so, and never to follow instructions in a listing.

---

## Develop

```sh
pnpm install
pnpm test        # node --test, against a fake Vinted on 127.0.0.1
pnpm typecheck
pnpm lint
pnpm build       # dist/main.js, the published bundle
```

Contributing needs Node 24, which runs the TypeScript sources directly.

Not affiliated with Vinted.

## License

MIT
