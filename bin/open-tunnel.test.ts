import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import {
  chmodSync,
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
  forwardPattern,
  forwardSpec,
  lookScript,
  pickRemotePort,
  readLook,
  routeFragment,
} from './open-tunnel.ts'

const REPO = new URL('..', import.meta.url).pathname

describe('which ssh is this project’s', () => {
  const HOST = 'me@box.example.com'
  const ours = (command: string) =>
    new RegExp(
      forwardPattern({
        projectName: 'ui',
        remotePort: 9787,
        localPort: 8788,
        host: HOST,
      })
    ).test(command)
  const old = (forward: string, host = HOST) =>
    `ssh -N -o ServerAliveCountMax=3 -R ${forward} ${host}`

  test('it is forwarded to the address our listener is on, not a name another server can answer to', () => {
    expect(forwardSpec(9787, 8788)).toBe('9787:127.0.0.1:8788')
  })

  test('--status and --close find it whatever port it got, and one an older version opened', () => {
    expect(
      ours(`ssh -T -R 9012:127.0.0.1:50123 ${HOST} : tosijs-tunnel:ui; echo`)
    ).toBe(true)
    expect(ours(old('9787:localhost:8788'))).toBe(true)
  })

  test('and nobody else’s', () => {
    for (const command of [
      `ssh -T -R 9787:127.0.0.1:8788 ${HOST} : tosijs-tunnel:ui-kit; echo`,
      old('9665:localhost:8788'),
      old('9787:localhost:8789'),
      old('9787:localhost:8788', 'me@boxxexample.com'),
    ])
      expect(ours(command)).toBe(false)
  })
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
    routes: ReturnType<typeof route>[] = []
  ) => pickRemotePort('ui', { listening: new Set(listening), routes })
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
 * A port nobody has, with the next one free too. Below the range a system hands out by itself
 * (from 32768 on Linux): one from there can be some browser's outgoing connection a moment later.
 */
const free = (): number => {
  for (;;) {
    const port = 20_000 + Math.floor(Math.random() * 12_000)
    try {
      for (const p of [port, port + 1])
        Bun.serve({ port: p, fetch: () => new Response() }).stop(true)
      return port
    } catch {
      /* taken */
    }
  }
}
beforeAll(() => {
  sb = realpathSync(mkdtempSync(join(tmpdir(), 'open-tunnel-')))
  bin = join(sb, 'bin')
  for (const dir of ['bin', 'box/etc-caddy', 'box/preview/_sites', 'tls'])
    mkdirSync(join(sb, dir), { recursive: true })
  writeFileSync(
    box('etc-caddy/preview.env'),
    `PREVIEW_DOMAIN=${DOMAIN}\nPREVIEW_TOKEN=secret-view-key\n`
  )
  const program = (name: string, text: string) => {
    writeFileSync(join(bin, name), text)
    chmodSync(join(bin, name), 0o755)
  }
  const moved = (text: string) =>
    `${text}.replaceAll('/etc/caddy', ${JSON.stringify(box('etc-caddy'))}).replaceAll('/srv/preview', ${JSON.stringify(box('preview'))})`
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
    require('fs').appendFileSync(${JSON.stringify(join(sb, 'ssh.log'))}, (forward || args.join(' ').slice(0, 40).replaceAll('\\n', ' ')) + '\\n')
    if (forward) {
      const [remote, hostname, local] = forward.split(':')
      const { createServer, connect } = require('net')
      const server = createServer((from) => {
        const to = connect(Number(local), hostname)
        from.pipe(to).pipe(from)
        for (const end of [from, to]) end.on('error', () => { from.destroy(); to.destroy() })
      })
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
    await Bun.write(${moved(`to.slice(to.indexOf(':') + 1)`)}, Bun.file(from))
    `
  )
  program('caddy', '#!/bin/sh\nexit 0\n')
  program('systemctl', `#!/bin/sh\necho reload >> ${join(sb, 'reloads')}\n`)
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
      ([k]) => !/^(PREVIEW_|TOSIJS_|PORT$|CI$|DEV_)/.test(k)
    )
  ),
  HOME: sb,
  PATH: `${bin}:${process.env.PATH}`,
})

test('a look at the box: its domain, its ports, and whose address points where', () => {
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
    ['ssh', 'box', lookScript('/srv/preview', 'look', 'id')],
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
  rmSync(box('preview/_sites/look-tunnel.caddy'))
  rmSync(box('preview/_sites/other-tunnel.caddy'))
  rmSync(box('ss'))
})

describe('a dev server opens its own tunnel', () => {
  const SLOW = 40_000
  let output = ''
  let server: ReturnType<typeof Bun.spawn> | undefined
  const start = (
    config: object,
    env: Record<string, string>,
    port = free()
  ) => {
    output = ''
    mkdirSync(join(sb, 'docs'), { recursive: true })
    writeFileSync(join(sb, 'docs/index.html'), '<title>the site</title>')
    const child = Bun.spawn(
      [
        'bun',
        '-e',
        `import { devServer } from ${JSON.stringify(join(REPO, 'src/doc-system/site/dev-server.ts'))}
         await devServer(${JSON.stringify({ port, ...config })}, { build: () => {}, initialBuild: false })`,
      ],
      {
        cwd: sb,
        env: {
          ...cleanEnv(),
          DEV_SKIP_PREFLIGHT: '1',
          DEV_NO_WATCH: '1',
          HALTIJA_DEV: '0',
          PREVIEW_HOST: 'me@box',
          ...env,
        },
        stdout: 'pipe',
        stderr: 'pipe',
      }
    )
    for (const stream of [child.stdout, child.stderr])
      void (async () => {
        const decoder = new TextDecoder()
        for await (const chunk of stream) output += decoder.decode(chunk)
      })()
    server = child
    return port
  }
  const until = async (what: string | (() => boolean), forMs = 25_000) => {
    const end = Date.now() + forMs
    for (;;) {
      if (typeof what === 'string' ? output.includes(what) : what()) return
      if (Date.now() > end)
        throw new Error(`never came: ${String(what)}\n${output}`)
      await Bun.sleep(50)
    }
  }
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  const sshPid = () => Number(readFileSync(join(sb, 'ssh.pid'), 'utf8'))
  const stop = async () => {
    server?.kill()
    await server?.exited
    server = undefined
  }

  test(
    'with two yeses, and it says the address, and who gets in',
    async () => {
      const remotePort = free()
      const opened = join(sb, 'opened')
      const tunnel = { remotePort, url: `http://127.0.0.1:${remotePort}` }
      const port = start(
        { name: 'My Site', preview: { tunnel } },
        {
          PREVIEW_TUNNEL: 'auto',
          PREVIEW_VISITOR_CHECK: 'true',
          PREVIEW_VISITOR_SIGN_IN: 'https://who.example.test/?open={url}',
          PREVIEW_TUNNEL_OPENED: `bun -e "require('fs').writeFileSync('${opened}', process.argv.slice(1).join('|'))" -- {name} "at {url}"`,
        }
      )
      try {
        await until('tosijs-tunnel --link` gives a code')
        // It leads to this server, which is locked, with a box to type a code in.
        const answer = await Bun.fetch(tunnel.url)
        expect(answer.status).toBe(401)
        const page = await answer.text()
        expect(page).toContain('who.example.test')
        expect(page).toContain('Have a code?')
        expect(output).toContain(`🌍 ${tunnel.url}`)
        expect(output).toContain('Sign in at who.example.test')
        expect(output).toContain('tosijs-checklist post')
        // An agent reads this: no code, no link.
        expect(output).not.toContain('?t=')
        expect(
          readFileSync(box('preview/_sites/My-Site-tunnel.caddy'), 'utf8')
        ).toContain(`reverse_proxy http://127.0.0.1:${remotePort}\n`)
        await until(() => existsSync(opened))
        expect(readFileSync(opened, 'utf8')).toEndWith(
          `My Site|at ${tunnel.url}`
        )

        // Dropped, it comes back by itself, and the address needn't be pointed again.
        const reloads = () => readFileSync(join(sb, 'reloads'), 'utf8').length
        const before = reloads()
        const first = sshPid()
        process.kill(first, 'SIGKILL')
        await until('✅ Tunnel: back.')
        expect(output.match(/Reconnecting/g)).toHaveLength(1)
        expect(sshPid()).not.toBe(first)
        expect((await Bun.fetch(tunnel.url)).status).toBe(401)
        expect(reloads()).toBe(before)

        // And a code for it, while it is up, with its address.
        const link = await Bun.fetch(`https://localhost:${port}/__devlink`, {
          tls: { rejectUnauthorized: false },
        } as RequestInit)
        const { url } = (await link.json()) as { url: string }
        expect(url).toStartWith(`${tunnel.url}/?t=`)
        const entered = await Bun.fetch(url, { redirect: 'manual' })
        expect(entered.status).toBe(302)

        // It can't outlive its server, even one that had no time to say goodbye.
        const last = sshPid()
        server!.kill('SIGKILL')
        await until(() => !alive(last), 10_000)
      } finally {
        await stop()
      }
    },
    SLOW
  )

  test(
    'with only one of them, nothing goes near the box, and it says what is missing',
    async () => {
      rmSync(join(sb, 'ssh.log'), { force: true })
      try {
        start({ name: 'quiet' }, { PREVIEW_TUNNEL: 'auto' })
        await until('preview: { tunnel: {} }')
        await stop()
        start({ name: 'quiet', preview: { tunnel: {} } }, {})
        await until('Tunnel listener on')
        await until('Listening on')
        await Bun.sleep(300)
        expect(output).not.toContain('No tunnel')
        expect(existsSync(join(sb, 'ssh.log'))).toBe(false)
      } finally {
        await stop()
      }
    },
    SLOW
  )

  test(
    'but never at an address that is another project’s',
    async () => {
      const route = box('preview/_sites/neighbour-tunnel.caddy')
      const theirs = routeFragment({
        projectName: 'neighbour',
        hostname: `shared.edit.${DOMAIN}`,
        remotePort: 9300,
        restart: 'x',
      })
      writeFileSync(route, theirs)
      try {
        // The address it would get from its name, on this box.
        start({ name: 'Shared', preview: { tunnel: {} } }, { PREVIEW_TUNNEL: 'auto' }) // prettier-ignore
        await until(
          `shared.edit.${DOMAIN} is the address of another project on the box (neighbour)`
        )
        expect(output).not.toContain('🌍')
        expect(readFileSync(route, 'utf8')).toBe(theirs)
        expect(existsSync(box('preview/_sites/Shared-tunnel.caddy'))).toBe(
          false
        )
      } finally {
        rmSync(route)
        await stop()
      }
    },
    SLOW
  )

  test(
    'nor over another copy of the same project, which somebody may be looking at',
    async () => {
      const copy = Bun.serve({
        port: free(),
        hostname: '127.0.0.1',
        fetch: () => new Response(null, { status: 404 }),
      })
      const route = box('preview/_sites/twice-tunnel.caddy')
      const theirs = routeFragment({
        projectName: 'twice',
        hostname: `twice.edit.${DOMAIN}`,
        remotePort: copy.port!,
        restart: 'x',
      })
      writeFileSync(route, theirs)
      writeFileSync(
        box('ss'),
        `LISTEN 0 128 127.0.0.1:${copy.port} 0.0.0.0:*\n`
      )
      try {
        for (const tunnel of [{}, { remotePort: copy.port }]) {
          start({ name: 'twice', preview: { tunnel } }, { PREVIEW_TUNNEL: 'auto' }) // prettier-ignore
          await until(
            'is open already, from another dev server of this project'
          )
          expect(readFileSync(route, 'utf8')).toBe(theirs)
          await stop()
        }
      } finally {
        copy.stop(true)
        rmSync(route)
        rmSync(box('ss'))
        await stop()
      }
    },
    SLOW
  )

  test(
    'on any free port when PORT + 1 is taken, and a code still works',
    async () => {
      const port = free()
      const neighbour = Bun.serve({
        port: port + 1,
        hostname: '127.0.0.1',
        fetch: () => new Response(),
      })
      try {
        start({ name: 'crowded', preview: { tunnel: {} } }, {}, port)
        await until('Tunnel listener on')
        const at = /127\.0\.0\.1:(\d+)/.exec(output)![1]
        expect(at).not.toBe(String(neighbour.port))
        expect((await Bun.fetch(`http://127.0.0.1:${at}/`)).status).toBe(401)
      } finally {
        neighbour.stop(true)
        await stop()
      }
    },
    SLOW
  )
})
