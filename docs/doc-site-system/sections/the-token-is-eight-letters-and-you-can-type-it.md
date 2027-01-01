From https://ui.tosijs.net/doc-site-system/#the-token-is-eight-letters-and-you-can-type-it

#### The token is eight letters, and you can type it

`--link` prints the URL **and the code on its own line**, because on the device this exists
for you are not pasting anything — you are reading characters off one screen and entering
them on another:

```
🔗 Edit link — usable on more than one device for 5 min, then it expires:
   https://myproject.edit.dev.example.com/?t=JCYGCCVX

   code:  JCYG CCVX   (type it into the box at dev.example.com; case doesn't matter)
```

It is **letters only, no digits** — and that last part is the point. On a headset the
letter↔number switch is a trip to a different keyboard page, and a reported XR session minted
`A70MDCD` and `X9Q3Z53`: three digits each in seven characters, so three round trips for a
code being gaze-and-pinched one glyph at a time. **The extra character is free; the mode
switch is not.**

`I`, `L`, `O` and `U` are still excluded. `I`/`L` are indistinguishable across case — which
matters _more_ now, not less, because the code is case-insensitive so the reader cannot use
case to tell them apart. `O` stays out for `O`/`Q` at headset rendering resolution, and `U` so
an unlucky token cannot spell an obscenity.

Case is folded on redemption, hyphens and spaces are ignored, and the digits people might type
for a letter they misread (`5`→`S`, `2`→`Z`, `8`→`B`, `6`→`G`) are mapped back — pure upside,
since a digit can never be part of a real code. The failure this designs out is a correct human
being told they typed it wrong.

The opposite failure is designed out too. A code that matches no live link gets the code box
back, saying so, with what you typed already in it, so a one-letter typo is a one-letter fix. A
code that has been spent, or has expired, says which (the server remembers retired codes for an
hour). Through 1.16.32 all three read "that invite link has been used", which sent a headset
user to mint a new link when retyping would have done.

Eight letters is ~35.7 bits — slightly _more_ than the seven base32 characters it replaced
(35.0) — and the server makes that plenty by capping how fast anyone can guess: **redemption is
serialized, and every attempt takes at least 100ms**, success or failure alike. Ten attempts a
second against 22⁸ ≈ 5.5 × 10¹⁰ is ~174 years to exhaust, and 2,944 guesses inside a five-minute
window: **about 1 in 18 million** (the throughput measured, not estimated — 20 concurrent
attempts complete at 9.8/sec).

Opening more connections buys nothing, because concurrency is one. The floor covers successes
too, so response time cannot answer _was that the right token?_ — delaying only failures would
turn the throttle into the oracle that `safeEqual`'s constant-time comparison exists to
prevent.

After **ten consecutive failures the slot widens to a second** — another factor of ten
against a guesser, and nothing at all against a human, who does not mistype eight letters
ten times running and would wait a second if they did.

There is **no lockout** for ordinary use: a lockout a few mistypes can trigger is a denial of
service against you, on the one credential you need in order to work. The door never closes on
a human; it only gets slower to knock on.

Under an actual flood the endpoint sheds load and refuses everyone, you included, and that is
deliberate. Redeeming a link _while someone is attacking the endpoint_ is a non-goal — what has
to hold is that brute force fails hard, and it does. Note where the security actually comes
from: the **slot** sets the guess rate, the queue depth only decides how a burst is absorbed.
