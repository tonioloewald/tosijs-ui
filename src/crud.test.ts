import { test, expect, describe, afterEach } from 'bun:test'
import { columnsFromSchema } from './crud'

/*
The DOM half of `<tosi-crud>` is covered by the inline doc tests, which run in a real browser
against real store adapters. This is the pure part: one description of a shape driving both
the form and the table's columns.
*/

test('columns come from the schema, in declaration order, with titles', () => {
  const columns = columnsFromSchema({
    type: 'object',
    properties: {
      sku: { type: 'string', title: 'SKU' },
      qty: { type: 'integer' },
      active: { type: 'boolean' },
    },
  } as any)
  expect(columns.map((c) => c.prop)).toEqual(['sku', 'qty', 'active'])
  expect(columns[0].name).toBe('SKU')
  /*
  A title-less property gets a HUMANISED name, not the raw key.

  This assertion previously required `undefined`, on the theory that the table would humanise
  it. It does not — `data-table.ts:2232` renders `typeof col.name === 'string' ? col.name :
  col.prop` — so a supplied `columns` array produced headers reading `firstName` and
  `createdAt` while the form beside it showed "first name". The test was pinning the bug.
  */
  expect(columns[1].name).toBe('qty')
})

test('a camelCase property is humanised for the header', () => {
  const columns = columnsFromSchema({
    type: 'object',
    properties: {
      firstName: { type: 'string' },
      createdAt: { type: 'string' },
    },
  } as any)
  expect(columns.map((c) => c.name)).toEqual(['first name', 'created at'])
})

test('a nullable union column keeps its type', () => {
  // `{anyOf: [{type:'boolean'}, {type:'null'}]}` is the common optional spelling, and reading
  // `propSchema.type` directly missed it: a wide text column rendering raw true/false.
  const columns = columnsFromSchema({
    type: 'object',
    properties: { active: { anyOf: [{ type: 'boolean' }, { type: 'null' }] } },
  } as any)
  expect(columns[0].type).toContain('boolean')
  expect(columns[0].width).toBe(80)
})

test('a schema knows about a property no row has filled in', () => {
  /*
  This is the reason to prefer a schema over the table's own inference, which reads
  `Object.keys(array[0])` — a key missing from the FIRST row silently loses its column.
  */
  const columns = columnsFromSchema({
    type: 'object',
    properties: {
      id: { type: 'integer' },
      archivedAt: { type: 'string', format: 'date-time' },
    },
  } as any)
  expect(columns.map((c) => c.prop)).toEqual(['id', 'archivedAt'])
})

test('widths are typed, and booleans render as a check', () => {
  const columns = columnsFromSchema({
    type: 'object',
    properties: {
      note: { type: 'string' },
      count: { type: 'number' },
      done: { type: 'boolean' },
    },
  } as any)
  expect(columns[0].width).toBeGreaterThan(columns[1].width)
  expect(columns[2].type).toContain('boolean')
})

test('a nullable property takes the type of its non-null half', () => {
  const columns = columnsFromSchema({
    type: 'object',
    properties: { done: { type: ['boolean', 'null'] } },
  } as any)
  expect(columns[0].type).toContain('boolean')
})

test('a schema with no properties yields no columns rather than throwing', () => {
  expect(columnsFromSchema({ type: 'object' } as any)).toEqual([])
  expect(columnsFromSchema(undefined as any)).toEqual([])
})

import { tosiCrud } from './crud'

test('without a schema, New starts from the fields the rows have, empty of their kind, without the id', async () => {
  const crud = tosiCrud({
    store: {
      async list() {
        return [{ id: 1, name: 'Ada', age: 36, active: true, tags: ['x'] }]
      },
      async save(r: any) {
        return r
      },
    },
  }) as any
  document.body.append(crud)
  await crud.refresh()
  crud.createNew()
  expect(crud._selected).toEqual({
    name: '',
    age: 0,
    active: false,
    tags: null,
  })
  crud.close()
  expect(crud._selected).toBeNull()
  crud.remove()
})

/*
#4354 (1.20.0): `remove()` is the DOM's again. It used to delete the selected record and leave
the element in the page; deleting is `deleteRecord()`.
*/
test('remove() takes the element out of the page and deletes nothing (#4354)', async () => {
  const deleted: unknown[] = []
  const store = {
    list: async () => [{ id: 1, name: 'a' }],
    delete: async (record: unknown) => void deleted.push(record),
  }
  const crud: any = tosiCrud({ store } as any)
  document.body.append(crud)
  await crud.whenIdle()
  crud.select({ id: 1, name: 'a' })
  crud.remove()
  expect(crud.isConnected).toBe(false)
  expect(deleted).toEqual([])
  document.body.append(crud)
  await crud.whenIdle()
  crud.select(crud.rows[0])
  await crud.deleteRecord()
  expect(deleted.map((r: any) => r.id)).toEqual([1])
  crud.remove()
})

describe('what comes late, or not at all (#4354)', () => {
  const people = {
    type: 'object',
    properties: { name: { title: 'Full name' }, role: {} },
  }
  const rows = [{ id: 1, name: 'Ada', role: 'admin' }]
  const make = (options: object = {}) => {
    const crud: any = tosiCrud({
      store: { list: async () => rows },
      ...options,
    } as any)
    document.body.append(crud)
    return crud
  }
  const props = (crud: any) => crud.table.columns.map((c: any) => c.prop)

  test('a list that fails says so, and is not an unhandled rejection', async () => {
    const unhandled: unknown[] = []
    const note = (reason: unknown) => void unhandled.push(reason)
    process.on('unhandledRejection', note)
    const failed: string[] = []
    const store = {
      list: async () => {
        throw new Error('no network')
      },
    }
    const crud: any = tosiCrud({ store } as any)
    crud.addEventListener('error', (event: any) =>
      failed.push(event.detail.operation)
    )
    document.body.append(crud)
    await crud.whenIdle()
    crud.search = 'a'
    await crud.whenIdle()
    crud.store = { ...store }
    await crud.whenIdle()
    await Bun.sleep(10)
    process.off('unhandledRejection', note)
    expect(unhandled).toEqual([])
    // the first load, the search, and the new store
    expect(failed.length).toBeGreaterThan(2)
    expect(new Set(failed)).toEqual(new Set(['list']))
    expect(crud.parts.status.textContent).toBe('no network')
    // Whoever asks for it is still told.
    await expect(crud.refresh()).rejects.toThrow('no network')
    crud.remove()
  })

  test('a schema set after the rows came gives the table its columns', async () => {
    const crud = make()
    await crud.whenIdle()
    expect(props(crud)).toEqual(['id', 'name', 'role'])
    crud.schema = people
    await crud.whenIdle()
    expect(props(crud)).toEqual(['name', 'role'])
    expect(crud.table.columns[0].name).toBe('Full name')

    // Written out again it changes nothing, widths included; another one does.
    crud.table.columns[0].width = 77
    crud.schema = structuredClone(people)
    await crud.whenIdle()
    expect(crud.table.columns[0].width).toBe(77)
    crud.schema = { type: 'object', properties: { role: {} } }
    await crud.whenIdle()
    expect(props(crud)).toEqual(['role'])
    crud.remove()
  })

  test('and never takes the place of columns the app has set', async () => {
    const crud = make()
    await crud.whenIdle()
    crud.table.columns = [{ prop: 'role', name: 'Role', width: 90 }]
    crud.schema = people
    await crud.whenIdle()
    expect(props(crud)).toEqual(['role'])
    crud.remove()
  })
})

// #5411: the search follows the URL it writes to, and a reconnect adds no listeners.
describe('the search and the URL (#5411)', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 30))
  const make = () => {
    const searched: Array<string | undefined> = []
    const crud: any = tosiCrud({
      store: {
        list: async ({ search }: { search?: string } = {}) => {
          searched.push(search)
          return [{ id: 1, name: 'ada' }]
        },
      },
    } as any)
    document.body.append(crud)
    return { crud, searched }
  }
  afterEach(() => {
    window.location.hash = ''
  })

  test('a cleared box reads as cleared while the debounce waits', async () => {
    const { crud } = make()
    await crud.whenIdle()
    // the URL holds a term (set directly: happy-dom's replaceState leaves location.hash alone)
    window.location.hash = '#?crud.q=ada'
    await settle()
    expect(crud.search).toBe('ada')
    const box = crud.querySelector('.crud-search') as HTMLInputElement
    box.value = ''
    box.dispatchEvent(new Event('input'))
    expect(crud.search).toBe('')
    crud.remove()
  })

  test('a search the URL brings (Back, a link) becomes the search', async () => {
    const { crud, searched } = make()
    await crud.whenIdle()
    crud.search = 'ada'
    await crud.whenIdle()
    window.location.hash = '#?crud.q=bob'
    await settle()
    await crud.whenIdle()
    expect(crud.search).toBe('bob')
    expect((crud.querySelector('.crud-search') as HTMLInputElement).value).toBe(
      'bob'
    )
    expect(searched[searched.length - 1]).toBe('bob')
    crud.remove()
  })

  test('reconnecting adds no second form listener', async () => {
    const { crud } = make()
    await crud.whenIdle()
    crud.remove()
    document.body.append(crud)
    crud.remove()
    document.body.append(crud)
    await crud.whenIdle()
    let renders = 0
    const queueRender = crud.queueRender.bind(crud)
    crud.queueRender = () => {
      renders += 1
      queueRender()
    }
    crud.parts.form.dispatchEvent(new Event('change'))
    expect(renders).toBe(1)
    crud.remove()
  })
})
