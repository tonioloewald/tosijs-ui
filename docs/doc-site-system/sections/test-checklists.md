From https://ui.tosijs.net/doc-site-system/#test-checklists

#### Test checklists

Some checks only a person can make: whether something works by touch, looks right in Safari, or
feels smooth on a phone. When an agent finishes a change, it can post a list of things to try,
and wait for the answers the way it waits for CI:

```bash
tosijs-checklist post checks.json     # or - to read stdin; replaces the current list
tosijs-checklist wait --timeout=3600  # exit 0: all passed · 1: something failed · 2: timed out
tosijs-checklist status               # the answers so far
tosijs-checklist clear
```

```json
{
  "title": "The new menu",
  "sections": [
    {
      "title": "Phone",
      "items": [
        { "id": "tap", "text": "The menu opens with one tap", "url": "/menu/" },
        { "text": "Long captions wrap", "steps": ["Switch to German", "Open the menu"] }
      ]
    }
  ]
}
```

The dev server names the command when it starts, for an agent that hasn't met it. A list may give
`items` directly, without sections. An item can be just text; if it has no `id`,
it is numbered (`s1-2`). Its `url` must be a site path or an http(s) URL, since it becomes an
**Open** link.

While a list is waiting, every page the dev server serves shows a badge, such as "2 checks
waiting". The settings menu gains **Test Checklist…** too. The reader answers each item with 👍 or
👎 and an optional comment, on any device that can open the site: this machine, a trusted LAN
device, or the tunnel with an edit session. These are the same people who may save files, because
reading and answering go through the same gate as `/__docstore/data`. The one addition is a visitor
[another service vouched for](#let-another-service-vouch-for-a-visitor). Answers are saved as they
are given.

The panel shows one item at a time, with a dot for each that says how it was answered. It opens on
the first item still to check. Following an item's link keeps the panel open, on that item.

**Each verdict carries a schematic of the page.** The page draws an SVG of what is on screen at
that moment: a labelled box for each visible element (tag, id, part, role, accessible name) and
the element's own text. The panel and badge are left out. An agent reads the schematic as text,
without vision. It never includes form values. Past its budget, it drops text first and then the
deepest boxes, and says so in `data-truncated`, `data-dropped` and a visible banner, so a partial
schematic is never mistaken for a complete one. `wait` and `status` print each comment and the
path of each schematic.

The list, answers and schematics live outside the repo, in a per-project folder in the temp
directory. A file under the project root would be swept into a build, a `git add -A` or a
tarball. `DEV_CHECKLIST_DIR` (or `--dir`) moves the folder, and must be set the same for the dev
server and the bin. An answer is capped at
1 MB as sent, gzipped by the page, and 8 MB inflated; inflation stops at the cap rather than
after it. The list itself is capped at 200 items.

**Posting never loses answers.** A list that was answered is kept, with its answers and
schematics, in a folder under `history/` in the store (the last 20), and `post` prints where.
`post` also refuses while the current list has answers that no `status` or `wait` has printed:
it prints them instead and exits 1, so the answers reach whoever posted, and posting again goes
through. `--replace` skips that check. An agent posting a list for each new build would
otherwise replace answers a person had just given, unread. `clear` removes the kept lists too.

**Reading the answers from a tool of your own**, one that wakes an agent when they come, say:
`tosijs-ui/site` exports `unreadChecklistAnswers(dir)` and `markChecklistRead(dir, results)`, with
`checklistDirFor(root)` and `checklistResults(dir)`. The mark is the one `status` and `wait` keep,
so an answer read by either is read for both.

The panel is [`<tosi-checklist>`](/checklist/), which you can use on its own: it shows a list and
collects answers, and leaves saving them to you.

**In your own app, without this dev server.** The bin works from any project. Your server needs
the two endpoints, and your pages need the badge:

```ts:static
// The server: any that speaks Request/Response (Bun.serve, Hono, a Next route handler)
import { checklistHandler, checklistDirFor } from 'tosijs-ui/site'

const checklist = checklistHandler({
  dir: checklistDirFor(process.cwd()), // where `tosijs-checklist post` writes
  admit: (request) => isDeveloper(request), // required: who may see and answer the list
})

Bun.serve({
  async fetch(request) {
    return (await checklist(request)) ?? handleTheRest(request)
  },
})
```

```ts:static
// The page: call it only in development builds, however your bundler says so
import { watchChecklist } from 'tosijs-ui/checklist-panel'

watchChecklist()
```

`checklistHandler` answers `GET /__checklist` and `POST /__checklist/answer`, and returns `null`
for any other path. `endpoint` moves both, and `watchChecklist({ endpoint })` must name the same
path. `admit` returns `true`, `false` (a 403) or a `Response` to send instead. There is no
default: the list is shown to everyone it admits, and what they send is written to disk. For a
server that only you use, on this machine and over plain `http:`, give it `loopbackHost`, from the same
import. `() => true` is not safe there, even on 127.0.0.1: another site can have its name lead to your
machine, and its pages could then read the list and answer it. Answers
must be `application/json`, which a cross-site form cannot send without a preflight. For Vite,
wrap the handler in a dev-server middleware that converts Node's request to a `Request`.

**Drawing the list yourself.** Where the panel cannot go (tosijs-3d answers a list in a 3D scene
or a headset), import the client from `tosijs-ui/checklist-client`. It needs no DOM:

```ts:static
import {
  fetchChecklist,
  sendChecklistAnswer,
  checklistSections,
} from 'tosijs-ui/checklist-client'

const state = await fetchChecklist() // null when there is no list, or this page may not see it
for (const section of checklistSections(state?.list ?? null)) {
  // section.items each carry the id the store gives them: answer by that id
}
const problem = await sendChecklistAnswer({
  listId: state!.list!.id,
  itemId: 's1-1',
  verdict: 'pass',
  comment: '',
}) // null when it saved, else what went wrong
```

A verdict may carry a `schematic`, an SVG of what the reader saw. The panel sends a drawing of
the page. A client that draws somewhere else should send its own, even one that only says where
the answer was given.
