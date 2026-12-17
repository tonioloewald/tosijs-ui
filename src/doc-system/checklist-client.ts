/*
The page's side of the dev server's test checklists (#4147): read the posted list, send an
answer. No components here, so it imports without a DOM: the dev server reads the snippet, and
a client that draws the list itself (tosijs-3d answers in a scene or a headset) imports it as
`tosijs-ui/checklist-client` (#4194).
*/

export interface ChecklistItemSpec {
  id?: string
  text: string
  url?: string
  steps?: string[]
}

export interface ChecklistSpec {
  id?: string
  title: string
  items?: (ChecklistItemSpec | string)[]
  sections?: { title?: string; items: (ChecklistItemSpec | string)[] }[]
}

export type ChecklistVerdict = 'pass' | 'fail' | null

export interface ChecklistItemAnswer {
  verdict: ChecklistVerdict
  comment: string
}

export interface ChecklistChange extends ChecklistItemAnswer {
  itemId: string
  changed: 'verdict' | 'comment'
}

export interface ChecklistItem {
  id: string
  text: string
  url?: string
  steps?: string[]
}

/** An item's id when its list gives none: its section and place, 1-based (`s1-2`). */
export const defaultItemId = (section: number, item: number): string =>
  `s${section + 1}-${item + 1}`

/** The list's sections, with every item given an id the way the dev server's store does. */
export function checklistSections(
  spec: ChecklistSpec | null
): { title?: string; items: ChecklistItem[] }[] {
  if (!spec) return []
  const sections = spec.sections ?? (spec.items ? [{ items: spec.items }] : [])
  return sections.map((section, s) => ({
    title: section.title,
    items: (section.items ?? []).map((raw, i) => {
      const item = typeof raw === 'string' ? { text: raw } : raw
      return { ...item, id: item.id ?? defaultItemId(s, i) }
    }),
  }))
}

/**
 * Injected by the dev server into the pages it serves: there is a checklist endpoint to ask.
 * First in `<head>`, because `<tosi-doc-system>` reads it when it connects, and on the iife path
 * that happens while the page is still being parsed (#4544). A page of your own calls
 * `watchChecklist()` instead.
 */
export const CHECKLIST_ENDPOINT_SNIPPET =
  '<script>window.__tosiChecklist=true</script>'

export const CHECKLIST_ENDPOINT = '/__checklist'
let endpoint = CHECKLIST_ENDPOINT

/** Where the page asks: where your server mounted `checklistHandler`. */
export function setChecklistEndpoint(path: string): void {
  endpoint = path.replace(/\/+$/, '') || CHECKLIST_ENDPOINT
}
const KEEPALIVE_LIMIT = 60_000

/** Whether the page was served by a dev server with a checklist endpoint. */
export const hasChecklistEndpoint = (): boolean =>
  typeof window !== 'undefined' &&
  (window as { __tosiChecklist?: boolean }).__tosiChecklist === true

export interface ChecklistState {
  list: (ChecklistSpec & { id: string }) | null
  answers: Record<string, ChecklistItemAnswer>
  total: number
  pass: number
  fail: number
  open: number
}

/** The posted list and its answers, or null when this page may not see it (or there is none). */
export async function fetchChecklist(
  fetcher: typeof fetch = fetch
): Promise<ChecklistState | null> {
  try {
    const response = await fetcher(endpoint, { cache: 'no-store' })
    if (!response.ok) return null
    const state = (await response.json()) as ChecklistState
    return state.list ? state : null
  } catch {
    return null
  }
}

export interface ChecklistAnswerBody {
  listId: string
  itemId: string
  verdict: 'pass' | 'fail' | null
  comment: string
  page?: string
  schematic?: string
}

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Send one answer, gzipped. Resolves to an error message, or null when it saved. */
export async function sendChecklistAnswer(
  body: ChecklistAnswerBody,
  fetcher: typeof fetch = fetch
): Promise<string | null> {
  try {
    const zipped = await gzip(JSON.stringify(body))
    const response = await fetcher(`${endpoint}/answer`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Encoding': 'gzip',
      },
      body: zipped as BodyInit,
      // Outlives the page (a comment saved as the tab closes), but browsers cap a
      // keepalive body at 64KB, so a large schematic goes as an ordinary request.
      keepalive: zipped.byteLength < KEEPALIVE_LIMIT,
    })
    if (response.ok) return null
    return (await response.text().catch(() => '')) || `${response.status}`
  } catch (e) {
    return (e as Error).message
  }
}
