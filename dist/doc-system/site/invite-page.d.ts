export type SessionRejection = 'none' | 'stale' | 'unknown';
/**
 * The invite screen, with a code box.
 *
 * It used to offer only a CLI command, which assumes a keyboard attached to the machine running
 * the server. The devices a tunnel exists for have neither that keyboard nor, in the case of an
 * installed PWA, an address bar — iOS gives a Home Screen app its own cookie jar, so an
 * unauthenticated launch was a black rectangle with no way out (tosijs-ui#75).
 *
 * A plain GET form needs no new server code: it produces `/?t=CODE`, the same path the link
 * takes. The 8-character LETTERS-ONLY code exists precisely because it is typeable on a
 * floating keyboard, and it is case-insensitive — so the input disables every "helpful"
 * transformation a phone keyboard would otherwise apply.
 *
 * What this deliberately does NOT attempt: carrying a session across a PWA install. The separate
 * cookie jar is a privacy feature rather than a bug, and keeping the token in the URL so the
 * installed app captures it would bake a credential into a home-screen icon that works once and
 * then fails forever, with no address bar to correct it. Eight characters is the better trade.
 */
export declare function invitePageHtml(rejection: SessionRejection, linkCommand: string, 
/**
 * The command for a link that keeps the browser in for good, when this server takes the
 * preview box's global keys. Without it the page offered only per-visit links, and a reader
 * whose key cookie had lapsed read that as the daily-link problem coming back (#232).
 */
lastingCommand?: string, 
/**
 * A code that matches nothing the server minted or remembers retiring (board #3505): most
 * likely a typo. The page says so and puts it back in the box, so fixing one letter on a headset does
 * not mean typing all eight again.
 */
mistypedCode?: string, 
/** Where this browser can sign in instead, on a server that takes another service's word. */
signInUrl?: string): string;
