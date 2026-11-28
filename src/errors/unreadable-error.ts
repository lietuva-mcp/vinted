import { ToolError } from '#errors/tool-error'

/** A page these tools cannot read: an empty list in its place would claim no listings exist. */
export class UnreadableError extends ToolError {
  override name = 'UnreadableError'
  constructor() {
    super('the page is not one these tools can read; the site may have changed it')
  }
}
