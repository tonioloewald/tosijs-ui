import { createServer } from 'net'

/**
 * A port nothing listens on, for a server a test starts itself.
 *
 * Asked of 127.0.0.1, because Node's "every address" is an IPv6 one: macOS gives it a port that
 * a program holds on IPv4, and the dev server then rightly refuses to start there. Firefox's
 * updater, stuck on one port for days, did that to two full runs. Measured over 100,000 picks:
 * its port came up 6 times the old way, and never this way.
 */
export const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as { port: number }
      probe.close(() => resolve(port))
    })
  })
