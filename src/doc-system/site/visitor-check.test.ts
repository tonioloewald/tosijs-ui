import { test, expect, describe, afterAll } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import {
  resolveVisitorSettings,
  visitorAddress,
  visitorCheck,
  visitorSignInUrl,
} from './visitor-check'

const dir = mkdtempSync(path.join(tmpdir(), 'visitor-'))
afterAll(() => rmSync(dir, { recursive: true }))

const KEY = 'k'.repeat(43)
const ORIGIN = 'https://proj.dev.example.test'
let n = 0
/** A command that runs this body, with the arguments it was given in `args`. */
const command = (body: string): string[] => {
  const file = path.join(dir, `check-${n++}.ts`)
  writeFileSync(file, `const args = process.argv.slice(2)\n${body}`)
  return [process.execPath, file, 'visitor']
}
const quick = { refusedMs: 0 }

describe('the command that vouches for a visitor', () => {
  test('gets the key and the origin as arguments, and says who it is', async () => {
    const ask = visitorCheck(
      command(`console.log(args.join('|').slice(0, 60)); console.log('more')`),
      quick
    )
    expect(await ask(KEY, ORIGIN)).toEqual({
      name: `visitor|--|${KEY}|${ORIGIN}`.slice(0, 60),
    })
  })

  test('is refused with its reason when it says no', async () => {
    const ask = visitorCheck(
      command(`console.error('used already\\nstack'); process.exit(1)`),
      quick
    )
    expect(await ask(KEY, ORIGIN)).toEqual({ refused: 'used already' })
  })

  test('a name is one line that a terminal can print', async () => {
    const ask = visitorCheck(
      command(`console.log('\\u001b[2JTonio\\u0007 L.')`),
      quick
    )
    expect(await ask(KEY, ORIGIN)).toEqual({ name: '[2JTonio L.' })
  })

  test('that never answers, or isn’t there, lets nobody in', async () => {
    const slow = visitorCheck(command(`await Bun.sleep(60_000)`), {
      ...quick,
      timeoutMs: 200,
    })
    expect(await slow(KEY, ORIGIN)).toEqual({ refused: 'no answer in 0.2 s' })
    const missing = visitorCheck(['no-such-command-here'], quick)
    expect(await missing(KEY, ORIGIN)).toMatchObject({
      refused: expect.stringContaining('could not run no-such-command-here'),
    })
  })

  test('the time limit ends what the command started too', async () => {
    const ask = visitorCheck(
      command(
        `Bun.spawn(['sleep', '4'], { stdout: 'inherit', stderr: 'inherit' }); await Bun.sleep(60_000)`
      ),
      { ...quick, timeoutMs: 500 }
    )
    const asked = Date.now()
    expect(await ask(KEY, ORIGIN)).toEqual({ refused: 'no answer in 0.5 s' })
    expect(Date.now() - asked).toBeLessThan(3000)
  })

  test('that is killed lets nobody in, whoever it had named', async () => {
    const ask = visitorCheck(
      command(
        `require('fs').writeSync(1, 'Tonio L.\\n'); process.kill(process.pid, 'SIGKILL'); await Bun.sleep(60_000)`
      ),
      quick
    )
    expect(await ask(KEY, ORIGIN)).toEqual({ refused: 'it was stopped' })
  })

  test('a check still running ends with the server', async () => {
    const file = path.join(dir, 'server.ts')
    const pidFile = path.join(dir, 'pid')
    const [bun, check] = command(
      `require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid))
       await Bun.sleep(60_000)`
    )
    writeFileSync(
      file,
      `import { visitorCheck } from ${JSON.stringify(path.join(import.meta.dir, 'visitor-check.ts'))}
       import { existsSync } from 'fs'
       void visitorCheck(${JSON.stringify([bun, check])})('${KEY}', '${ORIGIN}')
       while (!existsSync(${JSON.stringify(pidFile)})) await Bun.sleep(20)
       await Bun.sleep(50)
       process.exit(0)`
    )
    await Bun.spawn([bun, file]).exited
    const pid = Number(readFileSync(pidFile, 'utf8'))
    const alive = () => {
      try {
        return process.kill(pid, 0)
      } catch {
        return false
      }
    }
    for (let tries = 0; alive() && tries < 50; tries++) await Bun.sleep(20)
    expect(alive()).toBe(false)
  })

  test('late is a no, even from a command that exits 0 when it is stopped', async () => {
    const ask = visitorCheck(
      command(
        `process.on('SIGTERM', () => process.exit(0)); console.log('Late'); await Bun.sleep(60_000)`
      ),
      { ...quick, timeoutMs: 500 }
    )
    expect(await ask(KEY, ORIGIN)).toEqual({ refused: 'no answer in 0.5 s' })
  })

  test('a yes doesn’t wait for what the command left running', async () => {
    const ask = visitorCheck(
      command(
        `Bun.spawn(['sleep', '4'], { stdout: 'inherit', stderr: 'inherit' }).unref()
         console.log('Reader'); process.exit(0)`
      ),
      quick
    )
    const asked = Date.now()
    expect(await ask(KEY, ORIGIN)).toEqual({ name: 'Reader' })
    expect(Date.now() - asked).toBeLessThan(3000)
  })

  test('a key can’t be read as an option', async () => {
    // As a shell script reads its options: -h prints help, and exits 0.
    const file = path.join(dir, 'options.sh')
    writeFileSync(
      file,
      `while getopts h o; do echo usage; exit 0; done
       shift $((OPTIND - 1)); echo "no: $1" >&2; exit 1`
    )
    const key = `-${'h'.repeat(42)}`
    const ask = visitorCheck(['sh', file], quick)
    expect(await ask(key, ORIGIN)).toEqual({ refused: `no: ${key}` })
  })

  test('an exit 0 that names nobody is not a yes', async () => {
    const ask = visitorCheck(command(`process.exit(0)`), quick)
    expect(await ask(KEY, ORIGIN)).toHaveProperty('refused')
  })

  test('is not run for what can’t be a key', async () => {
    const ran = path.join(dir, 'ran')
    writeFileSync(ran, '')
    const ask = visitorCheck(
      command(
        `require('fs').appendFileSync(${JSON.stringify(ran)}, 'x'); process.exit(0)`
      ),
      quick
    )
    for (const key of ['', 'short', '--help', `${KEY}k`, `${KEY.slice(1)} `])
      expect(await ask(key, ORIGIN)).toBe('refused')
    expect(readFileSync(ran, 'utf8')).toBe('')
  })

  test('runs a few at a time, and a refusal keeps its place for a while', async () => {
    const ask = visitorCheck(command(`process.exit(1)`), { refusedMs: 300 })
    const answers = await Promise.all(
      Array.from({ length: 6 }, () => ask(KEY, ORIGIN))
    )
    expect(answers.filter((answer) => answer === 'busy')).toHaveLength(2)
    expect(await ask(KEY, ORIGIN)).toBe('busy')
    await Bun.sleep(400)
    expect(await ask(KEY, ORIGIN)).toEqual({ refused: 'exit 1' })
  })
})

describe('one visitor', () => {
  const [A, B] = ['203.0.113.7', '203.0.113.8']

  test('can’t take every place, or use up everybody’s questions', async () => {
    const ran = path.join(dir, 'ran-for')
    writeFileSync(ran, '')
    const ask = visitorCheck(
      command(
        `require('fs').appendFileSync(${JSON.stringify(ran)}, 'x')
         if (!args.at(-2).startsWith('g')) process.exit(1)
         console.log('G')`
      ),
      { ...quick, badKeysMs: 3000 }
    )
    const both = await Promise.all([
      ask(KEY, ORIGIN, A),
      ask(KEY, ORIGIN, A),
      ask(KEY, ORIGIN, B),
    ])
    expect(both).toEqual([{ refused: 'exit 1' }, 'busy', { refused: 'exit 1' }])

    const GOOD = 'g'.repeat(43)
    const started = Date.now()
    for (let bad = 1; bad < 3; bad++) {
      await Bun.sleep(5)
      expect(await ask(KEY, ORIGIN, A)).toEqual({ refused: 'exit 1' })
    }
    await Bun.sleep(5)
    expect(await ask(GOOD, ORIGIN, A)).toBe('refused')
    expect(readFileSync(ran, 'utf8')).toHaveLength(4)
    // Somebody else is let in meanwhile, and so is this one a minute later.
    expect(await ask(GOOD, ORIGIN, B)).toEqual({ name: 'G' })
    await Bun.sleep(Math.max(0, started + 3000 - Date.now()) + 50)
    expect(await ask(GOOD, ORIGIN, A)).toEqual({ name: 'G' })
  })

  test('isn’t blamed for a service that doesn’t answer', async () => {
    const ask = visitorCheck(['no-such-command-here'], quick)
    for (let tries = 0; tries < 5; tries++) {
      expect(await ask(KEY, ORIGIN, A)).toHaveProperty('refused')
      await Bun.sleep(5)
    }
  })

  test('is known by the address the proxy saw, not one they wrote', () => {
    expect(visitorAddress(`1.2.3.4, ${A}`)).toBe(A)
    expect(visitorAddress(`::ffff:${A}`)).toBe(A)
    expect(visitorAddress(null)).toBe(undefined)
    expect(visitorAddress('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64')
    expect(visitorAddress('2001:DB8:1:2::9')).toBe('2001:db8:1:2::/64')
  })
})

describe('its settings', () => {
  const read =
    (values: Record<string, string>) =>
    (name: string): string | undefined =>
      values[name]

  test('are off unless there is a command', () => {
    expect(resolveVisitorSettings(read({}))).toEqual({
      settings: null,
      problems: [],
    })
    const { settings, problems } = resolveVisitorSettings(
      read({ PREVIEW_VISITOR_SIGN_IN: 'https://who.example/?open={url}' })
    )
    expect(settings).toBe(null)
    expect(problems).toHaveLength(1)
  })

  test('a sign-in address that isn’t https, or has nowhere to put the page, isn’t offered', () => {
    for (const signIn of ['http://who.example/{url}', 'https://who.example/']) {
      const { settings, problems } = resolveVisitorSettings(
        read({
          PREVIEW_VISITOR_CHECK: ' who  check ',
          PREVIEW_VISITOR_SIGN_IN: signIn,
        })
      )
      expect(settings).toEqual({ check: ['who', 'check'] })
      expect(problems).toHaveLength(1)
    }
  })

  test('the address carries where the visitor was going', () => {
    expect(
      visitorSignInUrl(
        { check: ['who'], signIn: 'https://who.example/?open={url}' },
        `${ORIGIN}/menu/?a=1&b=2`
      )
    ).toBe(
      'https://who.example/?open=https%3A%2F%2Fproj.dev.example.test%2Fmenu%2F%3Fa%3D1%26b%3D2'
    )
  })
})
