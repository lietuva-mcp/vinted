import { ToolError } from '#errors/tool-error'

/** This server's own turn to ask the site is too far off: refused, not queued for minutes. */
export class BusyError extends ToolError {
  override name = 'BusyError'
  constructor() {
    super('the site is being asked too often from here just now; try again in a few seconds')
  }
}
