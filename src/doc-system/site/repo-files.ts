/*
Links from a page to a file of the repository that is no page: a README's `[licence](LICENSE)`,
`docs/PLAN.md`, `src/table.ts`. GitHub follows them from the file they are written in; on the site
they were 404s, and of 22 sites looked at 15 had some (#6377). With a GitHub project link, such a
link goes to the file there.

Only files git tracks: nothing else is on GitHub. Build-time only; what it finds is handed to the
browser with the page's settings.
*/

import * as path from 'path'
import { relativeDocLink, relativeLinkPath, type DocLike } from '../routing.js'
import { runGit, type Git } from './page-dates.js'

/** `https://github.com/owner/repo`, and no deeper: a link into a repo says nothing of its root. */
const GITHUB_REPO =
  /^https:\/\/github\.com\/([^/?#\s]+\/[^/?#\s]+?)(?:\.git)?\/?$/i

/**
 * The address on GitHub of a file or folder, given by its path from `cwd`; null for one git doesn't
 * track. Git is asked once, and only when there is something to look up.
 */
export function repoFileUrl(
  github: string | undefined,
  cwd = process.cwd(),
  git: Git = runGit
): (file: string) => string | null {
  const repo = GITHUB_REPO.exec(github ?? '')?.[1]
  if (!repo) return () => null
  let tracked: { root: string; files: Set<string>; folders: Set<string> }
  const list = () => {
    const root = git(['rev-parse', '--show-toplevel'], cwd).trim()
    const files = new Set(
      root ? git(['ls-files', '-z'], root).split('\0').filter(Boolean) : []
    )
    const folders = new Set<string>()
    for (const file of files)
      for (
        let folder = path.posix.dirname(file);
        folder !== '.' && !folders.has(folder);
        folder = path.posix.dirname(folder)
      )
        folders.add(folder)
    return { root, files, folders }
  }
  return (file) => {
    tracked ??= list()
    const { root, files, folders } = tracked
    if (!root) return null
    const name = path
      .relative(root, path.resolve(cwd, file))
      .split(path.sep)
      .join('/')
    const kind = files.has(name) ? 'blob' : folders.has(name) ? 'tree' : null
    return (
      kind &&
      `https://github.com/${repo}/${kind}/HEAD/${name
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`
    )
  }
}

/**
 * How a page's relative links are resolved by a build, which notes in `found` the ones that go to
 * the repository, for the browser to resolve the same way. `isHere` says whether the site itself
 * has something at the link as written.
 */
export function buildDocLinks<T extends DocLike & { path?: string }>(
  docs: T[],
  toRepo: (file: string) => string | null,
  isHere: (doc: T, href: string) => boolean = () => false
): { found: Record<string, string>; linkFrom: (doc: T) => LinkResolver } {
  const found: Record<string, string> = {}
  return {
    found,
    linkFrom: (doc) => (href) => {
      const link = relativeDocLink(docs, doc.path, href, found)
      if (link !== null) return link
      const file = relativeLinkPath(doc.path, href)
      const url = file && !isHere(doc, href) ? toRepo(file) : null
      if (!file || !url) return null
      found[file] = url
      return relativeDocLink(docs, doc.path, href, found)
    },
  }
}

type LinkResolver = (href: string) => string | null
