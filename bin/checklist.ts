#!/usr/bin/env bun
/*
tosijs-checklist: ask a person to check things an agent cannot (#4147).

The agent posts a list; whoever is looking at the dev site (on this machine, a trusted LAN
device, or over the tunnel with an edit session or vouched for by another service) sees a badge, answers each item with 👍 or 👎
and a comment, and every verdict carries a schematic of the page it was given on. `wait` blocks
until the list is answered and its exit code is the verdict, so an agent can wait on a person
the way it waits on CI.
*/
import { readFileSync } from 'fs'
import {
  checklistDirFor,
  checklistResults,
  checklistVerdict,
  clearChecklist,
  formatChecklistResults,
  markChecklistRead,
  normalizeChecklist,
  postChecklist,
  unreadChecklistAnswers,
} from '../dist/doc-system/site/checklist-store.js'
import { currentHolder } from '../dist/doc-system/site/build-lock.js'
import { parseArgv } from './resolve-site-config.ts'

const argv = process.argv.slice(2)
const { flag, has } = parseArgv(argv, {
  positionals: true,
  bin: 'tosijs-checklist',
  summary:
    'ask a person to check things on the dev site, and wait for the answers',
  flags: ['fail-fast', 'replace'],
  values: ['timeout', 'dir'],
  usage:
    `  tosijs-checklist post <file.json | ->   post a list (it replaces the current one, which is\n` +
    `                                          kept in history/ if it was answered)\n` +
    `      --replace                           even if its answers have not been read\n` +
    `  tosijs-checklist status                 print the answers so far\n` +
    `  tosijs-checklist wait                   wait until every item is answered\n` +
    `      --timeout=SECONDS                   give up after this long (exit 2)\n` +
    `      --fail-fast                         return at the first 👎\n` +
    `  tosijs-checklist clear                  remove the list and its answers\n` +
    `  --dir=PATH                              the store (default: a per-project temp folder;\n` +
    `                                          DEV_CHECKLIST_DIR sets it for the dev server too)\n\n` +
    `A list: { "title": "…", "items": ["…", { "id": "tap", "text": "…", "url": "/menu/",\n` +
    `  "steps": ["…"] }] }, or "sections": [{ "title": "…", "items": [...] }].\n\n` +
    `wait exits 0 when every item passed, 1 when any failed, 2 on timeout or no list.`,
})

const command = argv.find((a) => !a.startsWith('--'))
const dir = checklistDirFor('.', flag('dir') ?? process.env.DEV_CHECKLIST_DIR)

if (command === 'post') {
  const source = argv.filter((a) => !a.startsWith('--'))[1]
  if (!source) {
    console.error('post needs a file, or - for stdin')
    process.exit(1)
  }
  let input: unknown
  try {
    input = JSON.parse(
      source === '-' ? await Bun.stdin.text() : readFileSync(source, 'utf8')
    )
  } catch (e) {
    console.error(`could not read ${source}: ${(e as Error).message}`)
    process.exit(1)
  }
  const list = normalizeChecklist(input)
  if ('problem' in list) {
    console.error(`not posted: ${list.problem}`)
    process.exit(1)
  }
  /*
  The current list's answers that no status or wait has printed: posting would replace them
  before anyone read them (#4853). They are printed here instead, which reads them, so posting
  again goes through.
  */
  const unread = Object.keys(unreadChecklistAnswers(dir)).length
  if (unread && !has('replace')) {
    const current = checklistResults(dir)
    console.log(formatChecklistResults(current, dir))
    markChecklistRead(dir, current)
    console.error(
      `not posted: the current list has ${unread} ${unread === 1 ? 'answer' : 'answers'} that no status or wait had printed (above).\n` +
        `Post again to replace it (it is kept in ${dir}/history), or post --replace to skip this check.`
    )
    process.exit(1)
  }
  const kept = postChecklist(dir, list)
  if (kept)
    console.log(`the list it replaced, answers and all, is kept in ${kept}`)
  const count = list.sections.reduce((n, s) => n + s.items.length, 0)
  const holder = currentHolder('.')
  console.log(
    `posted "${list.title}" (${count} ${count === 1 ? 'item' : 'items'}, id ${list.id})`
  )
  /*
  No lock holder means no tosijs-ui dev server, not that nothing serves the list: a server that
  mounts checklistHandler (a preview that builds in a worktree, say) shows it and holds no lock.
  This used to say the list would not show, and an agent could stop there (#4734).
  */
  console.log(
    holder?.port
      ? `open any page of https://localhost:${holder.port}/ (or its tunnel URL): a badge shows the list`
      : `no tosijs-ui dev server is running for this project: start one and any page shows the list,\n` +
          `or open the pages of a server that mounts checklistHandler for ${dir}`
  )
} else if (command === 'status') {
  const results = checklistResults(dir)
  console.log(formatChecklistResults(results, dir))
  markChecklistRead(dir, results)
} else if (command === 'wait') {
  const timeout = flag('timeout')
  const seconds = timeout === undefined ? Infinity : Number(timeout)
  if (!(seconds > 0)) {
    console.error('--timeout is a number of seconds')
    process.exit(1)
  }
  const deadline = Date.now() + seconds * 1000
  for (;;) {
    const results = checklistResults(dir)
    if (!results.list) {
      console.error('No checklist is posted.')
      process.exit(2)
    }
    const verdict = checklistVerdict(results, has('fail-fast'))
    if (verdict !== 'open') {
      console.log(formatChecklistResults(results, dir))
      markChecklistRead(dir, results)
      process.exit(verdict === 'pass' ? 0 : 1)
    }
    if (Date.now() >= deadline) {
      console.log(formatChecklistResults(results, dir))
      markChecklistRead(dir, results)
      console.error(`timed out with ${results.open} still to check`)
      process.exit(2)
    }
    await Bun.sleep(1000)
  }
} else if (command === 'clear') {
  clearChecklist(dir)
} else {
  console.error(
    command
      ? `unknown command: ${command}`
      : 'tosijs-checklist post | status | wait | clear  (--help)'
  )
  process.exit(1)
}
