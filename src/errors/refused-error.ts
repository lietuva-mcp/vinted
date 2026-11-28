import { ToolError } from '#errors/tool-error'

/** The site answering anything but the page. Never retried nor worked around. */
export class RefusedError extends ToolError {
  override name = 'RefusedError'
  readonly status: number
  constructor(status: number) {
    super(`the site answered HTTP ${status}; the request was sent once and is not retried`)
    this.status = status
  }
}
