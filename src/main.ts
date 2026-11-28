import { type Config, configFrom } from '#config'
import { ConfigError } from '#errors/config-error'
import { serverFor } from '#serve'

let config: Config
try {
  config = configFrom(process.env)
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  // stdout is the protocol's: everything else this process says goes to stderr, where a client logs it.
  process.stderr.write(`vinted-mcp: ${error.message}\n`)
  process.exit(1)
}
await serverFor(config).serve(process.stdin, process.stdout)
