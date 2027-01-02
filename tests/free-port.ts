import { createServer } from 'net'

// Below what a system hands out to a program that asks for any port: from 32768 on Linux, 49152 on macOS.
const FIRST = 20_000
const COUNT = 10_000
// An address of each kind: a program that holds a port on one can leave it free on the others.
const ADDRESSES = ['127.0.0.1', '0.0.0.0', '::']

const isFree = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const probe = createServer()
    // a machine without IPv6 has nothing that could hold the port there
    probe.once('error', ({ code }: NodeJS.ErrnoException) =>
      resolve(code !== 'EADDRINUSE' && code !== 'EACCES')
    )
    probe.listen(port, host, () => probe.close(() => resolve(true)))
  })

/**
 * A port nothing listens on, for a server a test starts itself, or for a test of finding none.
 *
 * Picked here, and not by asking the system for any: the system can give the same one to the next
 * program that asks, and a run of our tests has dozens that do. That failed "a free port is no
 * refusal" twice. The other two full runs it cost had a port that was held on IPv4 only, by
 * Firefox's updater.
 */
export const freePort = async (): Promise<number> => {
  for (let tries = 0; tries < 100; tries++) {
    const port = FIRST + Math.floor(Math.random() * COUNT)
    let free = true
    for (const host of ADDRESSES) free &&= await isFree(port, host)
    if (free) return port
  }
  throw new Error(`No free port between ${FIRST} and ${FIRST + COUNT}.`)
}
