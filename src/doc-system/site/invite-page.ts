/*
The screen someone sees when their session is not good enough.
*/

import { GLOBAL_KEY_COOKIE_MAX_AGE_S, normalizeLinkToken } from './dev-auth.js'

const LASTING_DAYS = Math.round(GLOBAL_KEY_COOKIE_MAX_AGE_S / 86400)

export type SessionRejection = 'none' | 'stale' | 'unknown'

/**
 * Why they are here, said plainly.
 *
 * Sessions live in memory and die with the process. A link opened through the tunnel brings its
 * browser back after a restart for a day (a signed link pass, dev-auth.ts), so this page means
 * that day is over, or the pass is missing or no longer valid. A cookie from a previous run and a
 * cookie never seen used to produce the identical page, so a reader whose server had restarted
 * was told "invite links expire" and concluded their cookie was expiring (tosijs-ui#114).
 */
function explain(rejection: SessionRejection): string {
  return rejection === 'stale'
    ? `<p><b>The dev server restarted, so your session ended with it.</b> ` +
        `Sessions are held in memory. A link opened through the tunnel keeps its browser ` +
        `in across restarts for 24 hours; yours is older than that, was opened another ` +
        `way, or the server's link secret was rotated.</p>` +
        `<p>Ask for a fresh link:</p>`
    : `<p>Ask for a fresh one — invite links expire.</p>`
}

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
export function invitePageHtml(
  rejection: SessionRejection,
  linkCommand: string,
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
  signInUrl?: string
): string {
  // Folded as the server looked it up, and only what a code can hold (letters and digits, at
  // most 16) goes back into the page.
  const typed = normalizeLinkToken(mistypedCode ?? '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16)
  return (
    `<!doctype html><meta charset=utf-8>` +
    `<title>Link required</title>` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<style>body{font:16px/1.6 system-ui;margin:15vh auto;max-width:30rem;padding:0 1.5rem;color:#222}` +
    `@media(prefers-color-scheme:dark){body{background:#16171a;color:#e8e8ea}}` +
    `code{background:#8881;padding:.1em .4em;border-radius:4px}</style>` +
    `<h1>This workspace needs an invite link</h1>` +
    (mistypedCode !== undefined
      ? `<p class="mistyped"><b>No live link has the code <code>${
          typed || '(empty)'
        }</code>.</b> Check it for a typo and try again: a code is eight letters, and case ` +
        `does not matter. Each code opens the workspace that printed it.</p>`
      : explain(rejection)) +
    (signInUrl
      ? `<p><a class="sign-in" href="${signInUrl
          .replace(/&/g, '&amp;')
          .replace(/"/g, '&quot;')
          .replace(
            /</g,
            '&lt;'
          )}" style="display:inline-block;padding:.6em 1.1em;` +
        `border-radius:6px;background:#0064d2;color:#fff;text-decoration:none">Sign in</a></p>`
      : '') +
    `<form method="GET" action="/" style="margin:1.5em 0">` +
    `<label for="t" style="display:block;margin-bottom:.4em">Have a code? Type it here:</label>` +
    /*
    `inputmode="latin"` asks for the alphabetic keyboard, which is now the ONLY page a code
    needs — the alphabet is letters-only precisely so a headset user never makes the trip to
    the number pad (tosijs-ui#132). `autocapitalize="off"` matters more than it looks: a
    keyboard that capitalises the first character would otherwise burn an attempt on its own
    behaviour, even though redemption is case-insensitive.
    */
    `<input id="t" name="t" inputmode="latin" autocapitalize="off" autocorrect="off" ` +
    `spellcheck="false" autocomplete="off" placeholder="ABCDEFGH" ` +
    (typed ? `value="${typed}" autofocus ` : '') +
    `style="font:inherit;font-family:ui-monospace,monospace;letter-spacing:.15em;` +
    `padding:.6em .7em;min-width:9em;border:1px solid #8886;border-radius:6px;background:#8881;color:inherit">` +
    `<button type="submit" style="font:inherit;padding:.6em 1.1em;margin-left:.5em;` +
    `border:0;border-radius:6px;background:#0064d2;color:#fff">Open</button>` +
    `</form>` +
    `<p style="opacity:.7">Or, at the machine running the server:</p>` +
    `<p><code>${linkCommand}</code></p>` +
    (lastingCommand
      ? `<p style="opacity:.7">For a link that keeps this browser in every workspace on the ` +
        `preview box, across restarts, for ${LASTING_DAYS} days:</p>` +
        `<p><code>${lastingCommand}</code></p>`
      : '')
  )
}
