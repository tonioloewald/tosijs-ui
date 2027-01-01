/*
The link marks beside a page's headings and among an example's controls (#6338) are real links:
pressing one goes there, and this also puts its address on the clipboard. A modified click (a
new tab, a download) is the browser's.
*/
import { localize } from '../localize-core.js';
import { postNotification } from '../notifications.js';
/** Copy a link's full address, and say so. */
export async function copyLink(href) {
    try {
        await navigator.clipboard.writeText(new URL(href, document.location.href).href);
    }
    catch {
        // No clipboard: a page served over plain http, or a reader who refused it.
        postNotification({
            type: 'info',
            message: localize('The link is in the address bar'),
            duration: 4,
        });
        return;
    }
    postNotification({
        type: 'success',
        message: localize('Link copied'),
        duration: 2,
    });
}
/** The click handler of a link that copies itself. */
export const copyClickedLink = (event) => {
    if (event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey)
        return;
    const link = event.target.closest('a');
    if (link)
        void copyLink(link.href);
};
