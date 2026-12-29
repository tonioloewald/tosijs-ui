#!/usr/bin/env bun
/*#
# make-icon-data

<!--{ "pin": "bottom" }-->

Ingests SVG files from icon directories and generates an icon-data module
(TypeScript or JavaScript). This is the build tool behind the `icons` system.

## Usage

    bunx tosijs-make-icons [options]

(In tosijs-ui itself, `bun bin/make-icon-data.js`.)

### Options

A value follows its option, or an `=`: `--input ./my-icons` or `--input=./my-icons`. `--help` lists
them, and an option it doesn't know is an error; neither writes anything.

- `--input <dir1,dir2,...>` — directories to scan (default: `./icons`)
- `--output <path>` — output file (default: `./src/icon-data.ts`)
- `--optimize <true|false>` — round coordinates based on viewBox size (default: true)
- `--modules <dir>` — also write one module per icon into `dir` (`export const name = '…'`),
  plus an `index`, so code can import just the icons it draws. tosijs-ui's own build writes
  `src/icons/data/` this way; files there that are no longer icons are removed.
- `--creators <dir>` — with `--modules`, also write one module per icon that exports it as a
  function, `export const chevronDown = iconCreator(…)`, registering it once when it loads.
  A redirect's module imports the icon it redirects to. tosijs-ui's own build writes
  `src/icons/` this way, published as `tosijs-ui/icons/<name>`.
- `--core <specifier>` — where `--creators` modules import `iconCreator` from (default
  `tosijs-ui/icon-core`)

### Examples

    bunx tosijs-make-icons
    bunx tosijs-make-icons --input ./my-icons --output ./dist/icons.js
    bunx tosijs-make-icons --optimize false

## Directory conventions

### Style classes

Folder names control CSS classes on the generated SVGs:

- `color/` — icons with baked-in colors (class `color`, fill/stroke preserved)
- `stroked/` — stroke-only icons (class `stroked`, fill styles removed)
- `filled/` — fill-only icons (class `filled`, stroke styles removed)
- a folder that is both (`stroked/filled/`) — classes `stroked filled`; fill colours are
  removed (the renderer supplies the fill), but an element's own `fill="none"` (or
  `fill:none` in its style) is kept, because that is what keeps an arc or arrowhead open, and so
  is its `stroke="none"`

A folder counts when one of the words in its name is one of these (`filled`, `filled-icons`), if it
is in your project or in the `--input` folder: `~/watercolor/icons/` colors nothing.

### Directional folders

Place icons in specially named folders to auto-generate directional
redirects, eliminating redundant SVG files:

- `right-left/` — base icon points right; generates a flipped left variant
- `up-down/` — base icon points up; generates a flipped down variant
- `up-down-right-left/` — base icon points right; generates down (90°),
  left (180°), and up (270°) rotation variants

For example, `chevron-right.svg` in an `up-down-right-left/` folder produces
`chevronRight` (SVG) plus `chevronDown`, `chevronLeft`, `chevronUp` (redirects).

### Comma-separated names

For icons where the directional variant has a different name (not just a
direction swap), use commas in the filename:

    skip-forward,skip-back.svg    → skipForward (SVG) + skipBack (redirect)
    refresh-cw,refresh-ccw.svg    → refreshCw (SVG) + refreshCcw (redirect)

The first name is the base, additional names are mapped to the folder's
variant suffixes in order.

## SVG processing

The tool automatically:
- Strips XML declarations, namespaces, comments, and the IDs that nothing in the icon refers to
  (a gradient's or a clip path's is kept)
- Removes redundant attributes (default fills, strokes)
- Collapses whitespace
- Rounds coordinates based on viewBox size (larger viewBox = fewer decimals), and leaves gradients,
  transforms, and opacities as they are
- Converts filenames to camelCase (`arrow-right.svg` → `arrowRight`)

## Output formatting

The generated module is written as ordinary, readable source: single-quoted strings (SVG
markup is full of `class="stroked"`, so single quotes mean no escaping), one icon per
line. **If `prettier` is resolvable from the output path, the module is formatted through
it in memory before being written, using *your* prettier config** — so generated data
matches the rest of your project rather than ours. Prettier is entirely optional; without
it the output is already clean.

The generator's output is **stable**: running it twice on the same icons produces
byte-identical files, so it never shows up as spurious diff noise.

> **Add your generated icon data to `.prettierignore`.**
>
> Even with matching output, treat generated files as generated: a formatter run that
> rewrites them means the next build reverts the formatting, which is a permanent two-way
> diff in every `git status`. If the style bothers you, change the generator's config (or
> your prettier config, which it now honours) — not the output.
*/

/*{ "parent": "icons", "order": 30, "description": "A build tool that turns folders of SVG files into the icon-data module behind the tosijs-ui icon system, optimizing the paths as it goes." }*/

import fs from 'fs'
import path from 'path'

import { parseArgv } from './resolve-site-config.ts'

const defaultOptions = {
  input: './icons',
  output: './src/icon-data.ts',
  optimize: 'true', // Round coordinates to suit the size of the viewBox
  modules: '', // A directory to also write one module per icon into
  creators: '', // A directory to also write one creator module per icon into
  core: 'tosijs-ui/icon-core', // Where creator modules import iconCreator from
}
const optionNames = Object.keys(defaultOptions)

// `--input ./icons`, as this command has always been written, is `--input=./icons`.
const argv = []
for (const arg of process.argv.slice(2)) {
  const last = argv.at(-1)
  if (
    last?.startsWith('--') &&
    optionNames.includes(last.slice(2)) &&
    !arg.startsWith('--')
  ) {
    argv[argv.length - 1] = `${last}=${arg}`
  } else {
    argv.push(arg)
  }
}
const args = parseArgv(argv, {
  bin: 'tosijs-make-icons',
  summary: 'turn folders of SVG files into an icon-data module',
  flags: ['optimize'],
  values: optionNames,
  usage:
    `  --input <dir,dir,…>   folders of SVG files (${defaultOptions.input})\n` +
    `  --output <file>       the module to write, .ts or .js (${defaultOptions.output})\n` +
    `  --optimize false      leave coordinates as they are\n` +
    `  --modules <dir>       also write one module per icon\n` +
    `  --creators <dir>      with --modules, also write one per icon that draws it\n` +
    `  --core <specifier>    what those import iconCreator from (${defaultOptions.core})\n\n` +
    `Folder names and file names say how an icon is drawn and what it is called:\n` +
    `https://ui.tosijs.net/make-icon-data/`,
})
const options = Object.fromEntries(
  optionNames.map((name) => [name, args.flag(name) ?? defaultOptions[name]])
)

const fail = (message) => {
  console.error(`tosijs-make-icons: ${message}`)
  process.exit(1)
}

// Destructure options for easier use
const {
  input: iconDirectories,
  output: outputFilePath,
  optimize,
  modules: modulesDir,
  creators: creatorsDir,
  core: coreSpecifier,
} = options
const isTypescript = outputFilePath.endsWith('.ts')
const shouldOptimize = optimize === 'true'
if (creatorsDir && !modulesDir) fail('--creators needs --modules')

// Calculate appropriate decimal precision based on viewBox size
// Larger viewBox = fewer decimal places needed
function getPrecisionForViewBox(viewBoxSize) {
  if (viewBoxSize >= 512) return 0
  if (viewBoxSize >= 64) return 1
  return 2
}

/*
Round the numbers in SVG content to suit its viewBox. Those that aren't coordinates are left alone:
a gradient's stop at 0.4 of the way was at 0 in a large icon, and a scale or an opacity of 0.4 was
nothing at all.
*/
const ROUNDED_OR_NOT =
  /<(?:linearGradient|radialGradient|stop)\b[^>]*>|\b\w*transform="[^"]*"|opacity(?:="|:)\s*[\d.]+|\d+\.\d+/gi
function optimizeCoordinates(svgSource, precision) {
  return svgSource.replace(ROUNDED_OR_NOT, (found) =>
    /^\d/.test(found)
      ? // parseFloat drops the trailing zeros
        parseFloat(Number(found).toFixed(precision)).toString()
      : found
  )
}

// Extract viewBox size from SVG
function getViewBoxSize(svgSource) {
  const match = svgSource.match(/viewBox="([^"]+)"/)
  if (match) {
    const parts = match[1].split(/\s+/)
    if (parts.length >= 4) {
      const width = parseFloat(parts[2])
      const height = parseFloat(parts[3])
      return Math.max(width, height)
    }
  }
  return 24 // Default assumption
}

const typeDeclaration = isTypescript
  ? 'export interface IconData { [key: string]: string }'
  : '' // No type declaration for JS output

const iconData = {}
const iconRedirects = {}

// Directional folder conventions:
// right-left: base has "Right", generate "Left" as flip
// up-down: base has "Up", generate "Down" as flip
// up-down-right-left: base has "Right", generate Down/Left/Up via rotation
const DIRECTION_FOLDERS = {
  'right-left': {
    base: 'Right',
    variants: { Left: '0f' },
  },
  'up-down': {
    base: 'Up',
    variants: { Down: '1f' },
  },
  'up-down-right-left': {
    base: 'Right',
    variants: {
      Down: '90r',
      Left: '180r',
      Up: '270r',
    },
  },
}

function getDirectionConfig(dir) {
  const dirName = path.basename(dir)
  return DIRECTION_FOLDERS[dirName] || null
}

// `chevronRight2` turned by `90r` is `chevronRight2_90r`: without the `_` it is `chevronRight`
// turned by 290 (icon-suffixes.ts, and safeIconSuffix in icon-core.ts).
const variant = (name, suffix) =>
  (/\d$/.test(name) ? `${name}_` : name) + suffix

/*
In a folder that is BOTH stroked and filled, a fill is a knockout (the renderer sets it on the
root) and an element's own `none` is what keeps a path OPEN, an arc or an arrowhead, or a shape
WITHOUT an outline. The strips below remove every fill and stroke, so an open arc painted a lens
over whatever it crossed (tosijs-ui#249), and a plain shape got an outline (#3980). Such elements
are marked first; the mark survives the strips and becomes `fill="none"` again at the end. The
root <svg> is not one of them: its fill is the folder's to decide.
*/
const NONES = ['fill', 'stroke'].map((paint) => ({
  mark: `data-tosi-no-${paint}`,
  attribute: `${paint}="none"`,
  inAttribute: new RegExp(`\\s?(?<![\\w-])${paint}="none"`),
  inStyle: new RegExp(`(?<![\\w-])${paint}\\s*:\\s*none\\s*;?`),
}))
const markNones = (svgSource) =>
  svgSource.replace(/<(?!svg\b)\w+\b[^>]*>/g, (tag) =>
    NONES.reduce(
      (tag, { mark, inAttribute, inStyle }) =>
        inAttribute.test(tag) || inStyle.test(tag)
          ? tag
              .replace(inAttribute, '')
              .replace(inStyle, '')
              .replace(/^<\w+/, (open) => `${open} ${mark}`)
          : tag,
      tag
    )
  )
const restoreNones = (svgSource) =>
  NONES.reduce(
    (svgSource, { mark, attribute }) => svgSource.replaceAll(mark, attribute),
    svgSource
  )

/*
What the names of the folders say about the icons in them. The project's own folders and those of
`--input`, not the ones it happens to be in: every icon of a project called watercolor-app was a
color icon (#4366).
*/
function folderWords(root, dir) {
  const inProject = path.relative(process.cwd(), path.resolve(root))
  const above =
    inProject.startsWith('..') || path.isAbsolute(inProject)
      ? path.basename(path.resolve(root))
      : inProject
  return new Set(
    path
      .join(above, path.relative(root, dir))
      .toLowerCase()
      .split(/[^a-z]+/)
  )
}

function generateDirectionalRedirects(name, dirConfig) {
  // Find the base direction word in the camelCase name
  const baseDir = dirConfig.base
  if (!name.includes(baseDir)) return

  for (const [targetDir, suffix] of Object.entries(dirConfig.variants)) {
    const redirectName = name.replace(baseDir, targetDir)
    if (redirectName !== name) {
      iconRedirects[redirectName] = variant(name, suffix)
    }
  }
}

function findIcons(dirs) {
  function traverseDirectory(dir, root) {
    if (!fs.existsSync(dir)) {
      console.warn(`Warning: Directory not found: ${dir}. Skipping.`)
      return
    }
    // Sort so output is reproducible across machines — readdirSync returns
    // entries in filesystem order, which differs by OS and otherwise produces
    // spurious reordering diffs in the generated icon-data on every build.
    const files = fs.readdirSync(dir).sort()
    const styles = folderWords(root, dir)
    const inColor = styles.has('color')
    const isStroked = styles.has('stroked')
    const isFilled = styles.has('filled')

    files.forEach((file) => {
      const filePath = path.join(dir, file)
      const stats = fs.statSync(filePath)

      if (stats.isDirectory()) {
        traverseDirectory(filePath, root)
      } else if (path.extname(file) === '.svg') {
        const content = fs.readFileSync(filePath, 'utf8')
        const rawName = file.split('.')[0]
        const names = rawName.split(',').map((n) =>
          // Not toLocaleUpperCase: `log-in` is `logİn` on a Turkish machine (#4319).
          n.trim().replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase())
        )
        const name = names[0]
        const keepsNones = isStroked && isFilled
        let svgSource = (keepsNones ? markNones(content) : content)
          .replace(/(<\?xml.*?>|<!DOCTYPE.*?>)\s?/g, '')
          .replace(/<svg.*?>/, (a) =>
            a.replace(
              /\s(x|y|width|height|class|xmlns|xmlns:xlink)="[^"]+"/g,
              ''
            )
          )
          .replace(
            /\s?\b((?:(?:fill|stroke|stop)-)?opacity:1;|fill="#000000"|fill="#000"|fill="none"|class="[^"]+"|stroke="currentColor"|stroke="#000000"|stroke-linejoin="[^"]+"|stroke-width="[^"]+"|(stroke-)?stroke-linecap="[^"]+")/g,
            ''
          )
          .replace(/stroke-stroke/g, 'stroke')
          .replace(/fill-fill/g, 'fill')
          .replace(/\s+/g, ' ')
          .replace(/>\s+</g, '><')
          .replace(/<!--.*?-->/g, '')
          // Its namespace went with the root's attributes, and it is `href` now.
          .replace(/\sxlink:href=/g, ' href=')
          .replace(
            /url\(\s*(?:'|"|&quot;)?#([^'"&)\s]+)(?:'|"|&quot;)?\s*\)/g,
            'url(#$1)'
          )

        // Optimize coordinate precision based on viewBox size
        if (shouldOptimize) {
          const viewBoxSize = getViewBoxSize(svgSource)
          const precision = getPrecisionForViewBox(viewBoxSize)
          svgSource = optimizeCoordinates(svgSource, precision)
        }
        const classes = []
        if (inColor) {
          classes.push('color')
        } else {
          /*
          Strip fill/stroke COLOUR so a monochrome icon can be tinted — but keep
          `fill-rule` and `clip-rule`, which are fill TOPOLOGY and take no part in
          tinting.

          Removing them reverts a compound path to `nonzero`, so an icon that punches
          holes with `evenodd` — a keyboard drawn as one path, body with key-shaped
          holes — renders the holes SOLID. The workaround was to move such icons into
          `color/` with `fill:currentColor`, which keeps them themeable but opts them
          out of the tinting path for an unrelated reason (tosijs-ui#30).
          */
          svgSource = svgSource.replace(
            /(fill|stroke)(?!-rule)(-\w+)?:[^;"]+;?/g,
            ''
          )
        }
        // Same rule as above, and the reason it took two goes to fix: `fill-rule` was
        // stripped in THREE places, not one. `-rule` is topology, never colour, so it
        // survives every strip. `clip-rule` likewise.
        if (isStroked) {
          classes.push('stroked')
          svgSource = svgSource.replace(/(fill)(?!-rule)(-\w+)?:[^;"]+;?/g, '')
        }
        if (isFilled) {
          classes.push('filled')
          svgSource = svgSource.replace(
            /(stroke)(?!-rule)(-\w+)?:[^;"]+;?/g,
            ''
          )
        }
        if (keepsNones) svgSource = restoreNones(svgSource)
        // An id is for a reference, and only what is left of those counts: with every id gone,
        // a gradient, a clip path or a mask was a reference to nothing (#4366).
        const used = new Set(
          Array.from(
            svgSource.matchAll(/url\(#([^)]+)\)|\shref="#([^"]+)"/g),
            ([, inUrl, inHref]) => inUrl ?? inHref
          )
        )
        svgSource = svgSource.replace(/\sid="([^"]+)"/g, (attribute, id) =>
          used.has(id) ? attribute : ''
        )
        // A style that held only colours is empty now.
        svgSource = svgSource.replace(/\sstyle=""/g, '')
        if (classes.length) {
          svgSource = svgSource.replace(
            /^<svg/,
            `<svg class="${classes.join(' ')}"`
          )
        }
        iconData[name] = svgSource

        // Comma-separated names: skip-forward,skip-back.svg
        // First name is the base, subsequent names are redirects using
        // the folder's convention (0f for right-left, etc.)
        const dirConfig = getDirectionConfig(dir)
        if (names.length > 1 && dirConfig) {
          const suffixes = Object.values(dirConfig.variants)
          for (let n = 1; n < names.length && n - 1 < suffixes.length; n++) {
            iconRedirects[names[n]] = variant(name, suffixes[n - 1])
          }
        }

        // Generate directional redirects based on folder convention
        if (dirConfig) {
          generateDirectionalRedirects(name, dirConfig)
        }
      }
    })
  }

  dirs.forEach((dir) => {
    traverseDirectory(dir, dir)
  })
}

const inputs = iconDirectories.split(',')
if (!inputs.some((dir) => fs.existsSync(dir))) {
  // Going on would replace the icon data with none.
  fail(`no such folder: ${inputs.join(', ')}. Nothing was written.`)
}
findIcons(inputs)

// Manual redirects for icons that don't fit folder conventions
const manualRedirects = {
  arrowDownRight: 'arrowUpRight90r',
  arrowDownLeft: 'arrowUpRight180r',
  arrowUpLeft: 'arrowUpRight270r',

  // `shift` is the ⇧ key glyph and points UP, which is the wrong base for the
  // `up-down-right-left/` folder convention (that expects a RIGHT-pointing base).
  // Rather than redraw it sideways and make the keyboard glyph a rotation of an
  // arrow nobody asked for, the four directions are declared here — the escape
  // hatch this block exists for. The drawing is centred on 12,12 so each rotation
  // lands square.
  fatArrowUp: 'shift',
  fatArrowRight: 'shift90r',
  fatArrowDown: 'shift180r',
  fatArrowLeft: 'shift270r',
}
Object.assign(iconRedirects, manualRedirects)

// Merge redirects — only add if the target name doesn't already have SVG data
let redirectCount = 0
for (const [name, redirect] of Object.entries(iconRedirects)) {
  if (!iconData[name]) {
    iconData[name] = redirect
    redirectCount++
  }
}
if (redirectCount > 0) {
  console.log(`Generated ${redirectCount} directional redirects`)
}

// Ensure the output directory exists
const outputDir = path.dirname(outputFilePath)
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true })
}

/*
Emit code in the style a formatter would already have produced.

`JSON.stringify` gives double-quoted strings, and every icon body is full of
`class="stroked"` — so each value arrived pre-escaped (`\"stroked\"`) on one long line.
Run a formatter over the repo and all ~300 of them get rewritten; run the generator again
and they all revert. That two-way diff shows up in every `git status`, buries real
changes, and made a release diff unreadable here until it was reverted file by file.

Ignoring generated files in `.prettierignore` stops the churn; emitting clean code in the
first place means there is nothing to ignore, and the output is readable when someone
opens it. Both are worth having, and consumers of `tosijs-make-icons` get this one for
free — they may not think to add an ignore rule, and it isn't their code to style.

What this does NOT do is try to match prettier's layout. Emit one simple, valid property
per line and hand the string to prettier in memory (below) to lay out — reimplementing
its line-breaking would mean tracking a moving target, and a first attempt at exactly
that got the rule wrong (prettier does not break these the way a naive width test
predicts). Quote choice stays here because it is what makes the output readable at all
when prettier is absent: prefer single quotes, switch to double when that means fewer
escapes (`"it's here"`).
*/
function quote(str) {
  const singles = (str.match(/'/g) || []).length
  const doubles = (str.match(/"/g) || []).length
  const q = doubles < singles ? '"' : "'"
  const escaped = str
    .replace(/\\/g, '\\\\')
    .replace(new RegExp(q, 'g'), '\\' + q)
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
  return q + escaped + q
}

function emitObject(data) {
  const lines = ['{']
  for (const [key, value] of Object.entries(data)) {
    // A bare identifier needs no quoting; anything else does (quoteProps: as-needed).
    const k = /^[A-Za-z_$][\w$]*$/.test(key) ? key : quote(key)
    lines.push(`  ${k}: ${quote(value)},`)
  }
  lines.push('}')
  return lines.join('\n')
}

let source =
  (typeDeclaration ? typeDeclaration + '\n\n' : '') +
  'export default ' +
  emitObject(iconData) +
  // `satisfies`, not `as`: `as IconData` widened the keys to `string`, so the icon NAMES were
  // lost to the type system and `icons.user` read as possibly-undefined under
  // noUncheckedIndexedAccess (#181). `satisfies` checks the shape and keeps the names.
  (isTypescript ? ' satisfies IconData\n' : '\n')

/*
If prettier is resolvable, let it have the last word — it picks up the CONSUMER's own
config (semicolons, quotes, print width), so generated data matches the surrounding
project rather than this one. Entirely optional: prettier is a devDependency here and
consumers of the bin generally will not have it, hence the hand-emitted output above
being correct on its own.

Config resolution is deliberately keyed on the OUTPUT path, so a consumer's own
.prettierrc governs. `.prettierignore` is not consulted — this is generation, not
formatting, and the file being ignored is the point.

`await import` rather than `require` (this module is ESM), and everything is awaited so
the same code works against prettier 2 — where `format` is sync — and prettier 3, where
it returns a promise. Awaiting a non-promise is a no-op.
*/
const prettier = await import('prettier').then(
  (module) => module.default ?? module,
  () => null
)
if (prettier) {
  try {
    const config =
      (await prettier.resolveConfig(path.resolve(outputFilePath))) || {}
    source = await prettier.format(source, {
      ...config,
      parser: isTypescript ? 'typescript' : 'babel',
    })
  } catch (error) {
    // A plugin of the project's config that isn't there, or a version too old for the syntax.
    console.warn(
      `tosijs-make-icons: prettier could not format ${outputFilePath}, so it is written as it is: ` +
        String(error?.message ?? error).split('\n')[0]
    )
  }
}

// Only when it changes, for the same reason as the icon index below (a watched path).
if (
  !fs.existsSync(outputFilePath) ||
  fs.readFileSync(outputFilePath, 'utf8') !== source
) {
  fs.writeFileSync(outputFilePath, source, 'utf8')
}

/*
One module per icon, so a component can import the handful it draws instead of all of them
(tosijs-ui#3885). They are written from the same data in the same run, so they cannot drift
from the combined module: the 1.4.1 copies were written once, by hand, and by 1.17 a sixth of
them were wrong. A redirect's module holds the redirect, not its target; whoever registers
it registers the target too.

Files in the directory that are not icons any more are removed, but only ones this generator
writes (a module that starts `export const` or an index of `export {` lines), so a stray file
of someone else's survives.
*/
if (modulesDir) {
  const ext = isTypescript ? '.ts' : '.js'
  fs.mkdirSync(modulesDir, { recursive: true })
  /*
  The export is the icon's name, unless that is not a name a module can bind: `delete` and (in
  a module) `package` look like identifiers and are reserved, so they export `deleteIcon` and
  `packageIcon` from `delete` and `package`, as the 1.4.1 modules did. Ask the parser, not a
  pattern.
  */
  const bindable = (name) => {
    try {
      new Function(`"use strict"; let ${name}`)
      return true
    } catch {
      return false
    }
  }
  const valid = (name) => /^[A-Za-z_$][\w$]*$/.test(name)
  const names = Object.keys(iconData).filter(valid)
  const exportName = (name) => (bindable(name) ? name : name + 'Icon')
  const skipped = Object.keys(iconData).filter((name) => !valid(name))
  if (skipped.length > 0) {
    console.warn(
      `make-icon-data: no module for ${skipped.join(', ')} (not an identifier)`
    )
  }
  const wanted = new Set([...names.map((n) => n + ext), 'index' + ext])
  for (const file of fs.readdirSync(modulesDir)) {
    if (wanted.has(file) || !file.endsWith(ext)) continue
    const full = path.join(modulesDir, file)
    const head = fs.readFileSync(full, 'utf8').slice(0, 13)
    if (head.startsWith('export const') || head.startsWith('export {')) {
      fs.rmSync(full)
    }
  }
  for (const name of names) {
    const file = path.join(modulesDir, name + ext)
    const text = `export const ${exportName(name)} = ${JSON.stringify(
      iconData[name]
    )}\n`
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
      fs.writeFileSync(file, text, 'utf8')
    }
  }
  /*
  The index re-exports every icon by name and, as its default, the whole set keyed by icon
  name (so `delete`, not `deleteIcon`). Code that needs every icon imports the default, which
  is built from the same modules a component imports one at a time: one copy of each string in
  a bundle that has both, not two.
  */
  const key = (n) => (/^[A-Za-z_$][\w$]*$/.test(n) ? n : quote(n))
  // Written only when it changes, like every module above: this file is under the watched
  // `src/`, so rewriting it unchanged on every build starts the next build (a rebuild loop).
  const indexFile = path.join(modulesDir, 'index' + ext)
  const indexText =
    names
      .map((n) => `import { ${exportName(n)} } from './${n}.js'\n`)
      .join('') +
    `\nexport {\n${names.map((n) => `  ${exportName(n)},\n`).join('')}}\n` +
    `\nexport default {\n${names
      .map((n) =>
        exportName(n) === n ? `  ${n},\n` : `  ${key(n)}: ${exportName(n)},\n`
      )
      .join('')}}\n`
  if (
    !fs.existsSync(indexFile) ||
    fs.readFileSync(indexFile, 'utf8') !== indexText
  ) {
    fs.writeFileSync(indexFile, indexText, 'utf8')
  }
  if (creatorsDir) {
    writeCreators(creatorsDir, names, exportName, ext)
  }
}

console.log(`Successfully generated icon data to: ${outputFilePath}`)

/*
A redirect draws another icon (`chevronDown` is `chevronRight90r`), so its creator module
imports that icon's, and registering one registers what it needs. The icon a redirect draws
is the longest icon name its value starts with, per `$`-stacked layer; a value that names no
icon (a composition rule's) imports nothing and resolves the way any unregistered name does.
*/
function redirectTargets(name) {
  const spec = iconData[name]
  if (spec.startsWith('<')) return []
  const targets = new Set()
  for (const layer of spec.split('$')) {
    let best = ''
    for (const other of Object.keys(iconData)) {
      if (
        other !== name &&
        layer.startsWith(other) &&
        other.length > best.length
      )
        best = other
    }
    if (best) targets.add(best)
  }
  return [...targets]
}

function writeCreators(dir, names, exportName, ext) {
  fs.mkdirSync(dir, { recursive: true })
  let dataPath = path.relative(dir, modulesDir).split(path.sep).join('/')
  if (!dataPath.startsWith('.')) dataPath = './' + dataPath
  const named = new Set(names)
  for (const name of names) {
    const exported = exportName(name)
    const lines = [
      '// Generated by make-icon-data. One icon, registered when this module loads.',
      `import { iconCreator } from ${quote(coreSpecifier)}`,
      ...redirectTargets(name)
        .filter((t) => named.has(t))
        .map((t) => `import './${t}.js'`),
      `import { ${exported} as spec } from '${dataPath}/${name}.js'`,
      '',
      `export const ${exported} = iconCreator(${quote(name)}, spec)`,
      '',
    ]
    const file = path.join(dir, name + ext)
    const text = lines.join('\n')
    if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
      fs.writeFileSync(file, text, 'utf8')
    }
  }
  const wanted = new Set(names.map((n) => n + ext))
  for (const file of fs.readdirSync(dir)) {
    if (wanted.has(file) || !file.endsWith(ext)) continue
    const full = path.join(dir, file)
    if (!fs.statSync(full).isFile()) continue
    if (
      fs
        .readFileSync(full, 'utf8')
        .startsWith('// Generated by make-icon-data.')
    ) {
      fs.rmSync(full)
    }
  }
}
