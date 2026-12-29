import { test, expect } from './fixtures'
import { execFileSync, spawn, type ChildProcess } from 'child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { request as httpRequest } from 'http'
import { request as httpsRequest } from 'https'
import { createServer } from 'net'
import { tmpdir } from 'os'
import * as path from 'path'
import { createServer as createHttpServer, type Server } from 'http'
import { signPass } from '../src/doc-system/site/dev-auth'

/*
The preview host's global keys, through the real dev server's TUNNEL listener.

A redeemed edit link sets a signed device pass (`tosi_pass`), a view link the view key
(`tosi_preview`), across the preview domain, and Caddy forwards to the tunnel listener with the
public Host. The box's revoked-device list is served here by a stand-in (`TOSIJS_REVOKED_URL`). These requests do what Caddy would, so they are plain HTTP to
127.0.0.1 with that Host, sent with node's http client for full control over the headers (a
browser would refuse the Secure cookies over plain HTTP, which is fine: in use the hop to the
browser is HTTPS).
*/

test.describe.configure({ mode: 'serial' })

const REPO = path.resolve('.')
const HOST = 'proj.edit.dev.example.test'
const LIST = 'https://dev.example.test'
const EDIT = 'edit_key_for_the_global_keys_spec'
const VIEW = 'view_key_for_the_global_keys_spec'
let dir = ''
let tunnelPort = 0
let port = 0
let server: ChildProcess | undefined
let revokedServer: Server | undefined
let revokedPort = 0
/** What the stand-in for the box's revoked.txt answers. */
const revokedList = { status: 200, body: 'revokedd01\n' }

/** A pass for `device`, signed with the workspace's edit key (or `key`). */
const passFor = (device: string, key = EDIT, exp = Date.now() + 86400_000) =>
  `tosi_pass=${signPass(
    { device, domain: 'dev.example.test', label: '', exp },
    key
  )}`
const PASS = passFor('activedev1')

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, () => {
      const { port } = probe.address() as { port: number }
      probe.close(() => resolve(port))
    })
  })

interface Reply {
  status: number
  headers: Record<string, string | string[] | undefined>
  body: string
}

/** One request to the tunnel listener, as Caddy would forward it. */
const viaTunnel = (
  pathname: string,
  opts: {
    method?: string
    headers?: Record<string, string>
    body?: string
  } = {}
) =>
  new Promise<Reply>((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port: tunnelPort,
        path: pathname,
        method: opts.method ?? 'GET',
        headers: { host: HOST, ...opts.headers },
      },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () =>
          resolve({ status: res.statusCode!, headers: res.headers, body })
        )
      }
    )
    req.once('error', reject)
    req.end(opts.body)
  })

const navigate = (cookie: string, pathname = '/') =>
  viaTunnel(pathname, {
    headers: { cookie, 'sec-fetch-mode': 'navigate', accept: 'text/html' },
  })

/** The session cookie a 302 handed over, as `name=value`. */
const sessionFrom = (reply: Reply) => {
  const set = [reply.headers['set-cookie'] ?? []].flat()
  const cookie = set.find((c) => c.startsWith('tosi_dev_session='))
  expect(cookie, 'a session cookie').toBeTruthy()
  expect(cookie).toContain('Max-Age=86400')
  return cookie!.split(';')[0]
}

const save = (cookie: string, origin: string) =>
  viaTunnel('/__docstore/data', {
    method: 'POST',
    headers: {
      cookie,
      origin,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      file: 'static/levels/ocean.json',
      content: '{"name":"saved"}\n',
    }),
  })

test.beforeAll(async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'one server is enough to test a server')
  test.setTimeout(120_000)
  dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'tosijs-keys-')))
  mkdirSync(path.join(dir, 'docs'))
  writeFileSync(path.join(dir, 'docs/index.html'), '<!doctype html><p>home')
  mkdirSync(path.join(dir, 'static/levels'), { recursive: true })
  writeFileSync(path.join(dir, 'static/levels/ocean.json'), '{}\n')
  writeFileSync(path.join(dir, 'package.json'), '{"name":"keys-test"}\n')
  symlinkSync(path.join(REPO, 'tls'), path.join(dir, 'tls'))

  port = await freePort()
  tunnelPort = await freePort()
  revokedServer = createHttpServer((_req, res) => {
    res.writeHead(revokedList.status, { 'content-type': 'text/plain' })
    res.end(revokedList.body)
  })
  await new Promise<void>((resolve) => revokedServer!.listen(0, resolve))
  revokedPort = (revokedServer.address() as { port: number }).port
  await startServer()
})

/** Start the dev server on the spec's ports; called again to restart it. */
async function startServer(
  tunnel: Record<string, unknown> = {},
  env: Record<string, string> = {}
) {
  const config = {
    name: 'Keys Test',
    outputDir: 'docs',
    audit: false,
    editableData: ['static/levels'],
    preview: {
      host: 'nobody@example.invalid',
      tunnel: { url: `https://${HOST}`, localPort: tunnelPort, ...tunnel },
    },
  }
  server = spawn(
    'bun',
    [
      '-e',
      `
      import { devServer } from ${JSON.stringify(
        path.join(REPO, 'src/doc-system/site/index.ts')
      )}
      await devServer(${JSON.stringify(config)}, { build: () => {} })
      `,
    ],
    {
      cwd: dir,
      env: {
        // The developer's own settings must not reach this server: neither ~/local-secrets, nor
        // the same ones exported by their shell.
        ...Object.fromEntries(
          Object.entries(process.env).filter(([k]) => !k.startsWith('PREVIEW_'))
        ),
        HOME: dir,
        PORT: String(port),
        PREVIEW_EDIT_TOKEN: EDIT,
        PREVIEW_TOKEN: VIEW,
        DEV_SKIP_PREFLIGHT: '1',
        DEV_NO_WATCH: '1',
        HALTIJA_DEV: '0',
        TOSIJS_TRUST_LAN: '',
        TOSIJS_REVOKED_URL: `http://127.0.0.1:${revokedPort}/revoked.txt?d={domain}`,
        DEV_CHECKLIST_DIR: path.join(dir, 'checklist'),
        ...env,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  )
  let output = ''
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`dev server did not start:\n${output}`)),
      60_000
    )
    const listen = (chunk: Buffer) => {
      output += chunk
      if (output.includes('Tunnel listener on')) {
        clearTimeout(timer)
        resolve()
      }
    }
    server!.stdout!.on('data', listen)
    server!.stderr!.on('data', listen)
    server!.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`dev server exited ${code}:\n${output}`))
    })
  })
}

/** Stop the dev server and wait for it to go, as `bun --watch` does on a source edit. */
async function stopServer() {
  const exited = new Promise((resolve) => server!.once('exit', resolve))
  server!.kill('SIGTERM')
  await exited
}

test.afterAll(() => {
  server?.kill('SIGTERM')
  revokedServer?.close()
  if (dir) rmSync(dir, { recursive: true, force: true })
})

test('the edit key opens the workspace and can save from its own origin only', async () => {
  expect((await navigate('')).status, 'no key, no session').toBe(401)

  const exchanged = await navigate(PASS)
  expect(exchanged.status).toBe(302)
  expect(exchanged.headers.location).toBe('/')
  const session = sessionFrom(exchanged)

  const page = await navigate(`${PASS}; ${session}`)
  expect(page.status).toBe(200)
  expect(page.body).toContain('home')

  expect((await save(session, `https://${HOST}`)).status).toBe(200)
  // Every host under the preview domain is the same SITE, so its POSTs carry the cookie.
  expect((await save(session, 'https://other.dev.example.test')).status).toBe(
    403
  )
})

test('the view key opens the workspace read-only', async () => {
  const exchanged = await navigate(`tosi_preview=${VIEW}`)
  expect(exchanged.status).toBe(302)
  const session = sessionFrom(exchanged)
  expect((await navigate(session)).status).toBe(200)
  expect((await save(session, `https://${HOST}`)).status).toBe(403)
  // The edit key on top of a read-only session upgrades it.
  expect((await navigate(`${PASS}; ${session}`)).status).toBe(302)
})

test('the exchange never redirects off this origin', async () => {
  const reply = await navigate(PASS, '//evil.example/x')
  expect(reply.status).toBe(302)
  expect(reply.headers.location).toBe('/evil.example/x')
})

test('the raw edit key, a pass signed with another key, an expired or a revoked pass is no key', async () => {
  // Through 1.16.30 the cookie held the key itself; it could not be revoked per device.
  expect((await navigate(`tosi_edit=${EDIT}`)).status).toBe(401)
  expect((await navigate(passFor('activedev1', VIEW))).status).toBe(401)
  expect(
    (await navigate(passFor('activedev1', EDIT, Date.now() - 1))).status
  ).toBe(401)
  expect((await navigate(passFor('revokedd01'))).status).toBe(401)
  // A pass for a device not on the list still opens it.
  expect((await navigate(passFor('otherdev01'))).status).toBe(302)
})

test('a revoked device keeps view access, with one redirect, not a loop', async () => {
  // Every redeemed edit link also sets the view key, so a revoked device still holds it.
  // Tagging the view session with the revoked device made each request end it and grant
  // another: ERR_TOO_MANY_REDIRECTS (1.16.31 review, B1).
  const cookies = `${passFor('revokedd01')}; tosi_preview=${VIEW}`
  const first = await navigate(cookies)
  expect(first.status).toBe(302)
  const session = sessionFrom(first)
  const page = await navigate(`${cookies}; ${session}`)
  expect(page.status).toBe(200)
  expect(page.headers['set-cookie']).toBeUndefined()
  expect((await save(`${cookies}; ${session}`, `https://${HOST}`)).status).toBe(
    403
  )
})

test('a wrong key, or a key in the wrong cookie, is no key', async () => {
  expect((await navigate(`${PASS}x`)).status).toBe(401)
  expect((await navigate(`tosi_preview=${EDIT}`)).status).toBe(401)
  // A fetch is not a page load: no exchange, so no session.
  const fetched = await viaTunnel('/', {
    headers: { cookie: PASS, 'sec-fetch-mode': 'cors' },
  })
  expect(fetched.status).toBe(401)
  // Nor is one from a sibling workspace, which receives the same domain cookie.
  const sibling = await viaTunnel('/', {
    headers: {
      cookie: PASS,
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-site',
    },
  })
  expect(sibling.status).toBe(401)
})

test('the box root may ask what the reader can do here, and no one else may', async () => {
  const probe = (origin: string | undefined, cookie: string) =>
    viaTunnel('/__alive', {
      headers: { cookie, ...(origin ? { origin } : {}) },
    })
  const edit = await probe(LIST, PASS)
  expect(edit.status).toBe(200)
  expect(edit.headers['access-control-allow-origin']).toBe(LIST)
  expect(edit.headers['access-control-allow-credentials']).toBe('true')
  expect(JSON.parse(edit.body)).toEqual({ name: 'Keys Test', access: 'edit' })
  expect(JSON.parse((await probe(LIST, `tosi_preview=${VIEW}`)).body)).toEqual({
    name: 'Keys Test',
    access: 'view',
  })
  expect(JSON.parse((await probe(LIST, '')).body).access).toBe(null)

  const elsewhere = await probe('https://evil.example', PASS)
  expect(elsewhere.status).toBe(204)
  expect(elsewhere.headers['access-control-allow-origin']).toBeUndefined()
  // The tunnel bin's own liveness check is unchanged.
  expect((await probe(undefined, '')).status).toBe(204)
})

/** Ask the dev server for a link, as `tosijs-tunnel` does: loopback, the main listener. */
const devlink = (query: string, headers: Record<string, string> = {}) =>
  new Promise<{ status: number; body: any }>((resolve, reject) => {
    const req = httpsRequest(
      {
        host: '127.0.0.1',
        port,
        path: `/__devlink${query}`,
        headers,
        rejectUnauthorized: false,
      },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () =>
          resolve({
            status: res.statusCode!,
            body: body.startsWith('{') ? JSON.parse(body) : body,
          })
        )
      }
    )
    req.once('error', reject)
    req.end()
  })

test('a single-use link opens the workspace and hands this browser the global key', async () => {
  // The link carries a one-use code, never the key; the key arrives as a domain cookie.
  const { status, body } = await devlink('?global=edit&domain=dev.example.test')
  expect(status).toBe(200)
  expect(body.url).not.toContain(EDIT)
  const code = new URL(body.url).searchParams.get('t')!
  const redeemed = await navigate('', `/?t=${code}`)
  expect(redeemed.status).toBe(302)
  const cookies = [redeemed.headers['set-cookie'] ?? []].flat()
  expect(cookies.some((c) => c.startsWith('tosi_dev_session='))).toBe(true)
  // A pass for one device, never the key; the view key for the box's list and static
  // previews; and any raw edit key an earlier version left, expired.
  expect(body.device).toMatch(/^[a-z0-9]{10}$/)
  const pass = cookies.find((c) => c.startsWith('tosi_pass='))!
  expect(pass).toContain(
    '; Domain=.dev.example.test; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax'
  )
  expect(pass).not.toContain(EDIT)
  expect(
    cookies.some((c) =>
      c.startsWith(`tosi_preview=${VIEW}; Domain=.dev.example.test;`)
    )
  ).toBe(true)
  expect(cookies).toContain(
    'tosi_edit=; Domain=.dev.example.test; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'
  )
  // The pass opens the workspace in a later visit, after the session is gone.
  expect((await navigate(pass.split(';')[0])).status).toBe(302)
  // Spent: a second browser gets nothing from it.
  const again = await navigate('', `/?t=${code}`)
  expect([again.headers['set-cookie'] ?? []].flat().join()).not.toContain(
    'tosi_pass='
  )
})

test('when the revoked list cannot be read, no pass is honoured', async () => {
  // A fresh device id: the server has no cached answer for this domain only if it never
  // fetched, so restart it with the list failing.
  revokedList.status = 500
  await stopServer()
  await startServer()
  try {
    expect((await navigate(PASS)).status).toBe(401)
    // The view key does not depend on the list.
    expect((await navigate(`tosi_preview=${VIEW}`)).status).toBe(302)
  } finally {
    revokedList.status = 200
    await stopServer()
    await startServer()
  }
})

test('a view link hands over the view key, and opens read-only', async () => {
  const { body } = await devlink('?global=view&domain=dev.example.test')
  const code = new URL(body.url).searchParams.get('t')!
  const redeemed = await navigate('', `/?t=${code}`)
  const cookies = [redeemed.headers['set-cookie'] ?? []].flat()
  expect(
    cookies.some((c) =>
      c.startsWith(`tosi_preview=${VIEW}; Domain=.dev.example.test;`)
    )
  ).toBe(true)
  expect(cookies.join()).not.toContain('tosi_edit=')
  const session = cookies
    .find((c) => c.startsWith('tosi_dev_session='))!
    .split(';')[0]
  expect((await save(session, `https://${HOST}`)).status).toBe(403)
})

test('no granting link for a domain the workspace is not under', async () => {
  for (const domain of ['elsewhere.test', 'test', 'xample.test']) {
    const { status, body } = await devlink(`?global=edit&domain=${domain}`)
    expect(status).toBe(400)
    expect(body.error).toContain('is not a domain')
  }
  expect((await devlink('?global=admin&domain=dev.example.test')).status).toBe(
    400
  )
})

test('a page in the browser cannot mint links', async () => {
  // Every code is a live credential, and a granting one carries the box's key.
  for (const headers of [
    { 'sec-fetch-site': 'cross-site' },
    { origin: 'https://evil.example' },
  ] as Record<string, string>[]) {
    expect(
      (await devlink('?global=view&domain=dev.example.test', headers)).status
    ).toBe(404)
    expect((await devlink('', headers)).status).toBe(404)
  }
})

test('outstanding single-use global links are capped', async () => {
  let minted = 0
  for (; minted < 40; minted++) {
    const { status, body } = await devlink(
      '?global=view&domain=dev.example.test'
    )
    if (status !== 200) {
      expect(status).toBe(400)
      expect(body.error).toContain('already outstanding')
      break
    }
  }
  expect(minted).toBeLessThanOrEqual(32)
  expect(minted).toBeGreaterThan(25)
})

/*
A restart must not cost a key holder their session (the maintainer, 2026-10-20). `bun start`
runs under `bun --watch`, whose graph holds the component sources, so editing an example in a
doc comment restarts the whole process. Sessions live in memory and die with it; the key cookie
is what brings the reader back.
*/
test('a restart costs a key holder nothing', async () => {
  const before = sessionFrom(await navigate(PASS))
  expect((await save(before, `https://${HOST}`)).status).toBe(200)

  await stopServer()
  await startServer()

  // A save from the page that was open across the restart: renewed in place, no reload.
  const key = PASS
  const stale = `${key}; ${before}`
  const saved = await save(stale, `https://${HOST}`)
  expect(saved.status).toBe(200)
  const renewed = [saved.headers['set-cookie'] ?? []]
    .flat()
    .find((c) => c.startsWith('tosi_dev_session='))
  expect(renewed, 'the save hands back a fresh session').toBeTruthy()
  expect((await save(renewed!.split(';')[0], `https://${HOST}`)).status).toBe(
    200
  )
  // A sibling workspace's page shares the key cookie, and must not spend it here.
  const sibling = await save(stale, 'https://other.dev.example.test')
  expect(sibling.status).not.toBe(200)
  expect(sibling.headers['set-cookie']).toBeUndefined()
  // Nor may a request with no evidence of where it came from.
  const bare = await viaTunnel('/__docstore/data', {
    method: 'POST',
    headers: { cookie: stale, 'content-type': 'application/json' },
    body: '{}',
  })
  expect(bare.status).toBe(401)
  expect(bare.headers['set-cookie']).toBeUndefined()

  // The reload: the stale session plus the key cookie is exchanged for a fresh session.
  const reloaded = await navigate(`${PASS}; ${before}`)
  expect(reloaded.status).toBe(302)
  const after = sessionFrom(reloaded)
  expect(after).not.toBe(before)
  expect((await navigate(`${PASS}; ${after}`)).status).toBe(200)
  expect((await save(after, `https://${HOST}`)).status).toBe(200)
})

/*
#3505 / board #3506: a refused code says whether it was mistyped, spent or expired, through the
real request path (dev-server.ts, the refusal branch that calls linkRejection).
*/
const codeOf = (url: string) => new URL(url).searchParams.get('t')!
/** The code with one letter changed, still a letter of the alphabet. */
const typoOf = (code: string) => (code[0] === 'A' ? 'B' : 'A') + code.slice(1)

test('a one-letter typo gets the code box back, with the typed code in it', async () => {
  const code = codeOf((await devlink('')).body.url)
  const typo = typoOf(code)
  const refused = await navigate('', `/?t=${typo}`)
  expect(refused.status).toBe(401)
  expect(refused.body).toContain('No live link has the code')
  expect(refused.body).toContain(`value="${typo}"`)
  expect(refused.body).not.toContain('has been used')
  // The real code still opens it.
  expect((await navigate('', `/?t=${code}`)).status).toBe(302)
})

test('a single-use code redeemed twice says it has been used', async () => {
  const { body } = await devlink('?global=view&domain=dev.example.test')
  const code = codeOf(body.url)
  expect((await navigate('', `/?t=${code}`)).status).toBe(302)
  const again = await navigate('', `/?t=${code.toLowerCase()}`)
  expect(again.status).toBe(401)
  expect(again.body).toContain('That invite link has been used')
  expect(again.body).not.toContain('No live link has the code')
})

test('a code past its window says it has expired', async () => {
  // 0.02 minutes: a link that expires 1.2s after it is printed.
  await stopServer()
  await startServer({ linkTtlMinutes: 0.02 })
  try {
    const code = codeOf((await devlink('')).body.url)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const late = await navigate('', `/?t=${code}`)
    expect(late.status).toBe(401)
    expect(late.body).toContain('That invite link has expired')
  } finally {
    await stopServer()
    await startServer()
  }
})

/*
#3416: a plain `--link` / `--share` session survives a restart for a day, through a signed link
pass in a host-only cookie, signed with a per-project secret kept on disk.
*/
const linkPassFrom = (reply: Reply) => {
  const set = [reply.headers['set-cookie'] ?? []].flat()
  return set.find((c) => c.startsWith('__Host-tosi_link_pass='))
}
/** The session a pass was traded for: it lives as long as the pass has left, not a day. */
const sessionFromPass = (reply: Reply) =>
  [reply.headers['set-cookie'] ?? []]
    .flat()
    .find((c) => c.startsWith('tosi_dev_session='))!
    .split(';')[0]
const redeemPlain = async (query = '') => {
  const redeemed = await navigate(
    '',
    `/?t=${codeOf((await devlink(query)).body.url)}`
  )
  expect(redeemed.status).toBe(302)
  const cookies = [redeemed.headers['set-cookie'] ?? []].flat()
  const session = cookies
    .find((c) => c.startsWith('tosi_dev_session='))!
    .split(';')[0]
  const pass = linkPassFrom(redeemed)
  expect(pass, 'a link pass').toBeTruthy()
  return { session, pass: pass!.split(';')[0], setCookie: pass! }
}

test('a plain link session survives a restart, for the kind and host it was issued for', async () => {
  const edit = await redeemPlain()
  expect(edit.setCookie).toContain(
    '; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax'
  )
  expect(edit.setCookie).not.toContain('Domain=')
  const share = await redeemPlain('?share=1')
  // The secret: created on first use, owner-only, outside the output, ignoring itself.
  const secretFile = path.join(dir, '.tosijs-dev/session-secret')
  expect(statSync(secretFile).mode & 0o777).toBe(0o600)
  expect(
    readFileSync(path.join(dir, '.tosijs-dev/.gitignore'), 'utf8')
  ).toContain('*')

  await stopServer()
  await startServer()

  // Before #3416 this was the "dev server restarted" wall.
  expect((await navigate(edit.session)).status).toBe(401)
  const reloaded = await navigate(`${edit.pass}; ${edit.session}`)
  expect(reloaded.status).toBe(302)
  const renewed = [reloaded.headers['set-cookie'] ?? []]
    .flat()
    .find((c) => c.startsWith('tosi_dev_session='))!
  // No longer than the pass has left: it does not stretch the day.
  const maxAge = Number(/Max-Age=(\d+)/.exec(renewed)![1])
  expect(maxAge).toBeLessThan(86400)
  expect(maxAge).toBeGreaterThan(86000)
  expect(linkPassFrom(reloaded), 'the pass is not re-issued').toBeUndefined()
  const fresh = renewed.split(';')[0]
  expect((await navigate(fresh)).status).toBe(200)
  expect((await save(fresh, `https://${HOST}`)).status).toBe(200)

  // A save from a page left open across the restart renews in place, as for a key holder.
  await stopServer()
  await startServer()
  const inPlace = await save(`${edit.pass}; ${fresh}`, `https://${HOST}`)
  expect(inPlace.status).toBe(200)

  // The share link's pass comes back read-only.
  const viewed = await navigate(`${share.pass}; ${share.session}`)
  expect(viewed.status).toBe(302)
  const viewSession = [viewed.headers['set-cookie'] ?? []]
    .flat()
    .find((c) => c.startsWith('tosi_dev_session='))!
    .split(';')[0]
  expect((await navigate(viewSession)).status).toBe(200)
  expect((await save(viewSession, `https://${HOST}`)).status).toBe(403)

  // Bound to its host: the same cookie, presented to another workspace name, is nothing.
  const elsewhere = await viaTunnel('/', {
    headers: {
      host: 'other.edit.dev.example.test',
      cookie: edit.pass,
      'sec-fetch-mode': 'navigate',
    },
  })
  expect(elsewhere.status).toBe(401)

  // Rotating the secret (deleting it) ends every pass at once, without a restart.
  rmSync(secretFile)
  expect((await navigate(edit.pass)).status).toBe(401)
})

// The 1.16.35 review: a secret that goes bad while the server runs cost every tunnelled request
// a 500, and a redeemed link was spent and then answered 500. It now costs restart survival only.
test('a secret gone bad turns link passes off, and nothing else', async () => {
  const before = await redeemPlain()
  const secretFile = path.join(dir, '.tosijs-dev/session-secret')
  chmodSync(secretFile, 0o644)
  try {
    expect((await navigate('')).status).toBe(401)
    expect((await navigate(before.pass)).status).toBe(401)
    const redeemed = await navigate(
      '',
      `/?t=${codeOf((await devlink('')).body.url)}`
    )
    expect(redeemed.status).toBe(302)
    const session = [redeemed.headers['set-cookie'] ?? []]
      .flat()
      .find((c) => c.startsWith('tosi_dev_session='))!
      .split(';')[0]
    expect(
      linkPassFrom(redeemed),
      'no pass without a sound secret'
    ).toBeUndefined()
    expect((await navigate(session)).status).toBe(200)
    // A loose secret at launch is the same: the server starts (a filesystem that keeps no
    // modes would otherwise never start again after its first link).
    await stopServer()
    await startServer()
    expect((await navigate('')).status).toBe(401)
  } finally {
    chmodSync(secretFile, 0o600)
  }
})

// #6042: a service the reader is signed in to vouches for them, in place of a link and a code.
/** A key the stand-in for the service's command takes, once: 43 of a letter from g to k. */
const keyOf = (letter: string) => letter.repeat(43)
const visitorSettings = () => {
  const check = path.join(dir, 'check.ts')
  writeFileSync(
    check,
    `import { appendFileSync, existsSync, writeFileSync } from 'fs'
     const [key, origin] = process.argv.slice(-2)
     appendFileSync(${JSON.stringify(path.join(dir, 'asked'))}, key[0])
     const spent = ${JSON.stringify(path.join(dir, 'spent-'))} + key[0]
     if (!/^([g-k])\\1+$/.test(key) || origin !== 'https://${HOST}' || existsSync(spent)) {
       console.error('not a good key'); process.exit(1)
     }
     writeFileSync(spent, ''); console.log('Reader')`
  )
  mkdirSync(path.join(dir, 'checklist'), { recursive: true })
  execFileSync(
    'bun',
    [
      path.join(REPO, 'bin/checklist.ts'),
      'post',
      '-',
      '--dir=checklist',
      '--replace',
    ],
    {
      cwd: dir,
      input: JSON.stringify({ title: 'T', items: [{ id: 'a', text: 'A' }] }),
      env: { ...process.env, DEV_CHECKLIST_DIR: path.join(dir, 'checklist') },
    }
  )
  return {
    PREVIEW_VISITOR_CHECK: `bun ${check}`,
    PREVIEW_VISITOR_SIGN_IN: 'https://who.example.test/?open={url}',
  }
}
/** The first letters of the keys the command has been asked about. */
const asked = () => {
  try {
    return readFileSync(path.join(dir, 'asked'), 'utf8')
  } catch {
    return ''
  }
}
const own = { origin: `https://${HOST}`, 'content-type': 'application/json' }
const list = (cookie: string, headers: Record<string, string> = {}) =>
  viaTunnel('/__checklist', { headers: { cookie, ...own, ...headers } })
const answer = async (cookie: string, headers = {}) => {
  const { body } = await list(cookie)
  return viaTunnel('/__checklist/answer', {
    method: 'POST',
    headers: { cookie, ...own, ...headers },
    body: JSON.stringify({
      listId: body.startsWith('{') ? JSON.parse(body).list?.id : '',
      itemId: 'a',
      verdict: 'pass',
      comment: '',
    }),
  })
}

test('a visitor another service knows can view and answer the checklist, and write nothing', async () => {
  const GOOD = keyOf('g')
  const settings = visitorSettings()

  // Not set up: there is no such door, and the gate doesn't mention one.
  const closed = await navigate('', `/__enter?token=${GOOD}`)
  expect(closed.status).toBe(401)
  expect(closed.body).not.toContain('Sign in')

  await stopServer()
  await startServer({}, settings)

  const gate = await navigate('', '/menu/?a=1&b=2')
  expect(gate.status).toBe(401)
  expect(gate.body).toContain(
    `href="https://who.example.test/?open=${encodeURIComponent(
      `https://${HOST}/menu/?a=1&b=2`
    )}"`
  )

  // A key the service doesn't stand behind.
  const refused = await navigate('', `/__enter?token=${'x'.repeat(43)}&to=/a/`)
  expect(refused.status).toBe(401)
  expect(refused.headers['set-cookie']).toBeUndefined()

  // `to` can't leave this origin, and the key isn't in the address any more.
  const entered = await navigate(
    '',
    `/__enter?token=${GOOD}&to=${encodeURIComponent('//evil.example/x?y=1')}`
  )
  expect(entered.status).toBe(302)
  expect(entered.headers.location).toBe('/evil.example/x?y=1')
  const session = sessionFrom(entered)
  const pass = linkPassFrom(entered)!
  expect((await navigate('', `/__enter?token=${GOOD}`)).status).toBe(401)

  expect((await navigate(session)).status).toBe(200)
  expect((await answer(session)).status).toBe(200)
  expect((await save(session, `https://${HOST}`)).status).toBe(403)
  const read = await viaTunnel(
    '/__docstore/data?file=static/levels/ocean.json',
    { headers: { cookie: session, ...own } }
  )
  expect(read.status).toBe(403)
  // From a sibling host's page, which is sent the same cookies, no.
  expect(
    (await answer(session, { origin: 'https://other.dev.example.test' })).status
  ).toBe(403)

  // A view link's session still can't answer: only somebody vouched for.
  const viewer = sessionFrom(await navigate(`tosi_preview=${VIEW}`))
  expect((await list(viewer)).status).toBe(403)

  // An edit session that comes in this way keeps what it had.
  const editor = sessionFrom(await navigate(PASS))
  const kept = await navigate(editor, `/__enter?token=${GOOD}&to=/menu/`)
  expect(kept.status).toBe(302)
  expect(kept.headers['set-cookie']).toBeUndefined()

  // Across a restart, for the day: still the checklist, still no files.
  await stopServer()
  await startServer({}, settings)
  const back = sessionFromPass(await navigate(pass))
  expect((await answer(back)).status).toBe(200)
  expect((await save(back, `https://${HOST}`)).status).toBe(403)
})

test('coming in by another service never costs what a browser had', async () => {
  const settings = visitorSettings()
  await stopServer()
  await startServer({}, settings)
  const edit = await redeemPlain()

  // After a restart the edit session is dead and its pass is not: that comes first.
  await stopServer()
  await startServer({}, settings)
  const before = asked()
  const both = `${edit.pass}; ${edit.session}`
  const door = `/__enter?token=${keyOf('h')}&to=/menu/`
  const back = await navigate(both, door)
  expect(back.status).toBe(302)
  expect(back.headers.location).toBe(door)
  expect(linkPassFrom(back)).toBeUndefined()
  const session = sessionFromPass(back)
  const through = await navigate(`${edit.pass}; ${session}`, door)
  expect(through.headers.location).toBe('/menu/')
  expect(through.headers['set-cookie']).toBeUndefined()
  expect((await save(session, `https://${HOST}`)).status).toBe(200)
  expect(asked()).toBe(before)

  // A page load only: an <img> or an <iframe> on somebody's site can't ask, and nor can what is
  // not an address.
  for (const [mode, dest] of [
    ['no-cors', 'image'],
    ['navigate', 'iframe'],
  ]) {
    const embedded = await viaTunnel(`/__enter?token=${keyOf('i')}`, {
      headers: {
        'sec-fetch-mode': mode,
        'sec-fetch-dest': dest,
        'sec-fetch-site': 'cross-site',
      },
    })
    expect(embedded.status).toBe(401)
  }
  const odd = await navigate('', '/__enter?to=%09//x:99999999/')
  expect(odd.status).toBe(401)
  expect(asked()).toBe(before)

  // A second tap, with the key spent: they are in already.
  const visitor = await navigate('', `/__enter?token=${keyOf('i')}`)
  const inside = sessionFrom(visitor)
  const again = await navigate(inside, `/__enter?token=${keyOf('i')}&to=/menu/`)
  expect(again.status).toBe(302)
  expect(again.headers.location).toBe('/menu/')
  expect((await answer(inside)).status).toBe(200)

  // Turned off, a pass from before opens the pages, as a view link's does, and no checklist.
  const pass = linkPassFrom(visitor)!.split(';')[0]
  await stopServer()
  await startServer()
  const after = sessionFromPass(await navigate(pass))
  expect((await navigate(after)).status).toBe(200)
  expect((await answer(after)).status).toBe(403)
})
