From https://ui.tosijs.net/doc-site-system/#post-__build--let-a-build-delegate-to-a-running-dev-server

#### `POST /__build` — let a build delegate to a running dev server

`bun run build` used to refuse while a dev server held the build lock, and the workflow that
produced was "kill the server, build, forget to restart it". It now asks the server to build and
reports what it says.

The endpoint is **loopback-only, not via the tunnel, and same-origin** (see the security note in
the CHANGELOG for why the last one matters). It answers JSON identifying itself — `pid`, `root`
and `outputDir` — and the caller refuses the result unless those match the lock it read and the
tree it asked for. A `?root=` that names a different project gets `409`.

The server builds the site config it was **started** with, so the caller also sends a
fingerprint of its own config (`?config=`), and a server started with a different one answers
`409` without building: edit the site config, and `bun run build` tells you to restart the dev
server instead of writing the old config's site and reporting success. "Different" includes a
config that reads the environment and was loaded with different variables, and one that
computes a value per process (`Date.now()`, a random id): such a config is refused on every
delegated build, so compute those values in a `prebuild` step or pass them in through the
environment. A server too old to
check the fingerprint has already built with its old config by the time it replies, but the
build still fails and says to restart it, rather than reporting success.

The dev server also watches the `bundleEntry` file, so editing it rebuilds the hydration bundle.
Files it imports from outside the watched folders need `watchPaths`. A dev server predating
this endpoint answers with the SPA shell, which the caller detects and reports as "restart your
dev server" rather than as a failed build.

The lock is unchanged otherwise: two builders racing `rm -rf` on one output tree is still
refused, with a message naming the holder. A lock whose process is gone is taken over, also when
the system has since given that process's pid to another one: the lock records which run of the
pid took it.

**`devServer(config, { test: true })` now defaults to port 8798** (Playwright's lane uses 8799),
so a test run no longer reclaims 8787 by killing the dev server you are looking at. An explicit
`PORT` or `config.port` still wins.

**A port held by something else stops the server starting.** The dev server stops a stale
server of its own project on its port and leaves anything else alone. Since 1.17.7, "anything
else" (another project's dev server, or a process that is not a dev server) means it exits 1 and
names the holder, instead of starting beside it. On macOS a server listening on `127.0.0.1` does
not stop a second one binding the same port, so the second said "Listening" while
`https://localhost:PORT` reached the first. Stop the holder, or set `PORT`.
