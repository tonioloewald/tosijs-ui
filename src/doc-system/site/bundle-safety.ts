/*
What a page's source may make the bundler do (1.21.0 review).

`editableSources` lets a browser session write the sources the next rebuild bundles. Modules the
build RUNS are refused at the write (`editable-sources.ts`), but Bun's bundler also runs code by
itself: `import { x } from './y' with { type: 'macro' }` calls `x` at build time, with the
developer's rights. And `with { type: 'text' }` puts any file it can read into the served bundle.

So every `bun build` this package starts gets `NO_MACROS`, and with `editableSources` on, a
project file that imports from outside the project by a path fails the build. An edited file
still runs with full rights if the developer runs it, `bun test` included.
*/
import { existsSync } from 'fs'
import * as path from 'path'

/** Bun's flag for refusing macros. Not in `bun build --help` (1.4.2): bundle-safety.test.ts holds it. */
export const NO_MACROS = '--no-macros'

interface BundleMetafile {
  inputs?: Record<
    string,
    { imports?: Array<{ path: string; original?: string }> }
  >
}

// A package, by name: resolved through node_modules, so what is there is the project's choice.
// A linked one can sit outside the project. `pkg/../../x` is a path in disguise.
const isPackage = (specifier: string): boolean =>
  /^(@[\w.-]+\/)?\w[\w.-]*(\/|$)/.test(specifier) &&
  !specifier.split('/').includes('..')

/** The repo `root` is in, so a workspace may import from its siblings; `root` if in none. */
export function importBoundary(root: string): string {
  let dir = path.resolve(root)
  for (;;) {
    if (existsSync(path.join(dir, '.git'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) return path.resolve(root)
    dir = parent
  }
}

/**
 * Imports, by a path, of files outside `boundary`, from the project's own files, as
 * `"src/a.ts imports ../../secret.env"`. `meta` is `bun build --metafile` output; its paths are
 * relative to `root`.
 */
export function importsFromOutside(
  meta: BundleMetafile,
  root: string,
  boundary = importBoundary(root)
): string[] {
  const inside = (file: string): boolean => {
    const from = path.relative(boundary, path.resolve(root, file))
    return !from.startsWith('..') && !path.isAbsolute(from)
  }
  const found: string[] = []
  for (const [file, { imports = [] }] of Object.entries(meta.inputs ?? {})) {
    if (!inside(file) || file.split('/').includes('node_modules')) continue
    for (const { path: target, original } of imports) {
      // A target that is not an input was left external: nothing of it is in the bundle.
      if (!(target in (meta.inputs ?? {})) || inside(target)) continue
      const specifier = original ?? target
      if (!isPackage(specifier)) found.push(`${file} imports ${specifier}`)
    }
  }
  return found
}
