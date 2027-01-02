/*
Watching a project's files, with the system's own recursive watch: one call for each folder in the
config.

chokidar, which did this before, makes one for every file, and under Bun they are not cheap: 1,447
files took 16 s, and the server answered nothing for most of them. With macOS's fseventsd busy, one
of those calls never returned, and nor did the server (#3637).
*/
import {
  existsSync,
  realpathSync,
  statSync,
  unwatchFile,
  watch,
  watchFile,
  type Stats,
} from 'fs'
import * as path from 'path'

const isFolder = (file: string) =>
  existsSync(file) && statSync(file).isDirectory()

/**
 * Calls `changed` with the path of whatever is written, made, moved, or deleted under `paths`.
 * Each may be a folder, a file, or something that isn't there yet.
 */
export function watchTree(
  paths: string[],
  changed: (file: string) => void
): () => void {
  const stops: (() => void)[] = []

  const follow = (wanted: string): void => {
    if (isFolder(wanted)) {
      const watcher = watch(
        realpathSync(wanted),
        { recursive: true },
        (_event, name) => changed(path.join(wanted, String(name ?? '')))
      )
      watcher.on('error', (error) =>
        console.warn(`⚠️  ${wanted} is no longer watched: ${error.message}`)
      )
      stops.push(() => watcher.close())
      return
    }
    /*
    Looked at twice a second. A watch of the file would go on looking at the old one when an editor
    puts a new one in its place, and a watch of its folder is often one of the whole project: a
    build writes so much there that macOS stops saying what changed, and says that everything did.
    */
    const look = (now: Stats, before: Stats) => {
      // Told when it was only read, too, and once of a file that isn't there.
      if (now.mtimeMs === before.mtimeMs && now.ino === before.ino) return
      changed(wanted)
      if (!isFolder(wanted)) return
      unwatchFile(wanted, look)
      follow(wanted)
    }
    watchFile(wanted, { interval: 500 }, look)
    stops.push(() => unwatchFile(wanted, look))
  }

  paths.forEach(follow)
  return () => stops.forEach((stop) => stop())
}
