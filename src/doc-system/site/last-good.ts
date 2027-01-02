/*
The last good copy of a folder that a build makes, kept beside it while the build makes the next one.

A build that fails then leaves the folder as it found it, and not empty, or half made: a site's folder
still serves, and a `dist/` isn't committed with the bundles missing (#4045). Renamed and not copied,
so it costs nothing.
*/
import { existsSync, renameSync, rmSync } from 'fs'

export interface LastGood {
  /** Where the copy is, or null when there was no folder to keep. */
  readonly path: string | null
  /** The build passed: the copy can go. */
  drop(): void
  /** The build failed: the folder is what it was, or gone if there was none. Throws if it can't be. */
  restore(): void
}

/** Move `dir` aside, as `<dir>.last-good`. Nothing is there until the build makes it again. */
export function keepLastGood(dir: string): LastGood {
  const aside = `${dir}.last-good`
  // One that a killed build left would take the folder inside itself.
  rmSync(aside, { recursive: true, force: true })
  const path = existsSync(dir) ? aside : null
  if (path) renameSync(dir, path)
  return {
    path,
    drop: () => rmSync(aside, { recursive: true, force: true }),
    restore: () => {
      rmSync(dir, { recursive: true, force: true })
      if (path) renameSync(path, dir)
    },
  }
}

if (import.meta.inlineTest) {
  const { expect, test } = import.meta.inlineTest
  const { mkdtempSync, mkdirSync, readdirSync, writeFileSync } =
    await import('fs')
  const { tmpdir } = await import('os')
  const { join } = await import('path')

  const scratch = () => join(mkdtempSync(join(tmpdir(), 'last-good-')), 'dist')
  const make = (dir: string, file: string) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, file), file)
  }

  test('a failed build leaves the folder as it found it', () => {
    const dir = scratch()
    make(dir, 'bundle.js')
    make(`${dir}.last-good`, 'from-a-killed-build.js')
    const kept = keepLastGood(dir)
    expect(existsSync(dir)).toBe(false)
    make(dir, 'half.js')
    kept.restore()
    expect(readdirSync(dir)).toEqual(['bundle.js'])
    expect(existsSync(`${dir}.last-good`)).toBe(false)
  })

  test('and a first build that fails leaves none', () => {
    const dir = scratch()
    const kept = keepLastGood(dir)
    expect(kept.path).toBe(null)
    make(dir, 'half.js')
    kept.restore()
    expect(existsSync(dir)).toBe(false)
  })

  test('a build that passes drops the copy', () => {
    const dir = scratch()
    make(dir, 'old.js')
    const kept = keepLastGood(dir)
    make(dir, 'new.js')
    kept.drop()
    expect(readdirSync(dir)).toEqual(['new.js'])
    expect(existsSync(`${dir}.last-good`)).toBe(false)
  })
}
