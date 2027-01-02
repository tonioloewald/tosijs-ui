/*
Watching a project's files, with the system's own recursive watch: one call for each folder in the
config.

chokidar, which did this before, makes one for every file, and under Bun they are not cheap: 1,447
files took 16 s, and the server answered nothing for most of them. With macOS's fseventsd busy, one
of those calls never returned, and nor did the server (#3637).
*/
import { existsSync, realpathSync, statSync, unwatchFile, watch, watchFile, } from 'fs';
import * as path from 'path';
const isFolder = (file) => existsSync(file) && statSync(file).isDirectory();
/** Which one is there now: a folder that is deleted and made again is another. */
const whichOne = (file) => {
    const { ino, birthtimeMs } = statSync(file);
    return `${ino} ${birthtimeMs}`;
};
/** Where a path leads once links are followed, or will, if it isn't there yet. */
function placeOf(file) {
    if (existsSync(file))
        return realpathSync(file);
    const parent = path.dirname(file);
    return parent === file
        ? file
        : path.join(placeOf(parent), path.basename(file));
}
/** Without those that are in another of them, which would be told of twice. */
function outermost(paths) {
    const places = paths.map(placeOf);
    return paths.filter((_, i) => places.every((place, j) => place === places[i]
        ? j >= i
        : !places[i].startsWith(place.replace(/[/\\]*$/, path.sep))));
}
/** What an editor keeps beside a file while you have it open, or as you save it. */
const editorsOwn = /\.sw[a-z]$|~$/;
/**
 * Calls `changed` with the path of whatever is written, made, moved, or deleted under `paths`.
 * Each may be a folder, a file, or something that isn't there yet.
 */
export function watchTree(paths, changed) {
    const stops = [];
    const follow = (wanted) => {
        if (isFolder(wanted)) {
            const watched = whichOne(wanted);
            const watcher = watch(realpathSync(wanted), { recursive: true }, (_event, name) => {
                const file = path.join(wanted, String(name ?? ''));
                if (!editorsOwn.test(file))
                    changed(file);
                // The folder itself. Linux stops watching one that is deleted, and doesn't say so.
                if (name || (isFolder(wanted) && whichOne(wanted) === watched))
                    return;
                watcher.close();
                follow(wanted);
            });
            watcher.on('error', (error) => console.warn(`⚠️  Not every change in ${wanted} will be seen: ${error.message}`));
            stops.push(() => watcher.close());
            return;
        }
        /*
        Looked at twice a second. A watch of the file would go on looking at the old one when an editor
        puts a new one in its place, and a watch of its folder is often one of the whole project: a
        build writes so much there that macOS stops saying what changed, and says that everything did.
        */
        const look = (now, before) => {
            // Told when it was only read, too, and once of a file that isn't there.
            if (now.mtimeMs === before.mtimeMs && now.ino === before.ino)
                return;
            changed(wanted);
            if (!isFolder(wanted))
                return;
            unwatchFile(wanted, look);
            follow(wanted);
        };
        watchFile(wanted, { interval: 500 }, look);
        stops.push(() => unwatchFile(wanted, look));
    };
    outermost(paths).forEach(follow);
    return () => stops.forEach((stop) => stop());
}
