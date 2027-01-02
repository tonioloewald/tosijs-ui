/*
Finds the places where code uses a tosijs box as if it were its value (#6019). `if (app.flag)` is
always true, because a box is an object, and `tsc` doesn't say so.

tosijs has the check, in `tosijs/eslint`. Of the nine projects it was tried on three have ESLint, and
the mistakes were in one that doesn't, so a full build runs it as well. It reads types, and for that
it needs the compiler: loaded in a child process, whose memory goes with it.
*/

import { existsSync, readFileSync } from 'fs'
import { createRequire } from 'module'
import * as path from 'path'
import { runBounded } from './bounded-child.js'

export interface BoxMistake {
  /** As the program names it: an absolute path. */
  file: string
  line: number
  column: number
  message: string
}

export interface BoxCheck {
  mistakes: BoxMistake[]
  /** Why nothing was checked: no mistakes must not read as "nobody looked". */
  skipped?: string
}

const LIMIT_MS = 5 * 60_000

// What comes before it isn't ours: the child starts in the project's folder, and so with whatever
// its bunfig.toml preloads, which may print.
const ANSWER = '\nbox-check: '

const skip = (skipped: string): BoxCheck => ({ mistakes: [], skipped })

/** Checks the files of a tsconfig, with the `typescript` and the tosijs of the project at `root`. */
export async function checkBoxes(
  root: string,
  tsconfig = path.join(root, 'tsconfig.json')
): Promise<BoxCheck> {
  const self = path.join(import.meta.dir, 'box-check')
  const { stdout, stderr, code, timedOut } = await runBounded(
    [
      'bun',
      `${self}.${existsSync(`${self}.ts`) ? 'ts' : 'js'}`,
      root,
      tsconfig,
    ],
    { cwd: root, timeoutMs: LIMIT_MS, graceMs: 0 }
  )
  const [, answer] = stdout.split(ANSWER)
  if (code === 0 && answer) {
    try {
      // And it is one line, so nothing after it counts either.
      return JSON.parse(answer.split('\n')[0])
    } catch {
      return skip('its answer could not be read')
    }
  }
  return skip(
    timedOut
      ? `it was not done in ${LIMIT_MS / 1000} s`
      : stderr.trim() || 'it was stopped'
  )
}

/** Whether the project has tosijs of its own, and not only under tosijs-ui: if not, it has no boxes. */
export function usesTosijs(root: string): boolean {
  const file = path.join(root, 'package.json')
  if (!existsSync(file)) return false
  const pkg = JSON.parse(readFileSync(file, 'utf8'))
  return ['dependencies', 'devDependencies', 'peerDependencies'].some(
    (kind) => pkg[kind]?.tosijs !== undefined
  )
}

async function checkHere(root: string, tsconfig: string): Promise<BoxCheck> {
  if (!existsSync(tsconfig)) return skip('there is no tsconfig.json')
  const need = createRequire(path.join(root, 'package.json'))
  let ts: typeof import('typescript')
  try {
    ts = need('typescript')
  } catch {
    return skip('this project has no `typescript`')
  }
  if (!ts.createProgram)
    return skip(`\`typescript\` ${ts.version} has no API to do it with`)
  let check: (...args: unknown[]) => BoxMistake[]
  try {
    check = (await import(need.resolve('tosijs/eslint'))).checkBoxes
  } catch {
    return skip(
      'the check comes with tosijs 1.12, and this project has an older one'
    )
  }
  const read = ts.getParsedCommandLineOfConfigFile(
    tsconfig,
    {},
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic() {} }
  )
  if (!read?.fileNames.length) return skip(`${tsconfig} has no files`)
  const mistakes = check(ts, ts.createProgram(read.fileNames, read.options))
  return {
    mistakes: mistakes.map(({ file, line, column, message }) => ({
      file,
      line,
      column,
      message,
    })),
  }
}

if (import.meta.main) {
  const [root, tsconfig] = process.argv.slice(2)
  const answer = JSON.stringify(await checkHere(root, tsconfig))
  process.stdout.write(`${ANSWER}${answer}\n`)
}
