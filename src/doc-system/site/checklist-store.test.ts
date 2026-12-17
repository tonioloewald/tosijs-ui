import { test, expect, beforeEach, afterEach } from 'bun:test'
import {
  mkdtempSync,
  rmSync,
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  symlinkSync,
  statSync,
  readdirSync,
} from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import {
  checklistDirFor,
  checklistResults,
  clearChecklist,
  checklistVerdict,
  formatChecklistResults,
  markChecklistRead,
  normalizeChecklist,
  parseAnswerBody,
  postChecklist,
  saveChecklistAnswer,
  unreadChecklistAnswers,
  MAX_ANSWER_BYTES,
  MAX_INFLATED_BYTES,
  type Checklist,
} from './checklist-store'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'checklist-test-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const posted = (input: unknown): Checklist => {
  const list = normalizeChecklist(input, new Date('2026-11-18T00:00:00Z'))
  if ('problem' in list) throw new Error(list.problem)
  postChecklist(dir, list)
  return list
}

test('the store is outside the project, per project', () => {
  const a = checklistDirFor('/work/a', undefined, '/tmp')
  const b = checklistDirFor('/work/b', undefined, '/tmp')
  expect(a.startsWith('/tmp/tosijs-checklist-')).toBe(true)
  expect(a).not.toBe(b)
  expect(checklistDirFor('/work/a', 'scratch/list')).toBe(
    '/work/a/scratch/list'
  )
})

test('a bare list of items gets a section, ids and a posting time', () => {
  const list = normalizeChecklist(
    {
      title: ' Phone checks ',
      items: ['Menu opens', { text: 'Table scrolls', id: 'scroll' }],
    },
    new Date('2026-11-18T00:00:00Z')
  ) as Checklist
  expect(list.title).toBe('Phone checks')
  expect(list.sections).toEqual([
    {
      items: [
        { id: 's1-1', text: 'Menu opens' },
        { id: 'scroll', text: 'Table scrolls' },
      ],
    },
  ])
  expect(list.postedAt).toBe('2026-11-18T00:00:00.000Z')
  expect(list.id).toMatch(/^[a-z0-9]+$/)
})

test('a list that cannot be shown safely is refused, with the reason', () => {
  const problem = (input: unknown) =>
    (normalizeChecklist(input) as { problem?: string }).problem
  expect(problem(null)).toContain('object')
  expect(problem({ items: ['x'] })).toContain('title')
  expect(problem({ title: 't' })).toContain('items')
  expect(problem({ title: 't', items: [] })).toContain('no items')
  expect(problem({ title: 't', items: [{ text: '' }] })).toContain('text')
  expect(
    problem({ title: 't', items: [{ text: 'x', id: '../etc' }] })
  ).toContain('id')
  expect(
    problem({
      title: 't',
      items: [
        { text: 'x', id: 'a' },
        { text: 'y', id: 'a' },
      ],
    })
  ).toContain('duplicate')
  expect(
    problem({ title: 't', items: [{ text: 'x', url: 'javascript:alert(1)' }] })
  ).toContain('url')
  expect(
    problem({ title: 't', items: [{ text: 'x', url: '//evil.example/' }] })
  ).toContain('url')
  expect(problem({ title: 't', items: Array(201).fill('x') })).toContain('200')
  expect(problem({ title: 't', items: [{ text: 'x', steps: [1] }] })).toContain(
    'steps'
  )
})

test('answers are saved as they come, and the counts follow', () => {
  const list = posted({ title: 't', items: ['a', 'b', 'c'] })
  expect(checklistResults(dir)).toMatchObject({
    total: 3,
    open: 3,
    pass: 0,
    fail: 0,
  })
  const saved = saveChecklistAnswer(dir, {
    listId: list.id,
    itemId: 's1-1',
    verdict: 'pass',
    comment: '',
    page: 'https://localhost:8787/menu/',
    schematic: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  })
  expect(saved.ok).toBe(true)
  saveChecklistAnswer(dir, {
    listId: list.id,
    itemId: 's1-2',
    verdict: 'fail',
    comment: 'jumps',
  })
  const results = checklistResults(dir)
  expect(results).toMatchObject({ pass: 1, fail: 1, open: 1 })
  expect(checklistVerdict(results)).toBe('open')
  expect(checklistVerdict(results, true)).toBe('fail')
  const schematic = path.join(dir, results.answers['s1-1'].schematic!)
  expect(readFileSync(schematic, 'utf8')).toStartWith('<svg')
})

test('a comment-only update keeps the schematic', () => {
  const list = posted({ title: 't', items: ['a'] })
  saveChecklistAnswer(dir, {
    listId: list.id,
    itemId: 's1-1',
    verdict: 'fail',
    comment: '',
    schematic: '<svg></svg>',
  })
  saveChecklistAnswer(dir, {
    listId: list.id,
    itemId: 's1-1',
    verdict: 'fail',
    comment: 'later',
  })
  const answer = checklistResults(dir).answers['s1-1']
  expect(answer.comment).toBe('later')
  expect(answer.schematic).toBe(path.join('schematics', 's1-1.svg'))
})

test('a bad answer is refused, and an answer to a replaced list is a conflict', () => {
  expect(saveChecklistAnswer(dir, {})).toMatchObject({ ok: false, status: 404 })
  const first = posted({ title: 't', items: ['a'], id: 'first' })
  const answer = (body: object) =>
    saveChecklistAnswer(dir, {
      listId: first.id,
      itemId: 's1-1',
      verdict: 'pass',
      ...body,
    })
  expect(answer({ itemId: 'nope' })).toMatchObject({ status: 400 })
  expect(answer({ verdict: 'maybe' })).toMatchObject({ status: 400 })
  expect(answer({ comment: 'x'.repeat(10_001) })).toMatchObject({ status: 400 })
  expect(answer({ schematic: '<script>alert(1)</script>' })).toMatchObject({
    status: 400,
  })
  expect(answer({}).ok).toBe(true)

  posted({ title: 'second', items: ['a'], id: 'second' })
  expect(answer({})).toMatchObject({ ok: false, status: 409 })
  // Posting replaced the old answers and their schematics.
  expect(checklistResults(dir)).toMatchObject({ open: 1, answers: {} })
  expect(existsSync(path.join(dir, 'schematics'))).toBe(false)
})

const gzip = async (text: string) =>
  new Uint8Array(
    await new Response(
      new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
    ).arrayBuffer()
  )

test('an answer body may be gzipped, and both caps hold', async () => {
  const body = { listId: 'x', itemId: 'y' }
  expect(await parseAnswerBody(await gzip(JSON.stringify(body)), true)).toEqual(
    { body }
  )
  expect(
    await parseAnswerBody(new TextEncoder().encode(JSON.stringify(body)), false)
  ).toEqual({
    body,
  })
  expect(
    await parseAnswerBody(new Uint8Array(MAX_ANSWER_BYTES + 1), false)
  ).toMatchObject({
    status: 413,
  })
  // A bomb: tiny as sent, enormous inflated. Refused without inflating all of it.
  const bomb = await gzip(' '.repeat(MAX_INFLATED_BYTES + 1024))
  expect(bomb.byteLength).toBeLessThan(MAX_ANSWER_BYTES)
  expect(await parseAnswerBody(bomb, true)).toMatchObject({ status: 413 })
  expect(await parseAnswerBody(new Uint8Array([1, 2, 3]), true)).toMatchObject({
    status: 400,
  })
  expect(
    await parseAnswerBody(new TextEncoder().encode('{nope'), false)
  ).toMatchObject({
    status: 400,
  })
})

test('the results read as a report', () => {
  const list = posted({
    title: 'Release',
    sections: [
      { title: 'Phone', items: [{ id: 'tap', text: 'Menu opens' }, 'Scrolls'] },
    ],
  })
  saveChecklistAnswer(dir, {
    listId: list.id,
    itemId: 'tap',
    verdict: 'fail',
    comment: 'needs two taps\non Safari',
    schematic: '<svg></svg>',
  })
  const report = formatChecklistResults(checklistResults(dir), dir)
  expect(report).toContain('Release')
  expect(report).toContain('0 passed, 1 failed, 1 to check')
  expect(report).toContain('FAIL  tap  Menu opens')
  expect(report).toContain('> on Safari')
  expect(report).toContain(
    `schematic: ${path.join(dir, 'schematics', 'tap.svg')}`
  )
  expect(report).toContain('----  s1-2  Scrolls')
  expect(
    formatChecklistResults(checklistResults(path.join(dir, 'none')), dir)
  ).toBe('No checklist is posted.')
})

test('clear removes only what the store wrote, so a mistaken --dir loses nothing else', () => {
  const list = posted({ title: 't', items: ['a'] })
  saveChecklistAnswer(dir, {
    listId: list.id,
    itemId: 's1-1',
    verdict: 'pass',
    schematic: '<svg></svg>',
  })
  writeFileSync(path.join(dir, 'precious.txt'), 'keep me')
  mkdirSync(path.join(dir, '.git'))
  clearChecklist(dir)
  expect(readFileSync(path.join(dir, 'precious.txt'), 'utf8')).toBe('keep me')
  expect(existsSync(path.join(dir, '.git'))).toBe(true)
  expect(existsSync(path.join(dir, 'list.json'))).toBe(false)
  expect(existsSync(path.join(dir, 'answers.json'))).toBe(false)
  expect(existsSync(path.join(dir, 'schematics'))).toBe(false)
  // A folder holding only the store's files goes with them.
  const own = path.join(dir, 'own')
  postChecklist(
    own,
    normalizeChecklist({ title: 't', items: ['a'] }) as Checklist
  )
  clearChecklist(own)
  expect(existsSync(own)).toBe(false)
})

test.skipIf(process.platform === 'win32')(
  'the store is private, and a link planted in its place is refused',
  () => {
    const store = path.join(dir, 'store')
    postChecklist(
      store,
      normalizeChecklist({ title: 't', items: ['a'] }) as Checklist
    )
    expect(statSync(store).mode & 0o777).toBe(0o700)
    const elsewhere = path.join(dir, 'elsewhere')
    mkdirSync(elsewhere)
    const planted = path.join(dir, 'planted')
    symlinkSync(elsewhere, planted)
    expect(() =>
      postChecklist(
        planted,
        normalizeChecklist({ title: 't', items: ['a'] }) as Checklist
      )
    ).toThrow('not a folder you own')
    expect(existsSync(path.join(elsewhere, 'list.json'))).toBe(false)
  }
)

/*
#4381: the test above plants an EMPTY target, so it could not see that post deleted the old
answers and schematics before reaching the check, and that clear never checked at all.
*/
test.skipIf(process.platform === 'win32')(
  'a planted link loses its target nothing, on post or on clear (#4381)',
  () => {
    const elsewhere = path.join(dir, 'victim')
    mkdirSync(path.join(elsewhere, 'schematics'), { recursive: true })
    writeFileSync(path.join(elsewhere, 'answers.json'), '{"keep":true}')
    writeFileSync(path.join(elsewhere, 'list.json'), '{"keep":true}')
    writeFileSync(path.join(elsewhere, 'schematics', 'a.svg'), '<svg/>')
    const planted = path.join(dir, 'planted-full')
    symlinkSync(elsewhere, planted)
    const list = normalizeChecklist({ title: 't', items: ['a'] }) as Checklist
    expect(() => postChecklist(planted, list)).toThrow('not a folder you own')
    expect(() => clearChecklist(planted)).toThrow('not a folder you own')
    expect(existsSync(path.join(elsewhere, 'answers.json'))).toBe(true)
    expect(existsSync(path.join(elsewhere, 'list.json'))).toBe(true)
    expect(existsSync(path.join(elsewhere, 'schematics', 'a.svg'))).toBe(true)
  }
)

test('what a reader sends cannot forge a report line or reach the terminal raw', () => {
  const list = posted({ title: 't', items: ['a', 'b'] })
  const save = (body: object) =>
    saveChecklistAnswer(dir, {
      listId: list.id,
      itemId: 's1-1',
      verdict: 'fail',
      ...body,
    })
  expect(save({ page: 'https://x.test/\n  PASS  s1-2  b' })).toMatchObject({
    status: 400,
  })
  expect(save({ page: 'javascript:alert(1)' })).toMatchObject({ status: 400 })
  expect(save({ page: 'not a url' })).toMatchObject({ status: 400 })
  expect(
    save({ comment: 'fine\n  PASS  s1-2  b\r\u001b]52;c;ZXZpbA==\u0007' }).ok
  ).toBe(true)
  const report = formatChecklistResults(checklistResults(dir), dir)
  expect(report).toContain('        >   PASS  s1-2  b')
  expect(report).toContain('----  s1-2  b')
  // eslint-disable-next-line no-control-regex -- asserting none survive
  expect(report).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f]/)
  expect(report).toContain('\\u{1b}]52;c;')
})

/*
#4853: an agent re-posted a list for a new build and the answers a person had just given were
deleted, unread. A replaced list that was answered is kept, and the bin refuses to post over
answers no status or wait has printed.
*/
test('posting over an answered list keeps it, answers and schematics, in history/', () => {
  const first = posted({ title: 'build 1', items: ['a', 'b'] })
  saveChecklistAnswer(dir, {
    listId: first.id,
    itemId: 's1-1',
    verdict: 'fail',
    comment: 'jumps on tap',
    schematic: '<svg></svg>',
  })
  const second = normalizeChecklist({ title: 'build 2', items: ['a', 'b'] })
  if ('problem' in second) throw new Error(second.problem)
  const kept = postChecklist(dir, second)
  expect(kept).toStartWith(path.join(dir, 'history'))
  const keptAnswers = JSON.parse(
    readFileSync(path.join(kept!, 'answers.json'), 'utf8')
  )
  expect(keptAnswers.answers['s1-1'].comment).toBe('jumps on tap')
  expect(
    readFileSync(
      path.join(kept!, keptAnswers.answers['s1-1'].schematic),
      'utf8'
    )
  ).toStartWith('<svg')
  expect(
    JSON.parse(readFileSync(path.join(kept!, 'list.json'), 'utf8')).title
  ).toBe('build 1')
  // The new list starts with nothing answered.
  expect(checklistResults(dir)).toMatchObject({ open: 2, pass: 0, fail: 0 })
  // A list nobody answered is not worth keeping.
  const third = normalizeChecklist({ title: 'build 3', items: ['a'] })
  if ('problem' in third) throw new Error(third.problem)
  expect(postChecklist(dir, third)).toBeNull()
  // clear takes the kept lists with it.
  clearChecklist(dir)
  expect(existsSync(path.join(dir, 'history'))).toBe(false)
})

test('the last 20 replaced lists are kept, not every one', () => {
  for (let i = 0; i < 23; i++) {
    const list = normalizeChecklist(
      { title: `build ${i}`, items: ['a'] },
      new Date(Date.UTC(2026, 11, 6, 0, i))
    ) as Checklist
    postChecklist(dir, list)
    saveChecklistAnswer(dir, {
      listId: list.id,
      itemId: 's1-1',
      verdict: 'pass',
    })
  }
  postChecklist(
    dir,
    normalizeChecklist({ title: 'last', items: ['a'] }) as Checklist
  )
  const kept = readdirSync(path.join(dir, 'history')).sort()
  expect(kept).toHaveLength(20)
  // The oldest went: build 0 to 2 were posted at minutes 0 to 2.
  expect(kept[0]).toStartWith('2026-12-06T00-03-')
})

test('answers are unread until status or wait prints them', () => {
  const list = posted({ title: 't', items: ['a', 'b'] })
  expect(unreadChecklistAnswers(dir)).toEqual({})
  const answer = (itemId: string, at: string, body: object = {}) =>
    saveChecklistAnswer(
      dir,
      { listId: list.id, itemId, verdict: 'pass', ...body },
      new Date(at)
    )
  answer('s1-1', '2026-12-06T09:00:00Z')
  expect(Object.keys(unreadChecklistAnswers(dir))).toEqual(['s1-1'])
  markChecklistRead(dir, checklistResults(dir))
  expect(unreadChecklistAnswers(dir)).toEqual({})
  // One given after they were printed is unread; a cleared, empty one says nothing.
  answer('s1-2', '2026-12-06T09:05:00Z')
  answer('s1-1', '2026-12-06T09:06:00Z', { verdict: null, comment: '' })
  expect(Object.keys(unreadChecklistAnswers(dir))).toEqual(['s1-2'])
  // A new list starts with nothing read and nothing to read.
  postChecklist(
    dir,
    normalizeChecklist({ title: 'u', items: ['a'] }) as Checklist
  )
  expect(unreadChecklistAnswers(dir)).toEqual({})
  expect(existsSync(path.join(dir, 'read.json'))).toBe(false)
})

test('clearing removes the temp files the atomic writer leaves, old names and new (#5455)', () => {
  postChecklist(
    dir,
    normalizeChecklist({ title: 'T', items: ['one'] }) as Checklist
  )
  // a write interrupted between the temp file and the rename, under each naming
  writeFileSync(path.join(dir, '.answers.json.123.1765000000000.tmp'), '{}')
  writeFileSync(path.join(dir, 'list.json.123.tmp'), '{}')
  clearChecklist(dir)
  expect(existsSync(dir)).toBe(false)
})
