/*
The last good copy of a folder that a build makes, kept beside it while the build makes the next one.

A build that fails then leaves the folder as it found it, and not empty, or half made: a site's folder
still serves, and a `dist/` isn't committed with the bundles missing (#4045). Renamed and not copied,
so it costs nothing.
*/
import { cpSync, existsSync, renameSync, rmSync } from 'fs';
/**
 * Renamed, or copied where a folder can't be: one that a Docker image already had isn't on the same
 * file system as what a later step makes. The copy gets its name last, so it is never half there.
 */
function move(from, to, rename = renameSync) {
    try {
        rename(from, to);
    }
    catch (error) {
        if (error.code !== 'EXDEV')
            throw error;
        const part = `${to}-part`;
        rmSync(part, { recursive: true, force: true });
        cpSync(from, part, { recursive: true, verbatimSymlinks: true });
        renameSync(part, to);
        rmSync(from, { recursive: true, force: true });
    }
}
/** Move `dir` to `aside`. Nothing is there until the build makes it again. */
export function keepLastGood(dir, aside = `${dir}.last-good`) {
    // A copy still here is from a build that was killed, and what that one left in `dir` is half made.
    if (existsSync(aside))
        rmSync(dir, { recursive: true, force: true });
    else if (existsSync(dir))
        move(dir, aside);
    const path = existsSync(aside) ? aside : null;
    return {
        path,
        drop: () => {
            if (!path)
                return;
            // By another name first: killed while deleting it, this would leave half a copy to go back to.
            const old = `${path}-old`;
            rmSync(old, { recursive: true, force: true });
            renameSync(path, old);
            rmSync(old, { recursive: true, force: true });
        },
        restore: () => {
            rmSync(dir, { recursive: true, force: true });
            if (path)
                move(path, dir);
        },
    };
}

























































