import { describe, expect, test } from 'bun:test'
import { autoTunnel, openLines, runOpened, words } from './auto-tunnel'

const ON: Record<string, string> = {
  PREVIEW_TUNNEL: 'auto',
  PREVIEW_HOST: 'me@box',
}
const ask = (
  /** the machine's own file */
  secrets: Record<string, string>,
  over: Partial<Parameters<typeof autoTunnel>[0]> = {}
) =>
  autoTunnel({
    hasTunnel: true,
    requireToken: true,
    env: {},
    readSecret: (name) => secrets[name],
    ...over,
  })

describe('does a dev server open its own tunnel?', () => {
  test('when the machine and the project both say so', () => {
    expect(ask(ON)).toEqual({ open: true, host: 'me@box', opened: undefined })
    expect(ask({ ...ON, PREVIEW_TUNNEL_OPENED: 'tell {url}' })).toEqual({
      open: true,
      host: 'me@box',
      opened: 'tell {url}',
    })
  })

  test('not when the machine doesn’t, and there is nothing to say about it', () => {
    expect(ask({ PREVIEW_HOST: 'me@box' })).toEqual({ open: false })
    expect(ask({ ...ON, PREVIEW_TUNNEL: 'off' })).toEqual({ open: false })
    // A project's own .env is in the environment.
    expect(ask({}, { env: ON })).toEqual({ open: false })
    expect(ask({ PREVIEW_TUNNEL: 'auto' }, { env: ON })).toMatchObject({
      why: expect.stringContaining('PREVIEW_HOST'),
    })
  })

  test('not one that anyone can read', () => {
    expect(ask(ON, { requireToken: false })).toMatchObject({
      open: false,
      why: expect.stringContaining('requireToken'),
    })
  })

  test('not for a project that hasn’t allowed it: it says how', () => {
    const answer = ask(ON, { hasTunnel: false })
    expect(answer).toMatchObject({ open: false })
    expect(answer).toHaveProperty(
      'why',
      expect.stringContaining('preview: { tunnel: {} }')
    )
  })

  test('not in CI, a test run, or where the tunnel is turned off', () => {
    expect(ask(ON, { env: { CI: 'true' } })).toEqual({ open: false })
    expect(ask(ON, { env: { DEV_NO_TUNNEL: '1' } })).toEqual({ open: false })
    expect(ask(ON, { testMode: true })).toEqual({ open: false })
    // Off is off, and not "set to something".
    for (const no of ['0', 'false', ''])
      expect(ask(ON, { env: { DEV_NO_TUNNEL: no, CI: no } })).toMatchObject({
        open: true,
      })
  })

  test('not for a second server, which would take the first one’s address', () => {
    expect(ask(ON, { env: { PORT: '8799' } })).toMatchObject({
      open: false,
      why: expect.stringContaining('PORT is set'),
    })
  })

  test('never to a host that only the repo names', () => {
    for (const secrets of [ON, { PREVIEW_TUNNEL: 'auto' }])
      expect(ask(secrets, { projectHost: 'root@elsewhere' })).toMatchObject({
        open: false,
      })
    expect(ask(ON, { projectHost: 'me@box' })).toMatchObject({ open: true })
  })

  test('a setting it doesn’t know is not a yes', () => {
    expect(ask({ ...ON, PREVIEW_TUNNEL: 'yes' })).toMatchObject({
      open: false,
      why: expect.stringContaining('auto or off'),
    })
  })
})

test('what it says matches who gets in', () => {
  const say = (over: object) =>
    openLines({
      url: 'https://a.test',
      visitors: false,
      ...over,
    }).join('\n')
  expect(say({})).toContain('Nobody gets in without a link')
  expect(say({ visitors: true })).toContain('PREVIEW_VISITOR_CHECK')
  expect(
    say({ visitors: true, signIn: 'https://who.test/?open={url}' })
  ).toContain('Sign in at who.test')
  // Codes are how a headset gets in, whoever else can sign in.
  for (const over of [{}, { visitors: true }])
    expect(say(over)).toContain('`tosijs-tunnel --link` gives a code')
})

describe('the command run when it opens', () => {
  test('is words, not a shell', async () => {
    expect(words(`tell {name} "Dev server" {url} --visit`)).toEqual([
      'tell',
      '{name}',
      'Dev server',
      '{url}',
      '--visit',
    ])
    // A name is one word, whatever is in it.
    expect(
      await runOpened(
        `test {name} = "a; exit 3"`,
        'a; exit 3',
        'https://a.test'
      )
    ).toBe(null)
  })

  test('that fails or isn’t there says so, and one that isn’t set is nothing', async () => {
    expect(await runOpened(undefined, 'a', 'u')).toBe(null)
    expect(await runOpened('false', 'a', 'u')).toBe('exit 1')
    // Nor does one that leaves something running, with its output still open, hold it up.
    const asked = Date.now()
    expect(await runOpened('sh -c "sleep 5 & exit 1"', 'a', 'u')).toBe('exit 1')
    expect(Date.now() - asked).toBeLessThan(3000)
    expect(await runOpened('no-such-command-here {url}', 'a', 'u')).toContain(
      'could not run no-such-command-here'
    )
  })
})
