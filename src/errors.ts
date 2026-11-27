/** Every failure a tool answers with: its message is what the person or the agent reads, so it says what to do. */
export class ToolError extends Error {
  override name = 'ToolError'
}

/** The arguments a tool was sent are not what it lists; said before the site is asked. */
export class ArgumentError extends ToolError {
  override name = 'ArgumentError'
}

/** This server's own turn to ask the site is too far off: refused, not queued for minutes. */
export class BusyError extends ToolError {
  override name = 'BusyError'
  constructor() {
    super('the site is being asked too often from here just now; try again in a few seconds')
  }
}

export class NotFoundError extends ToolError {
  override name = 'NotFoundError'
  constructor() {
    super('no such listing, removed or a wrong link; it is not evidence of a sale')
  }
}

/** A redirect off the origin asked: following it would answer, as the site's, a page nobody asked for. */
export class RedirectedError extends ToolError {
  override name = 'RedirectedError'
  constructor() {
    super('the page redirected away from the listing asked, so it was not read')
  }
}

export class UnreachableError extends ToolError {
  override name = 'UnreachableError'
  constructor(cause: string) {
    super(`the site could not be reached (${cause})`)
  }
}

/** A page these tools cannot read: an empty list in its place would claim no listings exist. */
export class UnreadableError extends ToolError {
  override name = 'UnreadableError'
  constructor() {
    super('the page is not one these tools can read; the site may have changed it')
  }
}

/** The site answering anything but the page. Never retried nor worked around. */
export class RefusedError extends ToolError {
  override name = 'RefusedError'
  readonly status: number
  constructor(status: number) {
    super(`the site answered HTTP ${status}; the request was sent once and is not retried`)
    this.status = status
  }
}

/** The environment this server was started with is wrong; said once, at start, before any client is served. */
export class ConfigError extends Error {
  override name = 'ConfigError'
}
