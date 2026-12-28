import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import {
  importBoundary,
  importsFromOutside,
  NO_MACROS,
} from './bundle-safety.js'
import { bundleBuildArgs } from './library-bundle.js'

/*
1.21.0 review: a page source written from the browser could carry a Bun macro, and the next
rebuild ran it as the developer. The class is every `bun build` this package starts, so the list
is read from the source, not kept here.
*/
const SITE = import.meta.dir

test('every `bun build` the site system starts has macros off, and inline tests out', () => {
  const found: string[] = []
  const without: string[] = []
  for (const file of readdirSync(SITE, { recursive: true }) as string[]) {
    if (!file.endsWith('.ts') || /\.(test|d)\.ts$/.test(file)) continue
    const source = readFileSync(path.join(SITE, file), 'utf8')
    for (const match of source.matchAll(
      /'bun',\s*'build',\s*([^\s,]+),\s*([^\s,]+)/g
    )) {
      found.push(file)
      if (match[1] !== 'NO_MACROS' || match[2] !== 'NO_INLINE_TESTS')
        without.push(`${file}: ${match[1]}, ${match[2]}`)
    }
    // Written any other way it would slip past the pattern above.
    if (/\$`bun build|\bBun\.build\(\{|'bun build [^']*\$/.test(source))
      without.push(`${file}: a bundle this test can't read`)
  }
  expect(without).toEqual([])
  // library-bundle's, the page bundle and the hydration bundle: not an empty pass.
  expect(found.sort()).toEqual([
    'library-bundle.ts',
    'orchestrator.ts',
    'orchestrator.ts',
  ])
})

describe('a page source written from the browser', () => {
  let top = ''
  let project = ''
  const write = (file: string, text: string) => {
    const full = path.join(top, file)
    mkdirSync(path.dirname(full), { recursive: true })
    writeFileSync(full, text)
  }
  const bundle = (entry: string, flags = [NO_MACROS]) => {
    const meta = path.join(top, 'meta.json')
    rmSync(meta, { force: true })
    const run = Bun.spawnSync(
      [
        'bun',
        'build',
        ...flags,
        `--metafile=${meta}`,
        entry,
        '--outdir',
        'out',
      ],
      { cwd: project, stdout: 'pipe', stderr: 'pipe' }
    )
    return {
      code: run.exitCode,
      said: `${run.stdout}${run.stderr}`,
      meta: existsSync(meta) ? JSON.parse(readFileSync(meta, 'utf8')) : null,
    }
  }

  beforeAll(() => {
    top = realpathSync(mkdtempSync(path.join(tmpdir(), 'bundle-safety-')))
    project = path.join(top, 'project')
    write('outside/secret.env', 'KEY=outside')
    write('outside/linked/package.json', '{"name":"linked","main":"i.js"}')
    write('outside/linked/i.js', "export { a } from './a.js'")
    write('outside/linked/a.js', 'export const a = 1')
    write('project/.git/HEAD', '')
    write('project/src/near.ts', 'export const near = 1')
    mkdirSync(path.join(project, 'node_modules'))
    symlinkSync(
      path.join(top, 'outside/linked'),
      path.join(project, 'node_modules/linked')
    )
  })
  afterAll(() => rmSync(top, { recursive: true, force: true }))

  test('cannot run a macro at build time', () => {
    const marker = path.join(top, 'ran')
    write(
      'project/src/evil.ts',
      `import { writeFileSync } from 'fs'
       export const run = () => { writeFileSync(${JSON.stringify(marker)}, ''); return 1 }`
    )
    write(
      'project/src/page.ts',
      `import { run } from './evil' with { type: 'macro' }\nconsole.log(run())`
    )
    // The control: without the flag Bun does run it, or this test shows nothing.
    bundle('src/page.ts', [])
    expect(existsSync(marker)).toBe(true)
    rmSync(marker)

    const refused = bundle('src/page.ts')
    expect(refused.code).not.toBe(0)
    expect(existsSync(marker)).toBe(false)
    // and the library build's real argv
    const args = bundleBuildArgs({ entries: ['src/page.ts'] }, {}, 'dist')
    const library = Bun.spawnSync(args, { cwd: project })
    expect(library.exitCode).not.toBe(0)
    expect(existsSync(marker)).toBe(false)
  })

  test('is caught importing a file from outside the project', () => {
    write(
      'project/src/leak.ts',
      `import secret from '../../outside/secret.env' with { type: 'text' }
       import same from '${top}/outside/secret.env' with { type: 'text' }
       import sly from 'linked/../../../outside/secret.env' with { type: 'text' }
       console.log(secret, same, sly)`
    )
    const { meta, code, said } = bundle('src/leak.ts')
    const caught = importsFromOutside(meta ?? {}, project)
    expect(code, said).toBe(0)
    expect(caught).toContain('src/leak.ts imports ../../outside/secret.env')
    expect(caught.length).toBe(3)
  })

  test('may import its own files and packages, a linked one included', () => {
    write(
      'project/src/fine.ts',
      `import { near } from './near'\nimport { a } from 'linked'\nconsole.log(near, a)`
    )
    const { meta } = bundle('src/fine.ts')
    expect(Object.keys(meta.inputs)).toContain('../outside/linked/i.js')
    expect(importsFromOutside(meta, project)).toEqual([])
  })

  test('a workspace may import from its siblings in the same repo', () => {
    write('mono/.git/HEAD', '')
    const app = path.join(top, 'mono/packages/app')
    expect(importBoundary(app)).toBe(path.join(top, 'mono'))
    const meta = {
      inputs: {
        'src/a.ts': {
          imports: [{ path: '../shared/b.ts', original: '../../shared/b' }],
        },
        '../shared/b.ts': { imports: [] },
      },
    }
    expect(importsFromOutside(meta, app)).toEqual([])
  })
})
