import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { PassThrough } from 'node:stream'
import type { McpServer } from '#mcp/server'

type Handler = (request: IncomingMessage, response: ServerResponse, url: URL) => void

/** A site on 127.0.0.1 answering with handler, recording the address of every request it was sent. */
export class FakeSite {
  readonly seen: URL[] = []
  readonly agents: string[] = []
  private readonly server: Server
  origin = ''

  private constructor(handler: Handler) {
    this.server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', this.origin)
      this.seen.push(url)
      this.agents.push(request.headers['user-agent'] ?? '')
      handler(request, response, url)
    })
  }

  static async start(handler: Handler): Promise<FakeSite> {
    const site = new FakeSite(handler)
    await new Promise<void>((resolve) => site.server.listen(0, '127.0.0.1', resolve))
    site.origin = `http://127.0.0.1:${(site.server.address() as AddressInfo).port}`
    return site
  }

  close(): Promise<void> {
    this.server.closeAllConnections()
    return new Promise((resolve) => this.server.close(() => resolve()))
  }
}

export function html(response: ServerResponse, body: string, status = 200): void {
  response.writeHead(status, { 'content-type': 'text/html; charset=utf-8' })
  response.end(body)
}

export function redirect(response: ServerResponse, location: string): void {
  response.writeHead(307, { location })
  response.end()
}

export type Called = { isError: boolean; text: string; json: Record<string, unknown> }

/** An MCP client on the server's own streams, as a client's stdio would be. */
export class Client {
  private readonly input = new PassThrough()
  private readonly output = new PassThrough()
  private readonly waiting = new Map<number, (message: Record<string, unknown>) => void>()
  private buffer = ''
  private id = 0
  readonly done: Promise<void>

  constructor(server: McpServer) {
    this.done = server.serve(this.input, this.output)
    this.output.on('data', (chunk: Buffer) => {
      this.buffer += chunk.toString()
      for (let at = this.buffer.indexOf('\n'); at >= 0; at = this.buffer.indexOf('\n')) {
        const message = JSON.parse(this.buffer.slice(0, at)) as Record<string, unknown>
        this.buffer = this.buffer.slice(at + 1)
        this.waiting.get(message.id as number)?.(message)
      }
    })
  }

  request(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = ++this.id
    return new Promise((resolve) => {
      this.waiting.set(id, resolve)
      this.input.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`)
    })
  }

  send(raw: string): void {
    this.input.write(`${raw}\n`)
  }

  notify(method: string, params: Record<string, unknown>): void {
    this.input.write(`${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`)
  }

  /** A tool's answer: its JSON when it gave JSON, with isError beside it. */
  async call(name: string, args: Record<string, unknown>): Promise<Called> {
    const response = await this.request('tools/call', { name, arguments: args })
    const result = response.result as { content: { text: string }[]; isError: boolean }
    const text = result.content[0]?.text ?? ''
    let json: Record<string, unknown> = {}
    try {
      json = JSON.parse(text) as Record<string, unknown>
    } catch {
      // An error's answer is a sentence, not JSON.
    }
    return { isError: result.isError, text, json }
  }

  close(): Promise<void> {
    this.input.end()
    return this.done
  }
}
