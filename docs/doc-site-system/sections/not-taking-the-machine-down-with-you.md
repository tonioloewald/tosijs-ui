From https://ui.tosijs.net/doc-site-system/#not-taking-the-machine-down-with-you

#### Not taking the machine down with you

A dev server is a process that lives for **days**, rebuilding thousands of times.
Three things follow from that, and the build system enforces all three — because a
forgotten dev server is not inert, it is a days-old process **still running the code
it loaded at launch**. Updating the package does nothing for one that is already
running.

This is not hypothetical. Three such servers, left over from before a memory-leak
fix landed, grew to 103GB, 57GB and 49GB of RSS on a 32GB machine: ~210GB of demand
against 32GB of RAM, the compressor at 18GB, 14MB of free memory, and the page-out
scanner reclaiming _zero_ pages. macOS's jetsam never intervened — it let the box
thrash for twenty minutes until it was power-cycled.

- **Never call `Bun.build()` (or any native-heavy step) in the long-lived process.**
  Its native arena is never returned — ~30MB of RSS per call, monotonic, invisible to
  the JS heap and to `Bun.gc()` ([oven-sh/bun#34053](https://github.com/oven-sh/bun/issues/34053)).
  The build shells out to the `bun build` CLI instead, and the ePub step (happy-dom +
  `@resvg/resvg-js`, also native) runs in a child. The OS reclaims a child's memory on
  exit; the same 15 bundles cost **+0.5MB** in-parent instead of **+192MB**.

  **"On exit" is the load-bearing clause, so reap what you spawn.** Shelling out only
  helps if the child actually exits. The failure this omission produced, reported against
  a consumer that followed the advice above (tosijs-ui#93): a `dev.ts` that spawns
  `bun build --watch`, itself run under `bun --watch dev.ts`. Every source edit restarts
  the parent, which spawns a **fresh** watch bundler while the previous one is never
  signalled — one leaked bundler per edit, ~200MB each. Observed: **69 orphans holding
  13.09GB**, ~55 of them from a single 61-minute window, on a 128GB machine left with
  116MB free.

  A long-lived child needs both halves:

  ```typescript
  let child: ReturnType<typeof Bun.spawn> | undefined
  const spawnBundler = () => {
    child?.kill() // kill the PREVIOUS one before starting another
    child = Bun.spawn(['bun', 'build', ...args, '--watch'], { stdout: 'inherit' })
  }
  for (const sig of ['SIGINT', 'SIGTERM'] as const)
    process.on(sig, () => {
      child?.kill()
      process.exit(0)
    })
  process.on('beforeExit', () => child?.kill())
  ```

  A one-shot `bun build` needs none of this — it exits on its own, which is why this
  project's own builds are unaffected. It is `--watch` that turns a child into something
  you own for as long as you live, and `bun --watch` on the parent that makes "as long as
  you live" mean "until the next keystroke".

- **`memoryLimitMb`** — the dev server samples its own RSS after every rebuild and, past
  the ceiling, prints the growth-per-rebuild and exits. Growth per rebuild should be ~0;
  sustained growth is a leak, not a ceiling that is too low.
- **`idleTimeoutHours`** — the dev server exits after 8 idle hours (no request, no
  rebuild). The ceiling bounds how bad _one_ server gets; this bounds _how many there
  are_. An idle server has no value to weigh against being tomorrow's runaway. While a
  [checklist](/checklist/) waits for answers it stays for 24 hours, since someone has been
  given its address.
- **Preflight** — every build and every dev-server launch samples the process table
  first and **refuses to start** if the machine is already in trouble: any process over
  half of physical RAM, or a `bun` dev process over the RSS ceiling that has been alive
  for more than an hour. It names the PIDs, their sizes, their ages, their project dirs,
  and the `kill` command. Nothing noticed the runaways because nothing ever looked.
  Override with `DEV_SKIP_PREFLIGHT=1`.
- **A health tick, not just events.** Every other check here is edge-triggered — the RSS
  sample fires after a rebuild, the preflight at launch — and all of them are blind to the
  state that actually kills machines: a server nobody is touching, sitting on gigabytes,
  on a box quietly filling up around it. _Nothing rebuilds, so nothing looks._ So the dev
  server also checks on a **timer**: the RSS ceiling and a full machine preflight, every
  minute. If memory is short, whoever's fault it is, it exits at once and prints the PIDs on the
  way out. While memory isn't short, another project's big process is named the first time it is
  seen, and the server stops for it only if it is still there after five looks in a row: it may be a
  benchmark that ends by itself. (On Linux, where the shortage isn't read, after two.)
- **A rebuild-storm detector.** The other way to eat a machine is not a leak but a **loop**:
  if the build writes a file the watcher watches, every rebuild triggers the next, forever —
  spawning a bundler each time. A loop is a leak with the throttle removed. The known
  self-writes (`version.ts`, `icon-data.ts`) are ignored by the watcher, but **`prebuild` is
  arbitrary consumer code**, and anything it writes into a watched path loops. Nobody types
  20 times in a minute: past that, the server names the files that keep firing — which _is_
  the diagnosis — and stops.
