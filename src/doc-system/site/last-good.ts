/*
The last good copy of a folder that a build makes, kept beside it while the build makes the next one.

A build that fails then leaves the folder as it found it, and not empty, or half made: a site's folder
still serves, and a `dist/` isn't committed with the bundles missing (#4045). Renamed and not copied,
so it costs nothing.
*/
import { cpSync, existsSync, renameSync, rmSync } from 'fs'

export interface LastGood {
  /** Where the copy is, or null when there was no folder to keep. */
  readonly path: string | null
  /** The build passed: the copy can go. */
  drop(): void
  /** The build failed: the folder is what it was, or gone if there was none. Throws if it can't be. */
  restore(): void
}

/**
 * Renamed, or copied where a folder can't be: one that a Docker image already had isn't on the same
 * file system as what a later step makes. The copy gets its name last, so it is never half there.
 */
function move(from: string, to: string, rename = renameSync): void {
  try {
    rename(from, to)
  } catch (error) {
    if ((error as { code?: string }).code !== 'EXDEV') throw error
    const part = `${to}-part`
    rmSync(part, { recursive: true, force: true })
    cpSync(from, part, { recursive: true, verbatimSymlinks: true })
    renameSync(part, to)
    rmSync(from, { recursive: true, force: true })
  }
}

/** Move `dir` to `aside`. Nothing is there until the build makes it again. */
export function keepLastGood(
  dir: string,
  aside = `${dir}.last-good`
): LastGood {
  // A copy still here is from a build that was killed, and what that one left in `dir` is half made.
  if (existsSync(aside)) rmSync(dir, { recursive: true, force: true })
  else if (existsSync(dir)) move(dir, aside)
  const path = existsSync(aside) ? aside : null
  return {
    path,
    drop: () => {
      if (!path) return
      // By another name first: killed while deleting it, this would leave half a copy to go back to.
      const old = `${path}-old`
      rmSync(old, { recursive: true, force: true })
      renameSync(path, old)
      rmSync(old, { recursive: true, force: true })
    },
    restore: () => {
      rmSync(dir, { recursive: true, force: true })
      if (path) move(path, dir)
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
    const kept = keepLastGood(dir)
    expect(existsSync(dir)).toBe(false)
    make(dir, 'half.js')
    kept.restore()
    expect(readdirSync(dir)).toEqual(['bundle.js'])
    expect(existsSync(`${dir}.last-good`)).toBe(false)
  })

  test('and so does one after a build that was killed', () => {
    const dir = scratch()
    make(dir, 'bundle.js')
    keepLastGood(dir)
    make(dir, 'half.js')
    const kept = keepLastGood(dir)
    make(dir, 'half-again.js')
    kept.restore()
    expect(readdirSync(dir)).toEqual(['bundle.js'])
  })

  test('a folder that cannot be renamed is copied', () => {
    const dir = scratch()
    make(join(dir, 'deep'), 'bundle.js')
    move(dir, `${dir}.last-good`, () => {
      throw Object.assign(new Error('cross-device link'), { code: 'EXDEV' })
    })
    expect(readdirSync(join(dir, '..'))).toEqual(['dist.last-good'])
    expect(readdirSync(`${dir}.last-good/deep`)).toEqual(['bundle.js'])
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
    expect(readdirSync(join(dir, '..'))).toEqual(['dist'])
  })
}
