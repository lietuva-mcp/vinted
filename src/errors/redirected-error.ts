import { ToolError } from '#errors/tool-error'

/** A redirect off the origin asked: following it would answer, as the site's, a page nobody asked for. */
export class RedirectedError extends ToolError {
  override name = 'RedirectedError'
  constructor() {
    super('the page redirected away from the listing asked, so it was not read')
  }
}
