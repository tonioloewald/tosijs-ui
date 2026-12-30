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
