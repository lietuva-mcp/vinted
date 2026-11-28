import { ToolError } from '#errors/tool-error'

export class NotFoundError extends ToolError {
  override name = 'NotFoundError'
  constructor() {
    super('no such listing, removed or a wrong link; it is not evidence of a sale')
  }
}
