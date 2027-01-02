import { afterEach, beforeEach, expect, test } from 'bun:test'
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import { watchTree } from './watch-tree.js'

let dir: string
let stop: () => void
let seen: Set<string>
const at = (file: string) => path.join(dir, file)
const write = (file: string) => writeFileSync(at(file), String(Math.random()))

beforeEach(async () => {
  dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'tosi-watch-')))
  mkdirSync(at('src/deep'), { recursive: true })
  write('src/deep/a.ts')
  write('README.md')
  // macOS goes on telling of these for a moment.
  await Bun.sleep(300)
})
afterEach(() => {
  stop()
  rmSync(dir, { recursive: true, force: true })
})

let told: string[]
async function watching(...wanted: string[]): Promise<void> {
  seen = new Set()
  told = []
  stop = watchTree(wanted.map(at), (file) => {
    told.push(path.relative(dir, file))
    seen.add(path.relative(dir, file))
  })
  await Bun.sleep(100)
}

/** Does this, and gives what was said to have changed by the time that `file` was. */
async function said(file: string, act: () => void): Promise<string[]> {
  seen.clear()
  act()
  for (let i = 0; i < 100 && !seen.has(file); i++) await Bun.sleep(50)
  await Bun.sleep(50)
  return [...seen]
}

test('a file in a folder, however deep: written, new, and deleted', async () => {
  await watching('src')
  const deep = 'src/deep/a.ts'
  expect(await said(deep, () => write(deep))).toEqual([deep])
  const made = 'src/new/b.ts'
  const make = () => {
    mkdirSync(at('src/new'))
    write(made)
  }
  expect(await said(made, make)).toContain(made)
  expect(await said(made, () => write(made))).toContain(made)
  expect(await said(deep, () => rmSync(at(deep)))).toContain(deep)
}, 30_000)

test('a file by name, each time an editor puts a new one in its place', async () => {
  await watching('README.md')
  const save = () => {
    write('README.tmp')
    renameSync(at('README.tmp'), at('README.md'))
  }
  for (let i = 0; i < 3; i++)
    expect(await said('README.md', save)).toEqual(['README.md'])
}, 30_000)

test('a folder that is not there yet, nor the one it will be in', async () => {
  await watching('demo/src')
  mkdirSync(at('demo'))
  await Bun.sleep(300)
  expect([...seen]).toEqual([])
  const make = () => mkdirSync(at('demo/src'))
  expect(await said('demo/src', make)).toContain('demo/src')
  const file = 'demo/src/a.ts'
  expect(await said(file, () => write(file))).toContain(file)
}, 30_000)

test('a path inside another is told of once, and by a link to elsewhere, still', async () => {
  symlinkSync(at('README.md'), at('src/linked.md'))
  await Bun.sleep(300)
  await watching('src/deep/a.ts', 'src', 'src/deep', 'src/linked.md')
  const deep = 'src/deep/a.ts'
  write(deep)
  // Longer than it takes to look at a file.
  await Bun.sleep(800)
  expect([...seen]).toEqual([deep])
  const times = told.length
  stop()
  await watching('src')
  write(deep)
  await Bun.sleep(800)
  expect(times).toBe(told.length)
  stop()
  await watching('src', 'src/linked.md')
  const linked = 'src/linked.md'
  expect(await said(linked, () => write('README.md'))).toEqual([linked])
}, 30_000)

test('not what an editor keeps beside a file', async () => {
  await watching('src')
  const made = 'src/deep/b.ts'
  const open = () => {
    for (const file of ['.a.ts.swp', '.a.ts.swx', 'a.ts~'])
      write(`src/deep/${file}`)
    write(made)
  }
  expect(await said(made, open)).toEqual([made])
}, 30_000)

test('a folder that is deleted and made again', async () => {
  await watching('src')
  rmSync(at('src'), { recursive: true })
  await Bun.sleep(700)
  mkdirSync(at('src'))
  await Bun.sleep(700)
  const file = 'src/c.ts'
  expect(await said(file, () => write(file))).toContain(file)
  // And at once, as git does it
  rmSync(at('src'), { recursive: true })
  mkdirSync(at('src'))
  await Bun.sleep(700)
  expect(await said(file, () => write(file))).toContain(file)
}, 30_000)

test('a folder that is a link to one elsewhere', async () => {
  symlinkSync(at('src'), at('linked'))
  await watching('linked')
  const file = 'linked/deep/a.ts'
  expect(await said(file, () => write('src/deep/a.ts'))).toContain(file)
}, 30_000)
