import { test, expect } from 'bun:test'
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'

// A knockout-filled shape, an open arc (fill attribute) and an open stroke (fill in a style).
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">' +
  '<path d="M2 2h4v4z" style="fill:#000;stroke:#000"/>' +
  '<path d="M4 20a8 8 0 0 1 16 0" fill="none"/>' +
  '<path d="M8 8l2 2" style="fill:none;stroke:#000"/></svg>'

function generate(folder: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'tosijs-icons-'))
  try {
    mkdirSync(path.join(dir, 'in', folder), { recursive: true })
    writeFileSync(path.join(dir, 'in', folder, 'biped.svg'), SVG)
    const out = path.join(dir, 'out.js')
    const result = Bun.spawnSync([
      'bun',
      path.resolve(import.meta.dir, 'make-icon-data.js'),
      '--input',
      path.join(dir, 'in'),
      '--output',
      out,
    ])
    expect(result.exitCode).toBe(0)
    const source = readFileSync(out, 'utf8')
    return source.match(/biped:\s*'([^']*)'/)![1]
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('a stroked AND filled icon keeps the fill="none" that makes a path open (#249)', () => {
  const icon = generate('stroked/filled')
  expect(icon).toContain('class="stroked filled"')
  expect(icon.match(/fill="none"/g)?.length).toBe(2)
  expect(icon).toContain('<path d="M2 2h4v4z"/>')
  expect(icon).not.toContain('data-tosi-open-path')
})

test('a stroked-only icon still loses every fill, and the rest of the icon survives', () => {
  const icon = generate('stroked')
  expect(icon).not.toContain('fill')
  // A style with no trailing `;` once swallowed everything after it.
  expect(icon).toContain('<path d="M8 8l2 2"/></svg>')
})

/** Run the command in a project of its own, with these files, and hand over what it did. */
function inProject(
  files: Record<string, string>,
  args: string[],
  { project = 'app', preload }: { project?: string; preload?: string } = {}
) {
  const root = mkdtempSync(path.join(tmpdir(), 'tosijs-icons-'))
  const cwd = path.join(root, project)
  const write = (name: string, text: string) => {
    const file = path.join(cwd, name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, text)
    return file
  }
  try {
    for (const [name, text] of Object.entries(files)) write(name, text)
    const run = Bun.spawnSync(
      [
        'bun',
        ...(preload ? ['--preload', write('preload.js', preload)] : []),
        path.resolve(import.meta.dir, 'make-icon-data.js'),
        ...args.map((arg) => arg.replace('{cwd}', cwd)),
      ],
      { cwd }
    )
    const wrote = (name: string) => {
      const file = path.join(cwd, name)
      return existsSync(file) ? readFileSync(file, 'utf8') : ''
    }
    return {
      exitCode: run.exitCode,
      said: run.stdout.toString() + run.stderr.toString(),
      data: wrote('src/icon-data.ts'),
      out: wrote('out.js'),
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** The icons in a module the command wrote. */
const iconsIn = (source: string): Record<string, string> =>
  new Function(
    source
      .replace(/^[^]*?export default/, 'return')
      .replace(/ satisfies IconData/, '')
  )()

const PLAIN =
  '<svg viewBox="0 0 24 24"><path style="fill:none;stroke:#ff0000;" d="M2 2h4"/></svg>'

test('an id something in the icon refers to is kept, and no other (#4366)', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024">
    <g id="Layer_1">
      <linearGradient id="a1"><stop offset="0.4" style="stop-color:#fff;stop-opacity:1;"/><stop offset="1"/></linearGradient>
      <radialGradient id="a2" gradientTransform="matrix(0.7,0,0,0.7,3.5,3.5)" xlink:href="#a1"/>
      <clipPath id="a3"><path id="a4" d="M1.6 1h2"/></clipPath>
      <path id="a5" style="fill:url('#a2');opacity:0.28;" clip-path="url(#a3)" d="M1.6 1h2"/>
    </g>
  </svg>`
  const { data } = inProject({ 'icons/color/fog.svg': svg }, [])
  const icons = iconsIn(data)
  expect([...icons.fog.matchAll(/id="(\w+)"/g)].map(([, id]) => id)).toEqual([
    'a1',
    'a2',
    'a3',
  ])
  expect(icons.fog).toContain('fill:url(#a2)')
  expect(icons.fog).toContain(' href="#a1"')
  // Proportions are not coordinates, which are rounded: 0.4 of the way is not 0.
  expect(icons.fog).toContain('offset="0.4"')
  expect(icons.fog).toContain('matrix(0.7,0,0,0.7,3.5,3.5)')
  expect(icons.fog).toContain('opacity:0.28')
  expect(icons.fog).toContain('d="M2 1h2"')
  expect(icons.fog).not.toContain('stop-"')
})

test('an icon’s style is from the project’s folders, not from where the project is (#4366)', () => {
  const files = {
    'icons/stroked/pen.svg': PLAIN,
    'icons/color/brand/logo.svg': PLAIN,
    'icons/filled-icons/dot.svg': PLAIN,
  }
  const styled = {
    pen: 'stroked',
    logo: 'color',
    dot: 'filled',
  }
  for (const input of [
    './icons',
    '{cwd}/icons',
    './icons/color,./icons/stroked,icons/filled-icons',
    './icons/color/brand,./icons/stroked,icons/filled-icons',
  ]) {
    const { data } = inProject(files, ['--input', input], {
      project: 'color/watercolor-app',
    })
    const icons = iconsIn(data)
    for (const [name, style] of Object.entries(styled)) {
      expect(icons[name]).toStartWith(`<svg class="${style}" `)
    }
  }
  // Somebody else's folder, by its own name.
  const { data } = inProject(files, ['--input', '../../color/app/icons'], {
    project: 'color/app',
  })
  const icons = iconsIn(data)
  expect(icons.pen).toStartWith('<svg class="stroked" ')
})

test('a direction of a name that ends in a digit is a turn of that name (#4366)', () => {
  const { data } = inProject(
    {
      'icons/stroked/up-down-right-left/chevron-right-2.svg': PLAIN,
      'icons/stroked/right-left/skip-1,skip-2.svg': PLAIN,
      'icons/stroked/right-left/panel-right.svg': PLAIN,
    },
    []
  )
  const icons = iconsIn(data)
  expect(icons.chevronDown2).toBe('chevronRight2_90r')
  expect(icons.skip2).toBe('skip1_0f')
  expect(icons.panelLeft).toBe('panelRight0f')
})

test('a stroked AND filled icon keeps the shapes that have no outline (#3980)', () => {
  const { data } = inProject(
    {
      'icons/stroked/filled/skin.svg':
        '<svg viewBox="0 0 24 24">' +
        '<path style="fill:#fbed21;stroke:none;" d="M1 1h2z"/>' +
        '<path stroke="none" fill="#fbed21" d="M2 1h2z"/>' +
        '<path style="fill:none;stroke:#000;" d="M3 1h2"/></svg>',
    },
    []
  )
  const icons = iconsIn(data)
  const shapes = icons.skin.match(/<path[^>]*>/g)!
  expect(shapes[0]).toBe('<path stroke="none" d="M1 1h2z"/>')
  expect(shapes[1]).toContain('stroke="none"')
  expect(shapes[2]).toBe('<path fill="none" d="M3 1h2"/>')
  expect(icons.skin).not.toContain('data-tosi')
})

test('a name is the same on a Turkish machine (#4319)', () => {
  const { data } = inProject({ 'icons/stroked/log-in.svg': PLAIN }, [], {
    preload: `String.prototype.toLocaleUpperCase = function () {
      return this === 'i' || String(this) === 'i' ? 'İ' : this.toUpperCase()
    }`,
  })
  const icons = iconsIn(data)
  expect(Object.keys(icons)).toContain('logIn')
})

test('options are read either way, and what isn’t one writes nothing (#4366)', () => {
  const files = {
    'other/stroked/pen.svg': PLAIN,
    'icons/stroked/dot.svg': PLAIN,
    'src/icon-data.ts': 'mine',
  }
  for (const args of [
    ['--input=./other', '--output=./out.js'],
    ['--input', './other', '--output', './out.js'],
  ]) {
    const { exitCode, out, data } = inProject(files, args)
    expect(exitCode).toBe(0)
    expect(iconsIn(out).pen).toContain('stroked')
    expect(data).toBe('mine')
  }
  for (const [args, code, says] of [
    [['--help'], 0, '--input <dir'],
    [['-h'], 0, '--input <dir'],
    [['--inptu', './other'], 1, '--inptu'],
    [['--input', './nowhere'], 1, 'no such folder: ./nowhere'],
    [['--creators', './src/icons'], 1, '--creators needs --modules'],
  ] as Array<[string[], number, string]>) {
    const { exitCode, said, data } = inProject(files, args)
    expect(exitCode).toBe(code)
    expect(said).toContain(says)
    expect(said).not.toContain('Successfully')
    expect(data).toBe('mine')
  }
})

test('it says so when prettier can’t format what it wrote (#1600)', () => {
  const { exitCode, said, data } = inProject(
    {
      'icons/stroked/pen.svg': PLAIN,
      '.prettierrc': '{ "plugins": ["not-installed"] }',
    },
    []
  )
  expect(exitCode).toBe(0)
  expect(iconsIn(data).pen).toContain('stroked')
  expect(said).toContain('prettier could not format ./src/icon-data.ts')
  expect(said).toContain('not-installed')
})
