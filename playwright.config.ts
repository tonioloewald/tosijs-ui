import { defineConfig, devices } from '@playwright/test'

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/*
 * The E2E lane runs its own dev server on its own port (see `webServer` below), so it
 * never collides with the `bun start` you have open on 8787. Tests address it through
 * `baseURL` — never hard-code a port in a test.
 */
// `||`, not `??`: `E2E_PORT=` (set but empty) is unset, not port 0. `??` passes the
// empty string through to `Number('') === 0`, and the dev server this config starts
// reclaims its port by killing whatever holds it — see killStrayServer.
const E2E_PORT = Number(process.env.E2E_PORT || 8799)
const E2E_BASE_URL = `https://localhost:${E2E_PORT}`

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig({
  testDir: './tests',
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /*
  Opt out of parallel tests on CI. Locally, SIX — not Playwright's default.

  The default is roughly half the cores (9 on an 18-core box) and it was costing runs: every
  engine took a turn producing a `page.goto` timeout or a `docs.json` load failure, roughly one
  full run in five, always passing in isolation. The cause is 9 browsers against ONE dev
  server, not any component. The client half of that was fixed in 1.11.0 (`fetchCorpus` retries
  429/5xx/network); this is the other half — reducing the contention rather than surviving it.

  Six is measured, not picked: 9 workers ran the suite in 82s and 6 workers in 81s, so the lane
  is not CPU-bound at 9 and a third of the concurrent load on the server is free. 4 workers
  costs 106s (+30%) and buys nothing further. 6/6 full runs clean afterwards, against a prior
  rate near 1 in 5 — suggestive rather than proof, and worth re-measuring if it recurs.
  */
  workers: process.env.CI ? 1 : 6,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */

  /* use .pw.ts for playwright (vs. bun) tests */
  testMatch: /.*\.pw\.ts/,

  use: {
    /* Tests goto('/slug/') — the port lives here and nowhere else. */
    baseURL: E2E_BASE_URL,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',

    /* allow https on localhost with self-signed certificate */
    ignoreHTTPSErrors: true,
  },

  /* Configure projects for major browsers */
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // `ignoreHTTPSErrors` (above) is a browser-CONTEXT option: it makes
        // Playwright accept our self-signed dev cert for page and fetch requests.
        // It does NOT cover a ServiceWorker's own script fetch — the browser
        // registers a worker over its own network stack, which the context option
        // never sees. So the import-resolver ServiceWorker failed to register with
        // "An SSL certificate error occurred when fetching the script," and the
        // "no console errors" hydration test caught it. `--ignore-certificate-errors`
        // is the browser-PROCESS-level equivalent — it extends the same cert
        // tolerance to the SW fetch. Chromium-only flag; scoped to this project.
        // (This is independent of which dev cert is installed: Playwright's bundled
        // Chromium never trusts the machine's mkcert CA, so regenerating certs
        // wouldn't fix it — this flag is the actual fix.)
        launchOptions: { args: ['--ignore-certificate-errors'] },
      },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /*
   * Start a dedicated dev server for the E2E lane. Without this, the lane only ran when
   * a human happened to have `bun start` up — which is how it rotted red for ~a month
   * across ~20 tagged releases (stale selectors, not regressions; nobody was looking).
   *
   * It gets its OWN port and `HALTIJA_DEV: '0'`, and never reuses an existing server:
   *
   * - `HALTIJA_DEV: '0'` — the site config sets `haltijaDev: true`, which injects the
   *   haltija dev overlay into every served page. Locally that made the E2E lane assert
   *   against a DOM that CI (where the overlay is off) never sees, and tests had already
   *   started contorting around the overlay's controls.
   * - own port + `reuseExistingServer: false` — otherwise Playwright either ADOPTS your
   *   running `bun start` (overlay and all, defeating the env override) or, because
   *   `devServer` kills whatever holds its port, KILLS it out from under you.
   *
   * The pages this lane loads also registered as haltija windows, and `bin/dev.ts --test`
   * reuses any haltija with windows open — so a Playwright run left `bun run test-browser`
   * timing out. Turning the overlay off here fixes that too.
   */
  webServer: {
    // NOT `bun start` — that is `bun --watch bin/dev.ts`, so a file watcher stayed
    // live for the whole run and could `rm -rf docs/` + regenerate underneath a test
    // mid-navigation. The lane flaked against its own build system, which presents as
    // a product bug and is the worst kind of red. Plain `bun bin/dev.ts` drops bun's
    // watcher; `DEV_NO_WATCH=1` (below) drops the dev server's internal chokidar one.
    command: 'bun bin/dev.ts',
    // DEV_SKIP_PREFLIGHT: the machine-health guard exists to stop a HUMAN from adding
    // load to a dying machine. Inside our own release gate there is no human to read it
    // and no stale dev server to kill — but a busy laptop would turn a green suite into
    // a mystery "webServer exited". A guard that flakes the test lane is a guard someone
    // disables globally, and then it is gone everywhere.
    env: {
      HALTIJA_DEV: '0',
      PORT: String(E2E_PORT),
      DEV_SKIP_PREFLIGHT: '1',
      // Don't bind the tunnel listener. `testMode` is set only by `--test`, so this
      // lane's server otherwise races `bun start` for the same localPort — whoever
      // boots first wins, and the loser's tunnel 502s with no obvious cause.
      DEV_NO_TUNNEL: '1',
      // Serve the build; don't rebuild it under the running suite. See `command`.
      DEV_NO_WATCH: '1',
      // The theme editor's save target: a scratch file, never the repo's theme (WebKit does
      // not route every request, so a test's intercept is not a guarantee).
      DEV_THEME_FILE: 'test-results/e2e-theme.json',
      // The test checklists' store: a scratch folder the spec posts to and reads back.
      DEV_CHECKLIST_DIR: 'test-results/e2e-checklist',
    },
    url: E2E_BASE_URL,
    // Playwright kills the server outright unless asked, and it left its build lock behind (#5861).
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    reuseExistingServer: false,
    ignoreHTTPSErrors: true,
    timeout: 180_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
