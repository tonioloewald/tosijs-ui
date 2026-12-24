import { test, expect } from 'bun:test'
import { defineRoutes, navigate } from './router'

// #174's sibling: navigating to the route you are already on must not cost the reader a
// second Back.
test('navigate() to the current path replaces; to another path pushes (#174)', () => {
  ;(window as any).happyDOM.setURL('https://example.test/')
  defineRoutes([
    { pattern: '/a', targets: [] },
    { pattern: '/b', targets: [] },
  ])
  navigate('/a')
  const start = window.history.length
  navigate('/a')
  expect(window.history.length).toBe(start)
  navigate('/b')
  expect(window.history.length).toBe(start + 1)
  expect(window.location.pathname).toBe('/b')
})

// #5457 and #5412: one render per navigation, nested views, and malformed escapes.
import { tosiRouteView } from './router'

const settle = () => new Promise((resolve) => setTimeout(resolve, 30))

test('navigate() in hash mode builds the route once, not again when the hash events arrive (#5457)', async () => {
  ;(window as any).happyDOM.setURL('https://example.test/')
  let built = 0
  const view = tosiRouteView()
  document.body.append(view)
  defineRoutes(
    [
      {
        pattern: 'a',
        targets: [
          {
            component: () => {
              built += 1
              return document.createElement('div')
            },
          },
        ],
      },
      { pattern: 'b', targets: [] },
    ],
    { hashRouting: true }
  )
  navigate('/a')
  await settle()
  expect(built).toBe(1)
  // a link (or Back) to another route still renders it
  window.location.hash = '#/b'
  await settle()
  window.location.hash = '#/a'
  await settle()
  expect(built).toBe(2)
  view.remove()
})

test('a route view inside a route fills itself once, without re-rendering every view (#5412)', () => {
  ;(window as any).happyDOM.setURL('https://example.test/')
  const calls = { outer: 0, inner: 0 }
  const view = tosiRouteView()
  document.body.append(view)
  defineRoutes([
    {
      pattern: 'nested',
      targets: [
        {
          component: () => {
            calls.outer += 1
            const box = document.createElement('div')
            box.append(tosiRouteView({ name: 'inner' }))
            return box
          },
        },
        {
          view: 'inner',
          component: () => {
            calls.inner += 1
            const p = document.createElement('p')
            p.textContent = 'inner'
            return p
          },
        },
      ],
    },
  ])
  navigate('/nested')
  expect(calls).toEqual({ outer: 1, inner: 1 })
  expect(view.querySelector('p')?.textContent).toBe('inner')
  view.remove()
})

test('a malformed escape in a parameter is passed through, not thrown (#5412)', () => {
  ;(window as any).happyDOM.setURL('https://example.test/')
  let seen = ''
  const view = tosiRouteView()
  document.body.append(view)
  defineRoutes([
    {
      pattern: 'greet/:name',
      targets: [
        {
          component: (params) => {
            seen = params.name
            return document.createElement('div')
          },
        },
      ],
    },
  ])
  expect(() => navigate('/greet/100%')).not.toThrow()
  expect(seen).toBe('100%')
  view.remove()
})

/*
1.21.0 review: matching left the hash's query out and the "did the route change" check didn't, so
Back between two `hashState` entries rebuilt the view and threw away what was in it.
*/
test('a change to the hash query alone keeps the component; a change of path does not', async () => {
  ;(window as any).happyDOM.setURL('https://example.test/')
  const built: string[] = []
  const view = tosiRouteView()
  document.body.append(view)
  const target = (name: string) => ({
    component: () => {
      built.push(name)
      return document.createElement('div')
    },
  })
  defineRoutes(
    [
      { pattern: 'people', targets: [target('people')] },
      { pattern: 'stock', targets: [target('stock')] },
    ],
    { hashRouting: true }
  )
  navigate('/people')
  await settle()
  const shown = view.firstElementChild
  for (const query of ['?crud.id=1', '?crud.id=2', '?crud.id=1', '']) {
    window.location.hash = `#/people${query}`
    await settle()
  }
  expect(built).toEqual(['people'])
  expect(view.firstElementChild).toBe(shown)
  window.location.hash = '#/stock?crud.id=1'
  await settle()
  expect(built).toEqual(['people', 'stock'])
  view.remove()
})
