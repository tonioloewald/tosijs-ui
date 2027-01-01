From https://ui.tosijs.net/doc-site-system/#restarts-a-link-keeps-its-browser-in-for-a-day

#### Restarts: a link keeps its browser in for a day

Sessions live in the dev server's memory and are never written to disk, and `bun start`
restarts on any edit to a file in its import graph. So a plain `--link` or `--share` session
used to end at the developer's next save, and the reader needed a new link. Now a link redeemed
through the tunnel also sets a **link pass**: a cookie holding the link's kind (edit, or
read-only for `--share`), the workspace host, and an expiry 24 hours later, HMAC-signed with a
secret this project keeps on disk. After a restart the next page load, or the next request
from the page that was open (a save, the haltija bridge), trades the pass for a fresh session,
exactly as a global key is traded, so an unsaved edit is not lost to a reload.

- **Kind**: the link's. A share link's pass only ever opens a read-only session.
- **Host**: the workspace it was issued on. The cookie is `__Host-tosi_link_pass` (host-only,
  `Secure`, `HttpOnly`, `Path=/`), so the browser sends it nowhere else and a sibling host
  cannot set one, and the server checks the signed host against the request's.
- **Expiry**: 24 hours after the link was opened, never extended. A session it mints lasts only
  as long as the pass has left. Past that, a restart walls the browser and it needs a new link.
- **The secret** is `.tosijs-dev/session-secret` in the project root: created on the first
  redeemed link with mode `0600` in a `0700` folder, with its own `.gitignore` so it is never
  committed in any repo. The dev server refuses to start if the output folder would contain
  it. If group or others have any access to it (`chmod 600` it), at launch or later, passes are
  off: none is honoured, new links get a session but no pass, and the console says why. On a
  filesystem that keeps no modes (a Windows drive under WSL, FAT, some network mounts) the file
  can never pass that check, so plain links there end on restart, as they used to.
- **Revoking**: delete the secret file. Every pass it signed stops opening anything on the next
  request, and the next redeemed link makes a new one. Sessions already open run on until the
  next restart, as they always did. Revoking a device (`--revoke`) does not touch link passes:
  a browser that also holds one keeps that link's access for the rest of its day.

**What it costs.** Before link passes, nothing about a link session outlived the process: a
stolen session cookie died with the server. A stolen link pass opens that workspace, with the
link's kind, for the rest of its day, across restarts, until you delete the secret. It is as
hard to steal as the session cookie beside it (`HttpOnly`, `Secure`); anyone who can read the
secret file can sign passes of their own, which is why it is owner-only and outside the served
folder. A granting (`--global`) link does not set one: its key cookie already outlasts restarts.
