/*
THE rule for a heading's id, build and client alike.

Headings rendered with no `id`, so `[text](#some-heading)` was a live-looking link that did
nothing, with no error anywhere (board #3178). The slug is the GitHub-flavoured one, because
that is what an author writing an in-page link expects and what the same file gets when it is
read on GitHub: lowercase, every character that is not a letter, a number, a space, `-` or
`_` dropped, spaces to `-`. A repeat on one page gets `-1`, `-2`, ….

The renderer stamps ids with it and an inset's `#anchor` (single-source.ts) is matched with
it. Do not write a second copy: an anchor that the build accepts and the page does not carry
is exactly the silent failure this exists to end.
*/
/** The text a reader sees in a heading: marked's inline tokens with the markup dropped. */
export function headingText(token) {
    if (Array.isArray(token.tokens) && token.type !== 'codespan')
        return token.tokens.map(headingText).join('');
    if (token.type === 'html')
        return '';
    if (token.type === 'br')
        return ' ';
    return String(token.text ?? '');
}
/** GitHub-flavoured slug of some heading text. May be empty (a heading of punctuation). */
export function slugOfHeadingText(text) {
    return text
        .replace(/&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi, '') // an entity is not its name
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
        .replace(/\s/g, '-');
}
/** The slug of a marked heading token, before any `-1` de-duplication. */
export const headingSlug = (token) => slugOfHeadingText(headingText(token));
/**
 * Hands out ids for one page, suffixing a repeat the way GitHub does.
 *
 * Headings choose first: every heading has its id before the first live example is named
 * (`nameAnchors` in render.ts), so an example never takes a heading's id. A heading "Example 2"
 * is `example-2`, as on GitHub, whatever examples the page has.
 */
export class HeadingIds {
    seen = new Map();
    /** The id for the next heading with this slug, or '' when the slug is empty. */
    next(slug) {
        if (!slug)
            return '';
        let id = slug;
        // A suffixed id can itself collide with an earlier literal heading ("Usage 1"). Each
        // pass raises the counter, and `seen` is finite, so this ends.
        while (this.seen.has(id)) {
            const n = (this.seen.get(slug) ?? 0) + 1;
            this.seen.set(slug, n);
            id = `${slug}-${n}`;
        }
        this.take(id);
        return id;
    }
    /** Something on the page already has this id (an author's own, say): hand it to nothing else. */
    take(id) {
        this.seen.set(id, this.seen.get(id) ?? 0);
    }
    /** `base`, or `base-2`, `base-3`, … when it is taken: the name of a live example. */
    nth(base) {
        let id = base;
        for (let n = 2; this.seen.has(id); n += 1)
            id = `${base}-${n}`;
        this.take(id);
        return id;
    }
}
