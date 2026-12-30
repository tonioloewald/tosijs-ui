import { test, expect, describe } from 'bun:test'
import {
  createAuthState,
  issueLink,
  readCookie,
  redeemLink,
  safeEqual,
  sessionCookie,
  urlWithoutToken,
  validSession,
  LINK_TOKEN_TTL_MS,
  SESSION_TTL_MS,
  SESSION_COOKIE,
  mintToken,
  mintLinkToken,
  normalizeLinkToken,
  createRedemptionGate,
  redeemThroughGate,
  resolveLinkSettings,
  RedemptionBusyError,
  REDEEM_MAX_WAITING,
  REDEEM_MIN_MS,
  REDEEM_SLOW_MS,
  SLOW_AFTER_FAILURES,
  isSameOriginRequest,
  sourceRequestAdmission,
  suggestsTrustLan,
  trustLanWriteRecord,
  inNetwork,
  lanTrusts,
  resolveLanTrust,
  describeLanTrust,
  trustLanRefusalHint,
  linkRejection,
  RETIRED_LINK_MEMORY_MS,
  type AuthState,
} from './dev-auth.js'
import { readFileSync } from 'fs'
import * as path from 'path'

const NOW = 1_700_000_000_000

test('a link token is spent on first use — under the single-use policy', () => {
  /*
  This was the DEFAULT until 1.10.0, and the property it protects is real: a token scraped from
  a log, a history entry or a chat preview is worthless because the first redemption consumed
  it. It is now opt-in rather than automatic.

  The default traded it knowingly. Single-use made the link die when you glanced at it and
  closed the tab, or when you opened it on a laptop and reached for your phone — in a feature
  whose purpose is reading your workspace on a phone. An adopter had already replaced it with
  a never-expiring link of their own, so the strict default was not buying the security it
  looked like; it was buying a weaker homemade one next to it.

  What replaces it is a bound on TIME rather than on uses: a scraped token is worthless once
  the window closes, and the window is short and configurable. Anyone whose links travel
  somewhere they do not control sets `linkPolicy: 'single-use'` and gets this back.
  */
  const s = createAuthState()
  const link = issueLink(s, NOW)
  expect(redeemLink(s, link, NOW, 'single-use')).toBeTruthy()
  expect(redeemLink(s, link, NOW, 'single-use')).toBe(null)
})

test('a link token expires even if never used', () => {
  const s = createAuthState()
  const link = issueLink(s, NOW)
  expect(redeemLink(s, link, NOW + LINK_TOKEN_TTL_MS + 1)).toBe(null)
})

test('redeeming yields a session that validates, and garbage does not', () => {
  const s = createAuthState()
  const session = redeemLink(s, issueLink(s, NOW), NOW)!
  expect(validSession(s, session, NOW)).toBe(true)
  expect(validSession(s, 'not-a-session', NOW)).toBe(false)
  expect(validSession(s, '', NOW)).toBe(false)
  expect(validSession(s, undefined, NOW)).toBe(false)
})

test('sessions are durable but not eternal', () => {
  const s = createAuthState()
  const session = redeemLink(s, issueLink(s, NOW), NOW)!
  expect(validSession(s, session, NOW + SESSION_TTL_MS - 1)).toBe(true)
  expect(validSession(s, session, NOW + SESSION_TTL_MS + 1)).toBe(false)
})

test('an unknown link token never mints a session', () => {
  const s = createAuthState()
  issueLink(s, NOW)
  expect(redeemLink(s, 'attacker-guess', NOW)).toBe(null)
  expect(s.sessions.size).toBe(0)
})

test('expired entries are pruned rather than accumulating', () => {
  const s = createAuthState()
  for (let i = 0; i < 5; i++) issueLink(s, NOW)
  expect(s.links.size).toBe(5)
  issueLink(s, NOW + LINK_TOKEN_TTL_MS + 1) // any use prunes
  expect(s.links.size).toBe(1)
})

test('link tokens are SHORT and distinct; session tokens stay long', () => {
  /*
  The asymmetry, asserted rather than described. The link is typed by hand into a headset's
  floating keyboard, so it is 7 characters; the session lives in an HttpOnly cookie, is never
  typed, and is the credential that actually authorises writes — so it stays at 128 bits.
  Blurring the two is the way this design fails.
  */
  const s = createAuthState()
  const seen = new Set<string>()
  for (let i = 0; i < 200; i++) seen.add(issueLink(s, NOW))
  expect(seen.size).toBe(200)
  for (const t of seen) expect(t).toMatch(/^[A-HJKMNP-TV-Z]{8}$/)
  expect(mintToken().length).toBeGreaterThanOrEqual(20) // 128 bits b64url
})

test('the alphabet excludes the characters people mistype — and every digit (#132)', () => {
  /*
  LETTERS ONLY. On a headset the letter↔number switch is a trip to a different keyboard page,
  and a reported session minted `A70MDCD` and `X9Q3Z53` — three digits each in seven
  characters, so three round trips for a code being gaze-and-pinched one glyph at a time.

  `I`/`L` remain excluded because they are indistinguishable from each other across case, and
  the token is case-insensitive so the reader cannot use case to tell them apart. `O` stays
  out for `O`/`Q` at headset resolution; `U` so an unlucky token cannot spell an obscenity.

  2000 samples is enough to catch an alphabet edit that reintroduces one.
  */
  const all = Array.from({ length: 2000 }, () => mintLinkToken()).join('')
  expect(all).not.toMatch(/[ILOU]/)
  expect(all, 'a digit costs a keyboard mode switch').not.toMatch(/[0-9]/)
  expect(all).toMatch(/^[A-HJKMNP-TV-Z]+$/)
})

test('#132: eight letters is not weaker than the seven base32 characters it replaced', () => {
  /*
  The extra character is free; the mode switch is not. Asserted rather than asserted-in-prose
  because the whole argument for dropping digits rests on it.
  */
  const bitsBefore = 7 * Math.log2(32) // 35.0
  const bitsNow = 8 * Math.log2(22) // 35.7
  expect(bitsNow).toBeGreaterThan(bitsBefore)
})

test('redemption is case-insensitive and forgives the lookalikes', () => {
  // The failure being designed out is a correct human being told they typed it wrong.
  expect(normalizeLinkToken('abcdefgh')).toBe('ABCDEFGH')
  /*
  Digits map back to the letters they are misread AS. The alphabet is letters-only, so a digit
  can never be part of a real token — every mapping is pure upside: it can rescue a
  transcription error and cannot collide with a valid code. `0` and `1` are left alone because
  `O`, `I` and `L` are excluded, so there is nothing honest to map them to.
  */
  expect(normalizeLinkToken('5286')).toBe('SZBG')
  expect(normalizeLinkToken('01')).toBe('01')
  // Grouping survives, and so does a headset keyboard's enthusiasm for spaces.
  expect(normalizeLinkToken('ABCD-EFGH')).toBe('ABCDEFGH')
  expect(normalizeLinkToken('ABCD EFGH')).toBe('ABCDEFGH')

  const s = createAuthState()
  const token = issueLink(s, NOW)
  // Type it in lowercase, with a hyphen for grouping, on a second device.
  const typed =
    token.toLowerCase().slice(0, 3) + '-' + token.toLowerCase().slice(3)
  expect(redeemLink(s, typed, NOW + 1000)).toBeTruthy()
})

test('a wrong token is still refused', () => {
  // The normalisation must widen what counts as the SAME token, not what counts as a token.
  const s = createAuthState()
  issueLink(s, NOW)
  expect(redeemLink(s, 'ZZZZZZZ', NOW + 1000)).toBe(null)
  expect(redeemLink(s, '', NOW + 1000)).toBe(null)
})

test('safeEqual is correct on equal, unequal and mismatched lengths', () => {
  expect(safeEqual('abc', 'abc')).toBe(true)
  expect(safeEqual('abc', 'abd')).toBe(false)
  expect(safeEqual('abc', 'abcd')).toBe(false) // must not throw
  expect(safeEqual('', '')).toBe(true)
})

test('the session cookie carries the flags the design depends on', () => {
  const c = sessionCookie('tok123')
  /*
  The value is `<bootId>.<token>`, not the bare token. The prefix is not a secret and grants
  nothing — it exists so a cookie issued by a PREVIOUS run of the server is recognisable as
  stale rather than merely unknown, which is what lets the invite page say "the server
  restarted" instead of "invite links expire" (#114). The token still has to match.
  */
  expect(c).toContain(`${SESSION_COOKIE}=${BOOT_ID}.tok123`)
  expect(c).toContain('HttpOnly') // an XSS in a doc cannot read it
  expect(c).toContain('Secure') // never sent in the clear
  // Lax, NOT None: cross-site POST does not carry it, which is free CSRF protection
  // for /__docstore/source. Strict would break clicking the link from a chat app.
  expect(c).toContain('SameSite=Lax')
  expect(c).toContain('Path=/')
})

test('readCookie finds its cookie among others', () => {
  const h = `other=1; ${SESSION_COOKIE}=abc123; another=2`
  expect(readCookie(h, SESSION_COOKIE)).toBe('abc123')
  expect(readCookie(h, 'other')).toBe('1')
  expect(readCookie(h, 'missing')).toBeUndefined()
  expect(readCookie(null, SESSION_COOKIE)).toBeUndefined()
  expect(readCookie('', SESSION_COOKIE)).toBeUndefined()
})

test('the redirect target has the token stripped', () => {
  // If the token survived the redirect it would land in history and Referer anyway,
  // which is the entire thing the exchange exists to prevent.
  expect(urlWithoutToken('https://x.dev/foo/?t=SECRET', 't')).toBe('/foo/')
  expect(urlWithoutToken('https://x.dev/?t=SECRET&keep=1', 't')).toBe(
    '/?keep=1'
  )
  expect(urlWithoutToken('https://x.dev/a/b/?t=S#frag', 't')).toBe('/a/b/#frag')
})

// ── who may write source ─────────────────────────────────────────────────────
//
// This is the decision that stands between a tunnelled request and arbitrary repo
// writes, which the watcher rebuilds and RUNS. It previously lived as an inline
// expression inside a TLS-requiring server closure with NO tests at any tier — while
// a comment claimed a regression test that did not exist.

import { isLoopbackAddress as serverSideLoopback } from './dev-server.js'
import {
  mayWriteSource,
  mayDriveWithAgent,
  sessionRejection,
  validSessionCookie,
  parseSessionCookie,
  BOOT_ID,
  isLoopbackAddressForAuth,
  isProxiedRequest,
} from './dev-auth.js'

test('tunnel traffic ALWAYS needs a session — loopback is no shortcut', () => {
  // The whole point: a tunnel counterfeits "local", so a loopback peer proves nothing.
  expect(
    mayWriteSource({
      viaTunnel: true,
      peer: '127.0.0.1',
      hasValidSession: false,
    })
  ).toBe(false)
  expect(
    mayWriteSource({ viaTunnel: true, peer: '::1', hasValidSession: false })
  ).toBe(false)
  expect(
    mayWriteSource({
      viaTunnel: true,
      peer: '127.0.0.1',
      hasValidSession: true,
    })
  ).toBe(true)
})

test('direct traffic is authorized by a loopback peer', () => {
  expect(
    mayWriteSource({
      viaTunnel: false,
      peer: '127.0.0.1',
      hasValidSession: false,
    })
  ).toBe(true)
  expect(
    mayWriteSource({
      viaTunnel: false,
      peer: '::ffff:127.0.0.1',
      hasValidSession: false,
    })
  ).toBe(true)
})

test('direct traffic from the LAN is refused — the coffee-shop RCE', () => {
  for (const peer of [
    '192.168.1.50',
    '10.0.0.7',
    '::ffff:192.168.1.50',
    '',
    undefined,
  ]) {
    expect(
      mayWriteSource({ viaTunnel: false, peer, hasValidSession: false })
    ).toBe(false)
  }
})

test('REGRESSION: an off-machine caller that reaches loopback without X-Forwarded-* cannot write', () => {
  // The exact fail-open this replaced. `ssh -R` with GatewayPorts yes, ngrok tcp,
  // socat, iptables DNAT, nginx proxy_pass without forwardfor — all deliver
  // {peer: 127.0.0.1, no forwarded headers}. Under the old header-sniffing rule that
  // authorized an arbitrary repo write. Arriving on the tunnel listener now decides it,
  // and a listener is not something a client can forge.
  expect(
    mayWriteSource({
      viaTunnel: true,
      peer: '127.0.0.1',
      hasValidSession: false,
    })
  ).toBe(false)
})

test('isLoopbackAddressForAuth IS the server-side predicate', () => {
  expect(isLoopbackAddressForAuth('127.0.0.1')).toBe(true)
  expect(isLoopbackAddressForAuth('10.127.0.1')).toBe(false)
  expect(isLoopbackAddressForAuth('127.0.0.1.evil.com')).toBe(false)
  // This test was titled "matches the server-side predicate" while importing nothing
  // from dev-server — it pinned the duplication rather than checking it. They are now
  // one function, and this asserts that rather than hoping.
  expect(serverSideLoopback).toBe(isLoopbackAddressForAuth)
})

// ── proxy detection ──────────────────────────────────────────────────────────
//
// Extracted because the predicate was duplicated character-for-character at two call
// sites, only one of which was load-bearing — a "tidy-up" of the other would have
// silently changed the write model.

test('isProxiedRequest sees either forwarded header, and neither means direct', () => {
  const h = (o: Record<string, string>) => ({
    get: (n: string) => o[n] ?? null,
  })
  expect(isProxiedRequest(h({ 'x-forwarded-for': '1.2.3.4' }))).toBe(true)
  expect(isProxiedRequest(h({ 'x-forwarded-host': 'x.example' }))).toBe(true)
  expect(isProxiedRequest(h({}))).toBe(false)
})

test('isProxiedRequest is NOT what authorizes writes', () => {
  // Deliberate: a forwarder that omits these headers would look direct. Write
  // authorization uses the LISTENER (mayWriteSource), which a client cannot forge.
  // This test exists so nobody "improves" mayWriteSource to use the header again.
  const noHeaders = { get: () => null }
  expect(isProxiedRequest(noHeaders)).toBe(false)
  expect(
    mayWriteSource({
      viaTunnel: true,
      peer: '127.0.0.1',
      hasValidSession: false,
    })
  ).toBe(false)
})

// ── rsync --delete target safety ─────────────────────────────────────────────
//
// The old rule was "absolute, at least two segments" — which admits /usr/lib and
// /etc/caddy. `rsync --delete` MIRRORS, so deploying a doc site into either empties it.

import {
  isSafeRemotePath,
  safeRemoteRoots,
} from '../../../bin/resolve-site-config.js'

test('isSafeRemotePath accepts preview roots', () => {
  for (const p of [
    '/srv/preview/x',
    '/srv/preview/a/b',
    '/srv/www/site',
    '/opt/preview/p',
  ]) {
    expect(isSafeRemotePath(p)).toBe(true)
  }
})

test('isSafeRemotePath refuses system directories the depth rule allowed', () => {
  for (const p of [
    '/usr/lib',
    '/var/www',
    '/etc/caddy',
    '/home/deploy',
    '/srv',
    '/',
    '',
  ]) {
    expect(isSafeRemotePath(p)).toBe(false)
  }
})

test('REGRESSION: the preview ROOT itself is not a deploy target', () => {
  // `rsync --delete` MIRRORS. One dropped path segment (`--path=/srv/preview`) deleted
  // every other project on the shared box, the generated index, and all of
  // /srv/preview/_sites/*.caddy — the fragments the Caddyfile glob-imports — and then
  // reloaded Caddy, so every preview lost its route at once.
  for (const root of safeRemoteRoots()) {
    expect(isSafeRemotePath(root)).toBe(false)
    expect(isSafeRemotePath(root + '/')).toBe(false)
    expect(isSafeRemotePath(root + '/a-project')).toBe(true)
  }
})

test('isSafeRemotePath refuses traversal and relative paths', () => {
  expect(isSafeRemotePath('/srv/preview/../../etc')).toBe(false)
  expect(isSafeRemotePath('srv/preview/x')).toBe(false)
  // A prefix match must not admit a sibling: /srv/previewX is not under /srv/preview
  expect(isSafeRemotePath('/srv/previewX/y')).toBe(false)
})

// ── who may READ the site ────────────────────────────────────────────────────
//
// This gate shipped a fail-open through 1.9.0-beta.1, beta.2, rc.1 and rc.2: it keyed on
// X-Forwarded-*, while the WRITE path beside it had already been moved onto the listener
// for exactly the reason these headers cannot be trusted. Untestable inline in a
// TLS-requiring closure, so nothing could see it.

import {
  mayReadSite,
  shouldInterceptLinkToken,
  isLockedDown,
  hasTunnel,
} from './dev-auth.js'

test('REGRESSION: a forwarder that omits X-Forwarded-* cannot read a locked-down workspace', () => {
  // `ssh -R` with GatewayPorts yes, ngrok tcp, socat, iptables DNAT, nginx proxy_pass,
  // HAProxy without `option forwardfor` — all arrive with NO forwarding headers. Keyed on
  // the header, every one of them read the entire uncommitted working tree anonymously,
  // while requireToken promised "nothing at all — not even the page".
  expect(
    mayReadSite({
      lockedDown: true,
      viaTunnel: true,
      proxied: false,
      hasLinkToken: false,
      hasValidSession: false,
    })
  ).toBe(false)
})

test('a locked-down workspace opens for a session, or for a link being redeemed', () => {
  const base = { lockedDown: true, viaTunnel: true, proxied: true }
  expect(
    mayReadSite({ ...base, hasLinkToken: false, hasValidSession: true })
  ).toBe(true)
  // Redemption must stay reachable without a session — it is how you GET one.
  expect(
    mayReadSite({ ...base, hasLinkToken: true, hasValidSession: false })
  ).toBe(true)
  expect(
    mayReadSite({ ...base, hasLinkToken: false, hasValidSession: false })
  ).toBe(false)
})

test('direct traffic at this keyboard is never gated', () => {
  expect(
    mayReadSite({
      lockedDown: true,
      viaTunnel: false,
      proxied: false,
      hasLinkToken: false,
      hasValidSession: false,
    })
  ).toBe(true)
})

test('requireToken: false opens the workspace to the tunnel deliberately', () => {
  expect(
    mayReadSite({
      lockedDown: false,
      viaTunnel: true,
      proxied: true,
      hasLinkToken: false,
      hasValidSession: false,
    })
  ).toBe(true)
})

test('REGRESSION: `?t=` is not touched without a tunnel, or on a non-GET', () => {
  // `t` is the classic cache-buster. Ungated, EVERY adopter's dev server answered
  // `GET /?t=12345` with a 401 "that invite link has been used" instead of the page, and
  // 401'd POSTs carrying `t` — losing the body to a redirect. Two releases shipped a
  // CHANGELOG entry claiming this gate before the gate was written.
  expect(
    shouldInterceptLinkToken({ tunnelConfigured: false, method: 'GET' })
  ).toBe(false)
  expect(
    shouldInterceptLinkToken({ tunnelConfigured: true, method: 'POST' })
  ).toBe(false)
  expect(
    shouldInterceptLinkToken({ tunnelConfigured: true, method: 'GET' })
  ).toBe(true)
})

test('REGRESSION: with NO preview.tunnel configured, an invite link is still redeemable', () => {
  // The lock armed off a config block that does not exist, so the read gate denied every
  // proxied request without a session while shouldInterceptLinkToken — correctly gated on
  // the tunnel block — refused to read `?t=`. The link became unredeemable.
  //
  // This asserts the REAL predicate. The first version of this test retyped the
  // expression locally, so reverting the fix left all 822 tests green — a test that
  // recomputes what it is checking cannot fail. Same trap `isLoopbackAddressForAuth` fell
  // into, which is why that one asserts function identity.
  expect(isLockedDown({})).toBe(false)
  expect(isLockedDown({ preview: {} })).toBe(false)
  expect(isLockedDown({ preview: { tunnel: {} } })).toBe(true)
  expect(isLockedDown({ preview: { tunnel: { requireToken: false } } })).toBe(
    false
  )
  expect(
    mayReadSite({
      lockedDown: isLockedDown({}),
      viaTunnel: false,
      proxied: true,
      hasLinkToken: false,
      hasValidSession: false,
    })
  ).toBe(true)
})

test('the server and the ?t= gate agree on what "has a tunnel" means', () => {
  // These were two hand-written copies of the same question; disagreeing is what made the
  // link unredeemable in the first place.
  for (const config of [{}, { preview: {} }, { preview: { tunnel: {} } }]) {
    expect(isLockedDown(config)).toBe(hasTunnel(config) && isLockedDown(config))
  }
  expect(hasTunnel({})).toBe(false)
  expect(hasTunnel({ preview: { tunnel: {} } })).toBe(true)
})

// ── arriving with a link token ───────────────────────────────────────────────

import { resolveLinkArrival } from './dev-auth'

test('a good token issues a session', () => {
  expect(
    resolveLinkArrival({ redeemed: 'sess-abc', hasValidSession: false })
  ).toBe('issue-session')
})

test('REGRESSION: a valid session trumps a stale link', () => {
  // Someone already signed in who clicks an older link — a second window, a link
  // scrolled back to in chat, a bookmark — was walled with "that invite link has been
  // used" while holding a perfectly good session. The token is read before the cookie,
  // and a comment asserted (without enforcing) that a session holder could never get
  // here. The stale token is simply irrelevant to them.
  expect(resolveLinkArrival({ redeemed: null, hasValidSession: true })).toBe(
    'already-authenticated'
  )
})

test('a stale link with no session is still refused', () => {
  expect(resolveLinkArrival({ redeemed: null, hasValidSession: false })).toBe(
    'reject'
  )
})

test('a fresh redemption wins even if a session is already held', () => {
  // Redeeming spends the token either way, so honour it rather than leaving a spent
  // token behind with the old session still running its original clock.
  expect(
    resolveLinkArrival({ redeemed: 'sess-new', hasValidSession: true })
  ).toBe('issue-session')
})

// ── link redemption policy ───────────────────────────────────────────────────

test('REGRESSION: by default a link works on a SECOND device inside its window', () => {
  /*
  The link was spent on first redemption. So: glance at it and close the tab, you need a new
  link; open it on a laptop then reach for your phone, dead link — in a feature whose whole
  point is reading your workspace on a phone. One adopter replaced it with a never-expiring
  link of their own, which is the tell. Security people route around is friction plus a worse
  system built beside it.
  */
  const state = createAuthState()
  const token = issueLink(state, 1000)
  const laptop = redeemLink(state, token, 2000)
  const phone = redeemLink(state, token, 3000)
  expect(laptop).toBeTruthy()
  expect(phone).toBeTruthy()
  expect(phone).not.toBe(laptop) // a distinct session each, not a shared one
  expect(validSession(state, laptop, 4000)).toBe(true)
  expect(validSession(state, phone, 4000)).toBe(true)
})

test("'single-use' still spends the token on first redemption", () => {
  const state = createAuthState()
  const token = issueLink(state, 1000)
  expect(redeemLink(state, token, 2000, 'single-use')).toBeTruthy()
  expect(redeemLink(state, token, 2500, 'single-use')).toBe(null)
})

test('REGRESSION: reuse does not widen LIFETIME — an expired link is still refused', () => {
  // The whole safety of the looser default rests on this. A window that never closed would
  // be the never-expiring token we are trying to make unnecessary.
  const state = createAuthState()
  const token = issueLink(state, 0)
  const { ttlMs } = resolveLinkSettings()
  expect(redeemLink(state, token, ttlMs - 1)).toBeTruthy()
  expect(redeemLink(state, token, ttlMs + 1)).toBe(null)
})

test('linkTtlMinutes widens the window, and bounds it', () => {
  const state = createAuthState()
  const { ttlMs } = resolveLinkSettings({ linkTtlMinutes: 60 })
  expect(ttlMs).toBe(60 * 60 * 1000)
  const token = issueLink(state, 0, ttlMs)
  expect(redeemLink(state, token, 59 * 60 * 1000)).toBeTruthy()
  expect(redeemLink(state, token, 61 * 60 * 1000)).toBe(null)
})

test('defaults are window/5min, and a nonsense TTL falls back rather than expiring instantly', () => {
  // Five, not fifteen: the shorter window is what pays for the shorter token. A link is
  // redeemed seconds after it is typed, so the extra ten minutes bought only exposure.
  expect(resolveLinkSettings()).toEqual({ policy: 'window', ttlMs: 300_000 })
  expect(resolveLinkSettings({}).policy).toBe('window')
  for (const bad of [0, -5, NaN, Infinity]) {
    // A typo must not mint links that never work — that reads as "the tunnel is broken".
    expect(resolveLinkSettings({ linkTtlMinutes: bad }).ttlMs).toBe(300_000)
  }
})

test('a session outlives the link that issued it', () => {
  // The link is only the thing that hands over a credential; the cookie is the durable half.
  const state = createAuthState()
  const token = issueLink(state, 0)
  const session = redeemLink(state, token, 1000)!
  expect(redeemLink(state, token, 20 * 60 * 1000)).toBe(null) // link aged out
  expect(validSession(state, session, 20 * 60 * 1000)).toBe(true) // session did not
})

/*
Guess-rate control: one redemption at a time, each occupying at least 100ms.

Ten attempts a second against 32⁷ ≈ 3.4 × 10¹⁰ is roughly a century to exhaust, and 3000
guesses inside a five-minute window — about 1 in 11 million. No lockout, so there is nothing
an attacker can trigger to keep the developer out of their own workspace.
*/

test('attempts are serialized — concurrency is one', async () => {
  const gate = createRedemptionGate({ minMs: 20 })
  let running = 0
  let peak = 0
  await Promise.all(
    Array.from({ length: 6 }, () =>
      gate(() => {
        running += 1
        peak = Math.max(peak, running)
        running -= 1
        return true
      })
    )
  )
  // The point: an attacker cannot buy throughput by opening more connections.
  expect(peak).toBe(1)
})

test('each attempt occupies its slot, so throughput is capped', async () => {
  const gate = createRedemptionGate({ minMs: 20 })
  const started = Date.now()
  for (let i = 0; i < 5; i++) await gate(() => null)
  // 5 attempts × 20ms; allow slop for timer granularity, but it cannot be near zero.
  expect(Date.now() - started).toBeGreaterThanOrEqual(80)
})

test('the floor applies to SUCCESS as well as failure', async () => {
  /*
  Delaying only failures would leak the answer through response time and undo `safeEqual`'s
  constant-time comparison — the throttle itself would become the oracle.
  */
  const gate = createRedemptionGate({ minMs: 30 })
  const time = async (result: unknown) => {
    const t = Date.now()
    await gate(() => result)
    return Date.now() - t
  }
  expect(await time('a-session-token')).toBeGreaterThanOrEqual(25)
  expect(await time(null)).toBeGreaterThanOrEqual(25)
})

test('a throwing attempt still occupies its slot, and does not stall the queue', async () => {
  // Otherwise an input that reliably throws would be a way to run the gate at full speed —
  // and one rejection would wedge every redemption after it.
  const gate = createRedemptionGate({ minMs: 20 })
  const started = Date.now()
  await expect(
    gate(() => {
      throw new Error('boom')
    })
  ).rejects.toThrow('boom')
  expect(Date.now() - started).toBeGreaterThanOrEqual(15)
  expect(await gate(() => 'still works')).toBe('still works')
})

test('the returned value is the work’s own', async () => {
  const gate = createRedemptionGate({ minMs: 1 })
  expect(await gate(() => 42)).toBe(42)
})

test('the default floor is 100ms — a decision, not an accident', () => {
  // Below what a person notices in a page response; ten attempts/sec for anyone brute
  // forcing. If someone lowers this, the arithmetic in dev-auth.ts stops holding.
  expect(REDEEM_MIN_MS).toBe(100)
})

test('after N consecutive failures the slot widens', async () => {
  // Ten times slower for anyone guessing. Nobody mistypes seven characters ten times
  // running, and if they somehow do, they wait a second.
  const gate = createRedemptionGate({ minMs: 5, slowMs: 60, slowAfter: 3 })
  const fail = () => gate(() => null).catch(() => null)
  const time = async (fn: () => Promise<unknown>) => {
    const t = Date.now()
    await fn()
    return Date.now() - t
  }
  expect(await time(fail)).toBeLessThan(40)
  await fail()
  await fail()
  /*
  The FOURTH attempt is the first slow one, with `slowAfter: 3`: the slot is chosen from the
  count as it stands when the attempt begins, so three failures must have completed. That is
  the literal reading of "after ten fails, start waiting a second", and it is forced by the
  timing-safety rule below — the attempt that crosses the threshold must not be the one that
  changes speed, or its duration would report its own outcome.
  */
  expect(await time(fail)).toBeGreaterThanOrEqual(50)
})

test('a success resets the widening', async () => {
  const gate = createRedemptionGate({ minMs: 5, slowMs: 60, slowAfter: 2 })
  await gate(() => null).catch(() => null)
  await gate(() => null).catch(() => null)
  await gate(() => 'a-session') // slow slot, but it resets the count
  const t = Date.now()
  await gate(() => 'a-session')
  expect(Date.now() - t).toBeLessThan(40)
})

test('REGRESSION: the slot is decided BEFORE the work, so it cannot leak the outcome', async () => {
  /*
  The subtle half. If the duration were computed after the work, a success would reset the
  counter and return fast while a failure returned slow — so the attempt that crosses the
  threshold would announce its own outcome by how long it took. That is exactly the oracle
  `safeEqual`'s constant-time comparison exists to deny.
  */
  const mk = () => createRedemptionGate({ minMs: 5, slowMs: 60, slowAfter: 2 })
  const runTo = async (gate: ReturnType<typeof mk>, result: unknown) => {
    await gate(() => null).catch(() => null)
    await gate(() => null).catch(() => null)
    const t = Date.now()
    await gate(() => result).catch(() => null)
    return Date.now() - t
  }
  const whenWrong = await runTo(mk(), null)
  const whenRight = await runTo(mk(), 'a-session')
  // Same state in, same time out — whatever the answer was.
  expect(Math.abs(whenWrong - whenRight)).toBeLessThan(30)
  expect(whenRight).toBeGreaterThanOrEqual(50)
})

test('the escalation constants are decisions, not accidents', () => {
  expect(REDEEM_MIN_MS).toBe(100)
  expect(SLOW_AFTER_FAILURES).toBe(10)
  expect(REDEEM_SLOW_MS).toBe(1000)
  // Still not a lockout: the door never closes, it only gets slower to knock on.
  expect(REDEEM_SLOW_MS).toBeLessThan(5000)
})

test('the queue is BOUNDED — serialization must not become the weapon', async () => {
  /*
  Measured before the cap, at the real constants: 50 fire-and-forget junk requests delayed a
  legitimate redemption by 42 seconds, and a 2/sec trickle grew the backlog faster than it
  drained, so the denial outlasted the attack. The link's own TTL is evaluated when the work
  finally runs, so a valid token could expire while queued — the exact denial of service the
  no-lockout design exists to avoid, reintroduced by the anti-guessing mechanism.
  */
  const gate = createRedemptionGate({ minMs: 30, maxWaiting: 3 })
  const accepted: Array<Promise<unknown>> = []
  let refused = 0
  for (let i = 0; i < 20; i++) {
    const p = gate(() => null).catch((error) => {
      if (error instanceof RedemptionBusyError) refused += 1
      return null
    })
    accepted.push(p)
  }
  await Promise.all(accepted)
  // 3 wait, the other 17 are turned away instantly rather than deepening the queue.
  expect(refused).toBe(17)
})

test('overflow is refused INSTANTLY — it must cost the attacker, not us', async () => {
  const gate = createRedemptionGate({ minMs: 200, maxWaiting: 1 })
  const first = gate(() => null).catch(() => null)
  const started = Date.now()
  await expect(gate(() => null)).rejects.toBeInstanceOf(RedemptionBusyError)
  // No slot paid, so a full queue cannot itself be used to hold connections open.
  expect(Date.now() - started).toBeLessThan(50)
  await first
})

test('the queue drains, so a refusal is momentary rather than sticky', async () => {
  const gate = createRedemptionGate({ minMs: 10, maxWaiting: 2 })
  await Promise.all([
    gate(() => null).catch(() => null),
    gate(() => null).catch(() => null),
    gate(() => null).catch(() => null),
  ])
  // Once the burst clears, a legitimate attempt goes straight through.
  expect(await gate(() => 'a-session')).toBe('a-session')
})

test('the rate limit is untouched by the cap', async () => {
  // The bounded queue in front still pays the full slot: capping depth must not become a way
  // to guess faster.
  const gate = createRedemptionGate({ minMs: 25, maxWaiting: 8 })
  const started = Date.now()
  await Promise.all(
    Array.from({ length: 4 }, () => gate(() => null).catch(() => null))
  )
  expect(Date.now() - started).toBeGreaterThanOrEqual(90)
})

test('the depth cap is a decision, not an accident', () => {
  expect(REDEEM_MAX_WAITING).toBe(16)
})

test('REGRESSION: queue depth does not change the guess rate', async () => {
  /*
  The two controls are separate and must stay separate: the SLOT is the brute-force control,
  the depth cap is a denial-of-service control. If someone ever "optimises" the cap by letting
  overflow skip the slot, or tunes depth expecting it to affect guessing, this says otherwise.

  Same slot, wildly different depths, same achieved rate.
  */
  const rate = async (maxWaiting: number) => {
    const gate = createRedemptionGate({ minMs: 20, maxWaiting })
    const started = Date.now()
    let served = 0
    await Promise.all(
      Array.from({ length: 4 }, () =>
        gate(() => null)
          .then(() => served++)
          .catch(() => undefined)
      )
    )
    return served / ((Date.now() - started) / 1000)
  }
  const shallow = await rate(4)
  const deep = await rate(64)
  // Both are bounded by the slot (~50/sec at minMs 20), not by how many may wait.
  expect(shallow).toBeLessThan(70)
  expect(deep).toBeLessThan(70)
})

/*
The WIRING, not just the gate.

`createRedemptionGate` had 21 tests and the thing that makes any of them real — that the dev
server actually redeems THROUGH the gate, with the clock read on arrival — had none, because
`handleRequest` is an unexported closure. Reverting the server to a bare `redeemLink(...)`
call restored both the unbounded queue and the unthrottled guess rate, type-checked cleanly,
and left every lane green. A security control held in place by nothing but the diff.
*/

test('redemption goes through the gate — the rate limit is not bypassable', async () => {
  const state = createAuthState()
  const gate = createRedemptionGate({ minMs: 25 })
  const token = issueLink(state, NOW)
  const started = Date.now()
  const { session, busy } = await redeemThroughGate({
    gate,
    state,
    token,
    arrivedAt: NOW,
  })
  expect(busy).toBe(false)
  expect(session).toBeTruthy()
  // It paid the slot, which is what "through the gate" means.
  expect(Date.now() - started).toBeGreaterThanOrEqual(20)
})

test('a full queue surfaces as busy, not as a thrown error', async () => {
  // The server answers 503 on this; it must be a value it can branch on, not an exception
  // that escapes into the request handler.
  const state = createAuthState()
  const gate = createRedemptionGate({ minMs: 40, maxWaiting: 1 })
  const token = issueLink(state, NOW)
  const first = redeemThroughGate({ gate, state, token, arrivedAt: NOW })
  const second = await redeemThroughGate({ gate, state, token, arrivedAt: NOW })
  expect(second.busy).toBe(true)
  expect(second.session).toBe(null)
  await first
})

test('REGRESSION: the clock is the ARRIVAL time, not the time the work ran', async () => {
  /*
  `Date.now()` inside the queued closure let a token that was valid when the user clicked
  expire while it waited behind other attempts — the queue silently consuming the credential's
  five-minute life. Passing the arrival time makes queueing cost latency and nothing else.
  */
  const state = createAuthState()
  const gate = createRedemptionGate({ minMs: 1 })
  const { ttlMs } = resolveLinkSettings(undefined)
  const token = issueLink(state, NOW, ttlMs)
  // The work runs long after the token would have aged out, but it arrived in time.
  const { session } = await redeemThroughGate({
    gate,
    state,
    token,
    arrivedAt: NOW + ttlMs - 1000,
  })
  expect(session).toBeTruthy()
})

test('an expired token is still refused — arrival time widens nothing', () => {
  const state = createAuthState()
  const { ttlMs } = resolveLinkSettings(undefined)
  const token = issueLink(state, NOW, ttlMs)
  expect(redeemLink(state, token, NOW + ttlMs + 1)).toBe(null)
})

/*
Driving a page with an agent is at least as powerful as writing source: an agent that can
evaluate script in the page reads whatever the page reads and acts as the logged-in user.
So the rule is not merely SIMILAR to `mayWriteSource`, it is the same rule, and these assert
that rather than trusting the delegation to stay put.
*/
test('mayDriveWithAgent: over the tunnel a session is required, and sufficient', () => {
  expect(
    mayDriveWithAgent({ viaTunnel: true, peer: '::1', hasValidSession: false })
  ).toBe(false)
  expect(
    mayDriveWithAgent({ viaTunnel: true, peer: '::1', hasValidSession: true })
  ).toBe(true)
  // A read-only session (a share link, the view key) may look, never drive.
  expect(
    mayDriveWithAgent({
      viaTunnel: true,
      hasValidSession: true,
      sessionMayWrite: false,
    })
  ).toBe(false)
})

test('mayDriveWithAgent: a loopback peer address does NOT authorize over the tunnel', () => {
  // The whole reason the listener decides: a reverse tunnel makes every peer look local.
  for (const peer of ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost']) {
    expect(
      mayDriveWithAgent({ viaTunnel: true, peer, hasValidSession: false })
    ).toBe(false)
  }
})

test('mayDriveWithAgent: direct requests follow the loopback rule, session or not', () => {
  expect(
    mayDriveWithAgent({
      viaTunnel: false,
      peer: '127.0.0.1',
      hasValidSession: false,
    })
  ).toBe(true)
  expect(
    mayDriveWithAgent({
      viaTunnel: false,
      peer: '192.168.1.50',
      hasValidSession: true,
    })
  ).toBe(false)
})

test('mayDriveWithAgent: it agrees with mayWriteSource on every combination', () => {
  // One rule, two names. If they ever diverge it must be a deliberate edit here, not drift.
  for (const viaTunnel of [true, false]) {
    for (const hasValidSession of [true, false]) {
      for (const peer of ['127.0.0.1', '::1', '10.0.0.4', undefined, null]) {
        const opts = { viaTunnel, peer, hasValidSession }
        expect(mayDriveWithAgent(opts)).toBe(mayWriteSource(opts))
      }
    }
  }
})

test('#114: a cookie from a previous run is identifiably STALE, not merely unknown', () => {
  /*
  Sessions live in memory and die with the process by design — a credential should not outlive
  the thing that granted it, and nothing is written to disk. What was wrong is that a cookie
  from a previous run and a cookie never seen produced the identical screen, so a reader whose
  server had restarted was told "invite links expire" and concluded their cookie was expiring —
  the one explanation the evidence ruled out.
  */
  const mine = sessionCookie('abc')
  const value = mine.split('=')[1].split(';')[0]
  expect(sessionRejection(value)).toBe('none')

  // Same token, different run.
  expect(sessionRejection(`OTHERRUN.abc`)).toBe('stale')
})

test('#114: a malformed or absent cookie is not reported as a restart', () => {
  // Claiming a restart we cannot evidence would be its own lie.
  expect(sessionRejection(undefined)).toBe('none')
  expect(sessionRejection('')).toBe('none')
  expect(sessionRejection('no-dot-here')).toBe('unknown')
})

test('#114: the boot prefix is not a credential — it does not admit anyone', () => {
  /*
  It exists only so the message can be true. A cookie carrying the right run id and a wrong
  token is refused exactly as before.
  */
  const state = createAuthState()
  expect(
    validSessionCookie(state, `${BOOT_ID}.not-a-real-token`, Date.now())
  ).toBe(false)
  expect(validSessionCookie(state, `${BOOT_ID}.`, Date.now())).toBe(false)
  expect(validSessionCookie(state, 'anything', Date.now())).toBe(false)
})

test('#114: a session issued this run still validates through the cookie', () => {
  // The round trip: the prefix must not break the thing it annotates.
  const state = createAuthState()
  const now = Date.now()
  const token = issueLink(state, now)
  const session = redeemLink(state, token, now)
  expect(session).toBeTruthy()
  const value = sessionCookie(session!).split('=')[1].split(';')[0]
  expect(parseSessionCookie(value)?.bootId).toBe(BOOT_ID)
  expect(validSessionCookie(state, value, now)).toBe(true)
})

describe('isSameOriginRequest — CSRF gate for the loopback path (#90)', () => {
  /*
  The attack: `mayWriteSource`'s direct path is peer-address-only, and the handlers parse
  JSON regardless of Content-Type — so a cross-site `fetch(…, {mode:'no-cors'})` with a
  CORS-safelisted type is a SIMPLE request that reaches the handler from 127.0.0.1 with no
  credential. Any page the developer visits could write `.git/hooks/pre-commit`.

  These assert the SHIPPED function, not a retyped copy of its condition — the failure mode
  this release's own review caught twice elsewhere.
  */
  const req = (headers: Record<string, string>) => ({
    headers: {
      get: (n: string) => headers[n.toLowerCase()] ?? null,
    },
  })

  test('refuses a cross-site request', () => {
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'cross-site' }))).toBe(
      false
    )
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'same-site' }))).toBe(
      false
    )
  })

  test('allows a same-origin page and a direct navigation', () => {
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'same-origin' }))).toBe(
      true
    )
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'none' }))).toBe(true)
  })

  test('allows a caller carrying no browser fingerprint at all (CLI, curl)', () => {
    /*
    Load-bearing: our own CLI delegating a build, and curl, send neither header. A rule
    requiring fetch metadata would fail closed against every legitimate tool.

    The earlier version of this comment claimed "a browser always sends it". That was FALSE —
    Safari < 16.4, Firefox < 90 and older WKWebViews send no fetch metadata, and the review
    caught that it left exactly those browsers in the pre-fix position. Hence the Origin cases
    below: those browsers DO send Origin, so what is allowed is the absence of BOTH signals,
    not of one.
    */
    expect(isSameOriginRequest(req({}))).toBe(true)
  })

  test('refuses a cross-origin POST with NO fetch metadata (the old-browser gap)', () => {
    expect(
      isSameOriginRequest(
        req({ origin: 'https://evil.example', host: 'localhost:8787' })
      )
    ).toBe(false)
  })

  test('allows a same-origin POST identified only by Origin', () => {
    expect(
      isSameOriginRequest(
        req({ origin: 'https://localhost:8787', host: 'localhost:8787' })
      )
    ).toBe(true)
  })

  test('refuses an OPAQUE origin — the one an attacker can choose', () => {
    /*
    `Origin: null` is what a sandboxed iframe, `srcdoc`, a `data:` document and a
    cross-origin-redirected POST send. An earlier version exempted it explicitly, which left
    exactly the old-browser population this Origin check exists for unprotected — modern
    engines were saved only by also sending `Sec-Fetch-Site: cross-site`. Nothing this project
    ships requests from an opaque origin, so there is nothing to exempt.
    */
    expect(
      isSameOriginRequest(req({ origin: 'null', host: 'localhost:8787' }))
    ).toBe(false)
  })

  test('refuses an Origin it cannot parse rather than shrugging', () => {
    expect(
      isSameOriginRequest(req({ origin: 'not a url', host: 'localhost:8787' }))
    ).toBe(false)
  })

  test('FAILS CLOSED on an odd or unrecognised site value', () => {
    // Anything that is not explicitly same-origin/none is refused, including junk.
    expect(isSameOriginRequest(req({ 'sec-fetch-site': '' }))).toBe(false)
    expect(isSameOriginRequest(req({ 'sec-fetch-site': 'weird' }))).toBe(false)
  })
})

/*
Share links (read-only, long-lived) — the HUMAN-handoff half.

The device-handoff link above is short and write-capable: you read a code off one screen and
type it into the headset in your hands, seconds later, and you want to edit. A link you TEXT to
a colleague is a different animal — she opens it after her next meeting, possibly twice, and she
only needs to look. The capability is what makes the long life safe, so the two assertions that
matter here are "it still cannot write" and "the session does not outlive the link's promise".
*/
import {
  READONLY_SESSION_TTL_MS,
  SHARE_LINK_TTL_MS,
  resolveShareTtlMs,
  resolveGrantTtlMs,
  sessionMayWrite,
  cookieMayWrite,
  prune,
} from './dev-auth'

test('a share link mints a session that may NOT write', () => {
  const state = createAuthState()
  const token = issueLink(state, 0, SHARE_LINK_TTL_MS, { readOnly: true })
  const session = redeemLink(state, token, 1000)
  expect(session).toBeTruthy()
  // It is a real session — it reads.
  expect(validSession(state, session, 1000)).toBe(true)
  // It is a narrowed one — it does not write.
  expect(sessionMayWrite(state, session)).toBe(false)
  expect(
    mayWriteSource({
      viaTunnel: true,
      hasValidSession: true,
      sessionMayWrite: sessionMayWrite(state, session),
    })
  ).toBe(false)
})

test('an ORDINARY link is unchanged — it still writes', () => {
  const state = createAuthState()
  const token = issueLink(state, 0)
  const session = redeemLink(state, token, 1000)
  expect(sessionMayWrite(state, session)).toBe(true)
  expect(
    mayWriteSource({
      viaTunnel: true,
      hasValidSession: true,
      sessionMayWrite: sessionMayWrite(state, session),
    })
  ).toBe(true)
})

test('an omitted sessionMayWrite is permissive — the narrowing cannot break old callers', () => {
  // Every pre-existing call site passes three fields. If the absent narrowing read as
  // "may not write", adding this feature would have silently disabled editing for everyone.
  expect(mayWriteSource({ viaTunnel: true, hasValidSession: true })).toBe(true)
})

test('a share session expires at the READ-ONLY horizon, not the 30-day one', () => {
  const state = createAuthState()
  const token = issueLink(state, 0, SHARE_LINK_TTL_MS, { readOnly: true })
  const session = redeemLink(state, token, 0)
  expect(validSession(state, session, READONLY_SESSION_TTL_MS - 1)).toBe(true)
  expect(validSession(state, session, READONLY_SESSION_TTL_MS + 1)).toBe(false)
  // …and the ordinary one still gets the long horizon.
  const ordinary = redeemLink(state, issueLink(state, 0), 0)
  expect(validSession(state, ordinary, READONLY_SESSION_TTL_MS + 1)).toBe(true)
})

test('redeeming a share link TWICE still yields read-only sessions', () => {
  // The default policy is `window`, and a texted link gets opened more than once — on her
  // laptop, then forwarded to the colleague who actually needed it. Both must be narrowed.
  const state = createAuthState()
  const token = issueLink(state, 0, SHARE_LINK_TTL_MS, { readOnly: true })
  const first = redeemLink(state, token, 1000)
  const second = redeemLink(state, token, 2000)
  expect(first).not.toBe(second)
  expect(sessionMayWrite(state, first)).toBe(false)
  expect(sessionMayWrite(state, second)).toBe(false)
})

test('prune drops the read-only mark with the token, so the set cannot grow forever', () => {
  const state = createAuthState()
  issueLink(state, 0, 1000, { readOnly: true })
  expect(state.readOnly.size).toBe(1)
  prune(state, 2000)
  expect(state.links.size).toBe(0)
  expect(state.readOnly.size).toBe(0)
})

test('cookieMayWrite reads the token out of a <bootId>.<token> cookie', () => {
  const state = createAuthState()
  const shared = redeemLink(
    state,
    issueLink(state, 0, SHARE_LINK_TTL_MS, { readOnly: true }),
    0
  )
  const full = redeemLink(state, issueLink(state, 0), 0)
  expect(cookieMayWrite(state, `${BOOT_ID}.${shared}`)).toBe(false)
  expect(cookieMayWrite(state, `${BOOT_ID}.${full}`)).toBe(true)
  // An absent or unparseable cookie is "not narrowed" — validity is a different question,
  // asked first by validSessionCookie. Conflating them would make a typo look read-only.
  expect(cookieMayWrite(state, undefined)).toBe(true)
})

test('resolveShareTtlMs: default, override, config, and the cap', () => {
  expect(resolveShareTtlMs()).toBe(SHARE_LINK_TTL_MS)
  expect(resolveShareTtlMs({ shareTtlMinutes: 60 })).toBe(60 * 60 * 1000)
  // an explicit --share-ttl beats the config
  expect(resolveShareTtlMs({ shareTtlMinutes: 60 }, 120)).toBe(120 * 60 * 1000)
  // a bad value falls back rather than minting an already-dead link
  expect(resolveShareTtlMs({ shareTtlMinutes: -5 })).toBe(SHARE_LINK_TTL_MS)
  expect(resolveShareTtlMs({ shareTtlMinutes: NaN })).toBe(SHARE_LINK_TTL_MS)
  // capped at the session horizon: past it the link outlives the credential it can mint,
  // so its last hours would hand over something already expired.
  expect(resolveShareTtlMs(undefined, 60 * 24 * 365)).toBe(
    READONLY_SESSION_TTL_MS
  )
})

test('resolveGrantTtlMs: a link that hands over a key lives five minutes at most', () => {
  // The cookie is what lasts; the code that delivers it does not (maintainer, 2026-10-20).
  // A view grant used to live as long as a share link: a day.
  expect(resolveGrantTtlMs()).toBe(LINK_TOKEN_TTL_MS)
  expect(LINK_TOKEN_TTL_MS).toBe(5 * 60 * 1000)
  // config may shorten it…
  expect(resolveGrantTtlMs({ linkTtlMinutes: 2 })).toBe(2 * 60 * 1000)
  // …never lengthen it
  expect(resolveGrantTtlMs({ linkTtlMinutes: 60 * 24 })).toBe(LINK_TOKEN_TTL_MS)
})

import {
  isPrivateNetworkAddress,
  mayWriteSource as writeGate,
  mayDriveWithAgent as driveGate,
} from './dev-auth.js'

describe('#227: trustLan', () => {
  test('private addresses are recognised; public, loopback and junk are not', () => {
    for (const a of [
      '10.0.0.5',
      '172.16.0.1',
      '172.31.255.255',
      '192.168.1.20',
      '::ffff:192.168.1.20',
      'fd12:3456::1',
      'fc00::1',
      'fe80::1',
      'fe80::1%en0',
      '[fe80::1]',
    ])
      expect(isPrivateNetworkAddress(a)).toBe(true)
    for (const a of [
      '172.15.0.1',
      '172.32.0.1',
      '192.169.0.1',
      '8.8.8.8',
      '::ffff:8.8.8.8',
      '2001:db8::1',
      '127.0.0.1',
      '::1',
      'localhost',
      '',
      null,
      undefined,
      'not-an-ip',
    ])
      expect(isPrivateNetworkAddress(a as any)).toBe(false)
  })

  const lan = { viaTunnel: false, peer: '192.168.1.20', hasValidSession: false }

  test('off by default: a LAN peer may not write (the control)', () => {
    expect(writeGate(lan)).toBe(false)
  })

  test('on: a direct LAN peer may write; loopback still may', () => {
    expect(writeGate({ ...lan, trustLan: true })).toBe(true)
    expect(writeGate({ ...lan, peer: '127.0.0.1', trustLan: true })).toBe(true)
  })

  test('on: a public peer, a proxied request and tunnel traffic are never trusted', () => {
    expect(writeGate({ ...lan, peer: '8.8.8.8', trustLan: true })).toBe(false)
    expect(writeGate({ ...lan, trustLan: true, proxied: true })).toBe(false)
    // The tunnel arrives on loopback; it needs a session whatever trustLan says.
    expect(
      writeGate({
        viaTunnel: true,
        peer: '127.0.0.1',
        hasValidSession: false,
        trustLan: true,
      })
    ).toBe(false)
  })

  test('agent driving never extends to the LAN', () => {
    // mayDriveWithAgent takes no trustLan; even a caller passing one extra must not widen it.
    expect(driveGate({ ...lan, trustLan: true } as any)).toBe(false)
    expect(driveGate({ ...lan, peer: '127.0.0.1' })).toBe(true)
  })
})

/*
The /__docstore/source gate as the server applies it, on real Requests (#3346): the 1.16.22
review could only verify trustLan by hand against a live server.
*/
describe('sourceRequestAdmission', () => {
  const URL_ = 'https://mac.local:8787/__docstore/source'
  const post = (headers: Record<string, string> = {}) =>
    new Request(URL_, { method: 'POST', headers })
  const LAN = '192.168.1.20'
  const base = { viaTunnel: false, auth: createAuthState(), now: NOW }

  test('loopback is admitted; a LAN device only with trustLan', () => {
    expect(sourceRequestAdmission(post(), { ...base, peer: '127.0.0.1' })).toBe(
      'loopback'
    )
    expect(sourceRequestAdmission(post(), { ...base, peer: LAN })).toBe(null)
    expect(
      sourceRequestAdmission(post(), { ...base, peer: LAN, trustLan: true })
    ).toBe('lan')
    // A same-origin browser POST from that device, as Safari on an iPad sends it.
    expect(
      sourceRequestAdmission(
        post({
          'sec-fetch-site': 'same-origin',
          origin: 'https://mac.local:8787',
        }),
        { ...base, peer: LAN, trustLan: true }
      )
    ).toBe('lan')
  })

  test('trustLan never admits a public peer, a proxied request or a cross-site page', () => {
    const lan = { ...base, peer: LAN, trustLan: true }
    expect(
      sourceRequestAdmission(post(), { ...lan, peer: '203.0.113.9' })
    ).toBe(null)
    expect(
      sourceRequestAdmission(post({ 'x-forwarded-for': '203.0.113.9' }), lan)
    ).toBe(null)
    expect(
      sourceRequestAdmission(post({ 'x-forwarded-host': 'evil.example' }), lan)
    ).toBe(null)
    expect(
      sourceRequestAdmission(post({ 'sec-fetch-site': 'cross-site' }), lan)
    ).toBe(null)
    expect(
      sourceRequestAdmission(post({ origin: 'https://evil.example' }), lan)
    ).toBe(null)
    // Cross-site is refused on loopback too (#90).
    expect(
      sourceRequestAdmission(post({ 'sec-fetch-site': 'cross-site' }), {
        ...base,
        peer: '127.0.0.1',
      })
    ).toBe(null)
  })

  test('the tunnel needs a writing session, and trustLan does not change that', () => {
    const auth = createAuthState()
    const tunnel = { viaTunnel: true, peer: '127.0.0.1', auth, now: NOW }
    expect(sourceRequestAdmission(post(), { ...tunnel, trustLan: true })).toBe(
      null
    )
    const token = redeemLink(auth, issueLink(auth, NOW), NOW)!
    const cookie = sessionCookie(token).split(';')[0]
    expect(sourceRequestAdmission(post({ cookie }), tunnel)).toBe('session')
    const readOnly = redeemLink(
      auth,
      issueLink(auth, NOW, undefined, { readOnly: true }),
      NOW
    )!
    expect(
      sourceRequestAdmission(
        post({ cookie: sessionCookie(readOnly).split(';')[0] }),
        tunnel
      )
    ).toBe(null)
  })
})

test('a mapped loopback is loopback, and no peer is never LAN trust', () => {
  const auth = createAuthState()
  const req = new Request('https://mac.local:8787/__docstore/source', {
    method: 'POST',
  })
  const opts = { viaTunnel: false, auth, now: NOW, trustLan: true }
  expect(
    sourceRequestAdmission(req, { ...opts, peer: '::ffff:127.0.0.1' })
  ).toBe('loopback')
  expect(sourceRequestAdmission(req, { ...opts, peer: undefined })).toBe(null)
  expect(sourceRequestAdmission(req, { ...opts, peer: null })).toBe(null)
})

test('trustLan is suggested only to a direct LAN device, and only while off', () => {
  const lan = {
    viaTunnel: false,
    peer: '192.168.1.20',
    proxied: false,
    trustLan: false,
  }
  expect(suggestsTrustLan(lan)).toBe(true)
  expect(suggestsTrustLan({ ...lan, trustLan: true })).toBe(false)
  expect(suggestsTrustLan({ ...lan, viaTunnel: true })).toBe(false)
  expect(suggestsTrustLan({ ...lan, proxied: true })).toBe(false)
  expect(suggestsTrustLan({ ...lan, peer: '203.0.113.9' })).toBe(false)
  expect(suggestsTrustLan({ ...lan, peer: undefined })).toBe(false)
})

test('a trustLan write is logged with its outcome, and its file name cannot forge a line', () => {
  expect(trustLanWriteRecord('192.168.1.20', 'src/docs/a.md', 200)).toBe(
    '✎ trustLan: 192.168.1.20 saved "src/docs/a.md"'
  )
  expect(trustLanWriteRecord('192.168.1.20', 'x.md', 403)).toBe(
    '✎ trustLan: 192.168.1.20 refused (403) "x.md"'
  )
  const forged = trustLanWriteRecord(
    '192.168.1.20',
    'a.md\n✎ fake\u001b[2K',
    200
  )
  expect(forged).not.toContain('\n')
  expect(forged).not.toContain('\u001b')
  expect(trustLanWriteRecord(undefined, 42, 400)).toBe(
    '✎ trustLan: unknown refused (400) (no file)'
  )
})

/*
`trustLan: true` trusts whatever network the machine is on, the café's included. A named
network, or TOSIJS_TRUST_LAN for one run, is the form that is hard to leave on by accident (#3346).
*/
describe('trustLan networks', () => {
  test('a peer is inside a network or not, IPv4 and IPv6, mapped IPv4 included', () => {
    expect(inNetwork('192.168.1.20', '192.168.1.0/24')).toBe(true)
    expect(inNetwork('::ffff:192.168.1.20', '192.168.1.0/24')).toBe(true)
    expect(inNetwork('192.168.2.20', '192.168.1.0/24')).toBe(false)
    expect(inNetwork('10.1.2.3', '10.0.0.0/8')).toBe(true)
    expect(inNetwork('172.20.0.1', '172.16.0.0/12')).toBe(true)
    expect(inNetwork('172.32.0.1', '172.16.0.0/12')).toBe(false)
    expect(inNetwork('fd00:1::5', 'fd00:1::/64')).toBe(true)
    expect(inNetwork('[fd00:1::5]', 'fd00:1::/64')).toBe(true)
    expect(inNetwork('fd00:2::5', 'fd00:1::/64')).toBe(false)
    expect(inNetwork('fe80::1%en0', 'fe80::/10')).toBe(true)
    // An IPv4 peer is never inside an IPv6 network, nor the reverse.
    expect(inNetwork('192.168.1.20', 'fd00::/8')).toBe(false)
    expect(inNetwork('fd00::1', '192.168.1.0/24')).toBe(false)
    expect(inNetwork(undefined, '192.168.1.0/24')).toBe(false)
    expect(inNetwork('192.168.1.20', 'nonsense')).toBe(false)
    expect(inNetwork('999.1.1.1', '0.0.0.0/0')).toBe(false)
  })

  test('a named network still admits only private addresses', () => {
    const wide = ['0.0.0.0/0', '::/0']
    expect(lanTrusts(wide, '192.168.1.20')).toBe(true)
    expect(lanTrusts(wide, '8.8.8.8')).toBe(false)
    expect(lanTrusts(wide, '2001:4860::8888')).toBe(false)
    expect(lanTrusts(['192.168.1.0/24'], '192.168.1.20')).toBe(true)
    expect(lanTrusts(['192.168.1.0/24'], '10.0.0.5')).toBe(false)
    expect(lanTrusts(true, '10.0.0.5')).toBe(true)
    expect(lanTrusts(false, '10.0.0.5')).toBe(false)
  })

  test('the gate admits a LAN device only inside the named network', () => {
    const post = new Request('https://mac.local:8787/__docstore/source', {
      method: 'POST',
    })
    const opts = {
      viaTunnel: false,
      auth: createAuthState(),
      now: NOW,
      trustLan: ['192.168.1.0/24'],
    }
    expect(
      sourceRequestAdmission(post, { ...opts, peer: '192.168.1.20' })
    ).toBe('lan')
    // The same config on another network trusts nobody there.
    expect(sourceRequestAdmission(post, { ...opts, peer: '10.0.0.5' })).toBe(
      null
    )
    expect(sourceRequestAdmission(post, { ...opts, peer: '127.0.0.1' })).toBe(
      'loopback'
    )
  })

  test('TOSIJS_TRUST_LAN wins over the config, either way', () => {
    expect(resolveLanTrust(undefined, undefined)).toEqual({
      trust: false,
      from: null,
    })
    expect(resolveLanTrust(true, undefined)).toEqual({
      trust: true,
      from: 'config',
    })
    expect(resolveLanTrust(undefined, '1')).toEqual({
      trust: true,
      from: 'TOSIJS_TRUST_LAN',
    })
    expect(resolveLanTrust(true, '0')).toEqual({ trust: false, from: null })
    expect(resolveLanTrust(true, 'off')).toEqual({ trust: false, from: null })
    expect(resolveLanTrust(true, '192.168.1.0/24, fd00:1::/64')).toEqual({
      trust: ['192.168.1.0/24', 'fd00:1::/64'],
      from: 'TOSIJS_TRUST_LAN',
    })
    expect(resolveLanTrust('192.168.1.0/24', '')).toEqual({
      trust: ['192.168.1.0/24'],
      from: 'config',
    })
    expect(resolveLanTrust(['10.0.0.0/8'], undefined).trust).toEqual([
      '10.0.0.0/8',
    ])
  })

  test('a network that cannot be parsed stops the server, saying which', () => {
    for (const bad of ['192.168.1.0', '192.168.1.0/33', 'home', '::1::2/64']) {
      expect(() => resolveLanTrust(bad, undefined)).toThrow(JSON.stringify(bad))
    }
    expect(() => resolveLanTrust(true, 'yes please')).toThrow(
      'TOSIJS_TRUST_LAN'
    )
  })

  test('a refused LAN device hears what would admit it, and nobody else does', () => {
    const lan = {
      viaTunnel: false,
      peer: '10.0.0.5',
      proxied: false,
      trustLan: false as const,
    }
    expect(trustLanRefusalHint(lan)).toContain('TOSIJS_TRUST_LAN=1')
    // Outside the named network: say which, rather than suggest turning it on.
    const named = { ...lan, trustLan: ['192.168.1.0/24'] }
    expect(trustLanRefusalHint(named)).toBe(
      '; 10.0.0.5 is outside trustLan (192.168.1.0/24), and TOSIJS_TRUST_LAN=<network> overrides it for one run'
    )
    expect(trustLanRefusalHint({ ...named, peer: '8.8.8.8' })).toBe('')
    expect(trustLanRefusalHint({ ...named, viaTunnel: true })).toBe('')
    expect(trustLanRefusalHint({ ...named, proxied: true })).toBe('')
    expect(trustLanRefusalHint({ ...lan, trustLan: true })).toBe('')
  })

  test('the launch message says who is trusted', () => {
    expect(describeLanTrust(true)).toBe('any device on a private network')
    expect(describeLanTrust(['192.168.1.0/24'])).toBe(
      'devices on 192.168.1.0/24 (private addresses only)'
    )
  })
})

import {
  resolveGlobalKeys,
  globalKeyCookie,
  grantDomainFor,
  takeSessionGrant,
  outstandingGrants,
  MAX_OUTSTANDING_GRANTS,
  GLOBAL_KEY_COOKIE_MAX_AGE_S,
  globalKeyAccess,
  globalKeyExchange,
  globalKeyRefresh,
  isNavigation,
  liveProbeOrigin,
  issueSession,
  sameOriginPath,
  visitorMayAnswer,
  haltijaBridgeAdmission,
  MAX_SESSIONS,
  GLOBAL_KEY_SESSION_TTL_MS,
  signPass,
  readPass,
  grantCookies,
  revokeDeviceSessions,
  mintDeviceId,
  cleanDeviceLabel,
  DEVICE_ID_PATTERN,
} from './dev-auth.js'

describe('global keys', () => {
  const EDIT = 'e'.repeat(12) + 'EDITKEY_edit-key'
  const VIEW = 'v'.repeat(12) + 'VIEWKEY_view-key'
  const secrets = { PREVIEW_EDIT_TOKEN: EDIT, PREVIEW_TOKEN: VIEW }
  const keys = { edit: EDIT, view: VIEW, editGrants: 'edit' as const }
  const DOMAIN = 'dev.example.com'
  /** A device pass cookie, signed with the edit key unless told otherwise. */
  const passFor = (device: string, key = EDIT, exp = NOW + 86400_000) =>
    `tosi_pass=${signPass({ device, domain: DOMAIN, label: '', exp }, key)}`
  const PASS = passFor('device0001')
  const cleared = { now: NOW, revoked: new Set<string>() }

  describe('a single-use link that hands over a global key', () => {
    /*
    The link carries a one-use code, never the key; redeeming it gives the browser the key as
    a cookie across the preview domain, so it stays in every workspace (and the box's root
    list) without another link. The maintainer's design: "short duration one use … a durable
    cookie on the machine so you don't need to constantly refresh links".
    */
    const grant = { key: 'edit' as const, domain: 'dev.example.com' }

    test('is spent on first use even where links are reusable', () => {
      const state = createAuthState()
      const token = issueLink(state, 0, 60_000, { grant })
      const session = redeemLink(state, token, 1, 'window')
      expect(session).toBeTruthy()
      expect(redeemLink(state, token, 2, 'window')).toBeNull()
      // An ordinary link under the same policy is not.
      const plain = issueLink(state, 0, 60_000)
      expect(redeemLink(state, plain, 1, 'window')).toBeTruthy()
      expect(redeemLink(state, plain, 2, 'window')).toBeTruthy()
    })

    test('hands its grant to the session it mints, once', () => {
      const state = createAuthState()
      const session = redeemLink(
        state,
        issueLink(state, 0, 60_000, { grant }),
        1
      )!
      expect(takeSessionGrant(state, session)).toEqual(grant)
      expect(takeSessionGrant(state, session)).toBeUndefined()
      const plain = redeemLink(state, issueLink(state, 0, 60_000), 1)!
      expect(takeSessionGrant(state, plain)).toBeUndefined()
    })

    test('a view grant mints a read-only session', () => {
      const state = createAuthState()
      const session = redeemLink(
        state,
        issueLink(state, 0, 60_000, {
          readOnly: true,
          grant: { key: 'view', domain: 'dev.example.com' },
        }),
        1
      )!
      expect(state.readOnly.has(session)).toBe(true)
    })

    test('outstanding grants are counted, and spent or expired ones are not', () => {
      const state = createAuthState()
      const spent = issueLink(state, 0, 60_000, { grant })
      issueLink(state, 0, 10, { grant })
      issueLink(state, 0, 60_000, { grant })
      expect(outstandingGrants(state, 1)).toBe(3)
      redeemLink(state, spent, 1)
      expect(outstandingGrants(state, 20)).toBe(1)
      expect(MAX_OUTSTANDING_GRANTS).toBe(32)
    })

    test('an expired grant is pruned with its link', () => {
      const state = createAuthState()
      const token = issueLink(state, 0, 10, { grant })
      expect(redeemLink(state, token, 20)).toBeNull()
      expect(state.grants.size).toBe(0)
    })

    test('an edit grant sets a pass for one device, never the key, across the domain, for 30 days', () => {
      const device = { ...grant, device: 'device0001', label: 'phone' }
      const cookie = globalKeyCookie(device, keys, NOW)!
      expect(cookie).toStartWith('tosi_pass=')
      expect(cookie).toEndWith(
        `; Domain=.dev.example.com; Path=/; Max-Age=${GLOBAL_KEY_COOKIE_MAX_AGE_S}; HttpOnly; Secure; SameSite=Lax`
      )
      expect(cookie).not.toContain(EDIT)
      expect(GLOBAL_KEY_COOKIE_MAX_AGE_S).toBe(2592000)
      expect(readPass(cookie.split(';')[0], EDIT, NOW)).toEqual({
        device: 'device0001',
        domain: 'dev.example.com',
        label: 'phone',
        exp: NOW + GLOBAL_KEY_COOKIE_MAX_AGE_S * 1000,
      })
      expect(
        globalKeyCookie({ key: 'view', domain: 'dev.example.com' }, keys)
      ).toStartWith(`tosi_preview=${VIEW}; Domain=.dev.example.com;`)
      // Never a key this workspace would not honour, and never an edit grant with no device.
      expect(
        globalKeyCookie(device, { ...keys, editGrants: 'view' })
      ).toBeNull()
      expect(globalKeyCookie(device, { view: VIEW })).toBeNull()
      expect(globalKeyCookie(grant, keys)).toBeNull()
    })

    test('a redeemed edit grant also sets the view key and expires a raw edit key cookie', () => {
      const cookies = grantCookies(
        { ...grant, device: 'device0001' },
        keys,
        NOW
      )
      expect(cookies[0]).toStartWith('tosi_pass=')
      expect(cookies[1]).toStartWith(`tosi_preview=${VIEW};`)
      expect(cookies[2]).toBe(
        'tosi_edit=; Domain=.dev.example.com; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax'
      )
      expect(grantCookies({ key: 'view', domain: DOMAIN }, keys)).toEqual([
        globalKeyCookie({ key: 'view', domain: DOMAIN }, keys)!,
      ])
      expect(grantCookies(grant, keys)).toEqual([])
    })

    test('only on a domain the workspace sits under', () => {
      const host = 'ui.edit.dev.example.com'
      expect(grantDomainFor('dev.example.com', host)).toBe('dev.example.com')
      expect(grantDomainFor('DEV.example.com.', host)).toBe('dev.example.com')
      expect(grantDomainFor('example.com', host)).toBe('example.com')
      for (const bad of [
        'com',
        'elsewhere.test',
        'xample.com',
        'dev.example.com; Domain=evil',
        '',
        null,
      ])
        expect(grantDomainFor(bad, host)).toBeNull()
    })
  })
  const page = (cookie?: string, extra: Record<string, string> = {}) =>
    new Request('https://ui.edit.dev.example.com/guide/', {
      headers: {
        'sec-fetch-mode': 'navigate',
        ...(cookie ? { cookie } : {}),
        ...extra,
      },
    })

  test('a project takes both keys, the view key only, or neither', () => {
    expect(resolveGlobalKeys(undefined, secrets)).toEqual({
      keys,
      problems: [],
    })
    expect(resolveGlobalKeys('view', secrets).keys).toEqual({
      ...keys,
      editGrants: 'view',
    })
    expect(resolveGlobalKeys(false, secrets).keys).toEqual({})
  })

  test('where a dev server opens its own tunnel, the view key opens nothing', () => {
    // It is the static previews' invite: whoever was ever sent one holds it (#6114).
    const own = resolveGlobalKeys(undefined, secrets, { opensItself: true })
    expect(own).toEqual({ keys: { ...keys, viewOpens: false }, problems: [] })
    const invite = `tosi_preview=${VIEW}`
    expect(globalKeyAccess(invite, own.keys, cleared)).toBe(null)
    expect(globalKeyAccess(PASS, own.keys, cleared)).toBe('edit')
    // A revoked device mostly has the invite as well.
    const revoked = { now: NOW, revoked: new Set(['device0001']) }
    expect(globalKeyAccess(`${PASS}; ${invite}`, own.keys, revoked)).toBe(null)
    expect(globalKeyAccess(`${PASS}; ${invite}`, keys, revoked)).toBe('view')

    // No link hands over what opens nothing, but an edit link's browser gets it for the rest.
    expect(grantCookies({ key: 'view', domain: DOMAIN }, own.keys)).toEqual([])
    expect(
      grantCookies(
        { key: 'edit', domain: DOMAIN, device: 'device0001' },
        own.keys,
        NOW
      )[1]
    ).toStartWith(`${invite};`)

    // Every invite would still sign a pass, if the two keys were one.
    const same = resolveGlobalKeys(
      undefined,
      { PREVIEW_EDIT_TOKEN: VIEW, PREVIEW_TOKEN: VIEW },
      { opensItself: true }
    )
    expect(same.keys).toEqual({})
    expect(same.problems[0]).toContain('equals')
  })

  test('a setting that is none of true, false or view accepts neither key', () => {
    for (const bad of ['off', 'false', 'none', 0, null]) {
      const r = resolveGlobalKeys(bad, secrets)
      expect(r.keys).toEqual({})
      expect(r.problems[0]).toContain('tunnel.globalKeys')
    }
  })

  test('the edit key opens at least what the view key does', () => {
    const viewOnly = resolveGlobalKeys('view', secrets).keys
    expect(globalKeyAccess(PASS, viewOnly, cleared)).toBe('view')
    expect(globalKeyAccess(`tosi_preview=${VIEW}`, viewOnly, cleared)).toBe(
      'view'
    )
  })

  test('a short or unmatchable key is not used, and says why', () => {
    const short = resolveGlobalKeys(undefined, {
      PREVIEW_EDIT_TOKEN: 'ABCDEFGH',
      PREVIEW_TOKEN: VIEW,
    })
    expect(short.keys).toEqual({
      view: VIEW,
      edit: undefined,
      editGrants: 'edit',
    })
    expect(short.problems[0]).toContain('PREVIEW_EDIT_TOKEN')
    const odd = resolveGlobalKeys(undefined, {
      PREVIEW_TOKEN: 'a+b/c='.repeat(6),
    })
    expect(odd.keys.view).toBeUndefined()
  })

  test('one key in both roles is refused outright', () => {
    const same = resolveGlobalKeys(undefined, {
      PREVIEW_EDIT_TOKEN: VIEW,
      PREVIEW_TOKEN: VIEW,
    })
    expect(same.keys).toEqual({})
    expect(same.problems[0]).toContain('equals')
  })

  test('the cookies grant edit, view or nothing', () => {
    expect(globalKeyAccess(PASS, keys, cleared)).toBe('edit')
    expect(globalKeyAccess(`tosi_preview=${VIEW}`, keys, cleared)).toBe('view')
    expect(
      globalKeyAccess(`tosi_preview=${VIEW}; ${PASS}`, keys, cleared)
    ).toBe('edit')
    // The edit key in the view cookie is not an edit grant, nor a view one.
    expect(globalKeyAccess(`tosi_preview=${EDIT}`, keys, cleared)).toBe(null)
    expect(globalKeyAccess(PASS, { view: VIEW }, cleared)).toBe(null)
  })

  test('a pass opens nothing once tampered with, expired, signed by another key, or revoked', () => {
    // Through 1.16.30 the cookie was the key itself, which no one device could lose alone.
    expect(globalKeyAccess(`tosi_edit=${EDIT}`, keys, cleared)).toBe(null)
    expect(globalKeyAccess(`${PASS}x`, keys, cleared)).toBe(null)
    expect(globalKeyAccess(`${PASS}.x`, keys, cleared)).toBe(null)
    expect(globalKeyAccess(passFor('device0001', VIEW), keys, cleared)).toBe(
      null
    )
    expect(
      globalKeyAccess(passFor('device0001', EDIT, NOW), keys, cleared)
    ).toBe(null)
    // …nor one claiming to outlive the 30-day cookie that carries it.
    expect(
      globalKeyAccess(
        passFor(
          'device0001',
          EDIT,
          NOW + GLOBAL_KEY_COOKIE_MAX_AGE_S * 1000 + 1
        ),
        keys,
        cleared
      )
    ).toBe(null)
    expect(
      globalKeyAccess(
        passFor('device0001', EDIT, NOW + GLOBAL_KEY_COOKIE_MAX_AGE_S * 1000),
        keys,
        cleared
      )
    ).toBe('edit')
    expect(
      globalKeyAccess(PASS, keys, {
        now: NOW,
        revoked: new Set(['device0001']),
      })
    ).toBe(null)
    // Another device on the list does not touch this one.
    expect(
      globalKeyAccess(PASS, keys, {
        now: NOW,
        revoked: new Set(['device0002']),
      })
    ).toBe('edit')
    // A list that could not be read honours no pass, and leaves the view key alone.
    expect(globalKeyAccess(PASS, keys, { now: NOW, revoked: null })).toBe(null)
    expect(globalKeyAccess(PASS, keys)).toBe(null)
    expect(
      globalKeyAccess(`tosi_preview=${VIEW}`, keys, { now: NOW, revoked: null })
    ).toBe('view')
    // A payload swapped under a valid signature fails too.
    const [, signature] = PASS.slice('tosi_pass='.length).split('.')
    const forged = Buffer.from(
      JSON.stringify({
        device: 'device0009',
        domain: DOMAIN,
        label: '',
        exp: NOW + 1e9,
      })
    ).toString('base64url')
    expect(
      globalKeyAccess(`tosi_pass=${forged}.${signature}`, keys, cleared)
    ).toBe(null)
  })

  test("revoking a device ends that device's sessions and no one else's", () => {
    const auth = createAuthState()
    const mine = issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    const other = issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    const plain = issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    auth.sessionDevices.set(mine, 'device0001')
    auth.sessionDevices.set(other, 'device0002')
    expect(revokeDeviceSessions(auth, new Set(['device0001']))).toBe(1)
    expect(auth.sessions.has(mine)).toBe(false)
    expect(auth.sessions.has(other)).toBe(true)
    expect(auth.sessions.has(plain)).toBe(true)
    expect(auth.sessionDevices.has(mine)).toBe(false)
  })

  test('device ids and labels are safe to write into a shell line', () => {
    for (let i = 0; i < 50; i++)
      expect(mintDeviceId()).toMatch(DEVICE_ID_PATTERN)
    expect(cleanDeviceLabel(`it's "my" phone;\n rm -rf`)).toBe(
      'its my phone rm -rf'
    )
    expect(cleanDeviceLabel('x'.repeat(100))).toHaveLength(40)
    expect(cleanDeviceLabel(42)).toBe('')
  })

  test('a request from this page that is not a page load renews a dead session, given evidence of its origin', () => {
    // The server restarted under an open page (an example edit restarts `bun start`); the next
    // save must not be told it needs an invite link.
    const HOST = 'ui.edit.dev.example.com'
    const opts = {
      viaTunnel: true,
      host: HOST,
      auth: createAuthState(),
      keys,
      now: NOW,
      revoked: new Set<string>(),
    }
    const post = (headers: Record<string, string>) =>
      new Request(`https://${HOST}/__docstore/source`, {
        method: 'POST',
        headers: { cookie: PASS, ...headers },
      })
    expect(
      globalKeyRefresh(post({ 'sec-fetch-site': 'same-origin' }), opts)
    ).toBe('edit')
    // A browser with no fetch metadata still sends Origin on a POST.
    expect(globalKeyRefresh(post({ origin: `https://${HOST}` }), opts)).toBe(
      'edit'
    )
    // A sibling workspace holds the same domain cookie; it may not spend it here.
    expect(
      globalKeyRefresh(post({ 'sec-fetch-site': 'same-site' }), opts)
    ).toBe(null)
    expect(
      globalKeyRefresh(
        post({ origin: 'https://other.edit.dev.example.com' }),
        opts
      )
    ).toBe(null)
    expect(
      globalKeyRefresh(post({ 'sec-fetch-site': 'cross-site' }), opts)
    ).toBe(null)
    // `none` is a typed URL or a bookmark, never a page's own request.
    expect(globalKeyRefresh(post({ 'sec-fetch-site': 'none' }), opts)).toBe(
      null
    )
    // `Origin: null` is the one origin an attacker can choose (a sandboxed iframe, srcdoc).
    expect(globalKeyRefresh(post({ origin: 'null' }), opts)).toBe(null)
    // No evidence either way is not evidence.
    expect(globalKeyRefresh(post({}), opts)).toBe(null)
    // A page load is the redirecting exchange's job. A socket (the haltija bridge) renews: its
    // 101 carries the cookie.
    expect(
      globalKeyRefresh(page(PASS, { 'sec-fetch-site': 'same-origin' }), opts)
    ).toBe(null)
    expect(
      globalKeyRefresh(
        post({ 'sec-fetch-site': 'same-origin', upgrade: 'websocket' }),
        opts
      )
    ).toBe('edit')
    // The main listener is loopback and needs no key.
    expect(
      globalKeyRefresh(post({ 'sec-fetch-site': 'same-origin' }), {
        ...opts,
        viaTunnel: false,
      })
    ).toBe(null)
  })

  test('a key becomes a session only over the tunnel, on a page load, when it adds something', () => {
    const auth = createAuthState()
    const opts = {
      viaTunnel: true,
      auth,
      keys,
      now: NOW,
      revoked: new Set<string>(),
    }
    expect(globalKeyExchange(page(PASS), opts)).toBe('edit')
    // No revoked list given: no pass is honoured.
    expect(globalKeyExchange(page(PASS), { ...opts, revoked: undefined })).toBe(
      null
    )
    expect(globalKeyExchange(page(`tosi_preview=${VIEW}`), opts)).toBe('view')
    expect(
      globalKeyExchange(page(PASS), {
        ...opts,
        viaTunnel: false,
      })
    ).toBe(null)
    // A fetch or a socket is not a page load.
    expect(
      globalKeyExchange(page(PASS, { 'sec-fetch-mode': 'cors' }), opts)
    ).toBe(null)
    // Already holding a writing session: nothing to add.
    const full = sessionCookie(
      issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    ).split(';')[0]
    expect(globalKeyExchange(page(`${PASS}; ${full}`), opts)).toBe(null)
    // A read-only session plus the edit key upgrades.
    const ro = sessionCookie(
      issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, true)
    ).split(';')[0]
    expect(globalKeyExchange(page(`${PASS}; ${ro}`), opts)).toBe('edit')
    expect(globalKeyExchange(page(`tosi_preview=${VIEW}; ${ro}`), opts)).toBe(
      null
    )
  })

  test('without fetch metadata, a page load is a GET asking for HTML', () => {
    const get = (accept: string, method = 'GET') =>
      new Request('https://x.example/', { method, headers: { accept } })
    expect(isNavigation(get('text/html,*/*'))).toBe(true)
    expect(isNavigation(get('application/json'))).toBe(false)
    expect(isNavigation(get('text/html', 'POST'))).toBe(false)
  })

  test('only the box root may read the liveness answer', () => {
    const host = 'ui.edit.dev.example.com'
    expect(liveProbeOrigin('https://dev.example.com', host)).toBe(
      'https://dev.example.com'
    )
    expect(liveProbeOrigin('https://edit.dev.example.com', host)).toBe(
      'https://edit.dev.example.com'
    )
    expect(liveProbeOrigin('https://other.dev.example.com', host)).toBe(null)
    expect(liveProbeOrigin('http://dev.example.com', host)).toBe(null)
    expect(liveProbeOrigin('https://ample.com', host)).toBe(null)
    expect(liveProbeOrigin('https://example.com.evil', host)).toBe(null)
    expect(liveProbeOrigin(null, host)).toBe(null)
  })

  test('a sibling host cannot write through the tunnel, even holding the session cookie', () => {
    const auth = createAuthState()
    const cookie = sessionCookie(
      issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    ).split(';')[0]
    const tunnel = { viaTunnel: true, peer: '127.0.0.1', auth, now: NOW }
    const write = (headers: Record<string, string>) =>
      new Request('https://ui.edit.dev.example.com/__docstore/source', {
        method: 'POST',
        headers: { cookie, ...headers },
      })
    expect(
      sourceRequestAdmission(
        write({
          origin: 'https://ui.edit.dev.example.com',
          'sec-fetch-site': 'same-origin',
        }),
        tunnel
      )
    ).toBe('session')
    expect(
      sourceRequestAdmission(
        write({
          origin: 'https://other.dev.example.com',
          'sec-fetch-site': 'same-site',
        }),
        tunnel
      )
    ).toBe(null)
    expect(
      sourceRequestAdmission(
        write({ origin: 'https://other.dev.example.com' }),
        tunnel
      )
    ).toBe(null)
  })
})

describe('redirects and session bounds', () => {
  test('a Location built from a request never leaves the origin', () => {
    expect(sameOriginPath('https://h.example//evil.example/x?a=1#b')).toBe(
      '/evil.example/x?a=1#b'
    )
    expect(sameOriginPath('https://h.example/guide/')).toBe('/guide/')
    expect(
      urlWithoutToken('https://h.example///evil.example/?t=X&k=1', 't')
    ).toBe('/evil.example/?k=1')
  })

  test('sessions are bounded, oldest first', () => {
    const auth = createAuthState()
    const first = issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, true)
    for (let i = 1; i < MAX_SESSIONS + 5; i++)
      issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    expect(auth.sessions.size).toBe(MAX_SESSIONS)
    expect(auth.sessions.has(first)).toBe(false)
    expect(auth.readOnly.has(first)).toBe(false)
  })

  test('an evicted session takes its grant and its device with it (#4381)', () => {
    const auth = createAuthState()
    const first = issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    // What a granting link and a device pass record against a session.
    auth.sessionGrants.set(first, 'example.test' as any)
    auth.sessionDevices.set(first, 'phone')
    for (let i = 1; i < MAX_SESSIONS + 1; i++)
      issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
    expect(auth.sessions.has(first)).toBe(false)
    expect(auth.sessionGrants.has(first)).toBe(false)
    expect(auth.sessionDevices.has(first)).toBe(false)
  })
})

describe('the haltija bridge over the tunnel', () => {
  const auth = createAuthState()
  const full = sessionCookie(
    issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, false)
  ).split(';')[0]
  const readOnly = sessionCookie(
    issueSession(auth, NOW, GLOBAL_KEY_SESSION_TTL_MS, true)
  ).split(';')[0]
  const ask = (
    cookie: string,
    origin: string | null,
    sameOriginRequired: boolean
  ) =>
    haltijaBridgeAdmission(
      new Request('https://ui.edit.dev.example.com/__haltija/component.js', {
        headers: { cookie, ...(origin ? { origin } : {}) },
      }),
      { viaTunnel: true, peer: '127.0.0.1', auth, now: NOW, sameOriginRequired }
    )

  test('an editing session from the workspace itself may attach it', () => {
    expect(ask(full, 'https://ui.edit.dev.example.com', true)).toBe(true)
  })

  test('a read-only session never may', () => {
    expect(ask(readOnly, 'https://ui.edit.dev.example.com', true)).toBe(false)
    expect(ask(readOnly, null, false)).toBe(false)
  })

  test('a sibling host may not reach the component or socket, though the page load may come from the list', () => {
    expect(ask(full, 'https://other.dev.example.com', true)).toBe(false)
    expect(ask(full, 'https://dev.example.com', false)).toBe(true)
  })
})

describe('#3505: a refused code says whether it was mistyped, spent or expired', () => {
  // A headset user mistyped one letter, was told the code "has been used", and minted a new
  // link when retyping would have done.
  test('a code nobody minted is unknown, which reads as a typo', () => {
    const s = createAuthState()
    const real = issueLink(s, NOW)
    const typo = (real[0] === 'A' ? 'B' : 'A') + real.slice(1)
    expect(redeemLink(s, typo, NOW)).toBe(null)
    expect(linkRejection(s, typo, NOW)).toBe('unknown')
  })

  test('a spent code is used, however it is typed', () => {
    const s = createAuthState()
    const code = issueLink(s, NOW)
    expect(redeemLink(s, code, NOW, 'single-use')).toBeTruthy()
    expect(redeemLink(s, code, NOW + 1, 'single-use')).toBe(null)
    expect(linkRejection(s, code.toLowerCase(), NOW + 1)).toBe('used')
  })

  test('a code past its window is expired', () => {
    const s = createAuthState()
    const code = issueLink(s, NOW)
    const later = NOW + LINK_TOKEN_TTL_MS + 1
    expect(redeemLink(s, code, later)).toBe(null)
    expect(linkRejection(s, code, later)).toBe('expired')
  })

  test('a reusable link is never called used, only expired once its window closes', () => {
    const s = createAuthState()
    const code = issueLink(s, NOW)
    expect(redeemLink(s, code, NOW, 'window')).toBeTruthy()
    expect(redeemLink(s, code, NOW + 1, 'window')).toBeTruthy()
    expect(linkRejection(s, code, NOW + LINK_TOKEN_TTL_MS + 1)).toBe('expired')
  })

  test('is remembered for an hour, then forgotten, so the map stays bounded', () => {
    const s = createAuthState()
    const code = issueLink(s, NOW)
    redeemLink(s, code, NOW, 'single-use')
    expect(linkRejection(s, code, NOW + RETIRED_LINK_MEMORY_MS - 1)).toBe(
      'used'
    )
    expect(linkRejection(s, code, NOW + RETIRED_LINK_MEMORY_MS + 1)).toBe(
      'unknown'
    )
    expect(s.retired.size).toBe(0)
  })
})

describe('#3506: a link code leaves AuthState.links only through dropLink', () => {
  /*
  A code removed without being retired reads as "unknown", which the invite page answers with
  "check it for a typo". So a future revoke or delete path that touched `links` directly would
  tell the holder of a deliberately killed code to retype it. `links` is a ReadonlyMap, which
  stops that at compile time everywhere but through a cast; this holds the casts too.
  */
  const sources = () => {
    const root = path.resolve(import.meta.dir, '../../..')
    const files: { file: string; text: string }[] = []
    for (const dir of ['src', 'bin']) {
      for (const rel of new Bun.Glob('**/*.ts').scanSync(
        path.join(root, dir)
      )) {
        if (rel.endsWith('.test.ts') || rel.endsWith('.d.ts')) continue
        const file = `${dir}/${rel}`
        files.push({ file, text: readFileSync(path.join(root, file), 'utf8') })
      }
    }
    return files
  }

  test('nothing writes links except issueLink (set) and dropLink (delete)', () => {
    const writes: string[] = []
    const pattern =
      /\.links\s*\.\s*(set|delete|clear)\s*\(|\blinks\s+as\s+(unknown|Map\b)|writableLinks\s*\(\s*\w+\s*\)\s*\.\s*(\w+)/g
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(pattern)) {
        const fn = [
          ...text
            .slice(0, m.index)
            .matchAll(/\n(?:export )?(?:function|const) (\w+)/g),
        ].pop()?.[1]
        writes.push(`${file}:${fn}:${m[0].replace(/\s+/g, ' ')}`)
      }
    }
    expect(writes.sort()).toEqual([
      'src/doc-system/site/dev-auth.ts:dropLink:writableLinks(state).delete',
      'src/doc-system/site/dev-auth.ts:issueLink:writableLinks(state).set',
      'src/doc-system/site/dev-auth.ts:writableLinks:links as Map',
    ])
  })

  test('every way a code leaves is remembered, so none of them reads as a typo', () => {
    const grant = { key: 'view' as const, domain: 'dev.example.com' }
    const routes: Array<
      [string, (s: AuthState) => string, number, 'used' | 'expired']
    > = [
      [
        'expired',
        (s) => issueLink(s, NOW),
        NOW + LINK_TOKEN_TTL_MS + 1,
        'expired',
      ],
      [
        'single-use',
        (s) => {
          const c = issueLink(s, NOW)
          redeemLink(s, c, NOW, 'single-use')
          return c
        },
        NOW + 1,
        'used',
      ],
      [
        'granting link',
        (s) => {
          const c = issueLink(s, NOW, LINK_TOKEN_TTL_MS, { grant })
          redeemLink(s, c, NOW, 'window')
          return c
        },
        NOW + 1,
        'used',
      ],
    ]
    for (const [name, leave, at, why] of routes) {
      const s = createAuthState()
      const code = leave(s)
      expect(linkRejection(s, code, at), name).toBe(why)
      expect(s.links.size, name).toBe(0)
      expect(s.grants.size, name).toBe(0)
      expect([...s.readOnly], name).not.toContain(code)
    }
  })
})

import {
  keyedSessionTtlMs,
  linkPassCookie,
  readLinkPass,
  signLinkPass,
  LINK_PASS_COOKIE,
  LINK_PASS_TTL_MS,
  globalKeyExchange as exchangeForPass,
  globalKeyRefresh as refreshForPass,
  GLOBAL_KEY_SESSION_TTL_MS as KEY_SESSION_MS,
  issueSession as mint,
  type LinkPass,
} from './dev-auth.js'

describe('#3416: a link pass brings a plain link back after a restart, for a day', () => {
  const SECRET = 'A'.repeat(43)
  const OTHER = 'B'.repeat(43)
  const HOST = 'proj.edit.dev.example.com'
  const cookieOf = (setCookie: string) => setCookie.split(';')[0]
  const passFor = (kind: 'edit' | 'view', secret = SECRET, at = NOW) =>
    cookieOf(linkPassCookie(kind, HOST, secret, at))

  test('the cookie is host-only, HttpOnly, Secure, and lasts a day', () => {
    const set = linkPassCookie('edit', HOST, SECRET, NOW)
    expect(set.startsWith(`${LINK_PASS_COOKIE}=`)).toBe(true)
    expect(LINK_PASS_COOKIE.startsWith('__Host-')).toBe(true)
    expect(set).toContain('; Path=/; Max-Age=86400; HttpOnly; Secure')
    expect(set).not.toContain('Domain=')
  })

  test('carries its kind, for the host it was issued on, until it expires', () => {
    for (const kind of ['edit', 'view'] as const) {
      expect(readLinkPass(passFor(kind), SECRET, HOST, NOW + 1)).toEqual({
        kind,
        host: HOST,
        exp: NOW + LINK_PASS_TTL_MS,
      })
    }
    // Host as a request carries it: any case, a port.
    expect(
      readLinkPass(
        passFor('edit'),
        SECRET,
        'PROJ.edit.dev.example.com:443',
        NOW
      )
    ).not.toBeNull()
    expect(
      readLinkPass(passFor('edit'), SECRET, 'other.edit.dev.example.com', NOW)
    ).toBeNull()
    expect(
      readLinkPass(passFor('edit'), SECRET, HOST, NOW + LINK_PASS_TTL_MS)
    ).toBeNull()
  })

  test('a rotated or missing secret, a forged payload, or a claim of more than a day is no pass', () => {
    expect(readLinkPass(passFor('edit'), OTHER, HOST, NOW)).toBeNull()
    expect(readLinkPass(passFor('edit'), null, HOST, NOW)).toBeNull()
    const [, signature] = passFor('view').split('=')[1].split('.')
    const forged = Buffer.from(
      JSON.stringify({ t: 'link', kind: 'edit', host: HOST, exp: NOW + 1000 })
    ).toString('base64url')
    expect(
      readLinkPass(
        `${LINK_PASS_COOKIE}=${forged}.${signature}`,
        SECRET,
        HOST,
        NOW
      )
    ).toBeNull()
    const long: LinkPass = {
      kind: 'edit',
      host: HOST,
      exp: NOW + LINK_PASS_TTL_MS + 1,
    }
    expect(
      readLinkPass(
        `${LINK_PASS_COOKIE}=${signLinkPass(long, SECRET)}`,
        SECRET,
        HOST,
        NOW
      )
    ).toBeNull()
    // A device pass signed with the same value is not a link pass.
    expect(
      readLinkPass(
        `${LINK_PASS_COOKIE}=${signPass(
          { device: 'device0001', domain: HOST, label: '', exp: NOW + 1000 },
          SECRET
        )}`,
        SECRET,
        HOST,
        NOW
      )
    ).toBeNull()
  })

  test('after a restart it becomes a session of its kind, like a key, and no longer than it has left', () => {
    const auth = createAuthState()
    const later = NOW + 60 * 60 * 1000
    const opts = (cookie: string) => ({
      auth,
      keys: {},
      now: later,
      linkPass: readLinkPass(cookie, SECRET, HOST, later),
    })
    const page = (cookie: string) =>
      new Request(`https://${HOST}/`, {
        headers: { cookie, 'sec-fetch-mode': 'navigate' },
      })
    const edit = passFor('edit')
    expect(
      exchangeForPass(page(edit), { ...opts(edit), viaTunnel: true })
    ).toBe('edit')
    expect(
      exchangeForPass(page(edit), { ...opts(edit), viaTunnel: false })
    ).toBe(null)
    const view = passFor('view')
    expect(
      exchangeForPass(page(view), { ...opts(view), viaTunnel: true })
    ).toBe('view')
    // The page's own save renews in place, as for a key.
    const save = new Request(`https://${HOST}/__docstore/source`, {
      method: 'POST',
      headers: { cookie: edit, 'sec-fetch-site': 'same-origin' },
    })
    expect(
      refreshForPass(save, { ...opts(edit), viaTunnel: true, host: HOST })
    ).toBe('edit')
    // The session does not outlive the pass.
    expect(keyedSessionTtlMs('edit', edit, opts(edit))).toBe(
      LINK_PASS_TTL_MS - 60 * 60 * 1000
    )
    // Already holding a writing session: nothing to add.
    const held = sessionCookie(mint(auth, later, KEY_SESSION_MS, false)).split(
      ';'
    )[0]
    expect(
      exchangeForPass(page(`${edit}; ${held}`), {
        ...opts(edit),
        viaTunnel: true,
      })
    ).toBe(null)
  })
})

test('a visitor may answer the checklist until the time they were given, and no longer', () => {
  const auth = createAuthState()
  const now = 1_000_000
  const session = issueSession(auth, now, 86_400_000, true)
  const request = {
    url: 'https://proj.dev.example.test/__checklist',
    headers: new Headers({
      host: 'proj.dev.example.test',
      origin: 'https://proj.dev.example.test',
      cookie: sessionCookie(session, 86_400_000).split(';')[0],
    }),
  }
  const may = (at: number, viaTunnel = true) =>
    visitorMayAnswer(request, { viaTunnel, auth, now: at })
  expect(may(now)).toBe(false)
  // A pass with a minute left, on a session that a view key keeps for a day.
  auth.checklists.set(session, now + 60_000)
  expect(may(now + 59_000)).toBe(true)
  expect(may(now + 59_000, false)).toBe(false)
  expect(may(now + 61_000)).toBe(false)
})
