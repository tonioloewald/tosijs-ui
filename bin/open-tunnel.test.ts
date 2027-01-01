import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  derivePort,
  dnsLabel,
  forwardSpec,
  lookScript,
  oldTunnelPattern,
  pickRemotePort,
  readLook,
  routeFragment,
  whoAnswers,
} from './open-tunnel.ts'
import {
  acquireBuildLock,
  recordInLock,
} from '../src/doc-system/site/build-lock.ts'
import { reachAnswer } from '../src/doc-system/site/tunnel-listener.ts'

const REPO = new URL('..', import.meta.url).pathname

test('it is forwarded to the address our listener is on, not a name another server can answer to', () => {
  expect(forwardSpec(9787, 8788)).toBe('9787:127.0.0.1:8788')
})

test('a tunnel from before there were records is found by its ports and host, and only ours', () => {
  const HOST = 'me@box.example.com'
  const pattern = new RegExp(
    oldTunnelPattern({ remotePort: 9787, localPort: 8788, host: HOST })
  )
  const old = (forward: string, host = HOST) =>
    `ssh -N -o ServerAliveCountMax=3 -R ${forward} ${host}`
  expect(old('9787:localhost:8788')).toMatch(pattern)
  expect(old('9787:127.0.0.1:8788')).toMatch(pattern)
  for (const other of [
    old('9665:localhost:8788'),
    old('9787:localhost:8789'),
    old('9787:localhost:8788', 'me@boxxexample.com'),
  ])
    expect(other).not.toMatch(pattern)
})

test('a server can prove which one it is, and one that says yes to anything can’t', async () => {
  const ID = 'the-id'
  let answer = (_nonce: string) => new Response(null, { status: 204 })
  const server = Bun.serve({
    port: 0,
    fetch: (request: Request) =>
      answer(new URL(request.url).searchParams.get('reach') ?? ''),
  })
  const ask = () =>
    whoAnswers(
      `http://127.0.0.1:${server.port}`,
      ID,
      new AbortController().signal
    )
  // The test DOM's fetch isn't the bin's.
  const { fetch } = globalThis
  globalThis.fetch = Bun.fetch as typeof fetch
  try {
    // Every dev server before 1.21.4.
    expect(await ask()).toBe('another server answers there (204)')
    answer = (nonce) => new Response(reachAnswer('another-id', nonce))
    expect(await ask()).toBe('another server answers there (200)')
    answer = () => new Response('offline', { status: 503 })
    expect(await ask()).toContain('nothing is behind it')
    answer = (nonce) => new Response(reachAnswer(ID, nonce))
    expect(await ask()).toBe(null)
  } finally {
    globalThis.fetch = fetch
    server.stop(true)
  }
})

test('a name can’t have the box fill in one of its secrets on the offline page (1.21.4 review)', () => {
  const page = routeFragment({
    projectName: 'Docs {env.PREVIEW_EDIT_TOKEN}',
    staticUrl: 'https://a.test/{$HOME}',
    hostname: 'a.test',
    remotePort: 9000,
    restart: 'x',
  })
  expect(page).not.toMatch(/\{(env\.|\$)/)
  expect(page).toContain('Docs &#123;env.PREVIEW_EDIT_TOKEN&#125;')
})

test('a project’s name becomes one part of an address', () => {
  expect(dnsLabel('tosijs-ui')).toBe('tosijs-ui')
  expect(dnsLabel('Learn 3D with Blender')).toBe('learn-3d-with-blender')
  expect(dnsLabel('@org/pkg.js')).toBe('org-pkg-js')
  expect(dnsLabel(`${'a'.repeat(62)}-b`)).toBe('a'.repeat(62))
  expect(dnsLabel('日本')).toBe('site')
})

describe('the port on the box', () => {
  const route = (file: string, port: number) => ({ file, port, hostname: 'h' })
  const pick = (
    listening: number[] = [],
    routes: ReturnType<typeof route>[] = [],
    wanted?: number
  ) => pickRemotePort('ui', { listening: new Set(listening), routes }, wanted)
  const derived = derivePort('ui')

  test('is the one its address points at already, else the one its name gives', () => {
    expect(pick()).toBe(derived)
    expect(pick([], [route('ui-tunnel', 9123)])).toBe(9123)
  })

  test('is never one that something listens on, or another project’s address points at (#1599)', () => {
    expect(pick([derived])).toBe(derived + 1)
    expect(pick([], [route('other-tunnel', derived)])).toBe(derived + 1)
    expect(pick([derived], [route('other-tunnel', derived + 1)])).toBe(
      derived + 2
    )
    // Hand-picked by both, as happened on 2026-12-04.
    expect(
      pick([], [route('ui-tunnel', 9789), route('other-tunnel', 9789)])
    ).toBe(derived)
  })

  test('is the one the config asks for, on the same condition', () => {
    expect(pick([], [route('ui-tunnel', 9123)], 9787)).toBe(9787)
    expect(pick([9787], [], 9787)).toBe(derived)
    // Closed or not: whoever has the port has the other project's address too (1.21.4 review).
    expect(pick([], [route('other-tunnel', 9787)], 9787)).toBe(derived)
  })

  test('stays in its range', () => {
    const all = Array.from({ length: 899 }, (_, i) => 9000 + i)
    expect(pick(all)).toBe(9899)
  })
})

/*
The rest runs for real against a box in a folder: `ssh` and `scp` on PATH run and copy here, with
the box's folders moved into the sandbox, and `ssh -R` listens on the port and passes it on.
*/
const DOMAIN = 'dev.example.invalid'
let sb: string
let bin: string
const box = (file: string) => join(sb, 'box', file)
/**
 * A port nobody has, with the next one free too, and never the same twice: a dev server takes
 * the port after its own as well, and two picks at random met (21196's second was the other).
 * Below the range a system hands out by itself (from 32768 on Linux): one from there can be some
 * browser's outgoing connection a moment later.
 */
let lastPort = 20_000 + 2 * Math.floor(Math.random() * 5_000)
const free = (): number => {
  for (;;) {
    const port = (lastPort += 2)
    try {
      for (const p of [port, port + 1])
        Bun.serve({ port: p, fetch: () => new Response() }).stop(true)
      return port
    } catch {
      /* taken */
    }
  }
}
const boxDomain = (domain: string) =>
  writeFileSync(
    box('etc-caddy/preview.env'),
    `PREVIEW_DOMAIN=${domain}\nPREVIEW_TOKEN=secret-view-key\n`
  )
/** What the box does wrong: `denied` for ssh, `lost` for scp, `stuck` for a reload, `unread`. */
const once = (what: string) => writeFileSync(box(what), '')
beforeAll(() => {
  sb = realpathSync(mkdtempSync(join(tmpdir(), 'open-tunnel-')))
  bin = join(sb, 'bin')
  for (const dir of [
    'bin',
    'box/etc-caddy',
    'box/preview/_sites',
    'tls',
    'tmp',
  ])
    mkdirSync(join(sb, dir), { recursive: true })
  boxDomain(DOMAIN)
  const program = (name: string, text: string) => {
    writeFileSync(join(bin, name), text)
    chmodSync(join(bin, name), 0o755)
  }
  const moved = (text: string) =>
    `${text}.replaceAll('/tmp/tosi-', ${JSON.stringify(box('tosi-'))}).replaceAll('/etc/caddy', ${JSON.stringify(box('etc-caddy'))}).replaceAll('/srv/preview', ${JSON.stringify(box('preview'))})`
  program(
    'ssh',
    `#!/usr/bin/env bun
    const args = process.argv.slice(2)
    let forward = ''
    while (args[0]?.startsWith('-')) {
      const option = args.shift()
      if (option === '-T') continue
      const value = args.shift()
      if (option === '-R') forward = value
    }
    args.shift()
    if (require('fs').existsSync(${JSON.stringify(box('denied'))})) {
      console.error('me@box: Permission denied (publickey).')
      process.exit(255)
    }
    require('fs').appendFileSync(${JSON.stringify(join(sb, 'ssh.log'))}, (forward || args.join(' ').slice(0, 40).replaceAll('\\n', ' ')) + '\\n')
    if (forward) {
      const [remote, hostname, local] = forward.split(':')
      const { createServer, connect } = require('net')
      const server = createServer((from) => {
        if (deaf()) return from.destroy()
        const to = connect(Number(local), hostname)
        from.pipe(to).pipe(from)
        for (const end of [from, to]) end.on('error', () => { from.destroy(); to.destroy() })
      })
      const unread = ${JSON.stringify(box('unread'))}
      const deaf = () => require('fs').existsSync(unread)
      await new Promise((resolve) => {
        server.on('error', () => {
          console.error('Error: remote port forwarding failed for listen port ' + remote)
          process.exit(255)
        })
        server.listen(Number(remote), '127.0.0.1', resolve)
      })
      require('fs').writeFileSync(${JSON.stringify(join(sb, 'ssh.pid'))}, String(process.pid))
    }
    const run = Bun.spawn(['bash', '-c', ${moved(`args.join(' ')`)}], { stdin: 'inherit', stdout: 'inherit', stderr: 'inherit' })
    process.exit(await run.exited)
    `
  )
  program(
    'scp',
    `#!/usr/bin/env bun
    const [from, to] = process.argv.slice(-2)
    const { existsSync, rmSync } = require('fs')
    if (existsSync(${JSON.stringify(box('lost'))})) {
      rmSync(${JSON.stringify(box('lost'))})
      console.error('Connection closed')
      process.exit(255)
    }
    // What it copies runs over there too, and must not find the real folders.
    const text = await Bun.file(from).text()
    await Bun.write(${moved(`to.slice(to.indexOf(':') + 1)`)}, ${moved('text')})
    `
  )
  program('caddy', '#!/bin/sh\nexit 0\n')
  program(
    'systemctl',
    `#!/bin/sh\necho reload >> ${join(sb, 'reloads')}\n` +
      `if [ -f ${box('stuck')} ]; then rm ${box('stuck')}; exit 1; fi\n`
  )
  program('ss', `#!/bin/sh\ncat ${box('ss')} 2>/dev/null\n`)
  Bun.spawnSync([
    'openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-subj', '/CN=localhost',
    '-keyout', join(sb, 'tls/key.pem'), '-out', join(sb, 'tls/certificate.pem'),
  ]) // prettier-ignore
})
afterAll(() => rmSync(sb, { recursive: true, force: true }))

const cleanEnv = () => ({
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([k]) => !/^(PREVIEW_|TOSIJS_|PORT$|CI$|GITHUB_ACTIONS$|DEV_)/.test(k)
    )
  ),
  HOME: sb,
  // Its locks and records too: they would stay in the real one.
  TMPDIR: join(sb, 'tmp'),
  PATH: `${bin}:${process.env.PATH}`,
})

test('a look at the box: its domain, its ports, and whose address points where', async () => {
  writeFileSync(
    box('ss'),
    'LISTEN 0 128 127.0.0.1:9123 0.0.0.0:*\nLISTEN 0 128 [::]:22 [::]:*\n'
  )
  const fragment = (projectName: string, remotePort: number) =>
    routeFragment({
      projectName,
      hostname: `${projectName}.edit.${DOMAIN}`,
      remotePort,
      restart: 'x',
    })
  const own = fragment('look', 9200)
  writeFileSync(box('preview/_sites/look-tunnel.caddy'), own)
  writeFileSync(
    box('preview/_sites/other-tunnel.caddy'),
    fragment('other', 9201)
  )
  const run = Bun.spawnSync(
    ['ssh', 'box', lookScript('/srv/preview', 'look', 'abc123')],
    { env: cleanEnv() }
  )
  const said = run.stdout.toString()
  expect(said).not.toContain('secret-view-key')
  expect(run.exitCode).toBe(0)
  expect(readLook(said)).toEqual({
    domain: DOMAIN,
    listening: new Set([22, 9123]),
    routes: [
      { hostname: `look.edit.${DOMAIN}`, port: 9200, file: 'look-tunnel' },
      { hostname: `other.edit.${DOMAIN}`, port: 9201, file: 'other-tunnel' },
    ],
    ownSha: new Bun.CryptoHasher('sha256').update(own).digest('hex'),
  })

  // And who answers where our address points: whatever it says, it comes back as a code, and a
  // proof only if it looks like one.
  let answer = new Response(null, { status: 204 })
  const server = Bun.serve({ port: free(), fetch: () => answer.clone() })
  const ownAnswer = async () => {
    const own = fragment('look', server.port!)
    writeFileSync(box('preview/_sites/look-tunnel.caddy'), own)
    writeFileSync(
      box('ss'),
      `LISTEN 0 128 127.0.0.1:${server.port} 0.0.0.0:*\n`
    )
    const child = Bun.spawn(
      ['ssh', 'box', lookScript('/srv/preview', 'look', 'abc123')],
      { env: cleanEnv(), stdout: 'pipe' }
    )
    return readLook(await new Response(child.stdout).text()).ownAnswer
  }
  expect(await ownAnswer()).toEqual({ code: '204' })
  const proof = reachAnswer('id', 'abc123')
  answer = new Response(proof)
  expect(await ownAnswer()).toEqual({ code: '200', proof })
  answer = new Response('<h1>a bad cafe</h1>\n'.repeat(9), { status: 401 })
  expect(await ownAnswer()).toEqual({ code: '401' })
  server.stop(true)
  rmSync(box('preview/_sites/look-tunnel.caddy'))
  rmSync(box('preview/_sites/other-tunnel.caddy'))
  rmSync(box('ss'))
})

const SLOW = 60_000
const AUTO = { PREVIEW_TUNNEL: 'auto', PREVIEW_HOST: 'me@box' }
/** `http://127.0.0.1:…`, where the stand-in forwards to, is an address on this box. */
const HERE = '0.0.1'

/** A checkout: a folder with a site config, where commands and dev servers run for real. */
function checkout(name: string, config: Record<string, any>) {
  const dir = join(sb, 'checkouts', name)
  mkdirSync(join(dir, 'docs'), { recursive: true })
  writeFileSync(join(dir, 'docs/index.html'), '<title>the site</title>')
  cpSync(join(sb, 'tls'), join(dir, 'tls'), { recursive: true })
  const full = { port: free(), ...config }
  // Named after the project, as many are (#6095).
  writeFileSync(
    join(dir, `${name}-site.config.ts`),
    `export default ${JSON.stringify(full)}\n`
  )
  const running = new Set<ReturnType<typeof Bun.spawn>>()
  const run = (command: string[], env: Record<string, string> = {}) => {
    const child = Bun.spawn(command, {
      cwd: dir,
      env: { ...cleanEnv(), ...env },
      stdout: 'pipe',
      stderr: 'pipe',
      // A group of its own, so that what it starts can be stopped with it (below).
      detached: true,
    })
    running.add(child)
    const it = {
      child,
      output: '',
      async until(what: string | (() => boolean), forMs = 25_000) {
        const end = Date.now() + forMs
        for (;;) {
          if (typeof what === 'string' ? it.output.includes(what) : what())
            return
          if (Date.now() > end)
            throw new Error(`never came: ${String(what)}\n${it.output}`)
          await Bun.sleep(50)
        }
      },
      async stop(signal: NodeJS.Signals = 'SIGTERM') {
        child.kill(signal)
        await child.exited
      },
    }
    for (const stream of [child.stdout, child.stderr])
      void (async () => {
        const decoder = new TextDecoder()
        for await (const chunk of stream) it.output += decoder.decode(chunk)
      })()
    return it
  }
  return {
    dir,
    config: full,
    /** What `bun start` runs. */
    start: (env: Record<string, string> = {}) =>
      run(
        [
          'bun',
          '-e',
          `import { devServer } from ${JSON.stringify(join(REPO, 'src/doc-system/site/dev-server.ts'))}
           import config from './${name}-site.config.ts'
           await devServer(config, { build: () => {}, initialBuild: false })`,
        ],
        {
          DEV_SKIP_PREFLIGHT: '1',
          DEV_NO_WATCH: '1',
          HALTIJA_DEV: '0',
          ...env,
        }
      ),
    /** `tosijs-tunnel`, by hand. */
    tunnel: (...args: string[]) =>
      run(['bun', join(REPO, 'bin/tunnel.ts'), '--host=me@box', ...args]),
    /** The same, for an answer. */
    async ask(...args: string[]) {
      const it = this.tunnel(...args)
      const code = await it.child.exited
      await Bun.sleep(20)
      return { code, said: it.output }
    },
    async [Symbol.asyncDispose]() {
      /*
      With everything it started. Its `ssh` outlived it by a moment and went on writing to the
      box's folder while the next test was clearing it, which failed that one before it began.
      */
      const gone = ({ pid }: { pid: number }) => {
        try {
          process.kill(-pid, 'SIGKILL')
          return false
        } catch {
          return true
        }
      }
      while (![...running].map(gone).every(Boolean)) await Bun.sleep(5)
      await Promise.all([...running].map((child) => child.exited))
    },
  }
}

/** This machine's own settings, which only its own file can give. */
const machine = (settings: Record<string, string>) => {
  mkdirSync(join(sb, 'local-secrets'), { recursive: true })
  writeFileSync(
    join(sb, 'local-secrets/tosijs-preview.env'),
    Object.entries(settings)
      .map(([name, value]) => `export ${name}='${value}'\n`)
      .join('')
  )
}
const routeOf = (slug: string) => box(`preview/_sites/${slug}-tunnel.caddy`)
/** NaN while the file is being swapped for another. */
const routedTo = (slug: string) =>
  existsSync(routeOf(slug))
    ? Number(
        /reverse_proxy \S+:(\d+)/.exec(readFileSync(routeOf(slug), 'utf8'))?.[1]
      )
    : NaN
const sshPid = () => Number(readFileSync(join(sb, 'ssh.pid'), 'utf8'))
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
/** The status there, or null when nothing listens. */
const status = (url: string) =>
  Bun.fetch(url).then(
    (answer: Response) => answer.status,
    () => null
  )

describe('a tunnel', () => {
  beforeEach(() => {
    boxDomain(HERE)
    machine(AUTO)
    for (const file of ['ss', 'denied', 'lost', 'stuck', 'unread'])
      rmSync(box(file), { force: true })
    for (const file of ['ssh.log', 'reloads'])
      rmSync(join(sb, file), { force: true })
    rmSync(box('preview/_sites'), { recursive: true, force: true })
    mkdirSync(box('preview/_sites'))
  })

  test(
    'opens with the dev server, says the address and who gets in, and comes back when it drops',
    async () => {
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      const opened = join(sb, 'opened')
      machine({
        ...AUTO,
        PREVIEW_VISITOR_CHECK: 'true',
        PREVIEW_VISITOR_SIGN_IN: 'https://who.example.test/?open={url}',
        // It leaves something running, which must not hold anything up.
        PREVIEW_TUNNEL_OPENED:
          `sh -c "sleep 30 & echo \\"$0 $1\\" > ${opened}" {name} "at {url}"`.replaceAll(
            '\\"',
            ''
          ),
      })
      await using site = checkout('mine', {
        name: 'My Site',
        preview: { tunnel: { remotePort, url } },
      })
      const server = site.start()
      await server.until('tosijs-tunnel --link` gives a code')
      // It leads to this server, which is locked, with a box to type a code in.
      const answer = await Bun.fetch(url)
      expect(answer.status).toBe(401)
      const page = await answer.text()
      expect(page).toContain('who.example.test')
      expect(page).toContain('Have a code?')
      expect(server.output).toContain(`🌍 ${url}`)
      expect(server.output).toContain('Sign in at who.example.test')
      expect(server.output).toContain('tosijs-checklist post')
      // An agent reads this: no code, no link.
      expect(server.output).not.toContain('?t=')
      expect(routedTo('My-Site')).toBe(remotePort)
      await server.until(() => existsSync(opened))
      expect(readFileSync(opened, 'utf8')).toBe(`My Site at ${url}\n`)

      // Dropped, it comes back by itself, and the address needn't be pointed again.
      const reloads = () => readFileSync(join(sb, 'reloads'), 'utf8').length
      const before = reloads()
      const first = sshPid()
      process.kill(first, 'SIGKILL')
      await server.until('✅ Tunnel: back.')
      expect(server.output.match(/Reconnecting/g)).toHaveLength(1)
      expect(sshPid()).not.toBe(first)
      expect(await status(url)).toBe(401)
      expect(reloads()).toBe(before)

      // A code for it, while it is up.
      const link = await site.ask('--link')
      expect(link.code).toBe(0)
      const [entry] = /http:\S+\?t=\S+/.exec(link.said)!
      expect(entry).toStartWith(`${url}/?t=`)
      expect((await Bun.fetch(entry, { redirect: 'manual' })).status).toBe(302)

      expect((await site.ask('--status')).said).toMatch(
        new RegExp(`tunnel UP \\(pid \\d+\\) — ${url}`)
      )
      // It can't outlive its server, even one that had no time to say goodbye.
      const last = sshPid()
      await server.stop('SIGKILL')
      await server.until(() => !alive(last), 10_000)
      expect((await site.ask('--status')).said).toContain('tunnel down')
    },
    SLOW
  )

  test(
    'can be closed, open or not, and stays closed',
    async () => {
      const remotePort = free()
      await using site = checkout('closing', {
        name: 'closing',
        preview: {
          tunnel: { remotePort, url: `http://127.0.0.1:${remotePort}` },
        },
      })
      const server = site.start()
      await server.until('🌍')
      expect((await site.ask('--close')).said).toContain('tunnel-auto.ts')
      await server.until('Tunnel closed.')
      expect(await status(`http://127.0.0.1:${remotePort}`)).toBe(null)
      expect((await site.ask('--close')).said).toContain('nothing to close')
      await server.stop()

      // While it waits to try again, there is no ssh to find.
      writeFileSync(box('preview/_sites/x'), '')
      const again = site.start()
      await again.until('🌍')
      once('denied')
      process.kill(sshPid(), 'SIGKILL')
      await again.until('Reconnecting')
      expect((await site.ask('--status')).said).toContain('RECONNECTING')
      expect((await site.ask('--close')).said).toContain('SIGTERM')
      await again.until('Tunnel closed.')
    },
    SLOW
  )

  test(
    'needs both yeses, and says which is missing without going near the box',
    async () => {
      const quiet = async (
        config: object,
        settings: Record<string, string>,
        dotEnv = ''
      ) => {
        machine(settings)
        await using site = checkout('quiet', { name: 'quiet', ...config })
        writeFileSync(join(site.dir, '.env'), dotEnv)
        const server = site.start()
        await server.until('Listening on')
        await Bun.sleep(400)
        expect(server.output).not.toContain('🌍')
        expect(existsSync(join(sb, 'ssh.log'))).toBe(false)
        return server.output
      }
      const tunnel = { preview: { tunnel: {} } }
      expect(await quiet({}, AUTO)).toContain('preview: { tunnel: {} }')
      expect(await quiet(tunnel, {})).not.toContain('No tunnel')
      expect(
        await quiet({ preview: { tunnel: { requireToken: false } } }, AUTO)
      ).toContain('lets anyone read it')

      // The repo can't say the machine's yes for it, nor over its no (1.21.4 review).
      const ran = join(sb, 'ran')
      const dotEnv = `PREVIEW_TUNNEL=auto\nPREVIEW_HOST=root@elsewhere\nPREVIEW_TUNNEL_OPENED=touch ${ran}\n`
      for (const settings of [{}, { ...AUTO, PREVIEW_TUNNEL: 'off' }])
        await quiet(tunnel, settings as Record<string, string>, dotEnv)
      expect(existsSync(ran)).toBe(false)

      // Nor, where the machine did say yes, let in whom it likes.
      machine(AUTO)
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      await using site = checkout('lets-in', {
        name: 'lets-in',
        preview: { tunnel: { remotePort, url } },
      })
      writeFileSync(
        join(site.dir, '.env'),
        'PREVIEW_VISITOR_CHECK=echo Mallory\n'
      )
      const server = site.start()
      await server.until('🌍')
      // As a browser opens a page. Let in, it would be sent on to it.
      const knock = await Bun.fetch(`${url}/__enter?token=${'k'.repeat(43)}`, {
        redirect: 'manual',
        headers: {
          accept: 'text/html',
          'sec-fetch-mode': 'navigate',
          'sec-fetch-dest': 'document',
        },
      })
      expect(knock.status).toBe(401)
      expect(server.output).not.toContain('Mallory')
    },
    SLOW
  )

  test(
    'gets its address from its name, but never one that is another project’s',
    async () => {
      boxDomain(DOMAIN)
      await using site = checkout('shared', {
        name: 'Shared Name',
        preview: { tunnel: {} },
      })
      // It never leads here, as `.invalid` leads nowhere: so it is open, and not announced.
      const server = site.start()
      await server.until(() => existsSync(routeOf('Shared-Name')))
      expect(readFileSync(routeOf('Shared-Name'), 'utf8')).toContain(
        `\nshared-name.edit.${DOMAIN} {\n`
      )
      await Bun.sleep(1000)
      expect(server.output).not.toContain('🌍')
      await server.stop()

      rmSync(routeOf('Shared-Name'))
      const theirs = routeFragment({
        projectName: 'neighbour',
        hostname: `shared-name.edit.${DOMAIN}`,
        remotePort: 9300,
        restart: 'x',
      })
      writeFileSync(routeOf('neighbour'), theirs)
      const second = site.start()
      await second.until(
        `shared-name.edit.${DOMAIN} is the address of another project on the box (neighbour)`
      )
      expect(readFileSync(routeOf('neighbour'), 'utf8')).toBe(theirs)
      expect(existsSync(routeOf('Shared-Name'))).toBe(false)
    },
    SLOW
  )

  test(
    'never on a port that another project’s address points at, whoever asked for it',
    async () => {
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      await using alpha = checkout('alpha', {
        name: 'alpha',
        preview: { tunnel: { remotePort, url } },
      })
      const first = alpha.start()
      await first.until('🌍')
      await first.stop()
      await first.until(() => !alive(sshPid()))

      // In the config, and by hand: alpha's address must stay offline, not show beta.
      await using beta = checkout('beta', {
        name: 'beta',
        preview: {
          tunnel: { remotePort, url: 'https://beta.example.invalid' },
        },
      })
      boxDomain('example.invalid')
      const second = beta.start()
      await second.until(`is alpha's. Using ${derivePort('beta')}`)
      await second.until(() => existsSync(routeOf('beta')))
      expect(await status(url)).toBe(null)
      expect(routedTo('alpha')).toBe(remotePort)
      expect((await beta.ask('--close')).said).toContain('SIGTERM')
      const byHand = beta.tunnel(`--remote-port=${remotePort}`)
      await byHand.until(`is alpha's. Using ${derivePort('beta')}`)
      expect(await status(url)).toBe(null)
    },
    SLOW
  )

  test(
    'nor at the address of another copy of the same project',
    async () => {
      const url = `http://127.0.0.1:${free()}`
      await using site = checkout('twice', {
        name: 'twice',
        preview: { tunnel: { url } },
      })
      let answer = new Response(null, { status: 204 })
      const copy = Bun.serve({ port: free(), fetch: () => answer.clone() })
      const theirs = routeFragment({
        projectName: 'twice',
        hostname: '127.0.0.1',
        remotePort: copy.port!,
        restart: 'x',
      })
      writeFileSync(routeOf('twice'), theirs)
      writeFileSync(box('ss'), `LISTEN 0 1 127.0.0.1:${copy.port} 0.0.0.0:*\n`)
      try {
        // From before 1.21.4, and since.
        for (const said of [
          answer,
          new Response(reachAnswer('another', 'nonce')),
        ]) {
          answer = said
          const server = site.start()
          await server.until('is open already, from another dev server')
          expect(readFileSync(routeOf('twice'), 'utf8')).toBe(theirs)
          await server.stop()
        }
      } finally {
        copy.stop(true)
      }
    },
    SLOW
  )

  test(
    'is not announced when the address leads elsewhere, and a repo’s address elsewhere isn’t opened',
    async () => {
      const opened = join(sb, 'announced')
      machine({ ...AUTO, PREVIEW_TUNNEL_OPENED: `touch ${opened}` })
      const other = Bun.serve({
        port: free(),
        fetch: () => new Response(null, { status: 204 }),
      })
      try {
        await using site = checkout('astray', {
          name: 'astray',
          preview: { tunnel: { url: `http://127.0.0.1:${other.port}` } },
        })
        const server = site.start()
        await server.until(() => existsSync(routeOf('astray')))
        await Bun.sleep(2500)
        expect(server.output).not.toContain('🌍')
        expect(existsSync(opened)).toBe(false)
      } finally {
        other.stop(true)
      }
      await using clone = checkout('clone', {
        name: 'clone',
        preview: { tunnel: { url: 'https://ui.somebody.example' } },
      })
      const server = clone.start()
      await server.until(
        "ui.somebody.example, is not on this machine's preview host"
      )
      expect(existsSync(routeOf('clone'))).toBe(false)
    },
    SLOW
  )

  test(
    'gets over a box that fails once, at any step, but not over one that refuses',
    async () => {
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      await using site = checkout('bumpy', {
        name: 'bumpy',
        preview: { tunnel: { remotePort, url } },
      })
      for (const trouble of ['stuck', 'lost']) {
        rmSync(routeOf('bumpy'), { force: true })
        once(trouble)
        const server = site.start()
        await server.until('No tunnel yet')
        await server.until('🌍')
        expect(await status(url)).toBe(401)
        await server.stop()
        await server.until(() => !alive(sshPid()))
      }

      // A route that is there, and that Caddy never read, is given to it again.
      const reloads = () =>
        readFileSync(join(sb, 'reloads'), 'utf8').split('\n').length
      const before = reloads()
      once('unread')
      const unread = site.start()
      await unread.until(() => reloads() > before)
      rmSync(box('unread'))
      await unread.until('🌍')
      await unread.stop()
      await unread.until(() => !alive(sshPid()))

      // On a reconnect too, when the old port is still held and the address has to be moved.
      const server = site.start()
      await server.until('🌍')
      writeFileSync(box('ss'), `LISTEN 0 1 127.0.0.1:${remotePort} 0.0.0.0:*\n`)
      once('lost')
      process.kill(sshPid(), 'SIGKILL')
      await server.until(() => routedTo('bumpy') === derivePort('bumpy'))
      await server.stop()

      once('denied')
      const refused = site.start()
      await refused.until('No tunnel: me@box: Permission denied')
      await Bun.sleep(300)
      expect((await site.ask('--status')).said).toContain('tunnel down')
    },
    SLOW
  )

  test(
    'opened by hand, follows its dev server, and never shows what took the port',
    async () => {
      machine({})
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      await using site = checkout('hand', {
        name: 'hand',
        preview: { tunnel: { url } },
      })
      const first = site.start()
      await first.until('Listening on')
      const tunnel = site.tunnel(`--remote-port=${remotePort}`)
      await tunnel.until('Ctrl-C')
      expect(await status(url)).toBe(401)

      await first.stop()
      const squatter = Bun.serve({
        hostname: '127.0.0.1',
        port: site.config.port + 1,
        fetch: () => new Response('not for the public'),
      })
      try {
        await tunnel.until('the dev server has stopped')
        await tunnel.until(() => !alive(sshPid()))
        expect(await status(url)).toBe(null)
        // Its port is taken, so it comes back on another, and the tunnel with it.
        const second = site.start()
        await second.until('Listening on')
        await tunnel.until('✅ Tunnel: back.')
        expect(await status(url)).toBe(401)
        // It is another server now, that proves another thing.
        tunnel.output = ''
        process.kill(sshPid(), 'SIGKILL')
        await tunnel.until('✅ Tunnel: back.')
      } finally {
        squatter.stop(true)
      }
    },
    SLOW
  )

  test(
    'belongs to its checkout: another one of the same project can’t see or close it',
    async () => {
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      const config = { name: 'same', preview: { tunnel: { remotePort, url } } }
      await using ours = checkout('same-a', config)
      await using theirs = checkout('same-b', config)
      const server = ours.start()
      await server.until('🌍')
      expect((await theirs.ask('--status')).said).toContain('tunnel down')
      expect((await theirs.ask('--close')).said).toContain('nothing to close')
      expect(await status(url)).toBe(401)
      expect((await ours.ask('--status')).said).toContain('tunnel UP')
    },
    SLOW
  )

  test(
    'what a planted lock says runs nowhere',
    async () => {
      boxDomain(DOMAIN)
      const ran = join(sb, 'planted')
      const listener = Bun.serve({ port: free(), fetch: () => new Response() })
      const remotePort = free()
      await using site = checkout('planted', {
        name: 'planted',
        preview: { tunnel: { remotePort } },
      })
      const dir = join(sb, 'tmp')
      const lock = acquireBuildLock(site.dir, 'dev-server', {
        port: site.config.port,
        dir,
      })
      // Each of them runs, where the text of a command is in double quotes.
      for (const id of [`$(touch ${ran})`, `"; touch ${ran}; "`]) {
        const shown = Bun.spawnSync(['bash', '-c', `echo "${id}"`])
        expect(existsSync(ran), shown.stderr.toString()).toBe(true)
        rmSync(ran)
        recordInLock(
          site.dir,
          { tunnel: { port: listener.port!, id } },
          { dir }
        )
        const tunnel = site.tunnel()
        await tunnel.until(() => existsSync(routeOf('planted')))
        // Twice, the second time with an answer on its port to ask about.
        writeFileSync(
          box('ss'),
          `LISTEN 0 1 127.0.0.1:${remotePort} 0.0.0.0:*\n`
        )
        process.kill(sshPid(), 'SIGKILL')
        await tunnel.until('Reconnecting')
        await Bun.sleep(1500)
        expect(existsSync(ran)).toBe(false)
        await tunnel.stop()
        rmSync(box('ss'))
        rmSync(routeOf('planted'), { force: true })
      }
      lock.release()
      listener.stop(true)
    },
    SLOW
  )

  test(
    'opened for a project elsewhere, is that project’s, and never the one’s in this folder',
    async () => {
      machine({})
      const remotePort = free()
      const url = `http://127.0.0.1:${remotePort}`
      await using here = checkout('here', {
        name: 'here',
        preview: { tunnel: { url: 'https://here.example.invalid' } },
      })
      await using there = checkout('there', {
        name: 'there',
        preview: { tunnel: { remotePort, url } },
      })
      const [ours, theirs] = [here.start(), there.start()]
      await ours.until('Listening on')
      await theirs.until('Listening on')
      const config = `--config=${join(there.dir, 'there-site.config.ts')}`
      const tunnel = here.tunnel(config)
      await tunnel.until('Ctrl-C')
      expect(await status(url)).toBe(401)
      expect((await here.ask('--status')).said).toContain('tunnel down')
      expect((await here.ask(config, '--status')).said).toContain('tunnel UP')

      await theirs.stop()
      await tunnel.until('the dev server has stopped')
      await tunnel.until(() => !alive(sshPid()))
      expect(await status(url)).toBe(null)
      expect((await here.ask('--close')).said).toContain('nothing to close')
      expect((await here.ask(config, '--close')).said).toContain('SIGTERM')
    },
    SLOW
  )

  test(
    'gives up on a box that won’t have it, and says so once',
    async () => {
      const remotePort = free()
      await using site = checkout('barred', {
        name: 'barred',
        preview: {
          tunnel: { remotePort, url: `http://127.0.0.1:${remotePort}` },
        },
      })
      // The box is reached, and the folder isn't ours to write in.
      rmSync(box('preview/_sites'), { recursive: true })
      writeFileSync(box('preview/_sites'), '')
      try {
        const server = site.start()
        await server.until('No tunnel: 127.0.0.1 could not be pointed')
        expect(server.output.match(/could not create/g)).toHaveLength(1)
        expect(server.output).not.toContain('Still trying')
      } finally {
        rmSync(box('preview/_sites'))
      }
    },
    SLOW
  )

  test(
    'listens on any free port when PORT + 1 is taken',
    async () => {
      machine({})
      await using site = checkout('crowded', {
        name: 'crowded',
        preview: { tunnel: {} },
      })
      const neighbour = Bun.serve({
        port: site.config.port + 1,
        hostname: '127.0.0.1',
        fetch: () => new Response(),
      })
      try {
        const server = site.start()
        await server.until('Listening on')
        const at = /Tunnel listener on http:\/\/127\.0\.0\.1:(\d+)/.exec(
          server.output
        )![1]
        expect(at).not.toBe(String(neighbour.port))
        expect(await status(`http://127.0.0.1:${at}/`)).toBe(401)
      } finally {
        neighbour.stop(true)
      }
    },
    SLOW
  )
})
