From https://ui.tosijs.net/doc-site-system/#openbrowser--one-dev-tab-per-project

#### `openBrowser` — one dev tab per project

Set `openBrowser: true` and `bun start`, once the server is listening, opens the dev
page in your browser — and on the **next** launch or restart it brings that **same
tab** forward instead of stacking up a new one. This is create-react-app's "open the
tab" trick, adapted:

- **The tab's identity is the dev origin** — `https://localhost:<port>`. Because each
  project runs its own dev port, that yields exactly **one tab per project**: restart
  a project and its tab returns; start a sibling on another port and it gets its own;
  two runs of the same project never spawn a second tab. (The origin is the key on
  purpose — a name/hash marker in the URL would be dropped by the doc-browser SPA on
  the first in-page navigation and couldn't identify the tab later. The origin
  survives every navigation.)
- **macOS** does the reuse via AppleScript, auto-detecting a **running** Chrome / Brave
  / Edge / Chromium / Safari (so it never launches a browser you don't use). Driving
  another app by AppleScript triggers a **one-time** "…wants to control <Browser>"
  automation prompt — approve it once. Other platforms open via `open` / `xdg-open` /
  `start` (a normal new tab, no reuse).
- **Choosing the browser:** pass a string (`openBrowser: 'Google Chrome'`, `'safari'`,
  `'brave'`, …), or set `BROWSER=<name>` at the shell (which wins). `BROWSER=none`
  disables it for one run.
- **When it's skipped:** off by default; in **CI**; when stdout isn't a **TTY**; and
  on **watch rebuilds** (it only fires at launch). Best-effort throughout — a failure
  degrades to a plain open or a no-op and never blocks or crashes the server.
