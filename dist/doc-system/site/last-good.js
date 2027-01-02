/*
The last good copy of a folder that a build makes, kept beside it while the build makes the next one.

A build that fails then leaves the folder as it found it, and not empty, or half made: a site's folder
still serves, and a `dist/` isn't committed with the bundles missing (#4045). Renamed and not copied,
so it costs nothing.
*/
import { existsSync, renameSync, rmSync } from 'fs';
/** Move `dir` aside, as `<dir>.last-good`. Nothing is there until the build makes it again. */
export function keepLastGood(dir) {
    const aside = `${dir}.last-good`;
    // One that a killed build left would take the folder inside itself.
    rmSync(aside, { recursive: true, force: true });
    const path = existsSync(dir) ? aside : null;
    if (path)
        renameSync(dir, path);
    return {
        path,
        drop: () => rmSync(aside, { recursive: true, force: true }),
        restore: () => {
            rmSync(dir, { recursive: true, force: true });
            if (path)
                renameSync(path, dir);
        },
    };
}







































